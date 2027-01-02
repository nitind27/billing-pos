import { redirect } from "next/navigation";
import { computeStoreAlerts } from "@/lib/alerts-service";
import { resolveStoreCategoryMeta } from "@/lib/categories";
import { extractInvoicePaidAmounts, getIstDayBounds } from "@/lib/date-ist";
import { computeDaysRemaining } from "@/lib/format";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import {
  serializeInvoice,
  serializeProduct,
  serializeReminder,
} from "@/lib/serializers";
import { PosCommandCenterClient } from "@/components/PosCommandCenterClient";

export default async function PosHomePage() {
  const { session, store, businessCategories } = await requirePosContext();
  const catMeta = resolveStoreCategoryMeta(store, businessCategories);
  if (session.role === "CHEF") redirect("/pos/kitchen");
  if (session.role === "WAITER") redirect("/pos/tables");
  if (session.role === "SCANNER_STAFF") redirect("/pos/products");
  if (session.role === "CASHIER") {
    redirect(catMeta.features.enableTablesKot ? "/pos/tables" : "/pos/billing");
  }
  await ensureOfflineSyncTable();
  const { startOfDay } = getIstDayBounds();

  const [
    todayInvoices,
    todayExpenses,
    todayReturns,
    totalProducts,
    lowStockIds,
    recentInvoices,
    customerAgg,
    alerts,
    pendingReminders,
  ] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        storeId: store.id,
        status: { not: "CANCELLED" },
        docType: "TAX_INVOICE",
        createdAt: { gte: startOfDay },
      },
      select: {
        grandTotal: true,
        taxAmount: true,
        paidAmount: true,
        paymentMode: true,
        cashPaid: true,
        upiPaid: true,
        cardPaid: true,
      },
    }),
    prisma.expense.findMany({
      where: {
        storeId: store.id,
        paymentMode: "CASH",
        spentAt: { gte: startOfDay },
      },
      select: { amount: true },
    }),
    prisma.returnExchange.findMany({
      where: { storeId: store.id, createdAt: { gte: startOfDay } },
      select: { netAmount: true, settlementMode: true },
    }),
    prisma.product.count({ where: { storeId: store.id, isActive: true } }),
    prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM \`product\`
      WHERE storeId = ${store.id} AND isActive = 1 AND stockQty <= lowStockAt
      ORDER BY stockQty ASC
      LIMIT 6
    `,
    prisma.invoice.findMany({
      where: { storeId: store.id },
      orderBy: { createdAt: "desc" },
      take: 6,
      include: {
        items: true,
        cashier: { select: { name: true } },
      },
    }),
    prisma.customer.aggregate({
      where: { storeId: store.id },
      _sum: { balanceDue: true },
    }),
    computeStoreAlerts(store.id),
    prisma.storeReminder.findMany({
      where: {
        OR: [{ storeId: store.id }, { storeId: null }],
        status: "PENDING",
      },
      orderBy: [{ createdAt: "desc" }],
      take: 10,
    }),
  ]);

  let todaySales = 0;
  let todayTax = 0;
  let cashTotal = 0;
  let upiTotal = 0;
  let cardTotal = 0;

  for (const inv of todayInvoices) {
    todaySales += Number(inv.grandTotal);
    todayTax += Number(inv.taxAmount);
    const paid = extractInvoicePaidAmounts(inv);
    cashTotal += paid.cash;
    upiTotal += paid.upi;
    cardTotal += paid.card;
  }

  let cashRefunds = 0;
  let cashExchangeIn = 0;
  for (const r of todayReturns) {
    const net = Number(r.netAmount);
    if (r.settlementMode === "CASH") {
      if (net < 0) cashRefunds += Math.abs(net);
      else if (net > 0) cashExchangeIn += net;
    }
  }
  const cashExpenses = todayExpenses.reduce((s, e) => s + Number(e.amount), 0);
  const lowStock =
    lowStockIds.length > 0
      ? await prisma.product.findMany({
          where: { id: { in: lowStockIds.map((r) => r.id) } },
          orderBy: { stockQty: "asc" },
        })
      : [];
  const planDaysLeft = computeDaysRemaining(store.planExpiresAt);

  return (
    <PosCommandCenterClient
      store={store}
      businessCategories={businessCategories}
      userRole={session.role}
      userName={session.name}
      pendingReminders={pendingReminders.map((r) =>
        serializeReminder(r, store.name)
      )}
      planDaysLeft={planDaysLeft}
      summary={{
        todaySales,
        todayBills: todayInvoices.length,
        todayTax,
        totalReceivableDue: Number(customerAgg._sum.balanceDue ?? 0),
        cashTotal,
        upiTotal,
        cardTotal,
        netCashInDrawer: Number(
          (cashTotal + cashExchangeIn - cashRefunds - cashExpenses).toFixed(2)
        ),
        totalProducts,
        lowStockCount: alerts.counts.lowAndOutOfStock,
        expiredCount: alerts.counts.expired,
        expiringSoonCount: alerts.counts.expiringSoon,
        deadStockCount: alerts.counts.deadStock,
      }}
      lowStockProducts={lowStock.slice(0, 6).map(serializeProduct)}
      recentInvoices={recentInvoices.map(serializeInvoice)}
    />
  );
}
