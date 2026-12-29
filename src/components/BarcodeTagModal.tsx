"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Printer, RefreshCw, Ruler, Tag, X } from "lucide-react";
import type { ProductDTO, StoreDTO } from "@/types/pos";
import { BarcodeCanvas } from "@/components/BarcodeCanvas";
import { LabelSizeSetting, useLabelSettings } from "@/components/LabelSizeSetting";
import { ConfirmModal } from "@/components/ConfirmModal";
import { formatINR, generateBarcodeValue } from "@/lib/format";
import { buildLabelRows, renderLabelRow } from "@/lib/label-render";
import {
  type UsbPrinterStatus,
  getSavedWindowsPrinter,
  isTsplLabelWindowsPrinter,
  labelRollWidthMm,
  printLabelsViaBridge,
  subscribeUsbPrinterStatus,
} from "@/lib/thermal-printer";

interface BarcodeTagModalProps {
  product: ProductDTO | null;
  bulkProducts?: ProductDTO[];
  store: StoreDTO | null;
  onClose: () => void;
}

type LabelPreset = "LABEL_PRINTER" | "A4_3COL" | "A4_4COL";

const STORAGE_LABEL_PRESET = "vb_label_preset";
const STORAGE_LABEL_SETTINGS_SAVED = "vb_label_settings";
const MAX_LABEL_COPIES = 500;
const MAX_PREVIEW_ROWS = 24;

function initialPreset(): LabelPreset {
  if (typeof window === "undefined") return "A4_3COL";
  const saved = window.localStorage.getItem(STORAGE_LABEL_PRESET);
  if (saved === "LABEL_PRINTER" || saved === "A4_3COL" || saved === "A4_4COL") {
    return saved;
  }
  const printer = getSavedWindowsPrinter();
  return printer && isTsplLabelWindowsPrinter(printer.name) ? "LABEL_PRINTER" : "A4_3COL";
}

