"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Ruler } from "lucide-react";
import {
  PAPER_WIDTH_CHANGE_EVENT,
  PAPER_WIDTH_MAX_MM,
  PAPER_WIDTH_MIN_MM,
  PAPER_WIDTH_PRESETS,
  clampPaperWidthMm,
  formatPaperWidthLabel,
  getSavedPaperWidthMm,
  setSavedPaperWidthMm,
} from "@/lib/thermal-printer";

export function usePaperWidthMm(): number {
  const [widthMm, setWidthMm] = useState(() => getSavedPaperWidthMm());
  useEffect(() => {
    const onChange = (e: Event) => {
      const next = (e as CustomEvent<number>).detail;
      setWidthMm(typeof next === "number" ? next : getSavedPaperWidthMm());
    };
    window.addEventListener(PAPER_WIDTH_CHANGE_EVENT, onChange);
    return () => window.removeEventListener(PAPER_WIDTH_CHANGE_EVENT, onChange);
  }, []);
  return widthMm;
}

interface PaperSizeSettingProps {
  onSaved?: (widthMm: number) => void;
}

export function PaperSizeSetting({ onSaved }: PaperSizeSettingProps) {
  const widthMm = usePaperWidthMm();
  const isPreset = PAPER_WIDTH_PRESETS.some((p) => p.widthMm === widthMm);
  const [customOpen, setCustomOpen] = useState(!isPreset);
  const [customValue, setCustomValue] = useState(String(widthMm));
  const [savedFlash, setSavedFlash] = useState(false);

  function save(mm: number) {
    const next = setSavedPaperWidthMm(mm);
    setCustomValue(String(next));
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 2200);
    onSaved?.(next);
  }

  const customNumber = Number(customValue);
  const customValid =
    Number.isFinite(customNumber) &&
    customNumber >= PAPER_WIDTH_MIN_MM &&
    customNumber <= PAPER_WIDTH_MAX_MM;

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-slate-700">
          <Ruler className="h-3.5 w-3.5 text-emerald-600" />
          Bill Paper Size (1-time setting)
        </div>
        {savedFlash && (
          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Saved
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1">
        {PAPER_WIDTH_PRESETS.map((p) => {
          const active = widthMm === p.widthMm && !customOpen;
          return (
            <button
              key={p.widthMm}
              type="button"
              onClick={() => {
                setCustomOpen(false);
                save(p.widthMm);
              }}
              className={`rounded-lg px-1 py-1.5 font-bold leading-tight cursor-pointer ${
                active
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:border-emerald-300"
              }`}
            >
              {p.label}
              <span className="block text-[10px] font-semibold opacity-80">
                {p.hint}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setCustomOpen(true)}
          className={`rounded-lg px-1 py-1.5 font-bold leading-tight cursor-pointer ${
            customOpen
              ? "bg-slate-900 text-white"
              : "border border-slate-200 bg-white text-slate-700 hover:border-emerald-300"
          }`}
        >
          Custom
          <span className="block text-[10px] font-semibold opacity-80">
            {PAPER_WIDTH_MIN_MM}–{PAPER_WIDTH_MAX_MM}mm
          </span>
        </button>
      </div>

      {customOpen && (
        <div className="mt-1.5 flex items-center gap-1.5">
          <input
            type="number"
            inputMode="numeric"
            min={PAPER_WIDTH_MIN_MM}
            max={PAPER_WIDTH_MAX_MM}
            value={customValue}
            onChange={(e) => setCustomValue(e.target.value)}
            className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 font-bold outline-none focus:border-emerald-600"
          />
          <span className="font-semibold text-slate-600">mm print width</span>
          <button
            type="button"
            disabled={!customValid}
            onClick={() => save(clampPaperWidthMm(customNumber))}
            className="ml-auto rounded-lg bg-emerald-600 px-3 py-1 font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
          >
            Save
          </button>
        </div>
      )}

      <p className="mt-1.5 text-[10.5px] leading-snug text-slate-600">
        Har bill <strong>{formatPaperWidthLabel(widthMm)}</strong> me print
        hoga. Length automatic hai — bill jitna lamba, utna hi paper. Plain
        bill roll ke liye printer ko <strong>Receipt (ESC) mode</strong> me
        rakhein.
      </p>
    </div>
  );
}
