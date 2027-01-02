import { prisma } from "@/lib/prisma";
import { withStoreCache } from "@/lib/server-cache";

export type ReportPreset =
  | "today"
  | "yesterday"
  | "7d"
  | "month"
  | "year"
  | "custom";

export interface ProductProfitRow {
  productName: string;
  category: string;
  qty: number;
  avgCostPrice: number;
  avgMrp: number;
  avgSellingPrice: number;
  revenue: number;
  totalCost: number;
  taxAmount: number;
  profit: number;
  marginPct: number;
  mrpSavings: number;
}

export interface MonthlyComparisonRow {
  monthKey: string;
  monthLabel: string;
  invoiceCount: number;
  sales: number;
  cogs: number;
  expenses: number;
  grossProfit: number;
  netProfit: number;
  salesDeltaPct: number | null;
  profitDeltaPct: number | null;
  trend: "UP" | "DOWN" | "FLAT";
}

export interface ReportsPayload {
  preset: ReportPreset;
  periodDays: number;
  fromDate: string;
  toDate: string;
  summary: {
    invoiceCount: number;
    grossSales: number;
    returnsTotal: number;
    netSales: number;
    totalTax: number;
    purchaseInputTax: number;
    netGstPayable: number;
    totalDiscount: number;
    totalMrpSavings: number;
    totalCogs: number;
    totalExpenses: number;
    totalPurchases: number;
    grossProfit: number;
    netProfit: number;
    profitMarginPct: number;
    pendingReceivable: number;
  };
  payments: {
    cash: number;
    upi: number;
    card: number;
    creditDue: number;
  };
  gstr1: {
    b2bCount: number;
    b2bTotal: number;
    b2cCount: number;
    b2cTotal: number;
    slabs: Array<{
      rate: number;
      taxableValue: number;
      cgst: number;
      sgst: number;
      taxAmount: number;
      grossValue: number;
    }>;
  };
  orderTypeBreakdown: Array<{
    orderType: string;
    count: number;
    total: number;
  }>;
  topProducts: Array<{
    productName: string;
    qty: number;
    revenue: number;
    foodCost: number;
  }>;
  productProfits: ProductProfitRow[];
  monthlyComparison: MonthlyComparisonRow[];
}

function toIsoDateOnly(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function resolveReportRange(opts?: {
  preset?: string | null;
  days?: number | null;
  from?: string | null;
  to?: string | null;
}): { preset: ReportPreset; since: Date; until: Date; periodDays: number } {
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);

  const rawPreset = (opts?.preset ?? "").trim().toLowerCase();

  if (rawPreset === "custom" && opts?.from) {
    const f = new Date(`${opts.from.slice(0, 10)}T00:00:00`);
    const t = new Date(`${(opts.to || opts.from).slice(0, 10)}T23:59:59.999`);
    if (!Number.isNaN(f.getTime()) && !Number.isNaN(t.getTime())) {
      const since = f <= t ? f : t;
      const until = f <= t ? t : f;
      const periodDays = Math.max(
        1,
        Math.ceil((until.getTime() - since.getTime()) / 86400000)
      );
      return { preset: "custom", since, until, periodDays };
    }
  }

  if (rawPreset === "today" || opts?.days === 1) {
    return { preset: "today", since: todayStart, until: todayEnd, periodDays: 1 };
  }

  if (rawPreset === "yesterday") {
    const yStart = new Date(todayStart);
    yStart.setDate(yStart.getDate() - 1);
    const yEnd = new Date(yStart);
    yEnd.setHours(23, 59, 59, 999);
    return { preset: "yesterday", since: yStart, until: yEnd, periodDays: 1 };
  }

  if (rawPreset === "month") {
    const mStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const pDays = Math.max(1, now.getDate());
    return { preset: "month", since: mStart, until: todayEnd, periodDays: pDays };
  }

  if (rawPreset === "year" || opts?.days === 365) {
    const yStart = new Date(now);
    yStart.setDate(yStart.getDate() - 364);
    yStart.setHours(0, 0, 0, 0);
    return { preset: "year", since: yStart, until: todayEnd, periodDays: 365 };
  }

  const days = Math.min(365, Math.max(1, Number(opts?.days ?? 30) || 30));
  const since = new Date(todayStart);
  since.setDate(since.getDate() - (days - 1));
  const preset: ReportPreset = days === 7 ? "7d" : "month";
  return { preset: rawPreset === "7d" ? "7d" : preset, since, until: todayEnd, periodDays: days };
}

