"use client";

import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import type { StoreDTO } from "@/types/pos";
import {
  type UsbPrinterStatus,
  autoConnectUsbThermalPrinter,
  getLastUsbPrinterStatus,
  subscribeUsbPrinterStatus,
} from "@/lib/thermal-printer";
import { UsbPrinterSetupModal } from "@/components/UsbPrinterSetupModal";

const POLL_MS = 6000;

/** Keeps the USB printer connected on every POS page and shows its live status. */
export function HeaderPrinterButton({ store }: { store: StoreDTO }) {
  const [status, setStatus] = useState<UsbPrinterStatus | null>(() =>
    getLastUsbPrinterStatus()
  );
  const [setupOpen, setSetupOpen] = useState(false);

  useEffect(() => subscribeUsbPrinterStatus(setStatus), []);

  useEffect(() => {
    let running = false;
    const check = async () => {
      if (running || document.visibilityState === "hidden") return;
      running = true;
      try {
        await autoConnectUsbThermalPrinter({ allowPrompt: false });
      } finally {
        running = false;
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), POLL_MS);
    const onWake = () => void check();
    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onWake);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
    };
  }, []);

  const connected = Boolean(status?.connected);
  const label = connected
    ? status?.printerName || "Printer"
    : status
    ? "Printer offline"
    : "Printer…";

  return (
    <>
      <button
        type="button"
        onClick={() => setSetupOpen(true)}
        title={
          connected
            ? `USB printer connected: ${status?.printerName}`
            : status?.error || "Click to auto-detect or connect printer by model number"
        }
        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
          connected
            ? "border-emerald-700 bg-emerald-950/60 text-emerald-200 hover:bg-emerald-900/60"
            : "border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
        }`}
      >
        <span
          className={`h-2 w-2 rounded-full ${
            connected ? "bg-emerald-400" : status ? "bg-rose-400" : "bg-slate-500"
          }`}
        />
        <Printer className="h-3.5 w-3.5" />
        <span className="hidden max-w-[120px] truncate lg:inline">{label}</span>
      </button>
      <UsbPrinterSetupModal
        open={setupOpen}
        store={store}
        onClose={() => setSetupOpen(false)}
      />
    </>
  );
}
