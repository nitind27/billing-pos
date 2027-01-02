import type {
  DiscountType,
  PaymentMode,
  PaymentStatus,
} from "@prisma/client";
import type {
  CustomerLedgerSummaryDTO,
  InvoiceDTO,
  ProductDTO,
  ReturnExchangeDTO,
  StoreDTO,
} from "@/types/pos";

export type OfflineOpType =
  | "INVOICE_CREATE"
  | "PRODUCT_CREATE"
  | "STOCK_ADJUST"
  | "CUSTOMER_CREATE"
  | "LEDGER_PAYMENT"
  | "RETURN_EXCHANGE";

export interface QueuedOfflineOp {
  clientOpId: string;
  type: OfflineOpType;
  label: string;
  createdAt: string;
  payload: Record<string, unknown>;
}

export interface OfflineSnapshot {
  store: StoreDTO;
  products: ProductDTO[];
  customers: CustomerLedgerSummaryDTO[];
  invoices: InvoiceDTO[];
  returns?: ReturnExchangeDTO[];
  cachedAt: string;
}

export type SyncScheduleMode = "INTERVAL" | "DAILY_TIME" | "MANUAL";

export interface SyncScheduleConfig {
  mode: SyncScheduleMode;
  intervalMinutes: number;
  dailyTime: string; // HH:mm 24h
  syncOnReconnect: boolean;
  lastSyncedAt: string | null;
  lastAutoRunDate: string | null; // YYYY-MM-DD
  lastError: string | null;
}

const DEFAULT_SCHEDULE: SyncScheduleConfig = {
  mode: "INTERVAL",
  intervalMinutes: 15,
  dailyTime: "22:00",
  syncOnReconnect: true,
  lastSyncedAt: null,
  lastAutoRunDate: null,
  lastError: null,
};

function snapKey(storeId: string) {
  return `vb_offline_snapshot_${storeId}`;
}

function queueKey(storeId: string) {
  return `vb_offline_queue_${storeId}`;
}

function scheduleKey(storeId: string) {
  return `vb_offline_schedule_${storeId}`;
}

export function generateClientOpId(prefix = "op"): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function loadOfflineSnapshot(storeId: string): OfflineSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(snapKey(storeId));
    if (!raw) return null;
    return JSON.parse(raw) as OfflineSnapshot;
  } catch {
    return null;
  }
}

export function saveOfflineSnapshot(
  storeId: string,
  snapshot: OfflineSnapshot
): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(snapKey(storeId), JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota warnings
  }
}

export function loadOfflineQueue(storeId: string): QueuedOfflineOp[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(queueKey(storeId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedOfflineOp[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(
  storeId: string,
  queue: QueuedOfflineOp[]
): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(queueKey(storeId), JSON.stringify(queue));
  } catch {
    // Ignore storage quota warnings
  }
}

export function loadSyncSchedule(storeId: string): SyncScheduleConfig {
  if (typeof window === "undefined") return DEFAULT_SCHEDULE;
  try {
    const raw = localStorage.getItem(scheduleKey(storeId));
    if (!raw) return DEFAULT_SCHEDULE;
    const parsed = JSON.parse(raw) as Partial<SyncScheduleConfig>;
    return {
      ...DEFAULT_SCHEDULE,
      ...parsed,
    };
  } catch {
    return DEFAULT_SCHEDULE;
  }
}

export function saveSyncSchedule(
  storeId: string,
  cfg: SyncScheduleConfig
): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(scheduleKey(storeId), JSON.stringify(cfg));
  } catch {
    // Ignore
  }
}

