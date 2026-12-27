"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  Printer,
  RefreshCw,
  ShieldCheck,
  Usb,
  X,
} from "lucide-react";
import type { StoreDTO } from "@/types/pos";
import {
  autoConnectUsbThermalPrinter,
  getSavedWindowsPrinter,
  isAutoPrintPrinterEnabled,
  isLikelyThermalWindowsPrinter,
  isWebBluetoothSupported,
  isWebSerialSupported,
  pairBleThermalPrinter,
  pairSerialPrinter,
  pairWebUsbPrinter,
  pickBestThermalWindowsPrinter,
  printViaWindowsLocalSpooler,
  setAutoPrintPrinterEnabled,
  setSavedWindowsPrinter,
  USB_BRIDGE_DOWNLOAD_URL,
  type WindowsPrinterEntry,
} from "@/lib/thermal-printer";

interface UsbPrinterSetupModalProps {
  open: boolean;
  store: StoreDTO | null;
  hasActiveInvoice?: boolean;
  onClose: () => void;
  onConnected?: (label: string) => void;
}

export function UsbPrinterSetupModal({
  open,
  store,
  hasActiveInvoice = false,
  onClose,
  onConnected,
}: UsbPrinterSetupModalProps) {
  const [loading, setLoading] = useState(false);
  const [connectionSource, setConnectionSource] = useState<
    "BRIDGE" | "LOCAL_SERVER" | "BROWSER_OFFICIAL"
  >("BROWSER_OFFICIAL");
  const [printers, setPrinters] = useState<WindowsPrinterEntry[]>([]);
  const [selectedPrinter, setSelectedPrinter] = useState<string>(
    () => getSavedWindowsPrinter()?.name ?? ""
  );
  const [printMode, setPrintMode] = useState<"GDI" | "RAW">(
    () => getSavedWindowsPrinter()?.mode ?? "RAW"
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
  const [copiedFlag, setCopiedFlag] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const onConnectedRef = useRef(onConnected);
  const lastConnectedNameRef = useRef<string | null>(null);

  useEffect(() => {
    onConnectedRef.current = onConnected;
  }, [onConnected]);

  const pickBestDefaultPrinter = useCallback((list: WindowsPrinterEntry[]) => {
    const best = pickBestThermalWindowsPrinter(
      list,
      getSavedWindowsPrinter()?.name
    );
    if (best) {
      setSelectedPrinter(best.Name);
      return best;
    }
    return null;
  }, []);

  const loadLocalPrinters = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setStatusMsg(null);
    }
    const result = await autoConnectUsbThermalPrinter({ allowPrompt: true });
    if (result.source !== "NONE") {
      setConnectionSource(result.source);
      setPrinters(
        [...result.printers].sort((a, b) => {
          const aThermal = isLikelyThermalWindowsPrinter(a) ? 0 : 1;
          const bThermal = isLikelyThermalWindowsPrinter(b) ? 0 : 1;
          return aThermal - bThermal;
        })
      );
      const best = pickBestDefaultPrinter(result.printers);
      if (best) {
        const mode = getSavedWindowsPrinter()?.mode ?? "RAW";
        setPrintMode(mode);
        setSavedWindowsPrinter(best.Name, mode);
        setAutoPrint(true);
        if (!silent || lastConnectedNameRef.current !== best.Name) {
          setStatusMsg({
            ok: true,
            text: `Connected "${best.Name}" automatically — Auto-Print ON ✓`,
          });
        }
        if (lastConnectedNameRef.current !== best.Name) {
          lastConnectedNameRef.current = best.Name;
          onConnectedRef.current?.(best.Name);
        }
      } else {
        lastConnectedNameRef.current = null;
        setStatusMsg({
          ok: false,
          text:
            result.error ||
            "USB Bridge is running, but the PeriPeri / 4BARCODE printer is not plugged in.",
        });
      }
      setLoading(false);
      return;
    }

    lastConnectedNameRef.current = null;
    setConnectionSource("BROWSER_OFFICIAL");
    setPrinters([]);
    setStatusMsg({
      ok: false,
      text:
        result.error ||
        "USB Printer Bridge is not running. Download and run the helper once, then click Refresh.",
    });
    setLoading(false);
  }, [pickBestDefaultPrinter]);

  useEffect(() => {
    if (!open) return;
    lastConnectedNameRef.current = null;
    const start = window.setTimeout(() => {
      void loadLocalPrinters(false);
    }, 0);
    const timer = window.setInterval(() => {
      void loadLocalPrinters(true);
    }, 5000);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(timer);
    };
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

  async function handleLocalSpoolerTestPrint() {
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
          text: `Test receipt sent directly to "${selectedPrinter}" ✓`,
        });
      } else {
        setStatusMsg({
          ok: false,
          text:
            res.error ||
            "Print failed. Try switching Mode between Windows Driver & Raw ESC/POS.",
        });
      }
    } finally {
      setBusyAction(false);
    }
  }

  function handleOfficialBrowserTestPrint() {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("vb_printer_format", paperWidth);
      window.localStorage.setItem("vb_thermal_label", `Windows USB (${paperWidth === "THERMAL_58" ? "58mm" : "80mm"})`);
    }
    setAutoPrint(true);
    setAutoPrintPrinterEnabled(true);
    onConnected?.(`Windows USB (${paperWidth === "THERMAL_58" ? "58mm" : "80mm"})`);
    setStatusMsg({
      ok: true,
      text: `Saved ${paperWidth === "THERMAL_58" ? "58mm" : "80mm"} format & Auto-Print ON! Opening print...`,
    });
    window.setTimeout(() => {
      window.print();
    }, 120);
  }

  async function copyKioskFlag() {
    try {
      await navigator.clipboard.writeText("--kiosk-printing");
      setCopiedFlag(true);
      setTimeout(() => setCopiedFlag(false), 2000);
    } catch {
      // Ignore clipboard errors
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <Printer className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold">
                PeriPeri / USB Thermal Printer Setup
              </h3>
              <p className="text-[11px] text-slate-300">
                100% Official Windows + Browser Printing (No Blocked Scripts)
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

        <div className="no-print max-h-[80vh] space-y-4 overflow-y-auto p-5 text-xs">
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
                    {sz === "THERMAL_58" ? "58mm (PeriPeri)" : "80mm (Wide)"}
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
                Auto-print when bill is saved
              </label>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              Checking Printer Connection...
            </div>
          ) : connectionSource !== "BROWSER_OFFICIAL" ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
                <div className="flex items-center gap-2 font-bold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Direct Windows Spooler Connected ✓
                </div>
                <button
                  type="button"
                  onClick={() => void loadLocalPrinters(false)}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Refresh
                </button>
              </div>

              {printers.length > 0 && (
                <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
                  {printers.map((p) => {
                    const isLikelyThermal = isLikelyThermalWindowsPrinter(p);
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
                  onClick={() => void handleLocalSpoolerTestPrint()}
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
            </div>
          ) : (
            /* Bridge missing: live HTTPS cannot see Windows USB printers without the local helper */
            <div className="space-y-3">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2.5">
                <div className="text-xs font-extrabold text-amber-950">
                  USB Printer Bridge is required for live billbadshah.in
                </div>
                <p className="text-[11px] text-amber-900">
                  Windows already has your PeriPeri / 4BARCODE driver, but the
                  website cannot talk to USB directly. Run the helper once — it
                  starts automatically every time this laptop turns on, and the
                  PWA reconnects as soon as the USB cable is plugged in.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={USB_BRIDGE_DOWNLOAD_URL}
                    download="BillBadshah-USB-Bridge.bat"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 font-bold text-white hover:bg-slate-800"
                  >
                    Download USB Bridge
                  </a>
                  <button
                    type="button"
                    onClick={() => void loadLocalPrinters(false)}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-2 font-semibold text-amber-900 hover:bg-amber-50 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Refresh after starting Bridge
                  </button>
                </div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2.5">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-extrabold text-emerald-950">
                      Official Windows USB Printer Setup (1-Time, No Unverified Files)
                    </div>
                    <p className="mt-0.5 text-[11px] text-emerald-900">
                      Works cleanly with <strong>Windows 11 Smart App Control</strong>{" "}
                      &amp; your official <strong>PeriPeri Driver</strong> — zero
                      security warnings for clients.
                    </p>
                  </div>
                </div>

                <ol className="list-decimal pl-4 space-y-1.5 text-[11px] text-emerald-950">
                  <li>
                    <strong>Install PeriPeri Driver</strong> on the laptop and
                    connect the USB cable.
                  </li>
                  <li>
                    Open Windows <strong>Settings &rarr; Bluetooth &amp; devices &rarr; Printers &amp; scanners</strong>,
                    click your <strong>PeriPeri Printer</strong> &rarr;{" "}
                    <strong>Set as default</strong> (choose{" "}
                    <strong>{paperWidth === "THERMAL_58" ? "58mm" : "80mm"}</strong>{" "}
                    paper size in Printing Preferences).
                  </li>
                  <li>
                    <strong>For Silent Zero-Click Auto-Print (Optional):</strong>{" "}
                    Right-click your Chrome/Edge desktop icon &rarr;{" "}
                    <strong>Properties</strong> &rarr; in <strong>Target</strong>,
                    add a space +{" "}
                    <code className="rounded bg-white px-1.5 py-0.5 font-mono font-bold text-slate-900 border border-emerald-300">
                      --kiosk-printing
                    </code>{" "}
                    <button
                      type="button"
                      onClick={() => void copyKioskFlag()}
                      className="inline-flex items-center gap-1 rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      {copiedFlag ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy Flag
                        </>
                      )}
                    </button>{" "}
                    &rarr; OK, then restart Chrome from that icon.
                  </li>
                </ol>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleOfficialBrowserTestPrint}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 font-bold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Test {paperWidth === "THERMAL_58" ? "58mm" : "80mm"} Print &amp; Save Setup
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Advanced Hardware Options */}
          <div className="border-t border-slate-200 pt-2">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between py-1 text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <span>
                Advanced Hardware (Virtual COM Port / Bluetooth BLE)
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
                  Use only if your printer uses a Serial COM port or Bluetooth BLE
                  without a Windows Printer Driver.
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
                    Raw WebUSB (WinUSB Only)
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Printable 58mm / 80mm Test Slip when no invoice modal is open */}
      {!hasActiveInvoice && connectionSource === "BROWSER_OFFICIAL" && (
        <div id="printable-area" className="hidden print:block">
          <style>{`@media print { @page { size: ${
            paperWidth === "THERMAL_58" ? "58mm auto" : "80mm auto"
          }; margin: 1.5mm; } }`}</style>
          <div
            className={`bg-white font-mono text-black p-1 ${
              paperWidth === "THERMAL_58"
                ? "w-[55mm] text-[10px]"
                : "w-[76mm] text-[11px]"
            }`}
          >
            <div className="border-b border-dashed border-black pb-2 text-center">
              <div className="text-sm font-bold uppercase">
                {store?.name || "BillBadshah POS"}
              </div>
              <div className="text-[9px]">
                {paperWidth === "THERMAL_58" ? "58mm" : "80mm"} USB Printer Test
              </div>
            </div>
            <div className="py-2 space-y-1">
              <div className="flex justify-between font-bold">
                <span>Status:</span>
                <span>CONNECTED OK</span>
              </div>
              <div className="flex justify-between">
                <span>Paper Width:</span>
                <span>{paperWidth === "THERMAL_58" ? "58mm" : "80mm"}</span>
              </div>
              <div className="flex justify-between">
                <span>Sample Item x1</span>
                <span>₹100.00</span>
              </div>
            </div>
            <div className="border-t border-dashed border-black pt-2 text-center font-bold">
              Ready for Automatic Billing!
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
