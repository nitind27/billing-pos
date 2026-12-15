import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { serializeInvoice, serializeProduct } from "@/lib/serializers";
import { PosDashboardClient } from "@/components/PosDashboardClient";

export default async function PosDashboardPage() {
  const { store } = await requirePosContext();
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [todayInvoices, totalProducts, allActiveProducts, recentInvoices, customerAgg] =
    await Promise.all([
      prisma.invoice.findMany({
        where: {
          storeId: store.id,
          status: "PAID",
          createdAt: { gte: startOfDay },
        },
        select: {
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
    cashTotal += Number(inv.cashPaid);
    upiTotal += Number(inv.upiPaid);
    cardTotal += Number(inv.cardPaid);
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
        lowStockCount: lowStock.length,
      }}
      lowStockProducts={lowStock.slice(0, 10).map(serializeProduct)}
      recentInvoices={recentInvoices.map(serializeInvoice)}
    />
  );
}
