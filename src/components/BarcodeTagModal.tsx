"use client";

import { useMemo, useState } from "react";
import { Printer, RefreshCw, Tag, X } from "lucide-react";
import type { ProductDTO, StoreDTO } from "@/types/pos";
import { BarcodeCanvas } from "@/components/BarcodeCanvas";
import { formatINR, generateBarcodeValue } from "@/lib/format";

interface BarcodeTagModalProps {
  product: ProductDTO | null;
  bulkProducts?: ProductDTO[];
  store: StoreDTO | null;
  onClose: () => void;
}

type LabelPreset = "A4_3COL" | "A4_4COL" | "THERMAL_ROLL";

export function BarcodeTagModal({
  product,
  bulkProducts,
  store,
  onClose,
}: BarcodeTagModalProps) {
  const [copies, setCopies] = useState(product ? 6 : 2);
  const [preset, setPreset] = useState<LabelPreset>("A4_3COL");
  const [showMrp, setShowMrp] = useState(true);
  const [customBarcode, setCustomBarcode] = useState<string | null>(null);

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

  if (itemsToPrint.length === 0) return null;

  const isBulk = Boolean(bulkProducts && bulkProducts.length > 1);
  const activeBarcode = customBarcode ?? itemsToPrint[0]?.barcode ?? "";

  const gridClass =
    preset === "THERMAL_ROLL"
      ? "grid grid-cols-1 max-w-[260px] mx-auto gap-3 print:max-w-none print:grid-cols-1"
      : preset === "A4_4COL"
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
                  ? `${tags.length} total labels ready to print`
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
              onChange={(e) => setPreset(e.target.value as LabelPreset)}
              className="rounded-lg border border-slate-600 bg-slate-800 px-2 py-1.5 text-xs text-white outline-none"
            >
              <option value="A4_3COL">A4 3-Col Hang Tags</option>
              <option value="A4_4COL">A4 4-Col Stickers</option>
              <option value="THERMAL_ROLL">Thermal Roll (1-Up)</option>
            </select>

            <label className="flex items-center gap-1.5 text-xs text-slate-200">
              Qty:
              <input
                type="number"
                min={1}
                max={50}
                value={copies}
                onChange={(e) =>
                  setCopies(
                    Math.min(50, Math.max(1, Number(e.target.value) || 1))
                  )
                }
                className="w-14 rounded-md border border-slate-600 bg-slate-800 px-2 py-1 text-center text-xs text-white outline-none"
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

            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Print ({tags.length})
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

        <div className="flex-1 overflow-y-auto bg-slate-100 p-5">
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
        </div>
      </div>
    </div>
  );
}
