import { ExpensesCashbookClient } from "@/components/ExpensesCashbookClient";
import { ModuleDisabledCard } from "@/components/ModuleDisabledCard";
import { resolveStoreCategoryMeta } from "@/lib/categories";
import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";

export default async function PosExpensesPage() {
  const { store, businessCategories } = await requirePosContext();
  const catMeta = resolveStoreCategoryMeta(store, businessCategories);
  if (!catMeta.features.enableExpenses) {
    return (
      <ModuleDisabledCard
        moduleName="Cashbook & Expenses"
        categoryName={catMeta.label}
      />
    );
  }
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const since = new Date(todayStart);
  since.setDate(since.getDate() - 60);

  const [expenses, todayInvoices, todayReturns] = await Promise.all([
    prisma.expense.findMany({
      where: { storeId: store.id, spentAt: { gte: since } },
      orderBy: { spentAt: "desc" },
      take: 200,
    }),
    prisma.invoice.findMany({
      where: {
        storeId: store.id,
        status: { not: "CANCELLED" },
        docType: "TAX_INVOICE",
        createdAt: { gte: todayStart },
      },
      select: { cashPaid: true, upiPaid: true },
    }),
    prisma.returnExchange.findMany({
      where: { storeId: store.id, createdAt: { gte: todayStart } },
      select: { netAmount: true, settlementMode: true },
    }),
  ]);

  let todayCashSales = 0;
  let todayUpiSales = 0;
  for (const inv of todayInvoices) {
    todayCashSales += Number(inv.cashPaid);
    todayUpiSales += Number(inv.upiPaid);
  }
  let todayCashRefunds = 0;
  for (const r of todayReturns) {
    const net = Number(r.netAmount);
    if (net < 0 && r.settlementMode === "CASH") todayCashRefunds += Math.abs(net);
    else if (net > 0 && r.settlementMode === "CASH") todayCashSales += net;
  }

  const todayCashExpenses = expenses
    .filter((e) => e.spentAt >= todayStart && e.paymentMode === "CASH")
    .reduce((s, e) => s + Number(e.amount), 0);
  const todayTotalExpenses = expenses
    .filter((e) => e.spentAt >= todayStart)
    .reduce((s, e) => s + Number(e.amount), 0);

  return (
    <ExpensesCashbookClient
      initialExpenses={expenses.map((e) => ({
        id: e.id,
        storeId: e.storeId,
        category: e.category,
        title: e.title,
        amount: Number(e.amount),
        paymentMode: e.paymentMode,
        note: e.note,
        recordedBy: e.recordedBy,
        spentAt: e.spentAt.toISOString(),
        createdAt: e.createdAt.toISOString(),
      }))}
      initialCashbook={{
        todayCashSales: Number(todayCashSales.toFixed(2)),
        todayUpiSales: Number(todayUpiSales.toFixed(2)),
        todayCashRefunds: Number(todayCashRefunds.toFixed(2)),
        todayCashExpenses: Number(todayCashExpenses.toFixed(2)),
        todayTotalExpenses: Number(todayTotalExpenses.toFixed(2)),
        netCashInDrawer: Number(
          (todayCashSales - todayCashRefunds - todayCashExpenses).toFixed(2)
        ),
      }}
    />
  );
}
