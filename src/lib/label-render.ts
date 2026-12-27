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
  return { text: ellipsize(ctx, text, maxWidth), size: s };
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut.trimEnd()}…`;
}

/** Word-wraps with the current ctx font; the last line gets an ellipsis if text remains. */
function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  if (maxLines <= 1) return [ellipsize(ctx, text.trim(), maxWidth)];
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (let i = 0; i < words.length; i++) {
    const next = cur ? `${cur} ${words[i]}` : words[i];
    if (!cur || ctx.measureText(next).width <= maxWidth) {
      cur = next;
      continue;
    }
    lines.push(cur);
    if (lines.length === maxLines - 1) {
      cur = words.slice(i).join(" ");
      break;
    }
    cur = words[i];
  }
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines).map((l) => ellipsize(ctx, l, maxWidth));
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
  // Keep ~2mm clear at the sides and ~1.5mm top/bottom so slight roll drift never clips text.
  const padX = clamp(Math.round(w * 0.04), 10, 16);
  const padY = clamp(Math.round(h * 0.05), 8, 14);
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;
  const cx = x0 + w / 2;

  const storeSize = Math.round(clamp(h * 0.075, 12, 22));
  const nameSize = Math.round(clamp(h * 0.09, 14, 28));
  const detailSize = Math.round(clamp(h * 0.07, 12, 20));
  const priceSize = Math.round(clamp(h * 0.12, 16, 36));
  const codeSize = Math.round(clamp(h * 0.065, 11, 18));
  const hasBarcode = Boolean(product.barcode);
  const minBarcode = hasBarcode ? Math.round(clamp(h * 0.28, 44, 140)) : 0;

  const detail =
    [
      product.brand,
      product.packSize,
      product.size ? `Size: ${product.size}` : null,
      product.color,
    ]
      .filter(Boolean)
      .join(" · ") || (product.sku ? `SKU: ${product.sku}` : "");
  const storeName = opts.showStoreName ? store?.name?.trim() || "" : "";

  const layouts = [
    { store: true, nameLines: 2, detail: true },
    { store: true, nameLines: 1, detail: true },
    { store: false, nameLines: 2, detail: true },
    { store: false, nameLines: 1, detail: true },
    { store: false, nameLines: 1, detail: false },
  ];
  ctx.font = `bold ${nameSize}px ${FONT_FAMILY}`;
  const measure = (l: (typeof layouts)[number]) => {
    const nameLines = wrapLines(ctx, product.name, innerW, l.nameLines);
    const showStore = l.store && Boolean(storeName);
    const showDetail = l.detail && Boolean(detail);
    const textH =
      (showStore ? storeSize + 5 : 0) +
      nameLines.length * (nameSize + 2) +
      2 +
      (showDetail ? detailSize + 3 : 0) +
      priceSize +
      4;
    return { nameLines, showStore, showDetail, fits: innerH - textH >= minBarcode };
  };
  let plan = measure(layouts[layouts.length - 1]);
  for (const l of layouts) {
    const m = measure(l);
    if (m.fits) {
      plan = m;
      break;
    }
  }

  ctx.fillStyle = "#000000";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  let y = padY;

  if (plan.showStore) {
    const f = fitFont(ctx, storeName.toUpperCase(), innerW, storeSize, "bold", 10);
    ctx.fillText(f.text, cx, y);
    y += storeSize + 2;
    ctx.fillRect(x0 + padX, y, innerW, 1);
    y += 3;
  }

  ctx.font = `bold ${nameSize}px ${FONT_FAMILY}`;
  for (const line of plan.nameLines) {
    ctx.fillText(line, cx, y);
    y += nameSize + 2;
  }
  y += 2;

  if (plan.showDetail) {
    const f = fitFont(ctx, detail, innerW, detailSize, "normal", 10);
    ctx.fillText(f.text, cx, y);
    y += detailSize + 3;
  }

  const discounted = product.mrp > product.sellingPrice;
  const price =
    opts.showMrp && !discounted && product.mrp > 0
      ? `MRP ${rupees(product.sellingPrice)}`
      : rupees(product.sellingPrice);
  const mrp = opts.showMrp && discounted ? `MRP ${rupees(product.mrp)}` : "";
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

  drawBarcode(ctx, product.barcode, cx, y, innerW, h - padY - y, codeSize);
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
