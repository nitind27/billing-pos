"use client";

import { useState } from "react";
import { Printer, Tag, X } from "lucide-react";
import type { ProductDTO, StoreDTO } from "@/types/pos";
import { BarcodeCanvas } from "@/components/BarcodeCanvas";
import { formatINR } from "@/lib/format";

interface BarcodeTagModalProps {
  product: ProductDTO | null;
  store: StoreDTO | null;
  onClose: () => void;
}

export function BarcodeTagModal({
  product,
  store,
  onClose,
}: BarcodeTagModalProps) {
  const [copies, setCopies] = useState(6);

  if (!product) return null;

  const tags = Array.from({ length: Math.min(24, Math.max(1, copies)) });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <Tag className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-semibold">
                Clothing Hang-Tag &amp; Barcode Sticker Printer
              </h3>
              <p className="text-[11px] text-slate-300">
                {product.name} ({product.barcode})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-slate-200">
              Copies:
              <input
                type="number"
                min={1}
                max={24}
                value={copies}
                onChange={(e) =>
                  setCopies(Math.min(24, Math.max(1, Number(e.target.value) || 1)))
                }
                className="w-16 rounded-md border border-slate-600 bg-slate-800 px-2 py-1 text-center text-xs text-white outline-none"
              />
            </label>

            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Printer className="h-4 w-4" />
              Print Labels
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-100 p-5">
          <div
            id="printable-area"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 print:grid-cols-3 print:gap-2"
          >
            {tags.map((_, idx) => (
              <div
                key={idx}
                className="flex flex-col items-center justify-between rounded-lg border border-dashed border-slate-400 bg-white p-3 text-center text-slate-900"
              >
                <div className="w-full border-b border-slate-200 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-700">
                  {store?.name || "VastraBill Retail"}
                </div>
                <div className="mt-1.5 line-clamp-1 text-xs font-bold text-slate-900">
                  {product.name}
                </div>
                <div className="mt-0.5 text-[10px] font-medium text-slate-600">
                  {[
                    product.packSize ? product.packSize : null,
                    product.size ? `Size: ${product.size}` : null,
                    product.color ? product.color : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || product.sku}
                </div>

                <div className="my-1.5 flex items-baseline gap-2">
                  {product.mrp > product.sellingPrice && (
                    <span className="text-[10px] text-slate-400 line-through tabular-nums">
                      MRP {formatINR(product.mrp)}
                    </span>
                  )}
                  <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                    {formatINR(product.sellingPrice)}
                  </span>
                </div>

                <BarcodeCanvas
                  value={product.barcode}
                  height={34}
                  width={1.35}
                  fontSize={10}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