export function BarcodeTagModal({
  product,
  bulkProducts,
  store,
  onClose,
}: BarcodeTagModalProps) {
  const [copies, setCopies] = useState(product ? 6 : 2);
  const [preset, setPreset] = useState<LabelPreset>(initialPreset);
  const [showMrp, setShowMrp] = useState(true);
  const [showStoreName, setShowStoreName] = useState(true);
  const [customBarcode, setCustomBarcode] = useState<string | null>(null);
  const [sizeOpen, setSizeOpen] = useState(
    () =>
      typeof window !== "undefined" &&
      !window.localStorage.getItem(STORAGE_LABEL_SETTINGS_SAVED)
  );
  const [printing, setPrinting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [modeConfirm, setModeConfirm] = useState<{
    message: string;
    rows: Array<{ pngBase64: string; copies: number }>;
  } | null>(null);
  const [printerStatus, setPrinterStatus] = useState<UsbPrinterStatus | null>(null);
  const labelSettings = useLabelSettings();

  useEffect(() => subscribeUsbPrinterStatus(setPrinterStatus), []);

  const isLabelPrinter = preset === "LABEL_PRINTER";
  const maxCopies = isLabelPrinter ? MAX_LABEL_COPIES : 50;

  const itemsToPrint = useMemo(() => {
    if (bulkProducts && bulkProducts.length > 0) return bulkProducts;
    if (product) {
      return customBarcode
        ? [{ ...product, barcode: customBarcode }]
        : [product];
    }
    return [];
  }, [product, bulkProducts, customBarcode]);

  const tags = useMemo(() => {
    const safeCopies = Math.min(50, Math.max(1, copies));
    const expanded: Array<{ product: ProductDTO; key: string }> = [];
    for (const p of itemsToPrint) {
      for (let i = 0; i < safeCopies; i++) {
        expanded.push({ product: p, key: `${p.id}_${i}` });
      }
      if (expanded.length >= 120) break;
    }
    return expanded.slice(0, 120);
  }, [itemsToPrint, copies]);

  const labelRows = useMemo(
    () =>
      buildLabelRows(
        itemsToPrint,
        Math.min(MAX_LABEL_COPIES, Math.max(1, copies)),
        labelSettings.across
      ),
    [itemsToPrint, copies, labelSettings.across]
  );

  const labelRowImages = useMemo(() => {
    if (!isLabelPrinter || typeof document === "undefined") return [];
    return labelRows.slice(0, MAX_PREVIEW_ROWS).map((row) =>
      renderLabelRow(row.products, store, labelSettings, {
        showMrp,
        showStoreName,
      }).toDataURL("image/png")
    );
  }, [isLabelPrinter, labelRows, store, labelSettings, showMrp, showStoreName]);

  if (itemsToPrint.length === 0) return null;

  const isBulk = Boolean(bulkProducts && bulkProducts.length > 1);
  const activeBarcode = customBarcode ?? itemsToPrint[0]?.barcode ?? "";
  const totalLabels = isLabelPrinter
    ? labelRows.reduce((sum, r) => sum + r.copies * r.products.length, 0)
    : tags.length;
  const rollWidthMm = labelRollWidthMm(labelSettings);

  function changePreset(next: LabelPreset) {
    setPreset(next);
    setFeedback(null);
    window.localStorage.setItem(STORAGE_LABEL_PRESET, next);
    if (next !== "LABEL_PRINTER") setCopies((c) => Math.min(50, c));
  }

  async function handlePrint() {
    if (!isLabelPrinter) {
      window.print();
      return;
    }
    setPrinting(true);
    setFeedback(null);
    try {
      const rows = labelRows.map((row) => ({
        pngBase64: renderLabelRow(row.products, store, labelSettings, {
          showMrp,
          showStoreName,
        }).toDataURL("image/png"),
        copies: row.copies,
      }));
      const res = await printLabelsViaBridge({ rows, settings: labelSettings });
      if (res.needsModeConfirm) {
        setModeConfirm({
          message: `${res.error}\n\nConfirm that your printer is in Label mode with a label roll loaded before printing.`,
          rows,
        });
        return;
      }
      setFeedback(
        res.ok
          ? {
              ok: true,
              text: `${totalLabels} label (${labelSettings.widthMm}x${labelSettings.heightMm}mm) printer ko bheje ✓`,
            }
          : { ok: false, text: res.error || "Label print failed." }
      );
    } finally {
      setPrinting(false);
    }
  }

  const gridClass =
    preset === "A4_4COL"
      ? "grid grid-cols-2 gap-2.5 sm:grid-cols-4 print:grid-cols-4 print:gap-2"
      : "grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 print:grid-cols-3 print:gap-2";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <Tag className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-semibold">
                {isBulk
                  ? `Bulk Barcode Sheet (${itemsToPrint.length} Products)`
                  : "Barcode Label & Hang-Tag Studio"}
              </h3>
              <p className="text-[11px] text-slate-300">
                {isBulk
                  ? `${totalLabels} total labels ready to print`
                  : `${itemsToPrint[0].name} (${activeBarcode})`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isBulk && (
              <button
                type="button"
                onClick={() => setCustomBarcode(generateBarcodeValue("890"))}
                className="flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-slate-700 cursor-pointer"
                title="Generate fresh EAN-13 preview barcode"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                New EAN-13
              </button>
            )}

            <select
              value={preset}
              onChange={(e) => changePreset(e.target.value as LabelPreset)}
              className="rounded-lg border border-slate-600 bg-slate-800 px-2 py-1.5 text-xs text-white outline-none"
            >
              <option value="LABEL_PRINTER">Label Printer (USB, exact size)</option>
              <option value="A4_3COL">A4 3-Col Hang Tags</option>
              <option value="A4_4COL">A4 4-Col Stickers</option>
            </select>

            {isLabelPrinter && (
              <button
                type="button"
                onClick={() => setSizeOpen((v) => !v)}
                className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                  sizeOpen
                    ? "border-emerald-500 bg-emerald-900/60 text-emerald-100"
                    : "border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700"
                }`}
              >
                <Ruler className="h-3.5 w-3.5 text-emerald-400" />
                {labelSettings.across > 1 ? `${labelSettings.across}-up ` : ""}
                {labelSettings.widthMm}x{labelSettings.heightMm}mm
              </button>
            )}

            <label className="flex items-center gap-1.5 text-xs text-slate-200">
              Qty:
              <input
                type="number"
                min={1}
                max={maxCopies}
                value={copies}
                onChange={(e) =>
                  setCopies(
                    Math.min(maxCopies, Math.max(1, Number(e.target.value) || 1))
                  )
                }
                className="w-16 rounded-md border border-slate-600 bg-slate-800 px-2 py-1 text-center text-xs text-white outline-none"
              />
            </label>

            <label className="flex items-center gap-1 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={showMrp}
                onChange={(e) => setShowMrp(e.target.checked)}
                className="accent-emerald-500"
              />
              MRP
            </label>

            {isLabelPrinter && (
              <label className="flex items-center gap-1 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showStoreName}
                  onChange={(e) => setShowStoreName(e.target.checked)}
                  className="accent-emerald-500"
                />
                Store
              </label>
            )}

            <button
              type="button"
              onClick={() => void handlePrint()}
              disabled={printing}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {printing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Printer className="h-4 w-4" />
              )}
              Print ({totalLabels})
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {isLabelPrinter && (
          <div className="no-print space-y-2 border-b border-slate-200 bg-white px-4 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-bold ${
                  printerStatus?.connected
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-rose-100 text-rose-700"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    printerStatus?.connected ? "bg-emerald-500" : "bg-rose-500"
                  }`}
                />
                {printerStatus?.connected
                  ? `Connected: ${printerStatus.printerName}`
                  : "Label printer connected nahi hai — printer ON karke USB lagaiye"}
              </span>
              {feedback && (
                <span
                  className={`font-semibold ${
                    feedback.ok ? "text-emerald-700" : "text-rose-600"
                  }`}
                >
                  {feedback.text}
                </span>
              )}
            </div>
            {sizeOpen && <LabelSizeSetting />}
          </div>
        )}

        <div className="flex-1 overflow-y-auto bg-slate-100 p-5">
          {isLabelPrinter ? (
            <div className="no-print space-y-3">
              <p className="text-center text-[11px] font-semibold text-slate-500">
                Exact print preview — {rollWidthMm}mm roll,{" "}
                {labelSettings.widthMm}x{labelSettings.heightMm}mm label, gap{" "}
                {labelSettings.gapMm}mm
              </p>
              {labelRowImages.map((src, idx) => (
                <div key={idx} className="flex items-center justify-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt={`Label row ${idx + 1}`}
                    className="rounded-sm border border-slate-300 bg-white shadow-sm"
                    style={{
                      width: `${rollWidthMm * 4.2}px`,
                      imageRendering: "pixelated",
                    }}
                  />
                  <span className="w-12 text-xs font-bold text-slate-600">
                    x{labelRows[idx].copies}
                  </span>
                </div>
              ))}
              {labelRows.length > MAX_PREVIEW_ROWS && (
                <p className="text-center text-[11px] text-slate-500">
                  + {labelRows.length - MAX_PREVIEW_ROWS} more rows will print
                </p>
              )}
            </div>
          ) : (
            <div id="printable-area" className={gridClass}>
              {tags.map(({ product: item, key }) => (
                <div
                  key={key}
                  className={`flex flex-col items-center justify-between rounded-lg border border-dashed border-slate-400 bg-white text-center text-slate-900 ${
                    preset === "A4_4COL" ? "p-2" : "p-3"
                  }`}
                >
                  <div className="w-full border-b border-slate-200 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-700 truncate">
                    {store?.name || "BillBadshah Retail"}
                  </div>
                  <div className="mt-1 line-clamp-1 text-xs font-bold text-slate-900">
                    {item.name}
                  </div>
                  <div className="mt-0.5 text-[10px] font-medium text-slate-600">
                    {[
                      item.packSize ? item.packSize : null,
                      item.size ? `Size: ${item.size}` : null,
                      item.color ? item.color : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || item.sku}
                  </div>

                  <div className="my-1 flex items-baseline gap-2">
                    {showMrp && item.mrp > item.sellingPrice && (
                      <span className="text-[10px] text-slate-400 line-through tabular-nums">
                        MRP {formatINR(item.mrp)}
                      </span>
                    )}
                    <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                      {formatINR(item.sellingPrice)}
                    </span>
                  </div>

                  <BarcodeCanvas
                    value={item.barcode}
                    height={preset === "A4_4COL" ? 28 : 34}
                    width={preset === "A4_4COL" ? 1.15 : 1.35}
                    fontSize={preset === "A4_4COL" ? 9 : 10}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(modeConfirm)}
        title="Confirm Label Printer Mode"
        message={modeConfirm?.message ?? ""}
        confirmLabel="Yes, Print Labels"
        cancelLabel="Cancel"
        variant="warning"
        busy={printing}
        onCancel={() => setModeConfirm(null)}
        onConfirm={async () => {
          if (!modeConfirm) return;
          setPrinting(true);
          try {
            const res = await printLabelsViaBridge({
              rows: modeConfirm.rows,
              settings: labelSettings,
              confirmMode: true,
            });
            setFeedback(
              res.ok
                ? {
                    ok: true,
                    text: `${totalLabels} label (${labelSettings.widthMm}x${labelSettings.heightMm}mm) printer ko bheje ✓`,
                  }
                : { ok: false, text: res.error || "Label print failed" }
            );
            setModeConfirm(null);
          } finally {
            setPrinting(false);
          }
        }}
      />
    </div>
  );
}
