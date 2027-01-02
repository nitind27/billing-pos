import QRCode from "qrcode";
import type { InvoiceDTO, StoreDTO } from "@/types/pos";
import {
  buildUpiLink,
  computeGroceryGstBreakup,
  computeInvoiceSavings,
  computeItemCustomerSaving,
  formatDateTime,
  isGroceryStoreCategory,
} from "@/lib/format";
import {
  matchPrinterCatalog,
  type PrinterModelProfile,
} from "@/lib/printer-catalog";

export type ThermalWidthMode = "THERMAL_58" | "THERMAL_80";

interface SerialPortLike {
  open: (opts: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  writable?: WritableStream<Uint8Array> | null;
  readable?: ReadableStream<Uint8Array> | null;
  getInfo?: () => { usbVendorId?: number; usbProductId?: number };
}

interface SerialNavigatorLike {
  serial?: {
    getPorts: () => Promise<SerialPortLike[]>;
    requestPort: () => Promise<SerialPortLike>;
  };
}

interface BleCharacteristicLike {
  properties?: {
    write?: boolean;
    writeWithoutResponse?: boolean;
  };
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValue?: (value: BufferSource) => Promise<void>;
}

interface BleServiceLike {
  getCharacteristics: () => Promise<BleCharacteristicLike[]>;
}

interface BleGattServerLike {
  connected: boolean;
  connect: () => Promise<BleGattServerLike>;
  getPrimaryServices?: () => Promise<BleServiceLike[]>;
  getPrimaryService?: (uuid: string) => Promise<BleServiceLike>;
}

interface BleDeviceLike {
  id: string;
  name?: string;
  gatt?: BleGattServerLike;
}

interface BleNavigatorLike {
  bluetooth?: {
    requestDevice: (opts: {
      acceptAllDevices?: boolean;
      filters?: Array<{ namePrefix?: string; services?: string[] }>;
      optionalServices?: string[];
    }) => Promise<BleDeviceLike>;
    getDevices?: () => Promise<BleDeviceLike[]>;
  };
}

interface UsbEndpointLike {
  direction: "in" | "out";
  type: "bulk" | "interrupt" | "isochronous";
  endpointNumber: number;
}

interface UsbAlternateLike {
  interfaceClass: number;
  endpoints: UsbEndpointLike[];
}

interface UsbInterfaceLike {
  interfaceNumber: number;
  alternate?: UsbAlternateLike;
  alternates?: UsbAlternateLike[];
}

interface UsbDeviceLike {
  productName?: string;
  manufacturerName?: string;
  vendorId: number;
  productId: number;
  configuration?: { interfaces: UsbInterfaceLike[] } | null;
  open: () => Promise<void>;
  close: () => Promise<void>;
  selectConfiguration: (cfg: number) => Promise<void>;
  claimInterface: (iface: number) => Promise<void>;
  releaseInterface: (iface: number) => Promise<void>;
  transferOut: (endpoint: number, data: BufferSource) => Promise<unknown>;
}

interface UsbNavigatorLike {
  usb?: {
    getDevices: () => Promise<UsbDeviceLike[]>;
    requestDevice: (opts: {
      filters: Array<{ classCode?: number }>;
    }) => Promise<UsbDeviceLike>;
  };
}

const STORAGE_AUTO_CONNECT = "vb_thermal_autoconnect";
const STORAGE_BAUD = "vb_thermal_baud";
const STORAGE_PRINTER_LABEL = "vb_thermal_label";
const STORAGE_WIN_PRINTER_NAME = "vb_win_printer_name";
const STORAGE_WIN_PRINTER_MODE = "vb_win_printer_mode";
const STORAGE_PRINTER_FORMAT = "vb_printer_format";
const STORAGE_PAPER_WIDTH_MM = "vb_paper_width_mm";
export const PAPER_WIDTH_MIN_MM = 40;
/** 3 inch / 80mm heads print at most 576 dots = 72mm. */
export const PAPER_WIDTH_MAX_MM = 72;
export const PAPER_WIDTH_PRESETS = [
  { widthMm: 72, label: "3 inch roll", hint: "72 x 300mm" },
  { widthMm: 56, label: "2 inch roll", hint: "56 x 300mm" },
] as const;
export const PAPER_WIDTH_CHANGE_EVENT = "vb-paper-width-change";
export const LOCAL_PRINT_BRIDGE_URL = "http://127.0.0.1:9123";
export const USB_BRIDGE_DOWNLOAD_URL = "/downloads/BillBadshah-USB-Bridge.bat";

export interface WindowsPrinterEntry {
  Name: string;
  DriverName: string;
  PortName: string;
  Default?: boolean;
  PrinterStatus?: string;
}

export interface UsbPnPDeviceEntry {
  friendlyName: string;
  pnpClass?: string;
  instanceId?: string;
  vid?: string | null;
  pid?: string | null;
  portName?: string | null;
  hasDriver?: boolean;
  present?: boolean;
  status?: string;
}

export type LoopbackPermissionState = PermissionState | "unsupported";

type LoopbackRequestInit = RequestInit & {
  timeoutMs?: number;
  targetAddressSpace?: "loopback" | "local";
};

const VIRTUAL_PRINTER_RE =
  /onenote|print to pdf|microsoft xps|fax|adobe pdf|cutepdf|foxit|pdf24|onenote/i;
const THERMAL_PRINTER_RE =
  /4barcode|periperi|peri[\s-]?peri|peripage|pos[\s-]?58|pos[\s-]?80|thermal|xprinter|xp[\s-]?\d+|tvs|rp[\s-]?3|lp[\s-]?4|epson|tm[\s-]?t|everycom|ec[\s-]?\d+|rongta|gprinter|rugtek|hoin|retsol|shreyans|goojprt|posiflex|sunmi|tsc|te244|ttp[\s-]?244|barcode|receipt|esc\/?pos|gobbler|blackcopper|kpc[\s-]?58|generic \/ text/i;
const OFFICE_PRINTER_RE =
  /canon|brother|hp[\s-]|hewlett|samsung|ricoh|kyocera|xerox|pantum|deskjet|laserjet/i;

const THERMAL_BLE_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb", // Common 58/80mm POS BLE
  "0000ff00-0000-1000-8000-00805f9b34fb", // PeriPage / Cat / Mini thermal
  "0000ae30-0000-1000-8000-00805f9b34fb", // MPT / GOOJPRT / ZJ BLE
  "49535343-fe7d-4ae5-8fa9-9fafd205e455", // ISSC transparent UART
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2", // Star / Generic POS BLE
  "0000ffe0-0000-1000-8000-00805f9b34fb", // HM-10 / JDY serial BLE
];

let activeBleDevice: BleDeviceLike | null = null;
let activeBleChar: BleCharacteristicLike | null = null;

