import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(value: number | string): string {
  const num = typeof value === "string" ? parseFloat(value) : value;
  const safe = Number.isFinite(num) ? num : 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatDateTime(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

export function formatDate(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function currentEpochMs(): number {
  return Date.now();
}

export function computeDaysRemaining(
  expiresAt?: Date | string | null
): number | null {
  if (!expiresAt) return null;
  return Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86400000);
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function generateBarcodeValue(prefix = "890"): string {
  const cleanPrefix = prefix.replace(/\D/g, "").slice(0, 3).padEnd(3, "8");
  const bodyLen = 12 - cleanPrefix.length;
  let body = cleanPrefix;
  for (let i = 0; i < bodyLen; i++) {
    body += Math.floor(Math.random() * 10).toString();
  }
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(body[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return `${body}${checkDigit}`;
}

export function buildUpiLink(params: {
  upiId: string;
  upiName: string;
  amount: number;
  invoiceNo: string;
}): string {
  const { upiId, upiName, amount, invoiceNo } = params;
  const query = new URLSearchParams({
    pa: upiId,
    pn: upiName || "Store Payment",
    am: amount.toFixed(2),
    cu: "INR",
    tn: `Bill ${invoiceNo}`,
  });
  return `upi://pay?${query.toString()}`;
}

export interface InvoiceSavingsBreakdown {
  mrpTotal: number;
  mrpSavings: number;
  itemDiscountSavings: number;
  billDiscountSavings: number;
  totalDiscountSavings: number;
  totalSaved: number;
}

export function computeInvoiceSavings(invoice: {
  discountAmount?: number | null;
  items: Array<{
    qty: number;
    mrp?: number | null;
    unitPrice: number;
    discountPct?: number | null;
  }>;
}): InvoiceSavingsBreakdown {
  let mrpTotal = 0;
  let mrpSavings = 0;
  let itemDiscountSavings = 0;

  for (const item of invoice.items) {
    const qty = Number(item.qty) || 0;
    const rate = Number(item.unitPrice) || 0;
    const mrp = Math.max(Number(item.mrp) || 0, rate);
    const discPct = Math.min(100, Math.max(0, Number(item.discountPct) || 0));

    mrpTotal += mrp * qty;
    mrpSavings += Math.max(0, mrp - rate) * qty;
    itemDiscountSavings += rate * qty * (discPct / 100);
  }

  const billDiscountSavings = Math.max(0, Number(invoice.discountAmount) || 0);
  const totalDiscountSavings = Number(
    (itemDiscountSavings + billDiscountSavings).toFixed(2)
  );
  const totalSaved = Number((mrpSavings + totalDiscountSavings).toFixed(2));

  return {
    mrpTotal: Number(mrpTotal.toFixed(2)),
    mrpSavings: Number(mrpSavings.toFixed(2)),
    itemDiscountSavings: Number(itemDiscountSavings.toFixed(2)),
    billDiscountSavings: Number(billDiscountSavings.toFixed(2)),
    totalDiscountSavings,
    totalSaved,
  };
}

export function isGroceryStoreCategory(store?: {
  businessCategoryCode?: string | null;
  category?: string | null;
} | null): boolean {
  const code = (store?.businessCategoryCode || store?.category || "")
    .trim()
    .toUpperCase();
  return code === "GROCERY" || code === "GROCERY_KIRANA";
}

export function computeItemCustomerSaving(
  item: {
    qty: number;
    mrp?: number | null;
    unitPrice: number;
    discountPct?: number | null;
  },
  invoiceSubtotal = 0,
  invoiceDiscountAmount = 0
): { mrpOff: number; discountOff: number; totalSaved: number; effectiveMrp: number } {
  const qty = Number(item.qty) || 0;
  const rate = Number(item.unitPrice) || 0;
  const effectiveMrp = Math.max(Number(item.mrp) || 0, rate);
  const discPct = Math.min(100, Math.max(0, Number(item.discountPct) || 0));
  const mrpOff = Math.max(0, effectiveMrp - rate) * qty;
  const gross = rate * qty;
  const itemDiscOff = gross * (discPct / 100);
  const netBeforeBillDisc = Math.max(0, gross - itemDiscOff);
  const billShare =
    invoiceSubtotal > 0 && invoiceDiscountAmount > 0
      ? invoiceDiscountAmount * (netBeforeBillDisc / invoiceSubtotal)
      : 0;
  const discountOff = Number((itemDiscOff + billShare).toFixed(2));
  const totalSaved = Number((mrpOff + discountOff).toFixed(2));
  return {
    mrpOff: Number(mrpOff.toFixed(2)),
    discountOff,
    totalSaved,
    effectiveMrp,
  };
}

export interface GstBreakupRow {
  gstRate: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  netAmount: number;
}

export function computeGroceryGstBreakup(invoice: {
  taxAmount?: number | null;
  grandTotal: number;
  roundOff?: number | null;
  items: Array<{
    gstRate?: number | null;
    taxAmount?: number | null;
    lineTotal: number;
  }>;
}): { rows: GstBreakupRow[]; totals: GstBreakupRow } {
  const buckets = new Map<number, { tax: number; net: number }>();
  let rawTaxSum = 0;
  let rawNetSum = 0;

  for (const item of invoice.items) {
    const rate = Math.max(0, Number(item.gstRate) || 0);
    const tax = Math.max(0, Number(item.taxAmount) || 0);
    const net = Math.max(0, Number(item.lineTotal) || 0);
    const prev = buckets.get(rate) ?? { tax: 0, net: 0 };
    buckets.set(rate, { tax: prev.tax + tax, net: prev.net + net });
    rawTaxSum += tax;
    rawNetSum += net;
  }

  const targetTax = Math.max(0, Number(invoice.taxAmount) || 0);
  const targetNet = Math.max(0, Number(invoice.grandTotal) - (Number(invoice.roundOff) || 0));
  const taxScale = rawTaxSum > 0.001 && targetTax > 0 ? targetTax / rawTaxSum : 1;
  const netScale = rawNetSum > 0.001 ? targetNet / rawNetSum : 1;

  const rows: GstBreakupRow[] = Array.from(buckets.entries())
    .sort((a, b) => a[0] - b[0])
    .filter(([rate, val]) => rate > 0 || val.net > 0)
    .map(([rate, val]) => {
      const scaledNet = Number((val.net * netScale).toFixed(2));
      const scaledTax = Number((val.tax * taxScale).toFixed(2));
      const cgst = Number((scaledTax / 2).toFixed(2));
      const sgst = Number((scaledTax - cgst).toFixed(2));
      const taxableValue = Number(Math.max(0, scaledNet - scaledTax).toFixed(2));
      return {
        gstRate: rate,
        taxableValue,
        cgst,
        sgst,
        netAmount: scaledNet,
      };
    });

  const totals = rows.reduce<GstBreakupRow>(
    (acc, r) => ({
      gstRate: 0,
      taxableValue: Number((acc.taxableValue + r.taxableValue).toFixed(2)),
      cgst: Number((acc.cgst + r.cgst).toFixed(2)),
      sgst: Number((acc.sgst + r.sgst).toFixed(2)),
      netAmount: Number((acc.netAmount + r.netAmount).toFixed(2)),
    }),
    { gstRate: 0, taxableValue: 0, cgst: 0, sgst: 0, netAmount: 0 }
  );

  return { rows, totals };
}
