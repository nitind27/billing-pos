import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hydrateStoreCategoryFeatures } from "@/lib/business-categories-server";
import {
  serializeInvoice,
  serializeProduct,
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

  const [store, todayInvoices, totalProducts, allActiveProducts, recentInvoices, customerAgg] =
    await Promise.all([
      prisma.store.findUnique({ where: { id: storeId } }),
      prisma.invoice.findMany({
        where: {
          storeId,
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
    cashTotal += Number(inv.cashPaid);
    upiTotal += Number(inv.upiPaid);
    cardTotal += Number(inv.cardPaid);
  }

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
      todaySales,
      todayBills: todayInvoices.length,
      todayTax,
      todayCreditGiven,
      totalReceivableDue: Number(customerAgg._sum.balanceDue ?? 0),
      cashTotal,
      upiTotal,
      cardTotal,
      totalProducts,
      lowStockCount: allActiveProducts.filter(
        (p) => Number(p.stockQty) <= Number(p.lowStockAt)
      ).length,
    },
    lowStockProducts,
    recentInvoices: recentInvoices.map(serializeInvoice),
  });
}
