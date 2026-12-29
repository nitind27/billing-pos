"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Crosshair, Loader2, Ruler } from "lucide-react";
import { ConfirmModal } from "@/components/ConfirmModal";
import {
  LABEL_MAX_ROLL_WIDTH_MM,
  LABEL_SETTINGS_CHANGE_EVENT,
  LABEL_SIZE_PRESETS,
  type LabelPrintSettings,
  calibrateLabelPrinter,
  getSavedLabelSettings,
  labelRollWidthMm,
  normalizeLabelSettings,
  setSavedLabelSettings,
} from "@/lib/thermal-printer";

export function useLabelSettings(): LabelPrintSettings {
  const [settings, setSettings] = useState(() => getSavedLabelSettings());
  useEffect(() => {
    const onChange = (e: Event) => {
      const next = (e as CustomEvent<LabelPrintSettings>).detail;
      setSettings(next ?? getSavedLabelSettings());
    };
    window.addEventListener(LABEL_SETTINGS_CHANGE_EVENT, onChange);
    return () => window.removeEventListener(LABEL_SETTINGS_CHANGE_EVENT, onChange);
  }, []);
  return settings;
}

interface LabelSizeSettingProps {
  onSaved?: (settings: LabelPrintSettings) => void;
}

type DraftField =
  | "widthMm"
  | "heightMm"
  | "gapMm"
  | "acrossGapMm"
  | "density"
  | "offsetXMm"
  | "offsetYMm";

function toDraft(s: LabelPrintSettings): Record<DraftField, string> {
  return {
    widthMm: String(s.widthMm),
    heightMm: String(s.heightMm),
    gapMm: String(s.gapMm),
    acrossGapMm: String(s.acrossGapMm),
    density: String(s.density),
    offsetXMm: String(s.offsetXMm),
    offsetYMm: String(s.offsetYMm),
  };
}