export async function buildStoreReportsPayload(
  storeId: string,
  opts?: {
    preset?: string | null;
    days?: number | null;
    from?: string | null;
    to?: string | null;
  }
): Promise<ReportsPayload> {
  const { preset, since, until, periodDays } = resolveReportRange(opts);
  const cacheKey = `reports:${storeId}:${preset}:${periodDays}:${toIsoDateOnly(since)}:${toIsoDateOnly(until)}`;
  return withStoreCache(cacheKey, storeId, 20_000, async () =>
    buildStoreReportsPayloadUncached(storeId, { preset, since, until, periodDays })
  );
}

async function buildStoreReportsPayloadUncached(
  storeId: string,
  range: { preset: ReportPreset; since: Date; until: Date; periodDays: number }
): Promise<ReportsPayload> {
  const { preset, since, until, periodDays } = range;

  const now = new Date();
  const twelveMonthsStart = new Date(
    now.getFullYear(),
    now.getMonth() - 11,
    1,
    0,
    0,
    0,
    0
  );

  const [
    invoices,
    returns,
    expenses,
    purchases,
    customerDueAgg,
    yearlyInvoices,
    yearlyExpenses,
    yearlyReturns,
  ] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        storeId,
        status: { not: "CANCELLED" },
        docType: "TAX_INVOICE",
        createdAt: { gte: since, lte: until },
      },
      include: {
        items: {
          include: {
            product: { select: { category: true } },
          },
        },
      },
    }),
    prisma.returnExchange.findMany({
      where: { storeId, createdAt: { gte: since, lte: until } },
    }),
    prisma.expense.findMany({
      where: { storeId, spentAt: { gte: since, lte: until } },
    }),
    prisma.purchase.findMany({
      where: { storeId, purchasedAt: { gte: since, lte: until } },
    }),
    prisma.customer.aggregate({
      where: { storeId, balanceDue: { gt: 0 } },
      _sum: { balanceDue: true },
    }),
    prisma.invoice.findMany({
      where: {
        storeId,
        status: { not: "CANCELLED" },
        docType: "TAX_INVOICE",
        createdAt: { gte: twelveMonthsStart },
      },
      select: {
        createdAt: true,
        grandTotal: true,
        taxAmount: true,
        items: { select: { costPrice: true, qty: true } },
      },
    }),
    prisma.expense.findMany({
      where: { storeId, spentAt: { gte: twelveMonthsStart } },
      select: { spentAt: true, amount: true },
    }),
    prisma.returnExchange.findMany({
      where: { storeId, createdAt: { gte: twelveMonthsStart } },
      select: { createdAt: true, returnTotal: true },
    }),
  ]);

  let grossSales = 0;
  let totalTax = 0;
  let totalDiscount = 0;
  let totalCogs = 0;
  let totalMrpSavings = 0;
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
    {
      rate: number;
      taxableValue: number;
      taxAmount: number;
      cgst: number;
      sgst: number;
      grossValue: number;
    }
  >();
  const orderTypeMap = new Map<
    string,
    { orderType: string; count: number; total: number }
  >();
  const prodAccMap = new Map<
    string,
    {
      productName: string;
      category: string;
      qty: number;
      revenue: number;
      totalCost: number;
      taxAmount: number;
      mrpWeighted: number;
      sellWeighted: number;
      mrpSavings: number;
    }
  >();

  for (const inv of invoices) {
    const gt = Number(inv.grandTotal);
    const invDisc = Math.max(0, Number(inv.discountAmount) || 0);
    grossSales += gt;
    totalTax += Number(inv.taxAmount);
    totalDiscount += invDisc;
    cashSales += Number(inv.cashPaid);
    upiSales += Number(inv.upiPaid);
    cardSales += Number(inv.cardPaid);
    creditDue += Number(inv.dueAmount);
    totalMrpSavings += invDisc;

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
      const qty = Number(item.qty) || 0;
      const rate = Number(item.gstRate) || 0;
      const lineTotal = Number(item.lineTotal) || 0;
      const tax = Number(item.taxAmount) || 0;
      const taxable = Math.max(0, lineTotal - tax);
      const costUnit = Number(item.costPrice) || 0;
      const sellUnit = Number(item.unitPrice) || 0;
      const mrpUnit = Math.max(Number(item.mrp) || 0, sellUnit);
      const discPct = Math.max(0, Number(item.discountPct) || 0);
      const lineCost = costUnit * qty;
      const itemMrpSav =
        Math.max(0, mrpUnit - sellUnit) * qty + sellUnit * qty * (discPct / 100);

      totalCogs += lineCost;
      totalMrpSavings += itemMrpSav;

      const key = `${item.productName}__${item.product?.category ?? "General"}`;
      const curProd = prodAccMap.get(key) ?? {
        productName: item.productName,
        category: item.product?.category ?? "General",
        qty: 0,
        revenue: 0,
        totalCost: 0,
        taxAmount: 0,
        mrpWeighted: 0,
        sellWeighted: 0,
        mrpSavings: 0,
      };
      curProd.qty += qty;
      curProd.revenue += lineTotal;
      curProd.totalCost += lineCost;
      curProd.taxAmount += tax;
      curProd.mrpWeighted += mrpUnit * qty;
      curProd.sellWeighted += sellUnit * qty;
      curProd.mrpSavings += itemMrpSav;
      prodAccMap.set(key, curProd);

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
  const profitMarginPct =
    netSales > 0 ? Number(((netProfit / netSales) * 100).toFixed(1)) : 0;

  const productProfits: ProductProfitRow[] = [...prodAccMap.values()]
    .map((p) => {
      const safeQty = Math.max(0.001, p.qty);
      const netRevBeforeTax = Math.max(0, p.revenue - p.taxAmount);
      const profit = netRevBeforeTax - p.totalCost;
      const marginPct =
        netRevBeforeTax > 0 ? (profit / netRevBeforeTax) * 100 : 0;
      return {
        productName: p.productName,
        category: p.category,
        qty: Number(p.qty.toFixed(2)),
        avgCostPrice: Number((p.totalCost / safeQty).toFixed(2)),
        avgMrp: Number((p.mrpWeighted / safeQty).toFixed(2)),
        avgSellingPrice: Number((p.sellWeighted / safeQty).toFixed(2)),
        revenue: Number(p.revenue.toFixed(2)),
        totalCost: Number(p.totalCost.toFixed(2)),
        taxAmount: Number(p.taxAmount.toFixed(2)),
        profit: Number(profit.toFixed(2)),
        marginPct: Number(marginPct.toFixed(1)),
        mrpSavings: Number(p.mrpSavings.toFixed(2)),
      };
    })
    .sort((a, b) => b.profit - a.profit);

  // Build 12-month buckets from oldest -> newest so month-over-month deltas compute cleanly
  const monthBuckets: Array<{
    monthKey: string;
    monthLabel: string;
    invoiceCount: number;
    sales: number;
    returns: number;
    tax: number;
    cogs: number;
    expenses: number;
  }> = [];
  const monthMap = new Map<string, (typeof monthBuckets)[number]>();

  for (let offset = 11; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-IN", {
      month: "short",
      year: "numeric",
    });
    const bucket = {
      monthKey: key,
      monthLabel: label,
      invoiceCount: 0,
      sales: 0,
      returns: 0,
      tax: 0,
      cogs: 0,
      expenses: 0,
    };
    monthBuckets.push(bucket);
    monthMap.set(key, bucket);
  }

  const keyForDate = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;

  for (const inv of yearlyInvoices) {
    const b = monthMap.get(keyForDate(inv.createdAt));
    if (!b) continue;
    b.invoiceCount += 1;
    b.sales += Number(inv.grandTotal);
    b.tax += Number(inv.taxAmount);
    for (const it of inv.items) {
      b.cogs += Number(it.costPrice) * Number(it.qty);
    }
  }
  for (const exp of yearlyExpenses) {
    const b = monthMap.get(keyForDate(exp.spentAt));
    if (b) b.expenses += Number(exp.amount);
  }
  for (const ret of yearlyReturns) {
    const b = monthMap.get(keyForDate(ret.createdAt));
    if (b) b.returns += Number(ret.returnTotal);
  }

  const monthlyRaw = monthBuckets.map((b) => {
    const netS = Math.max(0, b.sales - b.returns);
    const gProf = netS - b.tax - b.cogs;
    const nProf = gProf - b.expenses;
    return {
      monthKey: b.monthKey,
      monthLabel: b.monthLabel,
      invoiceCount: b.invoiceCount,
      sales: Number(netS.toFixed(2)),
      cogs: Number(b.cogs.toFixed(2)),
      expenses: Number(b.expenses.toFixed(2)),
      grossProfit: Number(gProf.toFixed(2)),
      netProfit: Number(nProf.toFixed(2)),
    };
  });

  const monthlyComparison: MonthlyComparisonRow[] = monthlyRaw
    .map((cur, idx) => {
      const prev = idx > 0 ? monthlyRaw[idx - 1] : null;
      const salesDeltaPct =
        prev && prev.sales > 0
          ? Number((((cur.sales - prev.sales) / prev.sales) * 100).toFixed(1))
          : null;
      const profitDeltaPct =
        prev && Math.abs(prev.netProfit) > 0
          ? Number(
              (
                ((cur.netProfit - prev.netProfit) / Math.abs(prev.netProfit)) *
                100
              ).toFixed(1)
            )
          : null;
      const trend: "UP" | "DOWN" | "FLAT" =
        profitDeltaPct === null
          ? "FLAT"
          : profitDeltaPct > 0.5
          ? "UP"
          : profitDeltaPct < -0.5
          ? "DOWN"
          : "FLAT";
      return {
        ...cur,
        salesDeltaPct,
        profitDeltaPct,
        trend,
      };
    })
    .reverse();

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

  return {
    preset,
    periodDays,
    fromDate: toIsoDateOnly(since),
    toDate: toIsoDateOnly(until),
    summary: {
      invoiceCount: invoices.length,
      grossSales: Number(grossSales.toFixed(2)),
      returnsTotal: Number(totalReturnsRefund.toFixed(2)),
      netSales: Number(netSales.toFixed(2)),
      totalTax: Number(totalTax.toFixed(2)),
      purchaseInputTax: Number(purchaseInputTax.toFixed(2)),
      netGstPayable: Number((totalTax - purchaseInputTax).toFixed(2)),
      totalDiscount: Number(totalDiscount.toFixed(2)),
      totalMrpSavings: Number(totalMrpSavings.toFixed(2)),
      totalCogs: Number(totalCogs.toFixed(2)),
      totalExpenses: Number(totalExpenses.toFixed(2)),
      totalPurchases: Number(totalPurchases.toFixed(2)),
      grossProfit: Number(grossProfit.toFixed(2)),
      netProfit: Number(netProfit.toFixed(2)),
      profitMarginPct,
      pendingReceivable: Number((customerDueAgg._sum.balanceDue ?? 0).toFixed(2)),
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
    topProducts: productProfits.slice(0, 12).map((p) => ({
      productName: p.productName,
      qty: p.qty,
      revenue: p.revenue,
      foodCost: p.totalCost,
    })),
    productProfits: productProfits.slice(0, 150),
    monthlyComparison,
  };
}