function cleanAscii(text: string): string {
  return text
    .replace(/₹/g, "Rs.")
    .replace(/[•·]/g, "-")
    .replace(/[—–]/g, "-")
    .replace(/[^\x20-\x7E\n]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wrapReceiptWords(text: string, maxCols: number): string[] {
  const clean = cleanAscii(text);
  if (!clean) return [];
  const limit = Math.max(10, maxCols);
  const words = clean.split(" ");
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!w) continue;
    if (w.length > limit) {
      if (cur) {
        out.push(cur);
        cur = "";
      }
      for (let i = 0; i < w.length; i += limit) {
        out.push(w.slice(i, i + limit));
      }
      continue;
    }
    const trial = cur ? `${cur} ${w}` : w;
    if (trial.length <= limit) {
      cur = trial;
    } else {
      if (cur) out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  return out;
}

function formatReceiptQty(qty: number): string {
  if (!Number.isFinite(qty)) return "0";
  const rounded = Math.round(qty * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function groceryColumnWidths(cols: number) {
  const qtyW = 4;
  const mrpW = cols >= 40 ? 6 : 5;
  let rateW = cols >= 40 ? 6 : 6;
  let amtW = cols >= 36 ? 7 : 7;
  let nameW = cols - qtyW - mrpW - rateW - amtW - 4;
  while (nameW < 11 && amtW > 6) {
    amtW -= 1;
    nameW += 1;
  }
  while (nameW < 11 && rateW > 5) {
    rateW -= 1;
    nameW += 1;
  }
  return { nameW: Math.max(4, nameW), qtyW, mrpW, rateW, amtW };
}

function padCell(text: string, width: number, align: "left" | "right"): string {
  const value = cleanAscii(text).slice(0, width);
  return align === "right" ? value.padStart(width) : value.padEnd(width);
}

/** Grocery bills: item name, qty, MRP, rate and amount stay on one line. */
export interface ReceiptReadableLine {
  text: string;
  bold?: boolean;
  center?: boolean;
  large?: boolean;
  small?: boolean;
  qr?: boolean;
  cells?: string[];
  colWidthsPct?: number[];
  alignments?: Array<"left" | "center" | "right">;
}

export function resolveReceiptQrPayload(
  invoice: InvoiceDTO,
  store: StoreDTO | null
): { payload: string; label: string; isUpi: boolean; upiId?: string } {
  const activeSt = invoice.store ?? store;
  const storeName = activeSt?.name || "BillBadshah Store";
  const upiId = (activeSt?.upiId || "").trim();
  if (upiId) {
    return {
      payload: buildUpiLink({
        upiId,
        upiName: activeSt?.upiName || storeName,
        amount: invoice.grandTotal,
        invoiceNo: invoice.invoiceNo,
      }),
      label: "Scan & Pay via UPI",
      isUpi: true,
      upiId,
    };
  }
  return {
    payload: JSON.stringify({
      inv: invoice.invoiceNo,
      store: storeName,
      total: invoice.grandTotal,
      date: invoice.createdAt,
    }),
    label: "Digital Bill Verification QR",
    isUpi: false,
  };
}

export function buildQrModules(payload: string): string[] {
  if (!payload) return [];
  try {
    const qr = QRCode.create(payload, { errorCorrectionLevel: "M" });
    const size = qr.modules.size;
    const rows: string[] = [];
    for (let r = 0; r < size; r++) {
      let row = "";
      for (let c = 0; c < size; c++) row += qr.modules.get(r, c) ? "1" : "0";
      rows.push(row);
    }
    return rows;
  } catch {
    return [];
  }
}

function buildQrEscPosRasterBytes(
  payload: string,
  widthMode: ThermalWidthMode
): Uint8Array {
  const rows = buildQrModules(payload);
  if (rows.length === 0) return new Uint8Array(0);
  const modCount = rows.length;
  const maxDots = widthMode === "THERMAL_58" ? 320 : 420;
  const quiet = 2;
  const scale = Math.max(
    3,
    Math.min(
      widthMode === "THERMAL_58" ? 5 : 6,
      Math.floor(maxDots / (modCount + quiet * 2))
    )
  );
  const totalPx = (modCount + quiet * 2) * scale;
  const widthBytes = Math.ceil(totalPx / 8);
  const raster = new Uint8Array(widthBytes * totalPx);

  for (let mr = 0; mr < modCount; mr++) {
    const row = rows[mr];
    const pyStart = (mr + quiet) * scale;
    for (let mc = 0; mc < row.length; mc++) {
      if (row[mc] !== "1") continue;
      const pxStart = (mc + quiet) * scale;
      for (let dy = 0; dy < scale; dy++) {
        const yOff = (pyStart + dy) * widthBytes;
        for (let dx = 0; dx < scale; dx++) {
          const x = pxStart + dx;
          raster[yOff + (x >> 3)] |= 1 << (7 - (x & 7));
        }
      }
    }
  }

  const chunks: Uint8Array[] = [new Uint8Array([0x1b, 0x61, 0x01])]; // Center
  const bandRows = 32;
  for (let y = 0; y < totalPx; y += bandRows) {
    const band = Math.min(bandRows, totalPx - y);
    chunks.push(
      new Uint8Array([
        0x1d,
        0x76,
        0x30,
        0x00,
        widthBytes & 0xff,
        (widthBytes >> 8) & 0xff,
        band & 0xff,
        (band >> 8) & 0xff,
      ])
    );
    chunks.push(raster.subarray(y * widthBytes, (y + band) * widthBytes));
  }
  chunks.push(new Uint8Array([0x1b, 0x4a, 0x10])); // 16 dots feed below QR

  const totalLen = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

export function formatGroceryReceiptRows(
  name: string,
  qty: string,
  mrp: string,
  rate: string,
  amount: string,
  cols: number
): string[] {
  const { nameW, qtyW, mrpW, rateW, amtW } = groceryColumnWidths(cols);
  const cleanName = cleanAscii(name) || "Item";
  const splitAt = cleanName.length > nameW ? cleanName.lastIndexOf(" ", nameW) : -1;
  const first = splitAt >= 4 ? cleanName.slice(0, splitAt) : cleanName.slice(0, nameW);
  const row = [
    padCell(first, nameW, "left"),
    padCell(qty, qtyW, "right"),
    padCell(mrp, mrpW, "right"),
    padCell(rate, rateW, "right"),
    padCell(amount, amtW, "right"),
  ].join(" ").slice(0, cols);
  const lines = [row];
  const rest = (splitAt >= 4 ? cleanName.slice(splitAt + 1) : cleanName.slice(nameW)).trim();
  for (const extra of wrapReceiptWords(rest, cols)) {
    lines.push(extra);
  }
  return lines;
}

export function formatGroceryReceiptHeader(cols: number): string {
  const { nameW } = groceryColumnWidths(cols);
  return formatGroceryReceiptRows(
    nameW >= 11 ? "Particulars" : "Item",
    "Qty",
    "MRP",
    "Rate",
    cols >= 36 ? "Amount" : "Amt",
    cols
  )[0];
}

function formatPlainReceiptRows(
  name: string,
  qty: string,
  rate: string,
  amount: string,
  cols: number
): string[] {
  const qtyW = 5;
  const rateW = cols >= 40 ? 8 : 7;
  const amtW = cols >= 40 ? 9 : 8;
  const nameW = Math.max(6, cols - qtyW - rateW - amtW - 3);
  const cleanName = cleanAscii(name) || "Item";
  const splitAt = cleanName.length > nameW ? cleanName.lastIndexOf(" ", nameW) : -1;
  const first = splitAt >= 4 ? cleanName.slice(0, splitAt) : cleanName.slice(0, nameW);
  const lines = [
    [
      padCell(first, nameW, "left"),
      padCell(qty, qtyW, "right"),
      padCell(rate, rateW, "right"),
      padCell(amount, amtW, "right"),
    ].join(" "),
  ];
  const rest = (splitAt >= 4 ? cleanName.slice(splitAt + 1) : cleanName.slice(nameW)).trim();
  for (const extra of wrapReceiptWords(rest, cols)) {
    lines.push(extra);
  }
  return lines;
}

function formatPlainReceiptHeader(cols: number): string {
  return formatPlainReceiptRows("Item", "Qty", "Rate", "Amt", cols)[0];
}

function padTwoCol(left: string, right: string, width: number): string {
  const l = cleanAscii(left);
  const r = cleanAscii(right);
  if (l.length + r.length + 1 <= width) {
    return `${l}${" ".repeat(width - l.length - r.length)}${r}`;
  }
  const maxLeft = Math.max(8, width - r.length - 1);
  return `${l.slice(0, maxLeft)} ${r}`;
}

export function isTsplLabelWindowsPrinter(
  name: string,
  driverName?: string
): boolean {
  return /4barcode|4b-\d{4}|tspl|\btsc\b|te244|ttp-244|xp-365b|xp-420b|lp-46|gp-1324|gp-1924|label printer/i.test(
    `${name} ${driverName || ""}`
  );
}

export function buildEscPosReceiptBytes(
  invoice: InvoiceDTO,
  store: StoreDTO | null,
  widthMode: ThermalWidthMode = "THERMAL_58"
): Uint8Array {
  const cols = widthMode === "THERMAL_58" ? 32 : 48;
  const sep = "-".repeat(cols);
  const activeSt = invoice.store ?? store;
  const storeName = cleanAscii(activeSt?.name || "BillBadshah Store").toUpperCase();

  const out: string[] = [
    "\x1B\x40", // ESC @ Init
    "\x1B\x4D\x00", // Font A: standard receipt sans
    "\x1B\x32", // Default line spacing so rows stay on one baseline
    "\x1B\x61\x01", // Center
    "\x1D\x21\x01", // Double height for readable store title
    "\x1B\x45\x01", // Bold ON
  ];
  for (const titleLine of wrapReceiptWords(storeName, cols)) {
    out.push(`${titleLine}\n`);
  }
  out.push("\x1B\x45\x00"); // Bold OFF
  out.push("\x1D\x21\x00"); // Reset normal size

  if (invoice.docType === "ESTIMATE") {
    out.push("** ESTIMATE / QUOTATION **\n");
  }
  if (activeSt?.tagline) {
    for (const ln of wrapReceiptWords(activeSt.tagline, cols)) {
      out.push(`${ln}\n`);
    }
  }
  if (activeSt?.address) {
    const city = activeSt.city ? `, ${activeSt.city}` : "";
    for (const ln of wrapReceiptWords(`${activeSt.address}${city}`, cols)) {
      out.push(`${ln}\n`);
    }
  }
  if (activeSt?.phone) {
    const phText = `Ph: ${activeSt.phone}${activeSt.altPhone ? ` / ${activeSt.altPhone}` : ""}`;
    for (const ln of wrapReceiptWords(phText, cols)) {
      out.push(`${ln}\n`);
    }
  } else if (activeSt?.altPhone) {
    for (const ln of wrapReceiptWords(`Ph: ${activeSt.altPhone}`, cols)) {
      out.push(`${ln}\n`);
    }
  }
  if (activeSt?.gstin) {
    out.push(`GSTIN: ${cleanAscii(activeSt.gstin)}\n`);
  }
  if (activeSt?.defaultHsn) {
    out.push(`HSN/SAC: ${cleanAscii(activeSt.defaultHsn)}\n`);
  }

  out.push("\x1B\x61\x00"); // Left align
  const isGrocery = isGroceryStoreCategory(activeSt);
  if (isGrocery) {
    out.push("\x1B\x61\x01");
    out.push("\x1B\x45\x01");
    out.push(`${invoice.docType === "ESTIMATE" ? "ESTIMATE" : "TAX INVOICE"}\n`);
    out.push("\x1B\x45\x00");
    out.push("\x1B\x61\x00");
  }
  out.push(`${sep}\n`);
  out.push(padTwoCol(`Bill: ${invoice.invoiceNo}`, invoice.paymentMode, cols) + "\n");
  out.push(`${cleanAscii(formatDateTime(invoice.createdAt))}\n`);
  const custLine = `Cust: ${invoice.customerName}${
    invoice.customerPhone ? ` (${invoice.customerPhone})` : ""
  }`;
  for (const ln of wrapReceiptWords(custLine, cols)) {
    out.push(`${ln}\n`);
  }
  if (invoice.tableName) {
    for (const ln of wrapReceiptWords(`Table: ${invoice.tableName}`, cols)) {
      out.push(`${ln}\n`);
    }
  }
  out.push(`${sep}\n`);

  const savings = computeInvoiceSavings(invoice);
  const totalQty = invoice.items.reduce((sum, it) => sum + it.qty, 0);

  if (isGrocery) {
    out.push("\x1B\x45\x01");
    out.push(`${formatGroceryReceiptHeader(cols)}\n`);
    out.push("\x1B\x45\x00");
    out.push(`${sep}\n`);
    for (let idx = 0; idx < invoice.items.length; idx++) {
      const it = invoice.items[idx];
      const itSav = computeItemCustomerSaving(it, invoice.subtotal, invoice.discountAmount);
      const unit = it.unit && it.unit !== "pcs" ? ` ${it.unit}` : "";
      const itemName = `${it.productName}${it.packSize ? ` ${it.packSize}` : ""}${unit}`;
      for (const row of formatGroceryReceiptRows(
        itemName,
        formatReceiptQty(it.qty),
        itSav.effectiveMrp.toFixed(1),
        it.unitPrice.toFixed(2),
        it.lineTotal.toFixed(2),
        cols
      )) {
        out.push(`${row}\n`);
      }
      if (itSav.discountOff > 0.01 || itSav.totalSaved > 0.01) {
        const discPart = itSav.discountOff > 0.01 ? `Cash Disc: -Rs.${itSav.discountOff.toFixed(2)}` : "";
        const savePart = itSav.mrpOff > 0.01 ? `Saved: Rs.${itSav.totalSaved.toFixed(2)}` : itSav.discountOff <= 0.01 ? `Saved: Rs.${itSav.totalSaved.toFixed(2)}` : "";
        const line = [discPart, savePart].filter(Boolean).join(" | ");
        if (line) out.push(` ${line}\n`);
      }
      if (idx < invoice.items.length - 1) {
        out.push(`${"-".repeat(cols)}\n`);
      }
    }
    out.push(`${sep}\n`);
    out.push(padTwoCol(`Items/Qty: ${invoice.items.length}/${totalQty.toFixed(3)}`, `MRP: Rs.${savings.mrpTotal.toFixed(2)}`, cols) + "\n");
    if (invoice.discountAmount > 0) {
      out.push(padTwoCol("Discount", `-Rs.${invoice.discountAmount.toFixed(2)}`, cols) + "\n");
    }
    out.push(padTwoCol("Other Chrg.", `Rs.${(invoice.roundOff || 0).toFixed(2)}`, cols) + "\n");
    out.push("\x1B\x45\x01");
    out.push(padTwoCol("Net Amt :", `Rs.${invoice.grandTotal.toFixed(2)}`, cols) + "\n");
    out.push("\x1B\x45\x00");
    out.push(`${sep}\n`);
    out.push("Payment Details :\n");
    out.push(padTwoCol(`Cash: ${invoice.cashPaid.toFixed(2)}`, `UPI: ${invoice.upiPaid.toFixed(2)}`, cols) + "\n");
    out.push(padTwoCol(`Bill Amt: ${invoice.grandTotal.toFixed(2)}`, `Card: ${invoice.cardPaid.toFixed(2)}`, cols) + "\n");
    if (invoice.dueAmount > 0 || invoice.paymentMode === "CREDIT") {
      out.push(padTwoCol("Balance Due", `Rs.${invoice.dueAmount.toFixed(2)}`, cols) + "\n");
    }
    if (savings.totalSaved > 0) {
      out.push(`${sep}\n`);
      out.push("\x1B\x61\x01");
      out.push("\x1B\x45\x01");
      out.push(`YOU HAVE SAVED Rs. ${savings.totalSaved.toFixed(2)}\n`);
      out.push("\x1B\x45\x00");
      out.push("\x1B\x61\x00");
    }
    const gstBreakup = computeGroceryGstBreakup(invoice);
    if (gstBreakup.rows.length > 0 && invoice.taxAmount > 0) {
      out.push(`${sep}\n`);
      out.push("\x1B\x61\x01GST BREAKUP\n\x1B\x61\x00");
      out.push(padTwoCol("GST% Taxable  CGST  SGST", "NET", cols) + "\n");
      for (const r of gstBreakup.rows) {
        out.push(padTwoCol(`${r.gstRate}% ${r.taxableValue.toFixed(1)} ${r.cgst.toFixed(2)} ${r.sgst.toFixed(2)}`, r.netAmount.toFixed(2), cols) + "\n");
      }
      out.push(padTwoCol(`NET ${gstBreakup.totals.taxableValue.toFixed(1)} ${gstBreakup.totals.cgst.toFixed(2)} ${gstBreakup.totals.sgst.toFixed(2)}`, gstBreakup.totals.netAmount.toFixed(2), cols) + "\n");
    }
  } else {
    out.push("\x1B\x45\x01");
    out.push(`${formatPlainReceiptHeader(cols)}\n`);
    out.push("\x1B\x45\x00");
    for (let idx = 0; idx < invoice.items.length; idx++) {
      const it = invoice.items[idx];
      const itSav = computeItemCustomerSaving(it, invoice.subtotal, invoice.discountAmount);
      const unit = it.unit && it.unit !== "pcs" ? ` ${it.unit}` : "";
      for (const row of formatPlainReceiptRows(
        `${it.productName}${unit}`,
        formatReceiptQty(it.qty),
        it.unitPrice.toFixed(2),
        it.lineTotal.toFixed(2),
        cols
      )) {
        out.push(`${row}\n`);
      }
      if (itSav.discountOff > 0.01) {
        out.push(` Cash Disc: -Rs.${itSav.discountOff.toFixed(2)}\n`);
      }
      if (idx < invoice.items.length - 1) {
        out.push(`${"-".repeat(cols)}\n`);
      }
    }

    out.push(`${sep}\n`);
    if (savings.totalDiscountSavings > invoice.discountAmount + 0.01) {
      out.push(padTwoCol("Total Cash Disc", `-Rs.${savings.totalDiscountSavings.toFixed(2)}`, cols) + "\n");
    }
    out.push(padTwoCol("Subtotal", `Rs.${invoice.subtotal.toFixed(2)}`, cols) + "\n");
    if (invoice.discountAmount > 0) {
      out.push(padTwoCol("Discount", `-Rs.${invoice.discountAmount.toFixed(2)}`, cols) + "\n");
    }
    if (invoice.taxAmount > 0) {
      const cgst = (invoice.taxAmount / 2).toFixed(2);
      out.push(padTwoCol("CGST + SGST", `Rs.${cgst} + Rs.${cgst}`, cols) + "\n");
    }

    out.push("\x1B\x45\x01"); // Bold
    out.push(padTwoCol("GRAND TOTAL", `Rs.${invoice.grandTotal.toFixed(2)}`, cols) + "\n");
    out.push("\x1B\x45\x00");

    if (invoice.dueAmount > 0 || invoice.paymentMode === "CREDIT") {
      out.push(padTwoCol("Paid Now", `Rs.${invoice.paidAmount.toFixed(2)}`, cols) + "\n");
      out.push(padTwoCol("Balance Due", `Rs.${invoice.dueAmount.toFixed(2)}`, cols) + "\n");
    }
    if (savings.totalSaved > 0) {
      out.push("\x1B\x45\x01");
      out.push(padTwoCol("YOU SAVED", `Rs.${savings.totalSaved.toFixed(2)}`, cols) + "\n");
      out.push("\x1B\x45\x00");
    }
  }

  const qrInfo = resolveReceiptQrPayload(invoice, activeSt ?? null);
  out.push(`${sep}\n`);
  out.push("\x1B\x61\x01"); // Center
  out.push("\x1B\x45\x01");
  out.push(`${cleanAscii(qrInfo.label)}\n`);
  out.push("\x1B\x45\x00");

  const tailOut: string[] = [];
  if (qrInfo.upiId) {
    tailOut.push(`UPI: ${cleanAscii(qrInfo.upiId)}\n`);
  }
  if (isGrocery) {
    tailOut.push("*** Thank You!! Visit Again!! ***\n");
    tailOut.push("\x1B\x61\x00");
    for (const ln of wrapReceiptWords(
      `Terms: ${activeSt?.footerNote || "Goods exchangeable with original invoice"}`,
      cols
    )) {
      tailOut.push(`${ln}\n`);
    }
  } else {
    for (const ln of wrapReceiptWords(
      activeSt?.footerNote || "Thank You! Visit Again",
      cols
    )) {
      tailOut.push(`${ln}\n`);
    }
    tailOut.push("\x1B\x61\x00");
  }
  tailOut.push("\n\n\n");
  tailOut.push("\x1D\x56\x42\x00"); // Partial cut if supported

  const enc = new TextEncoder();
  const headBytes = enc.encode(out.join(""));
  const qrBytes = buildQrEscPosRasterBytes(qrInfo.payload, widthMode);
  const tailBytes = enc.encode(tailOut.join(""));
  const combined = new Uint8Array(headBytes.length + qrBytes.length + tailBytes.length);
  combined.set(headBytes, 0);
  combined.set(qrBytes, headBytes.length);
  combined.set(tailBytes, headBytes.length + qrBytes.length);
  return combined;
}

export function isAutoPrintPrinterEnabled(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(STORAGE_AUTO_CONNECT) === "1";
}

export function setAutoPrintPrinterEnabled(enabled: boolean) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_AUTO_CONNECT, enabled ? "1" : "0");
}

export function getSavedBaudRate(): number {
  if (typeof window === "undefined") return 9600;
  const parsed = Number(window.localStorage.getItem(STORAGE_BAUD));
  return [9600, 19200, 38400, 115200].includes(parsed) ? parsed : 9600;
}

export function setSavedBaudRate(baud: number) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_BAUD, String(baud));
}

export function clampPaperWidthMm(mm: number): number {
  if (!Number.isFinite(mm)) return 72;
  return Math.min(
    PAPER_WIDTH_MAX_MM,
    Math.max(PAPER_WIDTH_MIN_MM, Math.round(mm))
  );
}

export function getSavedPaperWidthMm(): number {
  if (typeof window === "undefined") return 72;
  const saved = Number(window.localStorage.getItem(STORAGE_PAPER_WIDTH_MM));
  if (Number.isFinite(saved) && saved > 0) return clampPaperWidthMm(saved);
  const legacy = window.localStorage.getItem(STORAGE_PRINTER_FORMAT);
  if (legacy === "THERMAL_58") return 56;
  return 72;
}

export function setSavedPaperWidthMm(mm: number): number {
  const next = clampPaperWidthMm(mm);
  if (typeof window === "undefined") return next;
  window.localStorage.setItem(STORAGE_PAPER_WIDTH_MM, String(next));
  if (window.localStorage.getItem(STORAGE_PRINTER_FORMAT) !== "A4") {
    window.localStorage.setItem(STORAGE_PRINTER_FORMAT, widthModeForPaperMm(next));
  }
  window.dispatchEvent(
    new CustomEvent(PAPER_WIDTH_CHANGE_EVENT, { detail: next })
  );
  return next;
}

export function widthModeForPaperMm(mm: number): ThermalWidthMode {
  return mm >= 64 ? "THERMAL_80" : "THERMAL_58";
}

/** Must match the bridge font steps (Arial receipt sizes at 8 dots per mm). */
export function receiptColumnsForPaperMm(mm: number): number {
  const widthMm = clampPaperWidthMm(mm);
  const charDots = widthMm >= 64 ? 12.45 : widthMm >= 50 ? 11.32 : 10.19;
  return Math.min(46, Math.floor((widthMm * 8 - 36) / charDots));
}

export function formatPaperWidthLabel(mm: number): string {
  const preset = PAPER_WIDTH_PRESETS.find((p) => p.widthMm === mm);
  return preset ? `${preset.label} (${preset.hint})` : `Custom ${mm}mm`;
}

export interface BridgePrintResult {
  ok: boolean;
  error?: string;
  /** Printer did not report its mode; ask the user and retry with `confirmMode`. */
  needsModeConfirm?: boolean;
}

export interface LabelPrintSettings {
  widthMm: number;
  heightMm: number;
  /** Gap between labels down the roll; 0 = continuous paper. */
  gapMm: number;
  /** Labels side by side on the roll (1-up, 2-up, 3-up). */
  across: 1 | 2 | 3;
  /** Gap between side-by-side labels. */
  acrossGapMm: number;
  /** 1–15 print darkness. */
  density: number;
  /** Moves the print right on the roll (0–15mm), for rolls the printer centers. */
  offsetXMm: number;
  /** Moves the print down (+) or up (−) on each label, ±5mm. */
  offsetYMm: number;
}

const STORAGE_LABEL_SETTINGS = "vb_label_settings";
export const LABEL_SETTINGS_CHANGE_EVENT = "vb-label-settings-change";
/** 3 inch label head prints at most 72mm (576 dots) across. */
export const LABEL_MAX_ROLL_WIDTH_MM = 72;
export const DEFAULT_LABEL_SETTINGS: LabelPrintSettings = {
  widthMm: 50,
  heightMm: 25,
  gapMm: 2,
  across: 1,
  acrossGapMm: 2,
  density: 10,
  offsetXMm: 0,
  offsetYMm: 0,
};
export const LABEL_SIZE_PRESETS: Array<
  Pick<LabelPrintSettings, "widthMm" | "heightMm" | "across" | "gapMm"> & {
    label: string;
  }
> = [
  { label: "3 inch roll (72mm)", widthMm: 72, heightMm: 40, across: 1, gapMm: 0 },
  { label: "2 inch roll (56mm)", widthMm: 56, heightMm: 40, across: 1, gapMm: 0 },
  { label: "50 x 25 mm", widthMm: 50, heightMm: 25, across: 1, gapMm: 2 },
  { label: "38 x 25 mm", widthMm: 38, heightMm: 25, across: 1, gapMm: 2 },
  { label: "40 x 30 mm", widthMm: 40, heightMm: 30, across: 1, gapMm: 2 },
  { label: "50 x 30 mm", widthMm: 50, heightMm: 30, across: 1, gapMm: 2 },
  { label: "60 x 40 mm", widthMm: 60, heightMm: 40, across: 1, gapMm: 2 },
  { label: "2-up 33 x 22 mm", widthMm: 33, heightMm: 22, across: 2, gapMm: 2 },
  { label: "2-up 35 x 25 mm", widthMm: 35, heightMm: 25, across: 2, gapMm: 2 },
];

export function normalizeLabelSettings(
  input: Partial<LabelPrintSettings>
): LabelPrintSettings {
  const num = (v: unknown, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) ? v : fallback;
  const across = ([1, 2, 3] as const).includes(input.across as 1 | 2 | 3)
    ? (input.across as 1 | 2 | 3)
    : DEFAULT_LABEL_SETTINGS.across;
  const acrossGapMm = Math.min(10, Math.max(0, num(input.acrossGapMm, 2)));
  const maxLabelWidth =
    (LABEL_MAX_ROLL_WIDTH_MM - acrossGapMm * (across - 1)) / across;
  return {
    widthMm: Math.round(
      Math.min(maxLabelWidth, Math.max(15, num(input.widthMm, 50))) * 10
    ) / 10,
    heightMm:
      Math.round(Math.min(150, Math.max(10, num(input.heightMm, 25))) * 10) / 10,
    gapMm: Math.round(Math.min(10, Math.max(0, num(input.gapMm, 2))) * 10) / 10,
    across,
    acrossGapMm,
    density: Math.round(Math.min(15, Math.max(1, num(input.density, 10)))),
    offsetXMm:
      Math.round(Math.min(15, Math.max(0, num(input.offsetXMm, 0))) * 10) / 10,
    offsetYMm:
      Math.round(Math.min(5, Math.max(-5, num(input.offsetYMm, 0))) * 10) / 10,
  };
}

export function getSavedLabelSettings(): LabelPrintSettings {
  if (typeof window === "undefined") return DEFAULT_LABEL_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_LABEL_SETTINGS);
    if (raw) return normalizeLabelSettings(JSON.parse(raw));
  } catch {
    // Corrupt value — fall back to defaults
  }
  return DEFAULT_LABEL_SETTINGS;
}