export function LabelSizeSetting({ onSaved }: LabelSizeSettingProps) {
  const saved = useLabelSettings();
  const [draft, setDraft] = useState<Record<DraftField, string>>(() => toDraft(saved));
  const [across, setAcross] = useState<1 | 2 | 3>(saved.across);
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  const [calibrating, setCalibrating] = useState(false);
  const [calibrateConfirmMsg, setCalibrateConfirmMsg] = useState<string | null>(null);

  function toSettings(over?: Partial<LabelPrintSettings>): LabelPrintSettings {
    return normalizeLabelSettings({
      widthMm: Number(draft.widthMm),
      heightMm: Number(draft.heightMm),
      gapMm: Number(draft.gapMm),
      acrossGapMm: Number(draft.acrossGapMm),
      density: Number(draft.density),
      offsetXMm: Number(draft.offsetXMm),
      offsetYMm: Number(draft.offsetYMm),
      across,
      ...over,
    });
  }

  function save(over?: Partial<LabelPrintSettings>) {
    const next = setSavedLabelSettings(toSettings(over));
    setDraft(toDraft(next));
    setAcross(next.across);
    setFlash({ ok: true, text: "Saved" });
    window.setTimeout(() => setFlash(null), 2200);
    onSaved?.(next);
  }

  async function handleCalibrate() {
    setCalibrating(true);
    setFlash(null);
    const res = await calibrateLabelPrinter();
    if (res.needsModeConfirm) {
      setCalibrating(false);
      setCalibrateConfirmMsg(
        `${res.error}\n\nConfirm that your printer is in Label mode to run roll calibration.`
      );
      return;
    }
    setCalibrating(false);
    setFlash(
      res.ok
        ? { ok: true, text: "Calibrate bheja — printer 2-3 label feed karke gap seekh lega" }
        : { ok: false, text: res.error || "Calibrate failed" }
    );
  }

  const preview = toSettings();
  const rollWidth = labelRollWidthMm(preview);
  const isActivePreset = (p: (typeof LABEL_SIZE_PRESETS)[number]) =>
    saved.widthMm === p.widthMm &&
    saved.heightMm === p.heightMm &&
    saved.across === p.across &&
    (p.gapMm === 0) === (saved.gapMm === 0);

  const numberInput = (field: DraftField, label: string, step = "0.5") => (
    <label className="flex flex-col gap-0.5">
      <span className="text-[10px] font-semibold text-slate-500">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        step={step}
        value={draft[field]}
        onChange={(e) => setDraft((d) => ({ ...d, [field]: e.target.value }))}
        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-bold text-slate-900 outline-none focus:border-emerald-600"
      />
    </label>
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
          <Ruler className="h-3.5 w-3.5 text-emerald-600" />
          Label Size (1-time setting)
        </div>
        {flash && (
          <span
            className={`inline-flex items-center gap-1 text-[10.5px] font-bold ${
              flash.ok ? "text-emerald-700" : "text-rose-600"
            }`}
          >
            {flash.ok && <CheckCircle2 className="h-3.5 w-3.5" />}
            {flash.text}
          </span>
        )}
      </div>

      <div className="mb-2 flex flex-wrap gap-1">
        {LABEL_SIZE_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setAcross(p.across as 1 | 2 | 3);
              save({
                widthMm: p.widthMm,
                heightMm: p.heightMm,
                across: p.across as 1 | 2 | 3,
                gapMm: p.gapMm,
              });
            }}
            className={`rounded-lg px-2 py-1 font-bold cursor-pointer ${
              isActivePreset(p)
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:border-emerald-300"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {numberInput("widthMm", "Width (mm)")}
        {numberInput("heightMm", "Height (mm)")}
        {numberInput("gapMm", "Gap (mm)")}
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] font-semibold text-slate-500">Labels / row</span>
          <select
            value={across}
            onChange={(e) => setAcross(Number(e.target.value) as 1 | 2 | 3)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-bold text-slate-900 outline-none focus:border-emerald-600"
          >
            <option value={1}>1</option>
            <option value={2}>2</option>
            <option value={3}>3</option>
          </select>
        </label>
        {across > 1 && numberInput("acrossGapMm", "Side gap (mm)")}
        {numberInput("density", "Darkness 1-15", "1")}
        {numberInput("offsetXMm", "Right shift (mm)")}
        {numberInput("offsetYMm", "Down shift (mm)")}
      </div>
      <p className="mt-1 text-[10px] leading-snug text-slate-500">
        Print label par left/right ya upar/neeche khiska ho to shift set karke Save karein
        (Right 0–15mm, Down −5 se +5mm).
      </p>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10.5px] leading-snug text-slate-600">
          Roll width: <strong>{rollWidth}mm</strong> (max {LABEL_MAX_ROLL_WIDTH_MM}mm).{" "}
          <strong>3 inch / 2 inch roll</strong> = plain roll (gap 0), har tag utni{" "}
          <strong>Height</strong> ka niklega. Label/tag print ke liye printer{" "}
          <strong>Label (EZD) mode</strong> me rakhein.
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={calibrating}
            onClick={() => void handleCalibrate()}
            title="Naya label roll lagane ke baad ek baar karein"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
          >
            {calibrating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Crosshair className="h-3.5 w-3.5 text-emerald-600" />
            )}
            Calibrate
          </button>
          <button
            type="button"
            onClick={() => save()}
            className="rounded-lg bg-emerald-600 px-3 py-1 font-bold text-white hover:bg-emerald-700 cursor-pointer"
          >
            Save Size
          </button>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(calibrateConfirmMsg)}
        title="Confirm Label Printer Mode"
        message={calibrateConfirmMsg ?? ""}
        confirmLabel="Yes, Calibrate"
        cancelLabel="Cancel"
        variant="warning"
        busy={calibrating}
        onCancel={() => setCalibrateConfirmMsg(null)}
        onConfirm={async () => {
          setCalibrating(true);
          try {
            const res = await calibrateLabelPrinter({ confirmMode: true });
            setFlash(
              res.ok
                ? { ok: true, text: "Calibrate bheja — printer 2-3 label feed karke gap seekh lega" }
                : { ok: false, text: res.error || "Calibrate failed" }
            );
            setCalibrateConfirmMsg(null);
          } finally {
            setCalibrating(false);
          }
        }}
      />
    </div>
  );
}
