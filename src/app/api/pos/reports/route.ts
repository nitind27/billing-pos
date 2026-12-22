import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  const { searchParams } = new URL(request.url);
  const days = Math.min(365, Math.max(1, Number(searchParams.get("days") ?? 30) || 30));
  const since = new Date(Date.now() - days * 86400000);

  const [invoices, returns, expenses, purchases] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        storeId,
        status: { not: "CANCELLED" },
        docType: "TAX_INVOICE",
        createdAt: { gte: since },
      },
      include: { items: true },
    }),
    prisma.returnExchange.findMany({
      where: { storeId, createdAt: { gte: since } },
    }),
    prisma.expense.findMany({
      where: { storeId, spentAt: { gte: since } },
    }),
    prisma.purchase.findMany({
      where: { storeId, purchasedAt: { gte: since } },
    }),
  ]);

  let grossSales = 0;
  let totalTax = 0;
  let totalDiscount = 0;
  let totalCogs = 0;
  let cashSales = 0;
  let upiSales = 0;
  let cardSales = 0;
  let creditDue = 0;
  let b2bCount = 0;
  let b2bTotal = 0;
  let b2cCount = 0;
  let b2cTotal = 0;

  const gstSlabMap = new Map<
    number,
    { rate: number; taxableValue: number; taxAmount: number; cgst: number; sgst: number; grossValue: number }
  >();
  const orderTypeMap = new Map<string, { orderType: string; count: number; total: number }>();
  const topProdMap = new Map<string, { productName: string; qty: number; revenue: number; foodCost: number }>();

  for (const inv of invoices) {
    const gt = Number(inv.grandTotal);
    grossSales += gt;
    totalTax += Number(inv.taxAmount);
    totalDiscount += Number(inv.discountAmount);
    cashSales += Number(inv.cashPaid);
    upiSales += Number(inv.upiPaid);
    cardSales += Number(inv.cardPaid);
    creditDue += Number(inv.dueAmount);

    const ot = inv.orderType || "COUNTER";
    const otCur = orderTypeMap.get(ot) ?? { orderType: ot, count: 0, total: 0 };
    otCur.count += 1;
    otCur.total += gt;
    orderTypeMap.set(ot, otCur);

    if (inv.customerGstin && inv.customerGstin.trim().length >= 10) {
      b2bCount++;
      b2bTotal += gt;
    } else {
      b2cCount++;
      b2cTotal += gt;
    }

    for (const item of inv.items) {
      const rate = Number(item.gstRate);
      const lineTotal = Number(item.lineTotal);
      const tax = Number(item.taxAmount);
      const taxable = Math.max(0, lineTotal - tax);
      totalCogs += Number(item.costPrice) * Number(item.qty);

      const tp = topProdMap.get(item.productName) ?? {
        productName: item.productName,
        qty: 0,
        revenue: 0,
        foodCost: 0,
      };
      tp.qty += Number(item.qty);
      tp.revenue += Number(item.lineTotal);
      tp.foodCost += Number(item.costPrice) * Number(item.qty);
      topProdMap.set(item.productName, tp);

      const cur = gstSlabMap.get(rate) ?? {
        rate,
        taxableValue: 0,
        taxAmount: 0,
        cgst: 0,
        sgst: 0,
        grossValue: 0,
      };
      cur.taxableValue += taxable;
      cur.taxAmount += tax;
      cur.cgst += tax / 2;
      cur.sgst += tax / 2;
      cur.grossValue += lineTotal;
      gstSlabMap.set(rate, cur);
    }
  }

  const totalReturnsRefund = returns.reduce(
    (s, r) => s + Number(r.returnTotal),
    0
  );
  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const totalPurchases = purchases.reduce((s, p) => s + Number(p.grandTotal), 0);
  const purchaseInputTax = purchases.reduce((s, p) => s + Number(p.taxAmount), 0);

  const netSales = Math.max(0, grossSales - totalReturnsRefund);
  const grossProfit = netSales - totalTax - totalCogs;
  const netProfit = grossProfit - totalExpenses;

  const gstSlabs = [...gstSlabMap.values()]
    .sort((a, b) => a.rate - b.rate)
    .map((s) => ({
      rate: s.rate,
      taxableValue: Number(s.taxableValue.toFixed(2)),
      cgst: Number(s.cgst.toFixed(2)),
      sgst: Number(s.sgst.toFixed(2)),
      taxAmount: Number(s.taxAmount.toFixed(2)),
      grossValue: Number(s.grossValue.toFixed(2)),
    }));

  return NextResponse.json({
    periodDays: days,
    summary: {
      invoiceCount: invoices.length,
      grossSales: Number(grossSales.toFixed(2)),
      returnsTotal: Number(totalReturnsRefund.toFixed(2)),
      netSales: Number(netSales.toFixed(2)),
      totalTax: Number(totalTax.toFixed(2)),
      purchaseInputTax: Number(purchaseInputTax.toFixed(2)),
      netGstPayable: Number((totalTax - purchaseInputTax).toFixed(2)),
      totalDiscount: Number(totalDiscount.toFixed(2)),
      totalCogs: Number(totalCogs.toFixed(2)),
      totalExpenses: Number(totalExpenses.toFixed(2)),
      totalPurchases: Number(totalPurchases.toFixed(2)),
      grossProfit: Number(grossProfit.toFixed(2)),
      netProfit: Number(netProfit.toFixed(2)),
    },
    payments: {
      cash: Number(cashSales.toFixed(2)),
      upi: Number(upiSales.toFixed(2)),
      card: Number(cardSales.toFixed(2)),
      creditDue: Number(creditDue.toFixed(2)),
    },
    gstr1: {
      b2bCount,
      b2bTotal: Number(b2bTotal.toFixed(2)),
      b2cCount,
      b2cTotal: Number(b2cTotal.toFixed(2)),
      slabs: gstSlabs,
    },
    orderTypeBreakdown: [...orderTypeMap.values()].map((o) => ({
      ...o,
      total: Number(o.total.toFixed(2)),
    })),
    topProducts: [...topProdMap.values()]
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10)
      .map((p) => ({
        ...p,
        qty: Number(p.qty.toFixed(2)),
        revenue: Number(p.revenue.toFixed(2)),
        foodCost: Number(p.foodCost.toFixed(2)),
      })),
  });
}
