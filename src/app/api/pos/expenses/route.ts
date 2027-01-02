import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { checkStoreModulePermission } from "@/lib/business-categories-server";
import { extractInvoicePaidAmounts, getIstDayBounds } from "@/lib/date-ist";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { invalidateStoreCache } from "@/lib/server-cache";

export async function GET(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureOfflineSyncTable();
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enableExpenses));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "Cashbook & Expenses module is disabled by Super Admin." },
      { status: 403 }
    );
  }
  const { searchParams } = new URL(request.url);
  const days = Math.min(365, Math.max(1, Number(searchParams.get("days") ?? 30) || 30));
  const since = new Date(Date.now() - days * 86400000);

  const { startOfDay: todayStart } = getIstDayBounds();

  const [expenses, todayInvoices, todayReturns] = await Promise.all([
    prisma.expense.findMany({
      where: { storeId, spentAt: { gte: since } },
      orderBy: { spentAt: "desc" },
      take: 200,
    }),
    prisma.invoice.findMany({
      where: {
        storeId,
        status: { not: "CANCELLED" },
        docType: "TAX_INVOICE",
        createdAt: { gte: todayStart },
      },
      select: {
        paymentMode: true,
        grandTotal: true,
        paidAmount: true,
        cashPaid: true,
        upiPaid: true,
        cardPaid: true,
      },
    }),
    prisma.returnExchange.findMany({
      where: { storeId, createdAt: { gte: todayStart } },
      select: { netAmount: true, settlementMode: true },
    }),
  ]);

  let todayCashIn = 0;
  let todayUpiIn = 0;
  for (const inv of todayInvoices) {
    const paid = extractInvoicePaidAmounts(inv);
    todayCashIn += paid.cash;
    todayUpiIn += paid.upi;
  }
  let todayCashRefunds = 0;
  for (const r of todayReturns) {
    const net = Number(r.netAmount);
    if (net < 0 && r.settlementMode === "CASH") {
      todayCashRefunds += Math.abs(net);
    } else if (net > 0 && r.settlementMode === "CASH") {
      todayCashIn += net;
    }
  }

  const todayExpensesCash = expenses
    .filter((e) => e.spentAt >= todayStart && e.paymentMode === "CASH")
    .reduce((s, e) => s + Number(e.amount), 0);
  const todayExpensesTotal = expenses
    .filter((e) => e.spentAt >= todayStart)
    .reduce((s, e) => s + Number(e.amount), 0);

  return NextResponse.json({
    expenses: expenses.map((e) => ({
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
    })),
    cashbook: {
      todayCashSales: Number(todayCashIn.toFixed(2)),
      todayUpiSales: Number(todayUpiIn.toFixed(2)),
      todayCashRefunds: Number(todayCashRefunds.toFixed(2)),
      todayCashExpenses: Number(todayExpensesCash.toFixed(2)),
      todayTotalExpenses: Number(todayExpensesTotal.toFixed(2)),
      netCashInDrawer: Number(
        (todayCashIn - todayCashRefunds - todayExpensesCash).toFixed(2)
      ),
    },
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureOfflineSyncTable();
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enableExpenses));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "Cashbook & Expenses module is disabled by Super Admin." },
      { status: 403 }
    );
  }
  try {
    const body = await request.json();
    const title = String(body?.title ?? "").trim();
    const amount = Number(body?.amount ?? 0);
    if (!title || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Title and valid amount (> 0) are required." },
        { status: 400 }
      );
    }
    const created = await prisma.expense.create({
      data: {
        storeId,
        category: String(body?.category ?? "General Expense").trim() || "General Expense",
        title,
        amount: Number(amount.toFixed(2)),
        paymentMode: ["CASH", "UPI", "CARD", "BANK"].includes(
          String(body?.paymentMode ?? "")
        )
          ? String(body.paymentMode)
          : "CASH",
        note: String(body?.note ?? "").trim() || null,
        recordedBy: session.name,
        spentAt:
          typeof body?.spentAt === "string" && body.spentAt.trim()
            ? new Date(body.spentAt)
            : new Date(),
      },
    });
    invalidateStoreCache(storeId);
    return NextResponse.json(
      {
        expense: {
          ...created,
          amount: Number(created.amount),
          spentAt: created.spentAt.toISOString(),
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create expense error:", error);
    return NextResponse.json({ error: "Failed to save expense." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enableExpenses));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "Cashbook & Expenses module is disabled by Super Admin." },
      { status: 403 }
    );
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Expense ID is required." }, { status: 400 });
  }
  await prisma.expense.deleteMany({ where: { id, storeId } });
  invalidateStoreCache(storeId);
  return NextResponse.json({ ok: true });
}