export function buildLocalOfflineInvoice(params: {
  store: StoreDTO;
  cashierName: string;
  customerName: string;
  customerPhone: string | null;
  notes: string | null;
  discountType: DiscountType;
  discountValue: number;
  paymentMode: PaymentMode;
  paidAmount?: number;
  upfrontMethod?: "CASH" | "UPI" | "CARD";
  cashPaid?: number;
  upiPaid?: number;
  cardPaid?: number;
  items: Array<{
    product: ProductDTO;
    qty: number;
    discountPct: number;
    unit?: string;
    unitPrice?: number;
    gstRate?: number;
    stockQtyDeduction?: number;
  }>;
}): { invoice: InvoiceDTO; updatedProducts: ProductDTO[] } {
  const {
    store,
    cashierName,
    customerName,
    customerPhone,
    notes,
    discountType,
    discountValue,
    paymentMode,
    paidAmount: reqPaid,
    upfrontMethod = "CASH",
    cashPaid: reqCash = 0,
    upiPaid: reqUpi = 0,
    cardPaid: reqCard = 0,
    items,
  } = params;

  let rawSubtotal = 0;
  let totalLineTax = 0;

  const computedItems = items.map((line, idx) => {
    const { product, qty } = line;
    const discountPct = Math.min(100, Math.max(0, line.discountPct || 0));
    const unitPrice =
      typeof line.unitPrice === "number" && line.unitPrice >= 0
        ? Number(line.unitPrice)
        : Number(product.sellingPrice);
    const gstType = product.gstType ?? (store.taxInclusive ? "INCLUSIVE" : "EXCLUSIVE");
    const gstRate =
      gstType === "EXEMPT"
        ? 0
        : typeof line.gstRate === "number"
        ? line.gstRate
        : store.gstEnabled
        ? Number(product.gstRate)
        : 0;
    const gross = unitPrice * qty;
    const discounted = gross * (1 - discountPct / 100);

    let lineTax = 0;
    let lineTotal = discounted;
    if (gstRate > 0) {
      const useInclusive = gstType === "INCLUSIVE" || (gstType !== "EXCLUSIVE" && store.taxInclusive);
      if (useInclusive) {
        lineTax = discounted - discounted / (1 + gstRate / 100);
        lineTotal = discounted;
      } else {
        lineTax = discounted * (gstRate / 100);
        lineTotal = discounted + lineTax;
      }
    }

    rawSubtotal += discounted;
    totalLineTax += lineTax;

    const piecesPerPack = product.piecesPerPack && product.piecesPerPack > 1 ? product.piecesPerPack : 0;
    const isLooseFraction =
      typeof line.stockQtyDeduction === "number" &&
      line.stockQtyDeduction > 0 &&
      piecesPerPack > 0 &&
      Math.abs(line.stockQtyDeduction - qty) > 0.0001;
    const unitCost = isLooseFraction
      ? Number((Number(product.costPrice || 0) / piecesPerPack).toFixed(2))
      : Number(product.costPrice || 0);
    const lineMrp = isLooseFraction
      ? Number((Number(product.mrp) / piecesPerPack).toFixed(2))
      : Number(product.mrp);

    return {
      id: `off_item_${Date.now()}_${idx}`,
      productId: product.id,
      productName: product.name,
      barcode: product.barcode,
      size: product.size,
      color: product.color,
      unit: line.unit?.trim() || product.unit,
      packSize: product.packSize,
      hsnCode: product.hsnCode ?? store.defaultHsn ?? null,
      qty,
      mrp: Math.max(unitPrice, lineMrp),
      unitPrice,
      costPrice: unitCost,
      discountPct,
      gstRate,
      taxAmount: Number(lineTax.toFixed(2)),
      lineTotal: Number(lineTotal.toFixed(2)),
    };
  });

  const billDiscountAmount =
    discountType === "PERCENT"
      ? Math.min(rawSubtotal, (rawSubtotal * Math.min(100, discountValue)) / 100)
      : Math.min(rawSubtotal, discountValue);

  const discountRatio =
    rawSubtotal > 0 ? (rawSubtotal - billDiscountAmount) / rawSubtotal : 1;
  const adjustedTax = Number((totalLineTax * discountRatio).toFixed(2));
  const preRoundTotal =
    computedItems.reduce((sum, i) => sum + i.lineTotal, 0) - billDiscountAmount;
  const grandTotal = Math.max(0, Math.round(preRoundTotal));
  const roundOff = Number((grandTotal - preRoundTotal).toFixed(2));

  let cashPaid = 0;
  let upiPaid = 0;
  let cardPaid = 0;
  let paidAmount = grandTotal;
  let dueAmount = 0;
  let paymentStatus: PaymentStatus = "PAID";

  if (paymentMode === "CASH") {
    cashPaid = grandTotal;
  } else if (paymentMode === "UPI") {
    upiPaid = grandTotal;
  } else if (paymentMode === "CARD") {
    cardPaid = grandTotal;
  } else if (paymentMode === "SPLIT") {
    cashPaid = Math.max(0, reqCash);
    upiPaid = Math.max(0, reqUpi);
    cardPaid = Math.max(0, reqCard);
    paidAmount = Math.min(grandTotal, Number((cashPaid + upiPaid + cardPaid).toFixed(2)));
    dueAmount = Number(Math.max(0, grandTotal - paidAmount).toFixed(2));
    paymentStatus =
      dueAmount <= 0 ? "PAID" : paidAmount > 0 ? "PARTIAL" : "DUE";
  } else if (paymentMode === "CREDIT") {
    paidAmount = Math.min(grandTotal, Math.max(0, reqPaid ?? 0));
    dueAmount = Number(Math.max(0, grandTotal - paidAmount).toFixed(2));
    if (upfrontMethod === "CASH") cashPaid = paidAmount;
    else if (upfrontMethod === "UPI") upiPaid = paidAmount;
    else cardPaid = paidAmount;
    paymentStatus =
      dueAmount <= 0 ? "PAID" : paidAmount > 0 ? "PARTIAL" : "DUE";
  }

  const shortSeq = String(Date.now()).slice(-5);
  const invoiceNo = `OFF-${shortSeq}`;
  const updatedProducts = items.map((l) => {
    const deduct =
      typeof l.stockQtyDeduction === "number" && l.stockQtyDeduction > 0
        ? l.stockQtyDeduction
        : l.qty;
    return {
      ...l.product,
      stockQty: Math.max(0, Number((l.product.stockQty - deduct).toFixed(3))),
    };
  });

  const invoice: InvoiceDTO = {
    id: `offline_inv_${Date.now()}`,
    storeId: store.id,
    invoiceNo,
    docType: "TAX_INVOICE",
    orderType: "COUNTER",
    customerName: customerName.trim() || "Walk-in Customer",
    customerPhone: customerPhone?.trim() || null,
    customerGstin: null,
    subtotal: Number(rawSubtotal.toFixed(2)),
    discountType,
    discountValue,
    discountAmount: Number(billDiscountAmount.toFixed(2)),
    taxAmount: adjustedTax,
    roundOff,
    grandTotal,
    paymentMode,
    paymentStatus,
    paidAmount,
    dueAmount,
    cashPaid,
    upiPaid,
    cardPaid,
    status: "PAID",
    notes: notes ? `[Offline] ${notes}` : "[Offline - Pending Sync]",
    createdAt: new Date().toISOString(),
    items: computedItems,
    cashier: { name: cashierName },
    store,
  };

  return { invoice, updatedProducts };
}
