import { ModuleDisabledCard } from "@/components/ModuleDisabledCard";
import { ShiftRegisterClient } from "@/components/ShiftRegisterClient";
import { resolveStoreCategoryMeta } from "@/lib/categories";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { serializeShiftRegister } from "@/lib/serializers";

export default async function PosShiftPage() {
  const { store, businessCategories } = await requirePosContext();
  const catMeta = resolveStoreCategoryMeta(store, businessCategories);
  if (!catMeta.features.enableShiftClose) {
    return (
      <ModuleDisabledCard
        moduleName="Day-End Shift Register (Z-Report)"
        categoryName={catMeta.label}
      />
    );
  }
  await ensureOfflineSyncTable();

  const [openShift, recentShifts] = await Promise.all([
    prisma.shiftRegister.findFirst({
      where: { storeId: store.id, status: "OPEN" },
      orderBy: { openedAt: "desc" },
    }),
    prisma.shiftRegister.findMany({
      where: { storeId: store.id },
      orderBy: { openedAt: "desc" },
      take: 20,
    }),
  ]);

  let liveStats = null;
  if (openShift) {
    const [invoices, expenses] = await Promise.all([
      prisma.invoice.findMany({
        where: {
          storeId: store.id,
          status: { not: "CANCELLED" },
          docType: "TAX_INVOICE",
          createdAt: { gte: openShift.openedAt },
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
        where: {
          storeId: store.id,
          paymentMode: "CASH",
          spentAt: { gte: openShift.openedAt },
        },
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

    liveStats = {
      invoiceCount: invoices.length,
      totalSales: Number(totalSales.toFixed(2)),
      totalCash: Number(totalCash.toFixed(2)),
      totalUpi: Number(totalUpi.toFixed(2)),
      totalCard: Number(totalCard.toFixed(2)),
      totalCredit: Number(totalCredit.toFixed(2)),
      totalExpenses: Number(totalExpenses.toFixed(2)),
      expectedCash: Number(
        (Number(openShift.openingCash) + totalCash - totalExpenses).toFixed(2)
      ),
    };
  }

  return (
    <ShiftRegisterClient
      initialOpenShift={openShift ? serializeShiftRegister(openShift) : null}
      initialLiveStats={liveStats}
      initialHistory={recentShifts.map(serializeShiftRegister)}
    />
  );
}
