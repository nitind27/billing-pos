import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { checkStoreModulePermission } from "@/lib/business-categories-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { serializeShiftRegister } from "@/lib/serializers";

async function computeLiveTotalsSince(storeId: string, since: Date) {
  const [invoices, expenses] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        storeId,
        status: { not: "CANCELLED" },
        docType: "TAX_INVOICE",
        createdAt: { gte: since },
      },
      select: {
        grandTotal: true,
        cashPaid: true,
        upiPaid: true,
        cardPaid: true,
        dueAmount: true,
      },
    }),
    prisma.expense.findMany({
      where: { storeId, paymentMode: "CASH", spentAt: { gte: since } },
      select: { amount: true },
    }),
  ]);

  let totalSales = 0;
  let totalCash = 0;
  let totalUpi = 0;
  let totalCard = 0;
  let totalCredit = 0;
  for (const inv of invoices) {
    totalSales += Number(inv.grandTotal);
    totalCash += Number(inv.cashPaid);
    totalUpi += Number(inv.upiPaid);
    totalCard += Number(inv.cardPaid);
    totalCredit += Number(inv.dueAmount);
  }
  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);

  return {
    invoiceCount: invoices.length,
    totalSales: Number(totalSales.toFixed(2)),
    totalCash: Number(totalCash.toFixed(2)),
    totalUpi: Number(totalUpi.toFixed(2)),
    totalCard: Number(totalCard.toFixed(2)),
    totalCredit: Number(totalCredit.toFixed(2)),
    totalExpenses: Number(totalExpenses.toFixed(2)),
  };
}

export async function GET() {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enableShiftClose));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "Day-End Shift Register module is disabled by Super Admin." },
      { status: 403 }
    );
  }

  const [openShift, recentShifts] = await Promise.all([
    prisma.shiftRegister.findFirst({
      where: { storeId, status: "OPEN" },
      orderBy: { openedAt: "desc" },
    }),
    prisma.shiftRegister.findMany({
      where: { storeId },
      orderBy: { openedAt: "desc" },
      take: 20,
    }),
  ]);

  let liveStats = null;
  if (openShift) {
    const totals = await computeLiveTotalsSince(storeId, openShift.openedAt);
    const expectedCash = Number(
      (Number(openShift.openingCash) + totals.totalCash - totals.totalExpenses).toFixed(2)
    );
    liveStats = { ...totals, expectedCash };
  }

  return NextResponse.json({
    openShift: openShift ? serializeShiftRegister(openShift) : null,
    liveStats,
    history: recentShifts.map(serializeShiftRegister),
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enableShiftClose));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "Day-End Shift Register module is disabled by Super Admin." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const action = String(body?.action ?? "OPEN").toUpperCase();

    if (action === "CLOSE") {
      const openShift = await prisma.shiftRegister.findFirst({
        where: { storeId, status: "OPEN" },
        orderBy: { openedAt: "desc" },
      });
      if (!openShift) {
        return NextResponse.json({ error: "No active open shift found." }, { status: 400 });
      }
      const totals = await computeLiveTotalsSince(storeId, openShift.openedAt);
      const expectedCash = Number(
        (Number(openShift.openingCash) + totals.totalCash - totals.totalExpenses).toFixed(2)
      );
      const actualCash = Math.max(0, Number(body?.actualCash ?? expectedCash) || 0);
      const variance = Number((actualCash - expectedCash).toFixed(2));

      const closed = await prisma.shiftRegister.update({
        where: { id: openShift.id },
        data: {
          status: "CLOSED",
          closedBy: session.name,
          closedAt: new Date(),
          expectedCash,
          actualCash,
          variance,
          ...totals,
          notes: String(body?.notes ?? "").trim() || openShift.notes,
        },
      });
      return NextResponse.json({ shift: serializeShiftRegister(closed) });
    }

    // OPEN new shift
    const existingOpen = await prisma.shiftRegister.findFirst({
      where: { storeId, status: "OPEN" },
    });
    if (existingOpen) {
      return NextResponse.json(
        { error: "A shift register is already open. Close it before opening a new one." },
        { status: 409 }
      );
    }
    const openingCash = Math.max(0, Number(body?.openingCash ?? 0) || 0);
    const opened = await prisma.shiftRegister.create({
      data: {
        storeId,
        openedBy: session.name,
        openingCash,
        expectedCash: openingCash,
        notes: String(body?.notes ?? "").trim() || null,
      },
    });
    return NextResponse.json({ shift: serializeShiftRegister(opened) }, { status: 201 });
  } catch (err) {
    console.error("Shift register error:", err);
    return NextResponse.json({ error: "Failed to update shift register." }, { status: 500 });
  }
}