export function setSavedLabelSettings(
  input: Partial<LabelPrintSettings>
): LabelPrintSettings {
  const next = normalizeLabelSettings(input);
  if (typeof window === "undefined") return next;
  window.localStorage.setItem(STORAGE_LABEL_SETTINGS, JSON.stringify(next));
  window.dispatchEvent(
    new CustomEvent(LABEL_SETTINGS_CHANGE_EVENT, { detail: next })
  );
  return next;
}

export function labelRollWidthMm(settings: LabelPrintSettings): number {
  return (
    settings.widthMm * settings.across +
    settings.acrossGapMm * (settings.across - 1)
  );
}

async function resolveLabelPrinterName(): Promise<
  { ok: true; name: string } | { ok: false; error: string }
> {
  let name = getSavedWindowsPrinter()?.name || "";
  if (!name) {
    const connected = await autoConnectUsbThermalPrinter({ allowPrompt: true });
    if (!connected.connected || !connected.printerName) {
      return {
        ok: false,
        error:
          connected.error ||
          "Label printer connected nahi hai. Printer ON karke USB lagaiye aur USB Bridge chalu rakhiye.",
      };
    }
    name = connected.printerName;
  }
  if (!isTsplLabelWindowsPrinter(name)) {
    return {
      ok: false,
      error: `"${name}" label printer nahi hai. Label ke liye PeriPeri / 4BARCODE printer select karein, ya A4 sheet print use karein.`,
    };
  }
  return { ok: true, name };
}

