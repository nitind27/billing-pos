import { requirePosContext } from "@/lib/pos-context";
import { computeStoreAlerts } from "@/lib/alerts-service";
import { extractInvoicePaidAmounts, getIstDayBounds } from "@/lib/date-ist";
import { prisma } from "@/lib/prisma";
import {
  serializeInvoice,
  serializeProduct,
  serializeReminder,
} from "@/lib/serializers";
import { PosDashboardClient } from "@/components/PosDashboardClient";

export default async function PosDashboardPage() {
  const { store } = await requirePosContext();
  const { startOfDay } = getIstDayBounds();
  const next7Days = new Date(Date.now() + 7 * 86400000);

  const [
    todayInvoices,
    totalProducts,
    allActiveProducts,
    recentInvoices,
    customerAgg,
    alerts,
    dueReminders,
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
        dueAmount: true,
        paidAmount: true,
        paymentMode: true,
        cashPaid: true,
        upiPaid: true,
        cardPaid: true,
      },
    }),
    prisma.product.count({ where: { storeId: store.id, isActive: true } }),
    prisma.product.findMany({
      where: { storeId: store.id, isActive: true },
      orderBy: { stockQty: "asc" },
      take: 100,
    }),
    prisma.invoice.findMany({
      where: { storeId: store.id },
      orderBy: { createdAt: "desc" },
      take: 8,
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
        storeId: store.id,
        type: "PAYMENT_DUE",
        status: "PENDING",
        OR: [{ dueAt: null }, { dueAt: { lte: next7Days } }],
      },
      orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }],
      take: 10,
    }),
  ]);

  let todaySales = 0;
  let todayTax = 0;
  let todayCreditGiven = 0;
  let cashTotal = 0;
  let upiTotal = 0;
  let cardTotal = 0;
  for (const inv of todayInvoices) {
    todaySales += Number(inv.grandTotal);
    todayTax += Number(inv.taxAmount);
    todayCreditGiven += Number(inv.dueAmount);
    const paid = extractInvoicePaidAmounts(inv);
    cashTotal += paid.cash;
    upiTotal += paid.upi;
    cardTotal += paid.card;
  }

  const lowStock = allActiveProducts.filter(
    (p) => Number(p.stockQty) <= Number(p.lowStockAt)
  );

  return (
    <PosDashboardClient
      store={store}
      summary={{
        todaySales,
        todayBills: todayInvoices.length,
        todayTax,
        todayCreditGiven,
        totalReceivableDue: Number(customerAgg._sum.balanceDue ?? 0),
        cashTotal,
        upiTotal,
        cardTotal,
        totalProducts,
        lowStockCount: alerts.counts.lowAndOutOfStock,
        expiring25Count: alerts.counts.expired + alerts.counts.expiring25Days,
        deadStockCount: alerts.counts.deadStock,
        totalDeadStockValue: alerts.counts.totalDeadStockValue,
      }}
      lowStockProducts={lowStock.slice(0, 10).map(serializeProduct)}
      recentInvoices={recentInvoices.map(serializeInvoice)}
      expiryAlerts={alerts.expiryAlerts.slice(0, 8)}
      deadStockAlerts={alerts.deadStockAlerts.slice(0, 8)}
      dueReminders={dueReminders.map((r) => serializeReminder(r, store.name))}
    />
  );
}
