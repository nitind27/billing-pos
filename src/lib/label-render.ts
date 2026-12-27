import JsBarcode from "jsbarcode";
import type { ProductDTO, StoreDTO } from "@/types/pos";
import type { LabelPrintSettings } from "@/lib/thermal-printer";
import { labelRollWidthMm } from "@/lib/thermal-printer";

/** 203 dpi thermal heads: 8 dots per mm. */
export const LABEL_DOTS_PER_MM = 8;
const FONT_FAMILY = "Arial, 'Segoe UI', sans-serif";

export interface LabelContentOptions {
  showMrp: boolean;
  showStoreName: boolean;
}

export interface LabelRow {
  products: ProductDTO[];
  copies: number;
}

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

function rupees(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return `₹${Number.isInteger(rounded) ? rounded : rounded.toFixed(2)}`;
}

function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  size: number,
  weight: "bold" | "normal",
  minSize: number
): { text: string; size: number } {
  let s = size;
  ctx.font = `${weight} ${s}px ${FONT_FAMILY}`;
  while (ctx.measureText(text).width > maxWidth && s > minSize) {
    s -= 1;
    ctx.font = `${weight} ${s}px ${FONT_FAMILY}`;
  }
  if (ctx.measureText(text).width <= maxWidth) return { text, size: s };
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return { text: `${cut.trimEnd()}…`, size: s };
}

function drawBarcode(
  ctx: CanvasRenderingContext2D,
  value: string,
  centerX: number,
  top: number,
  maxWidth: number,
  maxHeight: number,
  fontSize: number
) {
  if (!value || maxHeight < 20) return;
  const textBlock = fontSize + 2;
  const barHeight = Math.max(16, maxHeight - textBlock);
  for (const moduleWidth of [3, 2, 1]) {
    const c = document.createElement("canvas");
    try {
      JsBarcode(c, value, {
        format: "CODE128",
        width: moduleWidth,
        height: barHeight,
        displayValue: true,
        fontSize,
        font: "Arial",
        fontOptions: "bold",
        textMargin: 1,
        margin: 0,
        background: "#ffffff",
        lineColor: "#000000",
      });
    } catch {
      return;
    }
    if (c.width <= maxWidth || moduleWidth === 1) {
      const drawW = Math.min(c.width, maxWidth);
      const drawH = Math.min(c.height, maxHeight);
      ctx.drawImage(c, Math.round(centerX - drawW / 2), Math.round(top), drawW, drawH);
      return;
    }
  }
}