async function postLabelJob(
  body: Record<string, unknown>
): Promise<BridgePrintResult> {
  const health = await fetchLocalPrintBridge("/health", { timeoutMs: 4000 })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  if (!health) {
    return {
      ok: false,
      error:
        "USB Printer Bridge chalu nahi hai. Printer Setup se USB Bridge download karke ek baar chalaiye.",
    };
  }
  if (!health.labels || !health.zpl) {
    return {
      ok: false,
      error:
        "Purana USB Bridge chal raha hai. Printer Setup se naya USB Bridge download karke ek baar chalaiye.",
    };
  }
  try {
    const res = await fetchLocalPrintBridge("/print-labels", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      timeoutMs: 30000,
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok) return { ok: true };
    return {
      ok: false,
      needsModeConfirm: Boolean(data?.needsModeConfirm),
      error: data?.error || "Label print failed.",
    };
  } catch {
    return { ok: false, error: "USB Printer Bridge se connection toot gaya." };
  }
}

/** Each row is a PNG rendered at 8 dots/mm spanning the full roll width. */
export async function printLabelsViaBridge(opts: {
  rows: Array<{ pngBase64: string; copies: number }>;
  settings?: LabelPrintSettings;
  confirmMode?: boolean;
}): Promise<BridgePrintResult> {
  const printer = await resolveLabelPrinterName();
  if (!printer.ok) return printer;
  const settings = opts.settings ?? getSavedLabelSettings();
  return postLabelJob({
    printerName: printer.name,
    widthMm: labelRollWidthMm(settings),
    heightMm: settings.heightMm,
    gapMm: settings.gapMm,
    density: settings.density,
    offsetXMm: settings.offsetXMm,
    offsetYMm: settings.offsetYMm,
    rows: opts.rows,
    confirmMode: Boolean(opts.confirmMode),
  });
}

/** Feeds a few labels so the printer learns the label + gap length. */
export async function calibrateLabelPrinter(opts?: {
  confirmMode?: boolean;
}): Promise<BridgePrintResult> {
  const printer = await resolveLabelPrinterName();
  if (!printer.ok) return printer;
  return postLabelJob({
    printerName: printer.name,
    calibrateOnly: true,
    confirmMode: Boolean(opts?.confirmMode),
  });
}

export function getSavedPrinterLabel(): string | null {
  if (typeof window === "undefined") return null;
  return (
    window.localStorage.getItem(STORAGE_WIN_PRINTER_NAME) ||
    window.localStorage.getItem(STORAGE_PRINTER_LABEL)
  );
}

export function getSavedWindowsPrinter(): {
  name: string;
  mode: "GDI" | "RAW";
} | null {
  if (typeof window === "undefined") return null;
  const name = window.localStorage.getItem(STORAGE_WIN_PRINTER_NAME)?.trim();
  if (!name) return null;
  const savedMode = window.localStorage.getItem(STORAGE_WIN_PRINTER_MODE);
  const mode = savedMode === "GDI" ? "GDI" : "RAW";
  return { name, mode };
}

export function isVirtualWindowsPrinter(printer: {
  Name: string;
  DriverName?: string;
  PortName?: string;
}): boolean {
  return VIRTUAL_PRINTER_RE.test(
    `${printer.Name} ${printer.DriverName || ""} ${printer.PortName || ""}`
  );
}

export function isLikelyThermalWindowsPrinter(printer: {
  Name: string;
  DriverName?: string;
  PortName?: string;
}): boolean {
  const hay = `${printer.Name} ${printer.DriverName || ""} ${printer.PortName || ""}`;
  if (isVirtualWindowsPrinter(printer)) return false;
  if (THERMAL_PRINTER_RE.test(hay)) return true;
  return (
    /^USB\d+/i.test(printer.PortName || "") && !OFFICE_PRINTER_RE.test(hay)
  );
}

export function pickBestThermalWindowsPrinter(
  list: WindowsPrinterEntry[],
  savedName?: string | null
): WindowsPrinterEntry | null {
  const usable = list.filter((p) => p?.Name && !isVirtualWindowsPrinter(p));
  if (savedName) {
    const saved = usable.find((p) => p.Name === savedName);
    if (saved && saved.PrinterStatus !== "Offline") return saved;
  }
  const readyThermal = usable.filter(
    (p) =>
      isLikelyThermalWindowsPrinter(p) && p.PrinterStatus !== "Offline"
  );
  return (
    readyThermal.find((p) => p.Default) ||
    readyThermal[0] ||
    null
  );
}

export async function queryLoopbackNetworkPermission(): Promise<LoopbackPermissionState> {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) {
    return "unsupported";
  }
  try {
    const status = await navigator.permissions.query({
      name: "loopback-network" as PermissionName,
    });
    return status.state;
  } catch {
    return "unsupported";
  }
}

export async function fetchLocalPrintBridge(
  path: string,
  init: LoopbackRequestInit = {}
): Promise<Response> {
  const timeoutMs = init.timeoutMs ?? 8000;
  const rest = { ...init };
  delete rest.timeoutMs;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const request = new Request(`${LOCAL_PRINT_BRIDGE_URL}${path}`, {
      ...rest,
      mode: "cors",
      cache: "no-store",
      signal: ctrl.signal,
      targetAddressSpace: "loopback",
    } as LoopbackRequestInit);
    return await fetch(request);
  } finally {
    clearTimeout(timer);
  }
}

function isLocalAppHost(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1";
}

export async function listLocalWindowsPrinters(opts?: {
  allowPrompt?: boolean;
}): Promise<{
  source: "BRIDGE" | "LOCAL_SERVER" | "NONE";
  printers: WindowsPrinterEntry[];
  usbDevices: UsbPnPDeviceEntry[];
  permission: LoopbackPermissionState;
  error?: string;
}> {
  const permission = await queryLoopbackNetworkPermission();
  if (permission === "denied") {
    return {
      source: "NONE",
      printers: [],
      usbDevices: [],
      permission,
      error:
        "Chrome blocked local printer access. Open site settings and allow Loopback / Local network access for billbadshah.in.",
    };
  }
  if (permission === "prompt" && !opts?.allowPrompt) {
    return { source: "NONE", printers: [], usbDevices: [], permission };
  }

  try {
    const printersRes = await fetchLocalPrintBridge("/printers", {
      method: "GET",
      timeoutMs: 8000,
    });
    if (printersRes.ok) {
      const data = (await printersRes.json()) as {
        supported?: boolean;
        printers?: WindowsPrinterEntry[];
        usbDevices?: UsbPnPDeviceEntry[];
      };
      if (data.supported) {
        return {
          source: "BRIDGE",
          printers: data.printers ?? [],
          usbDevices: data.usbDevices ?? [],
          permission,
        };
      }
    }
  } catch {
    // Bridge not reachable from this browser session
  }

  if (isLocalAppHost()) {
    try {
      const res = await fetch("/api/pos/print/local", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          supported?: boolean;
          printers?: WindowsPrinterEntry[];
          usbDevices?: UsbPnPDeviceEntry[];
        };
        if (data.supported) {
          return {
            source: "LOCAL_SERVER",
            printers: data.printers ?? [],
            usbDevices: data.usbDevices ?? [],
            permission,
          };
        }
      }
    } catch {
      // Local Next.js spooler unavailable
    }
  }

  return {
    source: "NONE",
    printers: [],
    usbDevices: [],
    permission,
    error: "USB Printer Bridge is not running on this laptop.",
  };
}

export interface UsbPrinterStatus {
  connected: boolean;
  printerName: string | null;
  source: "BRIDGE" | "LOCAL_SERVER" | "NONE";
  error?: string;
  checkedAt: number;
}

export const USB_PRINTER_STATUS_EVENT = "vb-usb-printer-status";
let lastUsbPrinterStatus: UsbPrinterStatus | null = null;

export function getLastUsbPrinterStatus(): UsbPrinterStatus | null {
  return lastUsbPrinterStatus;
}

/** Calls `listener` immediately with the last known status, then on every change. */
export function subscribeUsbPrinterStatus(
  listener: (status: UsbPrinterStatus) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  if (lastUsbPrinterStatus) listener(lastUsbPrinterStatus);
  const handler = (e: Event) =>
    listener((e as CustomEvent<UsbPrinterStatus>).detail);
  window.addEventListener(USB_PRINTER_STATUS_EVENT, handler);
  return () => window.removeEventListener(USB_PRINTER_STATUS_EVENT, handler);
}

function publishUsbPrinterStatus(status: Omit<UsbPrinterStatus, "checkedAt">) {
  const prev = lastUsbPrinterStatus;
  lastUsbPrinterStatus = { ...status, checkedAt: Date.now() };
  if (typeof window === "undefined") return;
  if (
    prev &&
    prev.connected === status.connected &&
    prev.printerName === status.printerName &&
    prev.source === status.source &&
    prev.error === status.error
  ) {
    return;
  }
  window.dispatchEvent(
    new CustomEvent(USB_PRINTER_STATUS_EVENT, { detail: lastUsbPrinterStatus })
  );
}

export async function autoConnectUsbThermalPrinter(opts?: {
  allowPrompt?: boolean;
}): Promise<{
  connected: boolean;
  printerName: string | null;
  printers: WindowsPrinterEntry[];
  usbDevices: UsbPnPDeviceEntry[];
  source: "BRIDGE" | "LOCAL_SERVER" | "NONE";
  permission: LoopbackPermissionState;
  error?: string;
}> {
  const result = await detectUsbThermalPrinter(opts);
  publishUsbPrinterStatus({
    connected: result.connected,
    printerName: result.printerName,
    source: result.source,
    error: result.error,
  });
  return result;
}

async function detectUsbThermalPrinter(opts?: {
  allowPrompt?: boolean;
}): Promise<{
  connected: boolean;
  printerName: string | null;
  printers: WindowsPrinterEntry[];
  usbDevices: UsbPnPDeviceEntry[];
  source: "BRIDGE" | "LOCAL_SERVER" | "NONE";
  permission: LoopbackPermissionState;
  error?: string;
}> {
  const listed = await listLocalWindowsPrinters(opts);
  const saved = getSavedWindowsPrinter();
  const best = pickBestThermalWindowsPrinter(listed.printers, saved?.name);
  if (best) {
    const mode = saved?.name === best.Name ? saved.mode : "RAW";
    setSavedWindowsPrinter(best.Name, mode);
    if (
      typeof window !== "undefined" &&
      !window.localStorage.getItem(STORAGE_PAPER_WIDTH_MM) &&
      !window.localStorage.getItem(STORAGE_PRINTER_FORMAT)
    ) {
      const cat = matchPrinterCatalog({ printerName: `${best.Name} ${best.DriverName || ""}` });
      setSavedPaperWidthMm(cat.matched.paperWidthMm);
    }
    return {
      connected: true,
      printerName: best.Name,
      printers: listed.printers,
      usbDevices: listed.usbDevices,
      source: listed.source,
      permission: listed.permission,
    };
  }
  return {
    connected: false,
    printerName: saved?.name ?? null,
    printers: listed.printers,
    usbDevices: listed.usbDevices,
    source: listed.source,
    permission: listed.permission,
    error:
      listed.error ||
      (listed.source !== "NONE"
        ? "No thermal printer queue detected yet. Plug in your USB printer or enter your Printer Model # to auto-install driver."
        : undefined),
  };
}

