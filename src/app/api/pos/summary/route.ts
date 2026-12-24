import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { computeStoreAlerts } from "@/lib/alerts-service";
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

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const next7Days = new Date(Date.now() + 7 * 86400000);

  const [
    store,
    todayAgg,
    totalProducts,
    allActiveProducts,
    recentInvoices,
    customerAgg,
    alerts,
    dueReminders,
  ] = await Promise.all([
    prisma.store.findUnique({ where: { id: storeId } }),
    prisma.invoice.aggregate({
      where: {
        storeId,
        status: "PAID",
        docType: "TAX_INVOICE",
        createdAt: { gte: startOfDay },
      },
      _count: { id: true },
      _sum: {
        grandTotal: true,
        taxAmount: true,
        dueAmount: true,
        cashPaid: true,
        upiPaid: true,
        cardPaid: true,
      },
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

  const lowStockProducts = allActiveProducts
    .filter((p) => Number(p.stockQty) <= Number(p.lowStockAt))
    .slice(0, 12)
    .map(serializeProduct);

  return NextResponse.json({
    store: {
      ...serializeStore(store),
      categoryFeatures,
    },
    summary: {
      todaySales: Number(todayAgg._sum.grandTotal ?? 0),
      todayBills: todayAgg._count.id,
      todayTax: Number(todayAgg._sum.taxAmount ?? 0),
      todayCreditGiven: Number(todayAgg._sum.dueAmount ?? 0),
      totalReceivableDue: Number(customerAgg._sum.balanceDue ?? 0),
      cashTotal: Number(todayAgg._sum.cashPaid ?? 0),
      upiTotal: Number(todayAgg._sum.upiPaid ?? 0),
      cardTotal: Number(todayAgg._sum.cardPaid ?? 0),
      totalProducts,
      lowStockCount: alerts.counts.lowAndOutOfStock,
      expiring25Count: alerts.counts.expired + alerts.counts.expiring25Days,
      deadStockCount: alerts.counts.deadStock,
      totalDeadStockValue: alerts.counts.totalDeadStockValue,
    },
    lowStockProducts,
    recentInvoices: recentInvoices.map(serializeInvoice),
    expiryAlerts: alerts.expiryAlerts.slice(0, 8),
    deadStockAlerts: alerts.deadStockAlerts.slice(0, 8),
    dueReminders: dueReminders.map((r) => serializeReminder(r, store.name)),
  });
}