function drawSingleLabel(
  ctx: CanvasRenderingContext2D,
  x0: number,
  product: ProductDTO,
  store: StoreDTO | null,
  settings: LabelPrintSettings,
  opts: LabelContentOptions
) {
  const w = Math.round(settings.widthMm * LABEL_DOTS_PER_MM);
  const h = Math.round(settings.heightMm * LABEL_DOTS_PER_MM);
  const pad = clamp(Math.round(Math.min(w, h) * 0.04), 6, 16);
  const innerW = w - pad * 2;
  const cx = x0 + w / 2;

  const storeSize = Math.round(clamp(h * 0.075, 12, 22));
  const nameSize = Math.round(clamp(h * 0.1, 14, 30));
  const detailSize = Math.round(clamp(h * 0.07, 12, 20));
  const priceSize = Math.round(clamp(h * 0.115, 16, 36));
  const codeSize = Math.round(clamp(h * 0.065, 11, 18));
  const minBarcode = Math.round(clamp(h * 0.28, 40, 140));

  const detail =
    [product.packSize, product.size ? `Size: ${product.size}` : null, product.color]
      .filter(Boolean)
      .join(" · ") || "";
  const showStore =
    opts.showStoreName && Boolean(store?.name) && h >= 20 * LABEL_DOTS_PER_MM;
  let showDetail = Boolean(detail) && h >= 25 * LABEL_DOTS_PER_MM;

  const textHeight = () =>
    (showStore ? storeSize + 4 : 0) +
    nameSize + 4 +
    (showDetail ? detailSize + 3 : 0) +
    priceSize + 4;
  if (h - pad * 2 - textHeight() < minBarcode) showDetail = false;

  ctx.fillStyle = "#000000";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  let y = pad;

  if (showStore && store?.name) {
    const f = fitFont(ctx, store.name.toUpperCase(), innerW, storeSize, "bold", 10);
    ctx.fillText(f.text, cx, y);
    y += storeSize + 2;
    ctx.fillRect(x0 + pad, y, innerW, 1);
    y += 3;
  }

  const name = fitFont(ctx, product.name, innerW, nameSize, "bold", 12);
  ctx.fillText(name.text, cx, y);
  y += nameSize + 4;

  if (showDetail) {
    const f = fitFont(ctx, detail, innerW, detailSize, "normal", 10);
    ctx.fillText(f.text, cx, y);
    y += detailSize + 3;
  }

  const price = rupees(product.sellingPrice);
  const mrp =
    opts.showMrp && product.mrp > product.sellingPrice ? `MRP ${rupees(product.mrp)}` : "";
  ctx.font = `bold ${priceSize}px ${FONT_FAMILY}`;
  const priceW = ctx.measureText(price).width;
  const mrpSize = Math.round(priceSize * 0.62);
  ctx.font = `normal ${mrpSize}px ${FONT_FAMILY}`;
  const mrpW = mrp ? ctx.measureText(mrp).width : 0;
  const gap = mrp ? 10 : 0;
  if (mrp && priceW + gap + mrpW <= innerW) {
    const startX = cx - (priceW + gap + mrpW) / 2;
    ctx.textAlign = "left";
    const mrpY = y + Math.round((priceSize - mrpSize) * 0.6);
    ctx.fillText(mrp, startX, mrpY);
    ctx.fillRect(startX, mrpY + Math.round(mrpSize * 0.55), mrpW, 2);
    ctx.font = `bold ${priceSize}px ${FONT_FAMILY}`;
    ctx.fillText(price, startX + mrpW + gap, y);
    ctx.textAlign = "center";
  } else {
    const f = fitFont(ctx, price, innerW, priceSize, "bold", 12);
    ctx.fillText(f.text, cx, y);
  }
  y += priceSize + 4;

  drawBarcode(ctx, product.barcode, cx, y, innerW, h - pad - y, codeSize);
}

/** Renders one printer row (1–3 labels side by side) as a pure black/white canvas. */
export function renderLabelRow(
  products: ProductDTO[],
  store: StoreDTO | null,
  settings: LabelPrintSettings,
  opts: LabelContentOptions
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil((labelRollWidthMm(settings) * LABEL_DOTS_PER_MM) / 8) * 8;
  canvas.height = Math.round(settings.heightMm * LABEL_DOTS_PER_MM);
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;

  products.slice(0, settings.across).forEach((p, i) => {
    const x0 = Math.round(i * (settings.widthMm + settings.acrossGapMm) * LABEL_DOTS_PER_MM);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, 0, Math.round(settings.widthMm * LABEL_DOTS_PER_MM), canvas.height);
    ctx.clip();
    drawSingleLabel(ctx, x0, p, store, settings, opts);
    ctx.restore();
  });

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
    const v = lum < 150 ? 0 : 255;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Groups label slots into printer rows; identical consecutive rows become one row with copies. */
export function buildLabelRows(
  items: ProductDTO[],
  copiesPerItem: number,
  across: number,
  maxLabels = 1000
): LabelRow[] {
  const slots: ProductDTO[] = [];
  for (const p of items) {
    for (let i = 0; i < copiesPerItem && slots.length < maxLabels; i++) slots.push(p);
  }
  const rows: LabelRow[] = [];
  for (let i = 0; i < slots.length; i += across) {
    const products = slots.slice(i, i + across);
    const prev = rows[rows.length - 1];
    if (
      prev &&
      prev.products.length === products.length &&
      prev.products.every((p, idx) => p.id === products[idx].id && p.barcode === products[idx].barcode)
    ) {
      prev.copies += 1;
    } else {
      rows.push({ products, copies: 1 });
    }
  }
  return rows;
}
