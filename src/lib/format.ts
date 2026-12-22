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
