"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Printer,
  RefreshCw,
  Usb,
  X,
} from "lucide-react";
import type { StoreDTO } from "@/types/pos";
import {
  getSavedWindowsPrinter,
  isAutoPrintPrinterEnabled,
  isWebBluetoothSupported,
  isWebSerialSupported,
  pairBleThermalPrinter,
  pairSerialPrinter,
  pairWebUsbPrinter,
  printViaWindowsLocalSpooler,
  setAutoPrintPrinterEnabled,
  setSavedWindowsPrinter,
} from "@/lib/thermal-printer";

interface WindowsPrinterEntry {
  Name: string;
  DriverName: string;
  PortName: string;
  Default?: boolean;
  PrinterStatus?: string;
}

interface UsbPnpEntry {
  Class?: string;
  FriendlyName?: string;
  Status?: string;
}

interface UsbPrinterSetupModalProps {
  open: boolean;
  store: StoreDTO | null;
  onClose: () => void;
  onConnected?: (label: string) => void;
}

export function UsbPrinterSetupModal({
  open,
  store,
  onClose,
  onConnected,
}: UsbPrinterSetupModalProps) {
  const [loading, setLoading] = useState(false);
  const [supportedLocal, setSupportedLocal] = useState(false);
  const [printers, setPrinters] = useState<WindowsPrinterEntry[]>([]);
  const [usbDevices, setUsbDevices] = useState<UsbPnpEntry[]>([]);
  const [selectedPrinter, setSelectedPrinter] = useState<string>(
    () => getSavedWindowsPrinter()?.name ?? ""
  );
  const [printMode, setPrintMode] = useState<"GDI" | "RAW">(
    () => getSavedWindowsPrinter()?.mode ?? "GDI"
  );
  const [paperWidth, setPaperWidth] = useState<"THERMAL_58" | "THERMAL_80">(
    () => {
      if (typeof window !== "undefined") {
        const saved = window.localStorage.getItem("vb_printer_format");
        if (saved === "THERMAL_80") return "THERMAL_80";
      }
      return "THERMAL_58";
    }
  );
  const [autoPrint, setAutoPrint] = useState(() =>
    isAutoPrintPrinterEnabled()
  );
  const [busyAction, setBusyAction] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const loadLocalPrinters = useCallback(async () => {
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/pos/print/local", { cache: "no-store" });
      let data: Record<string, unknown> = {};
      try {
        data = (await res.json()) as Record<string, unknown>;
      } catch {
        data = {};
      }
      if (!res.ok) {
        setSupportedLocal(false);
        setStatusMsg({
          ok: false,
          text:
            (typeof data.error === "string" && data.error) ||
            `Local printer API returned HTTP ${res.status}. Refresh page & try again.`,
        });
        return;
      }
      setSupportedLocal(Boolean(data.supported));
      const list = (data.printers ?? []) as WindowsPrinterEntry[];
      setPrinters(list);
      setUsbDevices((data.usbDevices ?? []) as UsbPnpEntry[]);
      if (typeof data.error === "string" && data.error) {
        setStatusMsg({ ok: false, text: data.error });
      }

      const saved = getSavedWindowsPrinter()?.name;
      if (!saved && list.length > 0) {
        const thermalGuess =
          list.find((p) =>
            /peri|pos|58|80|thermal|usb/i.test(
              `${p.Name} ${p.DriverName} ${p.PortName}`
            )
          ) ?? list.find((p) => p.Default) ?? list[0];
        if (thermalGuess) setSelectedPrinter(thermalGuess.Name);
      }
    } catch {
      setSupportedLocal(false);
      setStatusMsg({
        ok: false,
        text: "Could not contact local Windows printer service. Refresh browser once.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadLocalPrinters();
    }
  }, [open, loadLocalPrinters]);

  if (!open) return null;

  function saveSelectedWindowsPrinter(name: string, mode: "GDI" | "RAW") {
    setSelectedPrinter(name);
    setPrintMode(mode);
    setSavedWindowsPrinter(name, mode);
    setAutoPrint(true);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("vb_printer_format", paperWidth);
    }
    setStatusMsg({
      ok: true,
      text: `Connected "${name}" (${mode === "GDI" ? "Windows Driver" : "Raw ESC/POS"}) — Auto-Print ON ✓`,
    });
    onConnected?.(name);
  }

  async function handleTestPrint() {
    if (!selectedPrinter) {
      setStatusMsg({ ok: false, text: "Select a printer from the list first." });
      return;
    }
    setBusyAction(true);
    setStatusMsg(null);
    try {
      saveSelectedWindowsPrinter(selectedPrinter, printMode);
      const res = await printViaWindowsLocalSpooler({
        printerName: selectedPrinter,
        mode: printMode,
        format: paperWidth,
        store,
        testPrint: true,
      });
      if (res.ok) {
        setStatusMsg({
          ok: true,
          text: `Test receipt sent to "${selectedPrinter}" ✓ Check your printer!`,
        });
      } else {
        setStatusMsg({
          ok: false,
          text:
            res.error ||
            "Print failed. Try switching Mode between Windows Driver and Raw ESC/POS.",
        });
      }
    } finally {
      setBusyAction(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <Printer className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold">
                PeriPeri / USB Thermal Printer Setup
              </h3>
              <p className="text-[11px] text-slate-300">
                Auto-detects Windows USB printers, COM ports & WebUSB
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[78vh] space-y-4 overflow-y-auto p-5 text-xs">
          {statusMsg && (
            <div
              className={`rounded-xl border px-3 py-2 font-semibold ${
                statusMsg.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              Scanning connected Windows USB printers...
            </div>
          ) : supportedLocal ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800">
                  Detected Windows Printers ({printers.length})
                </span>
                <button
                  type="button"
                  onClick={() => void loadLocalPrinters()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Refresh
                </button>
              </div>

              {printers.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                  No Windows printer queue detected yet. Install your PeriPeri USB
                  driver or try Direct WebUSB / COM below.
                </div>
              ) : (
                <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
                  {printers.map((p) => {
                    const isLikelyThermal = /peri|pos|58|80|thermal|usb/i.test(
                      `${p.Name} ${p.DriverName} ${p.PortName}`
                    );
                    const isSel = selectedPrinter === p.Name;
                    return (
                      <button
                        key={p.Name}
                        type="button"
                        onClick={() =>
                          saveSelectedWindowsPrinter(p.Name, printMode)
                        }
                        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition cursor-pointer ${
                          isSel
                            ? "border-emerald-600 bg-emerald-50 ring-1 ring-emerald-500"
                            : "border-slate-200 bg-white hover:border-emerald-300"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-bold text-slate-900">
                            <span className="truncate">{p.Name}</span>
                            {isLikelyThermal && (
                              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-800">
                                USB / Thermal
                              </span>
                            )}
                            {p.Default && (
                              <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-700">
                                Default
                              </span>
                            )}
                          </div>
                          <div className="truncate text-[10.5px] text-slate-500">
                            Port: {p.PortName} · Driver: {p.DriverName}
                          </div>
                        </div>
                        {isSel && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  <div className="mb-1 text-[10.5px] font-bold text-slate-600">
                    Roll Paper Size
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {(["THERMAL_58", "THERMAL_80"] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => {
                          setPaperWidth(sz);
                          if (typeof window !== "undefined") {
                            window.localStorage.setItem("vb_printer_format", sz);
                          }
                        }}
                        className={`rounded-lg py-1.5 font-bold cursor-pointer ${
                          paperWidth === sz
                            ? "bg-slate-900 text-white"
                            : "bg-white text-slate-700 border border-slate-200"
                        }`}
                      >
                        {sz === "THERMAL_58" ? "58mm Roll" : "80mm Roll"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  <div className="mb-1 text-[10.5px] font-bold text-slate-600">
                    Driver Print Mode
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPrintMode("GDI");
                        if (selectedPrinter) {
                          saveSelectedWindowsPrinter(selectedPrinter, "GDI");
                        }
                      }}
                      className={`rounded-lg py-1.5 font-bold cursor-pointer ${
                        printMode === "GDI"
                          ? "bg-emerald-600 text-white"
                          : "bg-white text-slate-700 border border-slate-200"
                      }`}
                    >
                      Windows Driver
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPrintMode("RAW");
                        if (selectedPrinter) {
                          saveSelectedWindowsPrinter(selectedPrinter, "RAW");
                        }
                      }}
                      className={`rounded-lg py-1.5 font-bold cursor-pointer ${
                        printMode === "RAW"
                          ? "bg-emerald-600 text-white"
                          : "bg-white text-slate-700 border border-slate-200"
                      }`}
                    >
                      Raw ESC/POS
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2">
                <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoPrint}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setAutoPrint(next);
                      setAutoPrintPrinterEnabled(next);
                    }}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  Auto-Print directly when bill is generated (zero dialog)
                </label>
                <button
                  type="button"
                  disabled={busyAction || !selectedPrinter}
                  onClick={() => void handleTestPrint()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {busyAction ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Printer className="h-3.5 w-3.5" />
                  )}
                  Send Test Print
                </button>
              </div>

              {usbDevices.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[10.5px] text-slate-600 space-y-1.5">
                  <div className="font-bold text-slate-700">
                    Detected USB Hardware on Laptop:
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {usbDevices.map((d, idx) => (
                      <span
                        key={`${d.FriendlyName}-${idx}`}
                        className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px]"
                      >
                        {d.FriendlyName} ({d.Class})
                      </span>
                    ))}
                  </div>
                  <p className="text-[10px] text-slate-500">
                    If your PeriPeri printer isn&apos;t in the list above yet: open Windows{" "}
                    <strong>Control Panel &rarr; Devices and Printers &rarr; Add a printer</strong>{" "}
                    &rarr; &ldquo;The printer isn&apos;t listed&rdquo; &rarr; Local printer &rarr;{" "}
                    <strong>USB001</strong> port &rarr; <strong>Generic / Text Only</strong> (or install PeriPeri Driver), then click Refresh and test with <strong>Raw ESC/POS</strong>.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-600">
              <span>
                Remote server or login required — click Refresh on localhost, or use{" "}
                <strong>Print Bill (58mm)</strong>.
              </span>
              <button
                type="button"
                onClick={() => void loadLocalPrinters()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                Retry Local Scan
              </button>
            </div>
          )}

          {/* Direct Browser USB / Serial / BLE Fallbacks */}
          <div className="border-t border-slate-200 pt-3">
            <div className="mb-2 text-[11px] font-bold text-slate-600">
              Direct Browser Hardware Options (No Driver / Remote Server)
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await pairWebUsbPrinter();
                  if (res.ok) {
                    setAutoPrint(true);
                    setStatusMsg({
                      ok: true,
                      text: `WebUSB paired (${res.label}) — Auto-Print ON ✓`,
                    });
                    onConnected?.(res.label);
                  } else if (res.error) {
                    setStatusMsg({ ok: false, text: res.error });
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <Usb className="h-3.5 w-3.5 text-emerald-600" />
                Connect WebUSB Printer
              </button>

              {isWebSerialSupported() && (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await pairSerialPrinter();
                    if (res.ok) {
                      setAutoPrint(true);
                      setStatusMsg({
                        ok: true,
                        text: `Serial COM paired (${res.label}) — Auto-Print ON ✓`,
                      });
                      onConnected?.(res.label);
                    } else if (res.error) {
                      setStatusMsg({ ok: false, text: res.error });
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  Connect Serial / COM Port
                </button>
              )}

              {isWebBluetoothSupported() && (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await pairBleThermalPrinter();
                    if (res.ok) {
                      setAutoPrint(true);
                      setStatusMsg({
                        ok: true,
                        text: `Bluetooth paired (${res.label}) — Auto-Print ON ✓`,
                      });
                      onConnected?.(res.label);
                    } else if (res.error) {
                      setStatusMsg({ ok: false, text: res.error });
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 font-bold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
                >
                  Connect Bluetooth BLE
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
