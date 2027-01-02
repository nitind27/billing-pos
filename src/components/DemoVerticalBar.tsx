"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Layers, Loader2 } from "lucide-react";

const VERTICAL_OPTIONS = [
  { code: "ALL_PANELS", label: "All Modules" },
  { code: "GROCERY", label: "Grocery / Kirana" },
  { code: "CLOTH_RETAIL", label: "Garments / Cloth" },
  { code: "RESTAURANT_CAFE", label: "Restaurant / KOT" },
  { code: "MEDICAL_PHARMA", label: "Medical / Pharmacy" },
  { code: "ELECTRONICS", label: "Electronics / IMEI" },
  { code: "SALON_SPA", label: "Salon & Spa" },
  { code: "CLINIC_LAB", label: "Clinic & Lab" },
  { code: "REPAIR_SERVICE", label: "Garage / Repair" },
  { code: "HARDWARE_PAINT", label: "Hardware & Paint" },
  { code: "STATIONERY", label: "Stationery & Books" },
  { code: "SWEET_SHOP", label: "Mithai & Bakery" },
  { code: "JEWELLERY", label: "Jewellery" },
];

export function DemoVerticalBar({
  currentCode,
  isAllUnlocked,
}: {
  currentCode: string;
  isAllUnlocked?: boolean;
}) {
  const router = useRouter();
  const [switching, setSwitching] = useState<string | null>(null);
  const activeKey = isAllUnlocked ? "ALL_PANELS" : currentCode;

  async function handleSwitch(code: string) {
    setSwitching(code);
    try {
      const res = await fetch("/api/pos/demo/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verticalCode: code }),
      });
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setSwitching(null);
    }
  }

  return (
    <div className="no-print flex items-center gap-2 overflow-x-auto border-b border-indigo-200 bg-gradient-to-r from-indigo-950 via-slate-900 to-emerald-950 px-3 py-1.5 text-[11px] text-white">
      <div className="flex shrink-0 items-center gap-1.5 font-extrabold text-amber-300">
        <Layers className="h-3.5 w-3.5" />
        <span>CLIENT DEMO MODE:</span>
      </div>
      <div className="flex items-center gap-1.5">
        {VERTICAL_OPTIONS.map((v) => {
          const active = activeKey === v.code;
          const busy = switching === v.code;
          return (
            <button
              key={v.code}
              type="button"
              disabled={Boolean(switching)}
              onClick={() => void handleSwitch(v.code)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 font-bold transition cursor-pointer ${
                active
                  ? "bg-emerald-400 text-slate-950 shadow-xs"
                  : "border border-white/15 bg-white/10 text-slate-100 hover:bg-white/20"
              }`}
            >
              {busy && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
              {v.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
