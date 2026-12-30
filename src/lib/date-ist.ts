const IST_OFFSET_MS = 330 * 60 * 1000;

/**
 * Returns exact IST (Asia/Kolkata, +05:30) day start and next-day start as UTC Date objects,
 * regardless of the host server's OS timezone.
 */
export function getIstDayBounds(referenceDate = new Date()): {
  startOfDay: Date;
  nextDayStart: Date;
} {
  const istShifted = new Date(referenceDate.getTime() + IST_OFFSET_MS);
  const istMidnightUtcMs = Date.UTC(
    istShifted.getUTCFullYear(),
    istShifted.getUTCMonth(),
    istShifted.getUTCDate(),
    0,
    0,
    0,
    0
  );
  const startOfDay = new Date(istMidnightUtcMs - IST_OFFSET_MS);
  const nextDayStart = new Date(startOfDay.getTime() + 86400000);
  return { startOfDay, nextDayStart };
}

export function extractInvoicePaidAmounts(inv: {
  paymentMode: string;
  grandTotal: unknown;
  paidAmount: unknown;
  cashPaid: unknown;
  upiPaid: unknown;
  cardPaid: unknown;
}): { cash: number; upi: number; card: number } {
  const cash = Number(inv.cashPaid ?? 0) || 0;
  const upi = Number(inv.upiPaid ?? 0) || 0;
  const card = Number(inv.cardPaid ?? 0) || 0;
  if (cash + upi + card > 0) {
    return { cash, upi, card };
  }
  const settled = Number(inv.paidAmount ?? 0) || Number(inv.grandTotal ?? 0) || 0;
  if (inv.paymentMode === "CASH") return { cash: settled, upi: 0, card: 0 };
  if (inv.paymentMode === "UPI") return { cash: 0, upi: settled, card: 0 };
  if (inv.paymentMode === "CARD") return { cash: 0, upi: 0, card: settled };
  return { cash: 0, upi: 0, card: 0 };
}
