"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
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
  LOCAL_PRINT_BRIDGE_URL,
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
  const [connectionSource, setConnectionSource] = useState<
    "BRIDGE" | "LOCAL_SERVER" | "BROWSER_ONLY"
  >("BROWSER_ONLY");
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
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const pickBestDefaultPrinter = useCallback((list: WindowsPrinterEntry[]) => {
    const saved = getSavedWindowsPrinter()?.name;
    if (saved && list.some((p) => p.Name === saved)) {
      setSelectedPrinter(saved);
      return;
    }
    if (list.length > 0) {
      const thermalGuess =
        list.find((p) =>
          /peri|pos|58|80|thermal|usb/i.test(
            `${p.Name} ${p.DriverName} ${p.PortName}`
          )
        ) ??
        list.find((p) => p.Default) ??
        list[0];
      if (thermalGuess) setSelectedPrinter(thermalGuess.Name);
    }
  }, []);

  const loadLocalPrinters = useCallback(async () => {
    setLoading(true);
    setStatusMsg(null);
    // 1. Check BillBadshah USB Bridge running on client's Windows laptop (works on LIVE https:// too!)
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 900);
      const bRes = await fetch(`${LOCAL_PRINT_BRIDGE_URL}/printers`, {
        cache: "no-store",
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (bRes.ok) {
        const bData = (await bRes.json()) as {
          supported?: boolean;
          printers?: WindowsPrinterEntry[];
          usbDevices?: UsbPnpEntry[];
        };
        if (bData.supported) {
          const list = bData.printers ?? [];
          setConnectionSource("BRIDGE");
          setPrinters(list);
          setUsbDevices(bData.usbDevices ?? []);
          pickBestDefaultPrinter(list);
          setLoading(false);
          return;
        }
      }
    } catch {
      // Bridge not running on client laptop yet
    }

    // 2. Fallback: Check /api/pos/print/local (works when app runs directly on localhost Windows)
    try {
      const res = await fetch("/api/pos/print/local", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          supported?: boolean;
          printers?: WindowsPrinterEntry[];
          usbDevices?: UsbPnpEntry[];
        };
        if (data.supported) {
          const list = data.printers ?? [];
          setConnectionSource("LOCAL_SERVER");
          setPrinters(list);
          setUsbDevices(data.usbDevices ?? []);
          pickBestDefaultPrinter(list);
          setLoading(false);
          return;
        }
      }
    } catch {
      // Ignore network error
    }

    // 3. Cloud live browser without local bridge running yet -> show clean 2-option client setup
    setConnectionSource("BROWSER_ONLY");
    setPrinters([]);
    setUsbDevices([]);
    setLoading(false);
  }, [pickBestDefaultPrinter]);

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
      text: `Connected "${name}" (${
        mode === "GDI" ? "Windows Driver" : "Raw ESC/POS"
      }) — Auto-Print ON ✓`,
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
          text: `Test receipt sent directly to "${selectedPrinter}" ✓ Check your printer!`,
        });
      } else {
        setStatusMsg({
          ok: false,
          text:
            res.error ||
            "Print failed. Switch Mode between Windows Driver & Raw ESC/POS and retry.",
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
                Plug &amp; play setup for Live Cloud &amp; Laptop Counter Printing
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

        <div className="max-h-[80vh] space-y-4 overflow-y-auto p-5 text-xs">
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

          {/* Roll Size & Auto-Print Preference */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <div className="mb-1 text-[10.5px] font-bold text-slate-600">
                Roll Paper Width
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
                    {sz === "THERMAL_58" ? "58mm (Standard)" : "80mm (Wide)"}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex flex-col justify-between">
              <div className="text-[10.5px] font-bold text-slate-600">
                Automatic Print on Bill
              </div>
              <label className="mt-1 inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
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
                Auto-print when bill is created
              </label>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              Checking Laptop USB Printer Service...
            </div>
          ) : connectionSource !== "BROWSER_ONLY" ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
                <div className="flex items-center gap-2 font-bold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  {connectionSource === "BRIDGE"
                    ? "USB Auto-Print Bridge Connected ✓ (Zero-Popup Silent Print)"
                    : "Local Windows Printer Service Active ✓"}
                </div>
                <button
                  type="button"
                  onClick={() => void loadLocalPrinters()}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Refresh
                </button>
              </div>

              {printers.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                  No Windows printer queue detected yet. Install your PeriPeri USB
                  driver (or add a Generic / Text Only printer on USB001) and
                  click Refresh.
                </div>
              ) : (
                <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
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

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-600">Print Mode:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPrintMode("GDI");
                      if (selectedPrinter) {
                        saveSelectedWindowsPrinter(selectedPrinter, "GDI");
                      }
                    }}
                    className={`rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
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
                    className={`rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                      printMode === "RAW"
                        ? "bg-emerald-600 text-white"
                        : "bg-white text-slate-700 border border-slate-200"
                    }`}
                  >
                    Raw ESC/POS
                  </button>
                </div>

                <button
                  type="button"
                  disabled={busyAction || !selectedPrinter}
                  onClick={() => void handleTestPrint()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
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
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[10.5px] text-slate-600 space-y-1">
                  <div className="font-bold text-slate-700">
                    USB Hardware on Laptop:
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {usbDevices.map((d, idx) => (
                      <span
                        key={`${d.FriendlyName}-${idx}`}
                        className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px]"
                      >
                        {d.FriendlyName}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Live Cloud / Client Laptop Clean Setup */
            <div className="space-y-3">
              {/* Option 1: Instant Zero-Popup USB Bridge for Live Cloud Sites */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-emerald-950">
                      Method 1: 1-Time Install — Silent Auto-Start Bridge (Best for Clients)
                    </div>
                    <p className="mt-0.5 text-[11px] text-emerald-900">
                      Install only <strong>1 time</strong> on the laptop — after that, it auto-starts
                      silently with Windows (no window, no daily steps) and prints straight to PeriPeri /{" "}
                      {paperWidth === "THERMAL_58" ? "58mm" : "80mm"} with <strong>zero popups</strong>.
                    </p>
                  </div>
                </div>
                <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-emerald-950">
                  <li>
                    Click <strong>Download USB Bridge (.bat)</strong> below once on
                    the client&apos;s Windows laptop.
                  </li>
                  <li>
                    Double-click it once — it installs to Windows Startup &amp; runs silently in the background forever.
                  </li>
                  <li>
                    Click <strong>Detect Connected Printer</strong> once to pick PeriPeri — never needed again!
                  </li>
                </ol>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href="/downloads/BillBadshah-USB-Bridge.bat"
                    download="BillBadshah-USB-Bridge.bat"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download USB Bridge (.bat)
                  </a>
                  <button
                    type="button"
                    onClick={() => void loadLocalPrinters()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400 bg-white px-3 py-1.5 font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Detect Connected Printer
                  </button>
                </div>
              </div>

              {/* Option 2: Direct Windows Default Printer (Zero Extra App) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
                <div className="text-xs font-extrabold text-slate-900">
                  Method 2: Standard Windows Print (No Extra App Needed)
                </div>
                <p className="text-[11px] text-slate-600">
                  Set your <strong>PeriPeri / POS-58</strong> printer as{" "}
                  <strong>Default Printer</strong> in Windows Settings (with{" "}
                  {paperWidth === "THERMAL_58" ? "58mm" : "80mm"} paper), then
                  simply click <strong>Print Bill</strong> on any invoice.{" "}
                  <span className="text-slate-500">
                    (Tip: Add <code className="rounded bg-slate-200 px-1">--kiosk-printing</code> to Chrome shortcut for instant 1-click print.)
                  </span>
                </p>
              </div>
            </div>
          )}

          {/* Advanced Hardware Options (Collapsed so shopkeepers don't get Access Denied) */}
          <div className="border-t border-slate-200 pt-2">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between py-1 text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <span>
                Advanced Hardware Options (Serial COM Port / Bluetooth BLE / Raw WebUSB)
              </span>
              {showAdvanced ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>

            {showAdvanced && (
              <div className="mt-2 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[10.5px] text-slate-500">
                  Only use these if your printer uses a Virtual Serial COM port
                  or Bluetooth BLE without a Windows Driver. (Normal Windows USB
                  printers use Method 1 or Method 2 above.)
                </p>
                <div className="flex flex-wrap gap-2">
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
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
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
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Usb className="h-3.5 w-3.5 text-emerald-600" />
                    Raw WebUSB (WinUSB Driver Only)
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
