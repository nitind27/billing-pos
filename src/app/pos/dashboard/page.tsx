import { requirePosContext } from "@/lib/pos-context";
import { computeStoreAlerts } from "@/lib/alerts-service";
import { prisma } from "@/lib/prisma";
import {
  serializeInvoice,
  serializeProduct,
  serializeReminder,
} from "@/lib/serializers";
import { PosDashboardClient } from "@/components/PosDashboardClient";

export default async function PosDashboardPage() {
  const { store } = await requirePosContext();
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const next7Days = new Date(Date.now() + 7 * 86400000);

  const [
    todayAgg,
    totalProducts,
    allActiveProducts,
    recentInvoices,
    customerAgg,
    alerts,
    dueReminders,
  ] = await Promise.all([
    prisma.invoice.aggregate({
      where: {
        storeId: store.id,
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

  const lowStock = allActiveProducts.filter(
    (p) => Number(p.stockQty) <= Number(p.lowStockAt)
  );

  return (
    <PosDashboardClient
      store={store}
      summary={{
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
      }}
      lowStockProducts={lowStock.slice(0, 10).map(serializeProduct)}
      recentInvoices={recentInvoices.map(serializeInvoice)}
      expiryAlerts={alerts.expiryAlerts.slice(0, 8)}
      deadStockAlerts={alerts.deadStockAlerts.slice(0, 8)}
      dueReminders={dueReminders.map((r) => serializeReminder(r, store.name))}
    />
  );
}
