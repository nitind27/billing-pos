import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { computeStoreAlerts } from "@/lib/alerts-service";
import { extractInvoicePaidAmounts, getIstDayBounds } from "@/lib/date-ist";
import { prisma } from "@/lib/prisma";
import { hydrateStoreCategoryFeatures } from "@/lib/business-categories-server";
import {
  serializeInvoice,
  serializeProduct,
  serializeReminder,
  serializeStore,
} from "@/lib/serializers";

export async function GET() {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { startOfDay } = getIstDayBounds();
  const next7Days = new Date(Date.now() + 7 * 86400000);

  const [
    store,
    todayInvoices,
    todayCashExpenses,
    todayReturns,
    totalProducts,
    allActiveProducts,
    recentInvoices,
    customerAgg,
    alerts,
    dueReminders,
  ] = await Promise.all([
    prisma.store.findUnique({ where: { id: storeId } }),
    prisma.invoice.findMany({
      where: {
        storeId,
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
    prisma.expense.aggregate({
      where: {
        storeId,
        paymentMode: "CASH",
        spentAt: { gte: startOfDay },
      },
      _sum: { amount: true },
    }),
    prisma.returnExchange.findMany({
      where: { storeId, createdAt: { gte: startOfDay } },
      select: { netAmount: true, settlementMode: true },
    }),
    prisma.product.count({ where: { storeId, isActive: true } }),
    prisma.product.findMany({
      where: { storeId, isActive: true },
      orderBy: { stockQty: "asc" },
      take: 100,
    }),
    prisma.invoice.findMany({
      where: { storeId },
      orderBy: { createdAt: "desc" },
      take: 8,
      include: {
        items: true,
        cashier: { select: { name: true } },
      },
    }),
    prisma.customer.aggregate({
      where: { storeId },
      _sum: { balanceDue: true },
    }),
    computeStoreAlerts(storeId),
    prisma.storeReminder.findMany({
      where: {
        storeId,
        type: "PAYMENT_DUE",
        status: "PENDING",
        OR: [{ dueAt: null }, { dueAt: { lte: next7Days } }],
      },
      orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }],
      take: 10,
    }),
  ]);

  if (!store) {
    return NextResponse.json({ error: "Store not found" }, { status: 404 });
  }
  const categoryFeatures = await hydrateStoreCategoryFeatures(store);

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

  let cashRefunds = 0;
  let cashExchangeIn = 0;
  for (const r of todayReturns) {
    const net = Number(r.netAmount);
    if (r.settlementMode === "CASH") {
      if (net < 0) cashRefunds += Math.abs(net);
      else if (net > 0) cashExchangeIn += net;
    }
  }
  const cashExp = Number(todayCashExpenses._sum.amount ?? 0);
  const netCashInDrawer = Number(
    (cashTotal + cashExchangeIn - cashRefunds - cashExp).toFixed(2)
  );

  const lowStockProducts = allActiveProducts
    .filter((p) => Number(p.stockQty) <= Number(p.lowStockAt))
    .slice(0, 12)
    .map(serializeProduct);

  return NextResponse.json(
    {
      store: {
        ...serializeStore(store),
        categoryFeatures,
      },
      summary: {
        todaySales: Number(todaySales.toFixed(2)),
        todayBills: todayInvoices.length,
        todayTax: Number(todayTax.toFixed(2)),
        todayCreditGiven: Number(todayCreditGiven.toFixed(2)),
        totalReceivableDue: Number(customerAgg._sum.balanceDue ?? 0),
        cashTotal: Number(cashTotal.toFixed(2)),
        upiTotal: Number(upiTotal.toFixed(2)),
        cardTotal: Number(cardTotal.toFixed(2)),
        todayExpenses: cashExp,
        netCashInDrawer,
        totalProducts,
        lowStockCount: alerts.counts.lowAndOutOfStock,
        expiring25Count: alerts.counts.expired + alerts.counts.expiring25Days,
        expiredCount: alerts.counts.expired,
        expiringSoonCount: alerts.counts.expiringSoon,
        deadStockCount: alerts.counts.deadStock,
        totalDeadStockValue: alerts.counts.totalDeadStockValue,
      },
      lowStockProducts,
      recentInvoices: recentInvoices.map(serializeInvoice),
      expiryAlerts: alerts.expiryAlerts.slice(0, 8),
      deadStockAlerts: alerts.deadStockAlerts.slice(0, 8),
      dueReminders: dueReminders.map((r) => serializeReminder(r, store.name)),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