export async function lookupLivePrinterProfile(opts: {
  query?: string;
  vid?: string | null;
  pid?: string | null;
  printerName?: string | null;
}): Promise<{
  confidence: string;
  matched: PrinterModelProfile;
  alternatives: PrinterModelProfile[];
}> {
  try {
    const qs = new URLSearchParams();
    if (opts.query) qs.set("q", opts.query);
    if (opts.vid) qs.set("vid", opts.vid);
    if (opts.pid) qs.set("pid", opts.pid);
    if (opts.printerName) qs.set("printerName", opts.printerName);
    const res = await fetch(`/api/printers/catalog?${qs.toString()}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        confidence?: string;
        matched?: PrinterModelProfile;
        alternatives?: PrinterModelProfile[];
      };
      if (data.ok && data.matched) {
        return {
          confidence: data.confidence || "EXACT_MODEL",
          matched: data.matched,
          alternatives: data.alternatives || [],
        };
      }
    }
  } catch {
    // Fallback to local catalog if offline
  }
  return matchPrinterCatalog(opts);
}

export async function autoSetupPrinterViaBridge(opts: {
  modelName: string;
  preferredQueue?: string;
  portName?: string;
  paperWidthMm: number;
  mode: "RAW" | "GDI";
}): Promise<{
  ok: boolean;
  printerName?: string;
  portName?: string;
  driverName?: string;
  autoCreated?: boolean;
  message?: string;
  error?: string;
}> {
  try {
    const res = await fetchLocalPrintBridge("/setup-printer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      timeoutMs: 15000,
      body: JSON.stringify(opts),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok && data?.printerName) {
      setSavedWindowsPrinter(data.printerName, opts.mode);
      setSavedPaperWidthMm(opts.paperWidthMm);
      return data;
    }
    return {
      ok: false,
      error:
        data?.error ||
        "Download and run the updated USB Printer Bridge (v8) once for automatic driver installation.",
    };
  } catch {
    return {
      ok: false,
      error: "USB Printer Bridge (127.0.0.1:9123) is not running. Download & run it once.",
    };
  }
}

export function setSavedWindowsPrinter(
  name: string | null,
  mode: "GDI" | "RAW" = "GDI"
) {
  if (typeof window === "undefined") return;
  if (!name || !name.trim()) {
    window.localStorage.removeItem(STORAGE_WIN_PRINTER_NAME);
    window.localStorage.removeItem(STORAGE_WIN_PRINTER_MODE);
    return;
  }
  window.localStorage.setItem(STORAGE_WIN_PRINTER_NAME, name.trim());
  window.localStorage.setItem(STORAGE_WIN_PRINTER_MODE, mode);
  window.localStorage.setItem(STORAGE_PRINTER_LABEL, name.trim());
  setAutoPrintPrinterEnabled(true);
}

export function buildPrintReadableLines(
  invoice: InvoiceDTO,
  store: StoreDTO | null,
  widthMode: ThermalWidthMode = "THERMAL_58",
  paperWidthMm?: number
): ReceiptReadableLine[] {
  const activeSt = invoice.store ?? store;
  const cols = paperWidthMm
    ? receiptColumnsForPaperMm(paperWidthMm)
    : widthMode === "THERMAL_58"
    ? 30
    : 44;
  const isCompact = paperWidthMm ? paperWidthMm < 64 : widthMode === "THERMAL_58";
  const sep = "-".repeat(cols);
  const storeName = (activeSt?.name || "BillBadshah Store").toUpperCase();
  const groceryColPct = isCompact ? [38, 13, 15, 16, 18] : [40, 13, 15, 16, 16];
  const groceryAlign: Array<"left" | "right"> = ["left", "right", "right", "right", "right"];
  const plainColPct = [42, 16, 20, 22];
  const plainAlign: Array<"left" | "right"> = ["left", "right", "right", "right"];
  const twoColPct = [56, 44];
  const twoAlign: Array<"left" | "right"> = ["left", "right"];
  const gstColPct = [16, 23, 20, 20, 21];
  const gstAlign: Array<"left" | "right"> = ["left", "right", "right", "right", "right"];

  const padLine = (left: string, right: string) => {
    const l = left.trim();
    const r = right.trim();
    if (l.length + r.length + 1 <= cols) {
      return `${l}${" ".repeat(cols - l.length - r.length)}${r}`;
    }
    return `${l.slice(0, Math.max(8, cols - r.length - 1))} ${r}`;
  };

  const lines: ReceiptReadableLine[] = [];

  lines.push({ text: storeName, bold: true, center: true, large: true });
  if (invoice.docType === "ESTIMATE") {
    lines.push({ text: "** ESTIMATE / QUOTATION **", bold: true, center: true });
  }
  if (activeSt?.tagline) lines.push({ text: activeSt.tagline, center: true, small: true });
  if (activeSt?.address) {
    const city = activeSt.city ? `, ${activeSt.city}` : "";
    lines.push({ text: `${activeSt.address}${city}`, center: true, small: true });
  }
  if (activeSt?.phone) {
    lines.push({
      text: `Ph: ${activeSt.phone}${activeSt.altPhone ? ` / ${activeSt.altPhone}` : ""}`,
      center: true,
      small: true,
    });
  } else if (activeSt?.altPhone) {
    lines.push({ text: `Ph: ${activeSt.altPhone}`, center: true, small: true });
  }
  if (activeSt?.gstin) {
    lines.push({ text: `GSTIN: ${activeSt.gstin}`, bold: true, center: true });
  }
  if (activeSt?.defaultHsn) {
    lines.push({ text: `HSN/SAC: ${activeSt.defaultHsn}`, center: true });
  }
  const isGrocery = isGroceryStoreCategory(activeSt);
  const savings = computeInvoiceSavings(invoice);
  const totalQty = invoice.items.reduce((sum, it) => sum + it.qty, 0);

  if (isGrocery) {
    lines.push({
      text: invoice.docType === "ESTIMATE" ? "ESTIMATE" : "TAX INVOICE",
      bold: true,
      center: true,
    });
  }
  lines.push({ text: sep });
  lines.push({
    text: padLine(`Bill No: ${invoice.invoiceNo}`, isGrocery ? `MODE : ${invoice.paymentMode}` : invoice.paymentMode),
    bold: true,
    cells: [`Bill No: ${invoice.invoiceNo}`, isGrocery ? `MODE : ${invoice.paymentMode}` : invoice.paymentMode],
    colWidthsPct: twoColPct,
    alignments: twoAlign,
  });
  lines.push({ text: `Date: ${formatDateTime(invoice.createdAt)}` });
  lines.push({
    text: padLine(`Customer: ${invoice.customerName}`, invoice.customerPhone || ""),
    cells: [`Customer: ${invoice.customerName}`, invoice.customerPhone || ""],
    colWidthsPct: twoColPct,
    alignments: twoAlign,
  });
  if (invoice.tableName) lines.push({ text: `Table: ${invoice.tableName}` });
  if (invoice.notes) lines.push({ text: `Note: ${invoice.notes}` });
  lines.push({ text: sep });

  const qrInfo = resolveReceiptQrPayload(invoice, activeSt ?? null);

  if (isGrocery) {
    lines.push({
      text: formatGroceryReceiptHeader(cols),
      bold: true,
      cells: ["Particulars", "Qty", "MRP", "Rate", "Amount"],
      colWidthsPct: groceryColPct,
      alignments: groceryAlign,
    });
    lines.push({ text: sep });
    for (let idx = 0; idx < invoice.items.length; idx++) {
      const it = invoice.items[idx];
      const itSav = computeItemCustomerSaving(it, invoice.subtotal, invoice.discountAmount);
      const unit = it.unit && it.unit !== "pcs" ? ` ${it.unit}` : "";
      const itemName = `${it.productName}${it.packSize ? ` ${it.packSize}` : ""}${unit}`;
      const qtyStr = formatReceiptQty(it.qty);
      const mrpStr = itSav.effectiveMrp.toFixed(1);
      const rateStr = it.unitPrice.toFixed(2);
      const amtStr = it.lineTotal.toFixed(2);
      const rows = formatGroceryReceiptRows(
        itemName,
        qtyStr,
        mrpStr,
        rateStr,
        amtStr,
        cols
      );
      const { nameW } = groceryColumnWidths(cols);
      const splitLimit = Math.max(14, nameW + 4);
      const splitIdx = itemName.length > splitLimit ? itemName.lastIndexOf(" ", splitLimit) : -1;
      const gdiFirst = itemName.length > splitLimit
        ? (splitIdx >= 4 ? itemName.slice(0, splitIdx) : itemName.slice(0, splitLimit))
        : itemName;
      lines.push({
        text: rows[0],
        bold: true,
        cells: [gdiFirst.trim() || itemName, qtyStr, mrpStr, rateStr, amtStr],
        colWidthsPct: groceryColPct,
        alignments: groceryAlign,
      });
      const restText = itemName.slice(gdiFirst.length).trim();
      if (restText) {
        lines.push({ text: restText });
      }
      if (itSav.discountOff > 0.01 || itSav.totalSaved > 0.01) {
        const discPart = itSav.discountOff > 0.01 ? `Cash Disc: -Rs.${itSav.discountOff.toFixed(2)}` : "";
        const savePart = itSav.mrpOff > 0.01 ? `Saved: Rs.${itSav.totalSaved.toFixed(2)}` : itSav.discountOff <= 0.01 ? `Saved: Rs.${itSav.totalSaved.toFixed(2)}` : "";
        const text = [discPart, savePart].filter(Boolean).join(" | ");
        if (text) lines.push({ text: ` ${text}` });
      }
      if (idx < invoice.items.length - 1) {
        lines.push({ text: "-".repeat(cols) });
      }
    }
    lines.push({ text: sep });
    lines.push({
      text: padLine(
        `Items/Qty: ${invoice.items.length}/${totalQty.toFixed(3)}`,
        `Amount In MRP: ${savings.mrpTotal.toFixed(2)}`
      ),
      cells: [
        `Items/Qty: ${invoice.items.length}/${totalQty.toFixed(3)}`,
        `MRP: ${savings.mrpTotal.toFixed(2)}`,
      ],
      colWidthsPct: twoColPct,
      alignments: twoAlign,
    });
    if (savings.totalDiscountSavings > 0.01) {
      lines.push({
        text: padLine("Cash Discount", `-${savings.totalDiscountSavings.toFixed(2)}`),
        cells: ["Cash Discount :", `-${savings.totalDiscountSavings.toFixed(2)}`],
        colWidthsPct: twoColPct,
        alignments: twoAlign,
      });
    }
    lines.push({
      text: padLine("Other Chrg.", (invoice.roundOff || 0).toFixed(2)),
      cells: ["Other Chrg. :", (invoice.roundOff || 0).toFixed(2)],
      colWidthsPct: twoColPct,
      alignments: twoAlign,
    });
    lines.push({
      text: padLine("Net Amt :", `Rs.${invoice.grandTotal.toFixed(2)}`),
      bold: true,
      cells: ["Net Amt :", `Rs.${invoice.grandTotal.toFixed(2)}`],
      colWidthsPct: twoColPct,
      alignments: twoAlign,
    });
    lines.push({ text: sep });
    lines.push({ text: "Payment Details :", bold: true });
    lines.push({
      text: padLine(`Cash: ${invoice.cashPaid.toFixed(2)}`, `UPI: ${invoice.upiPaid.toFixed(2)}`),
      cells: [`Cash Rec.: ${invoice.cashPaid.toFixed(2)}`, `UPI: ${invoice.upiPaid.toFixed(2)}`],
      colWidthsPct: [50, 50],
      alignments: ["left", "left"],
    });
    lines.push({
      text: padLine(`Bill Amt: ${invoice.grandTotal.toFixed(2)}`, `Card: ${invoice.cardPaid.toFixed(2)}`),
      cells: [`Bill Amt.: ${invoice.grandTotal.toFixed(2)}`, `Card Amt.: ${invoice.cardPaid.toFixed(2)}`],
      colWidthsPct: [50, 50],
      alignments: ["left", "left"],
    });
    if (invoice.dueAmount > 0 || invoice.paymentMode === "CREDIT") {
      lines.push({
        text: padLine("Balance Due", `Rs.${invoice.dueAmount.toFixed(2)}`),
        bold: true,
        cells: ["Balance Due :", `Rs.${invoice.dueAmount.toFixed(2)}`],
        colWidthsPct: twoColPct,
        alignments: twoAlign,
      });
    }
    if (savings.totalSaved > 0) {
      lines.push({ text: sep });
      lines.push({
        text: `YOU HAVE SAVED Rs. ${savings.totalSaved.toFixed(2)}`,
        bold: true,
        center: true,
      });
    }
    const gstBreakup = computeGroceryGstBreakup(invoice);
    if (gstBreakup.rows.length > 0 && invoice.taxAmount > 0) {
      lines.push({ text: sep });
      lines.push({
        text: `GST BREAKUP (${activeSt?.taxInclusive ? "INCLUSIVE" : "EXCLUSIVE"})`,
        bold: true,
        center: true,
      });
      lines.push({
        text: padLine("GST% Taxbl CGST SGST", "NET"),
        bold: true,
        cells: ["GST%", "Taxable", "CGST", "SGST", "NET"],
        colWidthsPct: gstColPct,
        alignments: gstAlign,
      });
      for (const r of gstBreakup.rows) {
        lines.push({
          text: padLine(
            `${r.gstRate}% ${r.taxableValue.toFixed(1)} ${r.cgst.toFixed(2)} ${r.sgst.toFixed(2)}`,
            r.netAmount.toFixed(2)
          ),
          cells: [
            `${r.gstRate}%`,
            r.taxableValue.toFixed(2),
            r.cgst.toFixed(2),
            r.sgst.toFixed(2),
            r.netAmount.toFixed(2),
          ],
          colWidthsPct: gstColPct,
          alignments: gstAlign,
        });
      }
      lines.push({
        text: padLine(
          `NET ${gstBreakup.totals.taxableValue.toFixed(1)} ${gstBreakup.totals.cgst.toFixed(2)} ${gstBreakup.totals.sgst.toFixed(2)}`,
          gstBreakup.totals.netAmount.toFixed(2)
        ),
        bold: true,
        cells: [
          "NET",
          gstBreakup.totals.taxableValue.toFixed(2),
          gstBreakup.totals.cgst.toFixed(2),
          gstBreakup.totals.sgst.toFixed(2),
          gstBreakup.totals.netAmount.toFixed(2),
        ],
        colWidthsPct: gstColPct,
        alignments: gstAlign,
      });
    }
    lines.push({ text: sep });
    lines.push({ text: qrInfo.label, bold: true, center: true });
    lines.push({ text: "", qr: true });
    if (qrInfo.upiId) {
      lines.push({ text: `UPI: ${qrInfo.upiId}`, center: true });
    }
    lines.push({ text: "*** Thank You!! Visit Again!! ***", bold: true, center: true });
    lines.push({
      text: `Terms: ${activeSt?.footerNote || "Goods exchangeable with original invoice"}`,
      small: true,
    });
  } else {
    lines.push({
      text: formatPlainReceiptHeader(cols),
      bold: true,
      cells: ["Item", "Qty", "Rate", "Amt"],
      colWidthsPct: plainColPct,
      alignments: plainAlign,
    });
    lines.push({ text: sep });

    for (let idx = 0; idx < invoice.items.length; idx++) {
      const it = invoice.items[idx];
      const itSav = computeItemCustomerSaving(it, invoice.subtotal, invoice.discountAmount);
      const unit = it.unit && it.unit !== "pcs" ? ` ${it.unit}` : "";
      const itemLabel = `${it.productName}${unit}`;
      const qtyStr = formatReceiptQty(it.qty);
      const rateStr = it.unitPrice.toFixed(2);
      const amtStr = it.lineTotal.toFixed(2);
      const rows = formatPlainReceiptRows(itemLabel, qtyStr, rateStr, amtStr, cols);
      const firstSeg = itemLabel.slice(0, 22).trim();
      lines.push({
        text: rows[0],
        bold: true,
        cells: [firstSeg || itemLabel, qtyStr, rateStr, amtStr],
        colWidthsPct: plainColPct,
        alignments: plainAlign,
      });
      const restLabel = itemLabel.slice(firstSeg.length).trim();
      if (restLabel) {
        lines.push({ text: restLabel });
      }
      if (itSav.discountOff > 0.01) {
        lines.push({ text: ` Cash Disc: -Rs.${itSav.discountOff.toFixed(2)}` });
      }
      if (idx < invoice.items.length - 1) {
        lines.push({ text: "-".repeat(cols) });
      }
    }

    lines.push({ text: sep });
    lines.push({
      text: padLine(
        `Items: ${invoice.items.length} (Qty: ${totalQty})`,
        `Rs.${invoice.subtotal.toFixed(2)}`
      ),
      cells: [
        `Items: ${invoice.items.length} (Qty: ${totalQty})`,
        `Rs.${invoice.subtotal.toFixed(2)}`,
      ],
      colWidthsPct: twoColPct,
      alignments: twoAlign,
    });
    if (savings.totalDiscountSavings > 0.01) {
      lines.push({
        text: padLine("Cash Discount", `-Rs.${savings.totalDiscountSavings.toFixed(2)}`),
        cells: ["Cash Discount", `-Rs.${savings.totalDiscountSavings.toFixed(2)}`],
        colWidthsPct: twoColPct,
        alignments: twoAlign,
      });
    }
    if (invoice.taxAmount > 0) {
      const half = (invoice.taxAmount / 2).toFixed(2);
      lines.push({
        text: padLine("CGST + SGST", `Rs.${half} + Rs.${half}`),
        cells: ["CGST + SGST", `Rs.${half} + Rs.${half}`],
        colWidthsPct: twoColPct,
        alignments: twoAlign,
      });
    }
    lines.push({
      text: padLine("NET PAYABLE", `Rs.${invoice.grandTotal.toFixed(2)}`),
      bold: true,
      cells: ["NET PAYABLE", `Rs.${invoice.grandTotal.toFixed(2)}`],
      colWidthsPct: twoColPct,
      alignments: twoAlign,
    });
    if (invoice.dueAmount > 0 || invoice.paymentMode === "CREDIT") {
      lines.push({
        text: padLine("Paid Now", `Rs.${invoice.paidAmount.toFixed(2)}`),
        cells: ["Paid Now", `Rs.${invoice.paidAmount.toFixed(2)}`],
        colWidthsPct: twoColPct,
        alignments: twoAlign,
      });
      lines.push({
        text: padLine("Balance Due", `Rs.${invoice.dueAmount.toFixed(2)}`),
        bold: true,
        cells: ["Balance Due", `Rs.${invoice.dueAmount.toFixed(2)}`],
        colWidthsPct: twoColPct,
        alignments: twoAlign,
      });
    }
    if (savings.totalSaved > 0) {
      lines.push({
        text: `*** YOU SAVED Rs.${savings.totalSaved.toFixed(2)} ***`,
        bold: true,
        center: true,
      });
    }
    lines.push({ text: sep });
    lines.push({ text: qrInfo.label, bold: true, center: true });
    lines.push({ text: "", qr: true });
    if (qrInfo.upiId) {
      lines.push({ text: `UPI: ${qrInfo.upiId}`, center: true });
    }
    lines.push({
      text: activeSt?.footerNote || "Thank You! Visit Again",
      center: true,
    });
  }
  return lines;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function stripLeadingEscInit(bytes: Uint8Array): Uint8Array {
  if (bytes.length >= 2 && bytes[0] === 0x1b && bytes[1] === 0x40) {
    return bytes.subarray(2);
  }
  return bytes;
}

/**
 * Loads store.logoUrl into a crisp 1-bit-style pure Black & White (#000000/#FFFFFF) PNG
 * plus centered ESC/POS GS v 0 raster bytes so colorful/light/transparent logos print cleanly.
 */
export async function renderStoreLogoForPrint(
  logoUrl: string | null | undefined,
  paperWidthMm: number
): Promise<{ pngBase64: string; escPosBytes: Uint8Array }> {
  if (!logoUrl || typeof document === "undefined") {
    return { pngBase64: "", escPosBytes: new Uint8Array(0) };
  }
  try {
    let loadSrc = logoUrl.trim();
    if (!loadSrc) return { pngBase64: "", escPosBytes: new Uint8Array(0) };
    if (loadSrc.startsWith("//")) loadSrc = `https:${loadSrc}`;
    if (loadSrc.startsWith("/") && typeof window !== "undefined") {
      loadSrc = `${window.location.origin}${loadSrc}`;
    }

    if (!loadSrc.startsWith("data:")) {
      try {
        const fetched = await fetch(loadSrc, { credentials: "same-origin", cache: "force-cache" });
        if (fetched.ok) {
          const blob = await fetched.blob();
          loadSrc = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || loadSrc));
            reader.onerror = () => resolve(loadSrc);
            reader.readAsDataURL(blob);
          });
        }
      } catch {
        // Fallback to standard Image load below
      }
    }

    const loadImg = (withCors: boolean) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        if (withCors && !loadSrc.startsWith("data:") && !loadSrc.startsWith("/")) {
          el.crossOrigin = "anonymous";
        }
        const timer = window.setTimeout(() => reject(new Error("timeout")), 4500);
        el.onload = () => {
          window.clearTimeout(timer);
          resolve(el);
        };
        el.onerror = () => {
          window.clearTimeout(timer);
          reject(new Error("img error"));
        };
        el.src = loadSrc;
      });

    let img: HTMLImageElement;
    try {
      img = await loadImg(true);
    } catch {
      img = await loadImg(false);
    }

    const maxW = Math.min(256, Math.max(128, Math.round(paperWidthMm * 4)));
    const maxH = 112;
    const iw = img.naturalWidth || img.width || maxW;
    const ih = img.naturalHeight || img.height || maxH;
    const ratio = Math.min(1, maxW / iw, maxH / ih);
    const drawW = Math.max(24, Math.round(iw * ratio));
    const drawH = Math.max(24, Math.round(ih * ratio));
    // Pad width to multiple of 8 pixels for clean ESC/POS GS v 0 alignment
    const widthDots = Math.ceil(drawW / 8) * 8;
    const offsetX = Math.floor((widthDots - drawW) / 2);

    const canvas = document.createElement("canvas");
    canvas.width = widthDots;
    canvas.height = drawH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { pngBase64: "", escPosBytes: new Uint8Array(0) };

    // 1) Inspect pixels BEFORE white compositing so light/white ink on transparent PNG never disappears
    ctx.clearRect(0, 0, widthDots, drawH);
    ctx.drawImage(img, offsetX, 0, drawW, drawH);

    let pngBase64 = "";
    const totalPixels = widthDots * drawH;
    const lums = new Float32Array(totalPixels);

    try {
      const imageData = ctx.getImageData(0, 0, widthDots, drawH);
      const px = imageData.data;

      let opaqueCount = 0;
      let darkOpaqueCount = 0;
      let opaqueLumSum = 0;
      for (let i = 0; i < totalPixels; i++) {
        const idx = i * 4;
        const a = px[idx + 3];
        if (a > 35) {
          const lum = 0.299 * px[idx] + 0.587 * px[idx + 1] + 0.114 * px[idx + 2];
          opaqueCount++;
          opaqueLumSum += lum;
          if (lum < 180) darkOpaqueCount++;
        }
      }
      const isTransparentLightInk =
        opaqueCount > 8 &&
        opaqueCount < totalPixels * 0.92 &&
        darkOpaqueCount < Math.max(6, opaqueCount * 0.08) &&
        opaqueLumSum / opaqueCount > 195;

      let minLum = 255;
      let maxLum = 0;
      for (let i = 0; i < totalPixels; i++) {
        const idx = i * 4;
        const alpha = px[idx + 3] / 255;
        let rawLum = 0.299 * px[idx] + 0.587 * px[idx + 1] + 0.114 * px[idx + 2];
        if (isTransparentLightInk && alpha > 0.12) {
          rawLum = Math.max(0, 255 - rawLum);
        }
        const compLum = rawLum * alpha + 255 * (1 - alpha);
        lums[i] = compLum;
        if (compLum < minLum) minLum = compLum;
        if (compLum > maxLum) maxLum = compLum;
      }

      // 2) Contrast stretch so colorful (orange/green/gold/blue) logos burn rich black on thermal rolls
      const span = maxLum - minLum;
      if (span > 12) {
        for (let i = 0; i < totalPixels; i++) {
          lums[i] = Math.min(255, Math.max(0, ((lums[i] - minLum) / span) * 255));
        }
      }

      // 3) Floyd-Steinberg B&W error-diffusion -> strict #000000 / #FFFFFF
      const monoBits = new Uint8Array(totalPixels);
      for (let y = 0; y < drawH; y++) {
        for (let x = 0; x < widthDots; x++) {
          const i = y * widthDots + x;
          const oldVal = lums[i];
          const newVal = oldVal < 155 ? 0 : 255;
          monoBits[i] = newVal === 0 ? 1 : 0;
          const err = oldVal - newVal;
          if (x + 1 < widthDots) lums[i + 1] += err * (7 / 16);
          if (y + 1 < drawH) {
            if (x > 0) lums[i + widthDots - 1] += err * (3 / 16);
            lums[i + widthDots] += err * (5 / 16);
            if (x + 1 < widthDots) lums[i + widthDots + 1] += err * (1 / 16);
          }

          const idx = i * 4;
          px[idx] = newVal;
          px[idx + 1] = newVal;
          px[idx + 2] = newVal;
          px[idx + 3] = 255;
        }
      }
      ctx.putImageData(imageData, 0, 0);
      pngBase64 = canvas.toDataURL("image/png").replace(/^data:image\/\w+;base64,/, "");

      const widthBytes = widthDots / 8;
      const raster = new Uint8Array(widthBytes * drawH);
      for (let y = 0; y < drawH; y++) {
        for (let x = 0; x < widthDots; x++) {
          if (monoBits[y * widthDots + x] === 1) {
            raster[y * widthBytes + (x >> 3)] |= 1 << (7 - (x & 7));
          }
        }
      }

      const chunks: Uint8Array[] = [new Uint8Array([0x1b, 0x40, 0x1b, 0x61, 0x01])];
      const bandRows = 32;
      for (let y = 0; y < drawH; y += bandRows) {
        const rows = Math.min(bandRows, drawH - y);
        chunks.push(
          new Uint8Array([
            0x1d,
            0x76,
            0x30,
            0x00,
            widthBytes & 0xff,
            (widthBytes >> 8) & 0xff,
            rows & 0xff,
            (rows >> 8) & 0xff,
          ])
        );
        chunks.push(raster.subarray(y * widthBytes, (y + rows) * widthBytes));
      }
      chunks.push(new Uint8Array([0x1b, 0x4a, 0x18, 0x1b, 0x61, 0x00]));

      const totalLen = chunks.reduce((s, c) => s + c.length, 0);
      const escPosBytes = new Uint8Array(totalLen);
      let offset = 0;
      for (const c of chunks) {
        escPosBytes.set(c, offset);
        offset += c.length;
      }
      return { pngBase64, escPosBytes };
    } catch {
      // Fallback when external CORS host taints getImageData
      if (loadSrc.startsWith("data:image/")) {
        return {
          pngBase64: loadSrc.replace(/^data:image\/[\w+.-]+;base64,/, ""),
          escPosBytes: new Uint8Array(0),
        };
      }
      return { pngBase64: "", escPosBytes: new Uint8Array(0) };
    }
  } catch {
    return { pngBase64: "", escPosBytes: new Uint8Array(0) };
  }
}

export async function buildEscPosReceiptBytesWithLogo(
  invoice: InvoiceDTO,
  store: StoreDTO | null,
  widthMode: ThermalWidthMode = "THERMAL_58"
): Promise<Uint8Array> {
  const logoUrl = invoice.store?.logoUrl || store?.logoUrl || null;
  const paperMm = widthMode === "THERMAL_58" ? 56 : 72;
  const [logo, textBytes] = await Promise.all([
    renderStoreLogoForPrint(logoUrl, paperMm),
    Promise.resolve(buildEscPosReceiptBytes(invoice, store, widthMode)),
  ]);
  if (logo.escPosBytes.length === 0) return textBytes;
  const body = stripLeadingEscInit(textBytes);
  const combined = new Uint8Array(logo.escPosBytes.length + body.length);
  combined.set(logo.escPosBytes, 0);
  combined.set(body, logo.escPosBytes.length);
  return combined;
}

export async function printViaWindowsLocalSpooler(opts: {
  printerName: string;
  mode?: "GDI" | "RAW";
  /** Defaults to the one-time saved paper width setting. */
  paperWidthMm?: number;
  invoice?: InvoiceDTO;
  store?: StoreDTO | null;
  testPrint?: boolean;
  /** User confirmed the printer mode after the bridge could not detect it. */
  confirmMode?: boolean;
}): Promise<BridgePrintResult> {
  const paperWidthMm = clampPaperWidthMm(
    opts.paperWidthMm ?? getSavedPaperWidthMm()
  );
  const widthMode = widthModeForPaperMm(paperWidthMm);
  const sampleInvoice: InvoiceDTO = opts.invoice ?? {
    id: "test",
    storeId: opts.store?.id || "store",
    invoiceNo: "TEST-001",
    customerName: "USB Printer Test",
    customerPhone: null,
    customerGstin: null,
    docType: "TAX_INVOICE",
    orderType: "COUNTER",
    subtotal: 100,
    discountType: "FLAT",
    discountValue: 0,
    discountAmount: 0,
    taxAmount: 0,
    roundOff: 0,
    grandTotal: 100,
    paymentMode: "CASH",
    paymentStatus: "PAID",
    paidAmount: 100,
    dueAmount: 0,
    cashPaid: 100,
    upiPaid: 0,
    cardPaid: 0,
    status: "PAID",
    notes: "Test print successful! Ready for billing.",
    createdAt: new Date().toISOString(),
    store: opts.store ?? undefined,
    items: [
      {
        id: "t1",
        productId: "t1",
        productName: `Sample Item (${paperWidthMm}mm Test)`,
        barcode: null,
        size: null,
        color: null,
        unit: "pcs",
        packSize: null,
        hsnCode: null,
        qty: 1,
        costPrice: 80,
        mrp: 100,
        unitPrice: 100,
        discountPct: 0,
        gstRate: 0,
        taxAmount: 0,
        lineTotal: 100,
      },
    ],
  };

  let resolvedName =
    opts.printerName?.trim() || getSavedWindowsPrinter()?.name || "";
  if (!resolvedName) {
    const connected = await autoConnectUsbThermalPrinter({ allowPrompt: true });
    if (!connected.connected || !connected.printerName) {
      return {
        ok: false,
        error:
          connected.error ||
          "USB thermal printer is not connected. Plug in the printer and keep the USB Bridge running.",
      };
    }
    resolvedName = connected.printerName;
  }

  const qrInfo = resolveReceiptQrPayload(sampleInvoice, opts.store ?? null);
  const qrData = qrInfo.payload;
  const qrModules = buildQrModules(qrData);

  // 1. Try local BillBadshah USB Bridge on client laptop (127.0.0.1:9123 — works even from live HTTPS!)
  try {
    const tsplPrinter = isTsplLabelWindowsPrinter(resolvedName);
    if (tsplPrinter) {
      const health = await fetchLocalPrintBridge("/health", { timeoutMs: 4000 })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (health && !health.zpl) {
        return {
          ok: false,
          error:
            "Purana USB Bridge chal raha hai. Printer Setup se naya USB Bridge download karke ek baar chalaiye — paper bachane ke liye print roka gaya.",
        };
      }
    }
    const printWidth: ThermalWidthMode = widthMode;
    const lines = buildPrintReadableLines(
      sampleInvoice,
      opts.store ?? null,
      printWidth,
      paperWidthMm
    );
    const qrStore = sampleInvoice.store ?? opts.store ?? null;
    const activeLogoUrl = qrStore?.logoUrl || opts.store?.logoUrl || null;
    const logoAssets = await renderStoreLogoForPrint(activeLogoUrl, paperWidthMm);
    const rawTextBytes = tsplPrinter
      ? new Uint8Array(0)
      : buildEscPosReceiptBytes(sampleInvoice, opts.store ?? null, printWidth);
    const rawBytes =
      !tsplPrinter && logoAssets.escPosBytes.length > 0
        ? (() => {
            const body = stripLeadingEscInit(rawTextBytes);
            const out = new Uint8Array(logoAssets.escPosBytes.length + body.length);
            out.set(logoAssets.escPosBytes, 0);
            out.set(body, logoAssets.escPosBytes.length);
            return out;
          })()
        : rawTextBytes;
    const bRes = await fetchLocalPrintBridge("/print", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      timeoutMs: 12000,
      body: JSON.stringify({
        printerName: resolvedName,
        mode: opts.mode === "GDI" ? "GDI" : "RAW",
        paperWidthMm,
        paddingXMm: 3.5,
        widthHundredths: Math.round(paperWidthMm / 0.254),
        fontSize: printWidth === "THERMAL_58" ? 7.6 : 8.2,
        rawBase64: uint8ToBase64(rawBytes),
        logoBase64: logoAssets.pngBase64 || undefined,
        lines,
        qrData,
        qrModules,
        invoice: sampleInvoice,
        store: opts.store ?? sampleInvoice.store ?? null,
        confirmMode: Boolean(opts.confirmMode),
      }),
    });
    const bData = await bRes.json().catch(() => null);
    if (bData?.ok) return { ok: true };
    if (bData) {
      return {
        ok: false,
        needsModeConfirm: Boolean(bData.needsModeConfirm),
        error: bData.error || "USB Bridge print failed.",
      };
    }
  } catch {
    // Bridge not running — try Next.js localhost spooler API
  }

  // 2. Fallback to /api/pos/print/local (works only when the Next.js app itself runs on this Windows PC)
  if (isLocalAppHost()) {
    try {
      const qrStore = sampleInvoice.store ?? opts.store ?? null;
      const activeLogoUrl = qrStore?.logoUrl || opts.store?.logoUrl || null;
      const logoAssets = await renderStoreLogoForPrint(activeLogoUrl, paperWidthMm);
      const rawTextBytes = buildEscPosReceiptBytes(
        sampleInvoice,
        opts.store ?? null,
        widthMode
      );
      const rawBytes =
        logoAssets.escPosBytes.length > 0
          ? (() => {
              const body = stripLeadingEscInit(rawTextBytes);
              const out = new Uint8Array(
                logoAssets.escPosBytes.length + body.length
              );
              out.set(logoAssets.escPosBytes, 0);
              out.set(body, logoAssets.escPosBytes.length);
              return out;
            })()
          : rawTextBytes;
      const res = await fetch("/api/pos/print/local", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...opts,
          printerName: resolvedName,
          paperWidthMm,
          format: widthMode,
          rawBase64: uint8ToBase64(rawBytes),
          logoBase64: logoAssets.pngBase64 || undefined,
          qrData,
          qrModules,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || "Windows printer print failed." };
      }
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: "USB Printer Bridge is not running on this laptop.",
      };
    }
  }

  return {
    ok: false,
    error:
      "USB Printer Bridge is not running on this laptop. Download and run BillBadshah-USB-Bridge.bat once.",
  };
}

export function isWebSerialSupported(): boolean {
  if (typeof navigator === "undefined") return false;
  return Boolean((navigator as unknown as SerialNavigatorLike).serial);
}

export function isWebBluetoothSupported(): boolean {
  if (typeof navigator === "undefined") return false;
  return Boolean((navigator as unknown as BleNavigatorLike).bluetooth);
}

export async function getAuthorizedSerialPrinters(): Promise<SerialPortLike[]> {
  if (!isWebSerialSupported()) return [];
  const nav = navigator as unknown as SerialNavigatorLike;
  try {
    return (await nav.serial!.getPorts()) || [];
  } catch {
    return [];
  }
}

export async function getAuthorizedUsbPrinters(): Promise<UsbDeviceLike[]> {
  if (typeof navigator === "undefined") return [];
  const nav = navigator as unknown as UsbNavigatorLike;
  if (!nav.usb?.getDevices) return [];
  try {
    return (await nav.usb.getDevices()) || [];
  } catch {
    return [];
  }
}

export async function isAnyThermalPortAuthorized(): Promise<boolean> {
  const live = await autoConnectUsbThermalPrinter({ allowPrompt: false });
  if (live.connected) return true;
  const [serials, usbs] = await Promise.all([
    getAuthorizedSerialPrinters(),
    getAuthorizedUsbPrinters(),
  ]);
  return serials.length > 0 || usbs.length > 0 || hasActiveBlePrinter().connected;
}

async function writeWebUsbPrinter(dev: UsbDeviceLike, bytes: Uint8Array) {
  await dev.open();
  if (!dev.configuration) {
    await dev.selectConfiguration(1);
  }
  const ifaces = dev.configuration?.interfaces ?? [];
  let targetIface = 0;
  let targetEp = 1;
  outer: for (const iface of ifaces) {
    const alts = iface.alternates ?? (iface.alternate ? [iface.alternate] : []);
    for (const alt of alts) {
      const outEp = alt.endpoints.find(
        (ep) => ep.direction === "out" && ep.type === "bulk"
      );
      if (outEp) {
        targetIface = iface.interfaceNumber;
        targetEp = outEp.endpointNumber;
        if (alt.interfaceClass === 7) break outer;
      }
    }
  }
  await dev.claimInterface(targetIface);
  try {
    for (let i = 0; i < bytes.length; i += 512) {
      await dev.transferOut(targetEp, bytes.slice(i, i + 512));
    }
  } finally {
    try {
      await dev.releaseInterface(targetIface);
    } catch {
      // ignore
    }
    try {
      await dev.close();
    } catch {
      // ignore
    }
  }
}

export async function pairWebUsbPrinter(): Promise<{
  ok: boolean;
  label: string;
  error?: string;
}> {
  if (typeof navigator === "undefined") {
    return { ok: false, label: "", error: "Browser unavailable." };
  }
  const nav = navigator as unknown as UsbNavigatorLike;
  if (!nav.usb?.requestDevice) {
    return { ok: false, label: "", error: "WebUSB requires Chrome / Edge." };
  }
  try {
    const dev = await nav.usb.requestDevice({ filters: [{ classCode: 7 }] });
    await dev.open();
    try {
      if (!dev.configuration) await dev.selectConfiguration(1);
      const iface = dev.configuration?.interfaces?.[0]?.interfaceNumber ?? 0;
      await dev.claimInterface(iface);
      await dev.releaseInterface(iface);
    } finally {
      await dev.close();
    }
    const label =
      [dev.manufacturerName, dev.productName].filter(Boolean).join(" ").trim() ||
      `USB Thermal (${dev.vendorId.toString(16)}:${dev.productId.toString(16)})`;
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_PRINTER_LABEL, label);
    }
    setAutoPrintPrinterEnabled(true);
    return { ok: true, label };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : "";
    const isWinClaimed = /access denied|securityerror|claimed/i.test(rawMsg);
    return {
      ok: false,
      label: "",
      error: isWinClaimed
        ? "Windows already owns this USB Printer driver — click Refresh above and pick it under 'Detected Windows Printers' (or click Print Bill 58mm)!"
        : rawMsg ||
          "WebUSB blocked by Windows USB driver — use 'Detected Windows Printers' above instead.",
    };
  }
}

export function hasActiveBlePrinter(): { connected: boolean; name: string | null } {
  if (activeBleDevice?.gatt?.connected && activeBleChar) {
    return { connected: true, name: activeBleDevice.name || "Bluetooth Printer" };
  }
  return { connected: false, name: null };
}

async function openSerialPortWithFallback(port: SerialPortLike, preferredBaud: number) {
  const candidates = Array.from(new Set([preferredBaud, 9600, 115200, 38400]));
  let lastErr: unknown;
  for (const baud of candidates) {
    try {
      await port.open({ baudRate: baud });
      setSavedBaudRate(baud);
      return;
    } catch (e) {
      // If port was already open in same tab, writable will already exist
      if (port.writable) return;
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Could not open printer serial port");
}

async function writeSerialPort(port: SerialPortLike, bytes: Uint8Array) {
  await openSerialPortWithFallback(port, getSavedBaudRate());
  const writer = port.writable?.getWriter();
  if (!writer) throw new Error("Printer serial port is not writable.");
  try {
    // Write in 512-byte chunks so small printer UART buffers never drop bytes
    for (let i = 0; i < bytes.length; i += 512) {
      await writer.write(bytes.slice(i, i + 512));
    }
  } finally {
    writer.releaseLock();
    try {
      await port.close();
    } catch {
      // Ignore close errors if adapter disconnects
    }
  }
}

export async function pairSerialPrinter(): Promise<{ ok: boolean; label: string; error?: string }> {
  if (!isWebSerialSupported()) {
    return {
      ok: false,
      label: "",
      error: "Web Serial requires Chrome / Edge on desktop.",
    };
  }
  const nav = navigator as unknown as SerialNavigatorLike;
  try {
    const port = await nav.serial!.requestPort();
    await openSerialPortWithFallback(port, getSavedBaudRate());
    try {
      await port.close();
    } catch {
      // ignore
    }
    const info = port.getInfo?.();
    const label = info?.usbVendorId
      ? `USB Printer (${info.usbVendorId.toString(16)}:${(info.usbProductId || 0).toString(16)})`
      : "Paired USB / BT Serial Printer";
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_PRINTER_LABEL, label);
    }
    setAutoPrintPrinterEnabled(true);
    return { ok: true, label };
  } catch (err) {
    return {
      ok: false,
      label: "",
      error: err instanceof Error ? err.message : "Printer pairing cancelled.",
    };
  }
}

async function resolveWritableBleCharacteristic(
  device: BleDeviceLike
): Promise<BleCharacteristicLike | null> {
  if (!device.gatt) return null;
  const server = device.gatt.connected ? device.gatt : await device.gatt.connect();
  const services = server.getPrimaryServices
    ? await server.getPrimaryServices()
    : [];
  for (const svc of services) {
    const chars = await svc.getCharacteristics();
    for (const ch of chars) {
      if (ch.properties?.writeWithoutResponse || ch.properties?.write) {
        return ch;
      }
    }
  }
  for (const uuid of THERMAL_BLE_SERVICES) {
    if (!server.getPrimaryService) continue;
    try {
      const svc = await server.getPrimaryService(uuid);
      const chars = await svc.getCharacteristics();
      for (const ch of chars) {
        if (ch.properties?.writeWithoutResponse || ch.properties?.write) {
          return ch;
        }
      }
    } catch {
      // Try next UUID
    }
  }
  return null;
}

export async function pairBleThermalPrinter(): Promise<{
  ok: boolean;
  label: string;
  error?: string;
}> {
  if (!isWebBluetoothSupported()) {
    return {
      ok: false,
      label: "",
      error: "Web Bluetooth requires Chrome / Edge with Bluetooth ON.",
    };
  }
  const nav = navigator as unknown as BleNavigatorLike;
  try {
    const device = await nav.bluetooth!.requestDevice({
      acceptAllDevices: true,
      optionalServices: THERMAL_BLE_SERVICES,
    });
    const ch = await resolveWritableBleCharacteristic(device);
    if (!ch) {
      return {
        ok: false,
        label: "",
        error:
          "Connected device has no writable thermal print service. Install your printer's Windows Driver or use a USB/BT COM Port.",
      };
    }
    activeBleDevice = device;
    activeBleChar = ch;
    const label = device.name || "Bluetooth Thermal Printer";
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_PRINTER_LABEL, label);
    }
    setAutoPrintPrinterEnabled(true);
    return { ok: true, label };
  } catch (err) {
    return {
      ok: false,
      label: "",
      error: err instanceof Error ? err.message : "Bluetooth pairing cancelled.",
    };
  }
}

async function writeBleCharacteristic(ch: BleCharacteristicLike, bytes: Uint8Array) {
  const chunkSize = 20;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.slice(i, i + chunkSize);
    if (ch.properties?.writeWithoutResponse && ch.writeValueWithoutResponse) {
      await ch.writeValueWithoutResponse(chunk);
    } else if (ch.writeValueWithResponse) {
      await ch.writeValueWithResponse(chunk);
    } else if (ch.writeValue) {
      await ch.writeValue(chunk);
    }
    await new Promise((r) => setTimeout(r, 12));
  }
}

export async function autoPrintToPairedThermalPrinter(
  bytes: Uint8Array
): Promise<{ ok: boolean; via?: "BLE" | "SERIAL" | "USB"; error?: string }> {
  // 1. Try already-connected BLE printer in this session
  if (activeBleDevice) {
    try {
      const ch = activeBleChar || (await resolveWritableBleCharacteristic(activeBleDevice));
      if (ch) {
        activeBleChar = ch;
        await writeBleCharacteristic(ch, bytes);
        return { ok: true, via: "BLE" };
      }
    } catch {
      // Fallback to saved Web Serial port
    }
  }

  // 2. Try previously paired BLE devices if browser supports getDevices()
  const bleNav = navigator as unknown as BleNavigatorLike;
  if (bleNav.bluetooth?.getDevices) {
    try {
      const devices = await bleNav.bluetooth.getDevices();
      if (devices.length > 0) {
        const ch = await resolveWritableBleCharacteristic(devices[0]);
        if (ch) {
          activeBleDevice = devices[0];
          activeBleChar = ch;
          await writeBleCharacteristic(ch, bytes);
          return { ok: true, via: "BLE" };
        }
      }
    } catch {
      // Ignore if Bluetooth device out of range
    }
  }

  // 3. Try permanently remembered Web Serial ports (USB / BT COM Port)
  const ports = await getAuthorizedSerialPrinters();
  if (ports.length > 0) {
    try {
      await writeSerialPort(ports[0], bytes);
      return { ok: true, via: "SERIAL" };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Thermal COM printer did not respond.",
      };
    }
  }

  // 4. Try permanently remembered WebUSB Printer Class devices
  const usbDevices = await getAuthorizedUsbPrinters();
  if (usbDevices.length > 0) {
    try {
      await writeWebUsbPrinter(usbDevices[0], bytes);
      return { ok: true, via: "USB" };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "USB printer claimed by Windows driver — click Print Bill (58mm).",
      };
    }
  }

  return { ok: false, error: "No paired thermal printer found." };
}
