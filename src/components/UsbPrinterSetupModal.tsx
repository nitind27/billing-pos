"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  ExternalLink,
  Loader2,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Usb,
  X,
} from "lucide-react";
import type { StoreDTO } from "@/types/pos";
import {
  autoConnectUsbThermalPrinter,
  autoSetupPrinterViaBridge,
  formatPaperWidthLabel,
  getSavedWindowsPrinter,
  isAutoPrintPrinterEnabled,
  isLikelyThermalWindowsPrinter,
  isWebBluetoothSupported,
  isWebSerialSupported,
  lookupLivePrinterProfile,
  pairBleThermalPrinter,
  pairSerialPrinter,
  pairWebUsbPrinter,
  pickBestThermalWindowsPrinter,
  printViaWindowsLocalSpooler,
  setAutoPrintPrinterEnabled,
  setSavedPaperWidthMm,
  setSavedWindowsPrinter,
  USB_BRIDGE_DOWNLOAD_URL,
  type UsbPnPDeviceEntry,
  type WindowsPrinterEntry,
} from "@/lib/thermal-printer";
import type { PrinterModelProfile } from "@/lib/printer-catalog";
import { PaperSizeSetting, usePaperWidthMm } from "@/components/PaperSizeSetting";
import { ConfirmModal } from "@/components/ConfirmModal";

interface UsbPrinterSetupModalProps {
  open: boolean;
  store: StoreDTO | null;
  hasActiveInvoice?: boolean;
  onClose: () => void;
  onConnected?: (label: string) => void;
}

const QUICK_MODELS = [
  "Xprinter XP-80C",
  "Xprinter XP-58IIH",
  "TVS RP-3200",
  "Epson TM-T82",
  "Everycom EC-58",
  "Rongta RP326",
  "PeriPeri / 4BARCODE",
  "Gprinter GP-80",
  "TSC TE244",
  "RETSOL RTP-80",
  "HOIN HOP-H58",
];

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
  const [usbDevices, setUsbDevices] = useState<UsbPnPDeviceEntry[]>([]);
  const [selectedPrinter, setSelectedPrinter] = useState<string>(
    () => getSavedWindowsPrinter()?.name ?? ""
  );
  const [printMode, setPrintMode] = useState<"GDI" | "RAW">(
    () => getSavedWindowsPrinter()?.mode ?? "RAW"
  );
  const [modelQuery, setModelQuery] = useState<string>(
    () =>
      (typeof window !== "undefined" &&
        window.localStorage.getItem("vb_printer_model_query")) ||
      ""
  );
  const [matchedProfile, setMatchedProfile] = useState<PrinterModelProfile | null>(null);
  const [matchConfidence, setMatchConfidence] = useState<string>("");
  const [lookingUp, setLookingUp] = useState(false);

  const paperWidthMm = usePaperWidthMm();
  const paperLabel = formatPaperWidthLabel(paperWidthMm);
  const [autoPrint, setAutoPrint] = useState(() =>
    isAutoPrintPrinterEnabled()
  );
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [copiedFlag, setCopiedFlag] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [testConfirmMsg, setTestConfirmMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const onConnectedRef = useRef(onConnected);
  const lastConnectedNameRef = useRef<string | null>(null);

  useEffect(() => {
    onConnectedRef.current = onConnected;
  }, [onConnected]);

  const runLiveLookup = useCallback(
    async (opts: {
      query?: string;
      vid?: string | null;
      pid?: string | null;
      printerName?: string | null;
      applyRecommended?: boolean;
    }) => {
      setLookingUp(true);
      try {
        const res = await lookupLivePrinterProfile(opts);
        setMatchedProfile(res.matched);
        setMatchConfidence(res.confidence);
        if (opts.applyRecommended !== false) {
          setPrintMode(res.matched.recommendedMode);
          setSavedPaperWidthMm(res.matched.paperWidthMm);
        }
        return res;
      } finally {
        setLookingUp(false);
      }
    },
    []
  );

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

  const loadLocalPrinters = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setStatusMsg(null);
      }
      const result = await autoConnectUsbThermalPrinter({ allowPrompt: true });
      setUsbDevices(result.usbDevices || []);
      const firstUsb = result.usbDevices?.find((d) => d.present) || result.usbDevices?.[0];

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
        if (!silent) {
          void runLiveLookup({
            query: modelQuery || firstUsb?.friendlyName || best?.Name || undefined,
            vid: firstUsb?.vid,
            pid: firstUsb?.pid,
            printerName: best?.Name,
            applyRecommended: !best,
          });
        }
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
              "USB Bridge is running. Plug in your printer or enter your Printer Model # below to auto-install its Windows driver.",
          });
        }
        setLoading(false);
        return;
      }

      lastConnectedNameRef.current = null;
      setConnectionSource("BROWSER_OFFICIAL");
      setPrinters([]);
      if (!silent) {
        void runLiveLookup({
          query: modelQuery || undefined,
          applyRecommended: Boolean(modelQuery),
        });
      }
      setStatusMsg({
        ok: false,
        text:
          result.error ||
          "USB Printer Bridge is not running. Download & run BillBadshah-USB-Bridge.bat once, then click Refresh.",
      });
      setLoading(false);
    },
    [modelQuery, pickBestDefaultPrinter, runLiveLookup]
  );

  useEffect(() => {
    if (!open) return;
    lastConnectedNameRef.current = null;
    const start = window.setTimeout(() => {
      void loadLocalPrinters(false);
    }, 0);
    const timer = window.setInterval(() => {
      void loadLocalPrinters(true);
    }, 6000);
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
    setStatusMsg({
      ok: true,
      text: `Connected "${name}" (${
        mode === "GDI" ? "Windows Driver" : "Raw ESC/POS"
      }) — Auto-Print ON ✓`,
    });
    onConnected?.(name);
  }

  async function handleModelLookup(customModel?: string) {
    const q = (customModel ?? modelQuery).trim();
    if (customModel) setModelQuery(customModel);
    if (typeof window !== "undefined" && q) {
      window.localStorage.setItem("vb_printer_model_query", q);
    }
    const usbDev = usbDevices.find((d) => d.present) || usbDevices[0];
    await runLiveLookup({
      query: q || undefined,
      vid: usbDev?.vid,
      pid: usbDev?.pid,
      printerName: selectedPrinter || undefined,
      applyRecommended: true,
    });
  }

  async function handleAutoSetupDriverAndConnect() {
    setBusyAction(true);
    setStatusMsg(null);
    try {
      const targetModel =
        modelQuery.trim() ||
        matchedProfile?.modelName ||
        selectedPrinter ||
        "Thermal POS Printer";
      if (typeof window !== "undefined") {
        window.localStorage.setItem("vb_printer_model_query", targetModel);
      }
      const res = await autoSetupPrinterViaBridge({
        modelName: targetModel,
        preferredQueue: selectedPrinter || undefined,
        paperWidthMm,
        mode: printMode,
      });
      if (res.ok && res.printerName) {
        setSelectedPrinter(res.printerName);
        setAutoPrint(true);
        setStatusMsg({
          ok: true,
          text: `${res.message || `Connected "${res.printerName}"`} (${paperWidthMm}mm · ${printMode}) ✓`,
        });
        onConnected?.(res.printerName);
        await loadLocalPrinters(true);
      } else {
        setStatusMsg({
          ok: false,
          text:
            res.error ||
            "Could not auto-bind printer. Download & run BillBadshah-USB-Bridge.bat once with your USB printer plugged in.",
        });
      }
    } finally {
      setBusyAction(false);
    }
  }

  async function handleLocalSpoolerTestPrint() {
    if (!selectedPrinter) {
      setStatusMsg({ ok: false, text: "Select or Auto-Connect a printer first." });
      return;
    }
    setBusyAction(true);
    setStatusMsg(null);
    try {
      saveSelectedWindowsPrinter(selectedPrinter, printMode);
      const send = (confirmMode: boolean) =>
        printViaWindowsLocalSpooler({
          printerName: selectedPrinter,
          mode: printMode,
          paperWidthMm,
          store,
          testPrint: true,
          confirmMode,
        });
      const res = await send(false);
      if (res.needsModeConfirm) {
        setTestConfirmMsg(
          `${res.error}\n\nConfirm that your printer is in Receipt mode to print the test receipt.`
        );
        return;
      }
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
      window.localStorage.setItem("vb_thermal_label", `Windows USB (${paperWidthMm}mm)`);
    }
    setAutoPrint(true);
    setAutoPrintPrinterEnabled(true);
    onConnected?.(`Windows USB (${paperWidthMm}mm)`);
    setStatusMsg({
      ok: true,
      text: `Saved ${paperLabel} & Auto-Print ON! Opening print...`,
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
                Smart Universal Printer Auto-Connect
              </h3>
              <p className="text-[11px] text-slate-300">
                Supports Xprinter, TVS, Epson, Everycom, Rongta, PeriPeri, Gprinter, Hoin, RetSol &amp; TSC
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

        <div className="no-print max-h-[82vh] space-y-3.5 overflow-y-auto p-5 text-xs">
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

          {/* Universal Model Lookup Box */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-extrabold text-slate-800">
                <Search className="h-3.5 w-3.5 text-emerald-600" />
                Model Number Auto-Detect &amp; Live Driver Match
              </div>
              {matchedProfile && (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  {matchedProfile.brand} · {matchConfidence}
                </span>
              )}
            </div>
            <div className="flex gap-1.5">
              <input
                value={modelQuery}
                onChange={(e) => setModelQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleModelLookup();
                  }
                }}
                placeholder="Enter model # e.g. XP-80C, TVS RP-3200, TM-T82, EC-58, 4BARCODE..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                disabled={lookingUp}
                onClick={() => void handleModelLookup()}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 font-bold text-white hover:bg-slate-800 cursor-pointer"
              >
                {lookingUp ? <Loader2 className="h-3 w-3 animate-spin" /> : <Search className="h-3 w-3" />}
                Lookup
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {QUICK_MODELS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => void handleModelLookup(m)}
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                    modelQuery.toLowerCase() === m.toLowerCase()
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-emerald-400"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {matchedProfile && (
              <div className="rounded-lg border border-emerald-200 bg-white p-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-extrabold text-slate-900">{matchedProfile.modelName}</div>
                  <a
                    href={matchedProfile.officialDriverUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700 hover:bg-sky-100"
                  >
                    Vendor Driver <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
                <div className="text-[10.5px] text-slate-600">{matchedProfile.setupNotes}</div>
              </div>
            )}
          </div>

          {/* Roll Size & Auto-Print Preference */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <PaperSizeSetting />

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
            <div className="flex items-center justify-center gap-2 py-6 text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              Scanning USB &amp; Printer Drivers...
            </div>
          ) : connectionSource !== "BROWSER_OFFICIAL" ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
                <div className="flex items-center gap-2 font-bold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Windows Print Bridge Connected ✓
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleAutoSetupDriverAndConnect()}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" />
                    Auto-Install Driver &amp; Connect
                  </button>
                  <button
                    type="button"
                    onClick={() => void loadLocalPrinters(false)}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Refresh
                  </button>
                </div>
              </div>

              {usbDevices.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-400">
                    Detected USB / COM Devices ({usbDevices.length})
                  </div>
                  <div className="grid gap-1 sm:grid-cols-2">
                    {usbDevices.slice(0, 4).map((d, idx) => (
                      <button
                        key={`${d.instanceId || d.friendlyName}-${idx}`}
                        type="button"
                        onClick={() => void handleModelLookup(d.friendlyName)}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left hover:border-emerald-400 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-bold text-slate-800 text-[11px]">{d.friendlyName}</div>
                          <div className="text-[9.5px] text-slate-500">
                            {d.vid ? `VID:${d.vid} PID:${d.pid || "?"}` : d.pnpClass} {d.portName ? `· ${d.portName}` : ""}
                          </div>
                        </div>
                        <Cpu className={`h-3.5 w-3.5 shrink-0 ${d.hasDriver ? "text-emerald-600" : "text-amber-500"}`} />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {printers.length > 0 && (
                <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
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
            <div className="space-y-3">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2.5">
                <div className="text-xs font-extrabold text-amber-950">
                  1-Time USB Printer Bridge Setup (For Live billbadshah.in Auto-Driver &amp; Direct Print)
                </div>
                <p className="text-[11px] text-amber-900">
                  Chrome cannot talk directly to Windows USB printer queues without this local helper.
                  Download and run it once — it auto-detects ALL brands, installs Windows RAW drivers automatically if needed, and starts on every boot.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={USB_BRIDGE_DOWNLOAD_URL}
                    download="BillBadshah-USB-Bridge.bat"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 font-bold text-white hover:bg-slate-800"
                  >
                    Download USB Bridge (v8 Auto-Setup)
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
                      Or Use Official Windows Browser Print (Zero Helper Required)
                    </div>
                    <p className="mt-0.5 text-[11px] text-emerald-900">
                      Works cleanly with any Windows printer driver or use the{" "}
                      <strong>BillBadshah POS Desktop (.exe)</strong> app for zero-bridge native printing.
                    </p>
                  </div>
                </div>

                <ol className="list-decimal pl-4 space-y-1 text-[11px] text-emerald-950">
                  <li>
                    Install your printer&apos;s driver (or click Vendor Driver above) and set it as default in Windows Printers &amp; scanners ({paperWidthMm}mm width).
                  </li>
                  <li>
                    <strong>Optional Silent Print:</strong> Add{" "}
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
                    to Chrome shortcut Target.
                  </li>
                </ol>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleOfficialBrowserTestPrint}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 font-bold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Test {paperWidthMm}mm Print &amp; Save Setup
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
                Advanced Hardware (Virtual COM Port / Bluetooth BLE / WinUSB)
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
                  Use if your printer uses a direct Serial COM port or Bluetooth BLE without a Windows print queue.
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

      {!hasActiveInvoice && connectionSource === "BROWSER_OFFICIAL" && (
        <div id="printable-area" className="hidden print:block">
          <style>{`@media print { @page { size: ${paperWidthMm}mm auto; margin: 0; } }`}</style>
          <div
            className={`bg-white font-mono text-black p-1 ${
              paperWidthMm >= 64 ? "text-[11px]" : "text-[10px]"
            }`}
            style={{ width: `${paperWidthMm}mm` }}
          >
            <div className="border-b border-dashed border-black pb-2 text-center">
              <div className="text-sm font-bold uppercase">
                {store?.name || "BillBadshah POS"}
              </div>
              <div className="text-[9px]">
                {paperWidthMm}mm USB Printer Test
              </div>
            </div>
            <div className="py-2 space-y-1">
              <div className="flex justify-between font-bold">
                <span>Status:</span>
                <span>CONNECTED OK</span>
              </div>
              <div className="flex justify-between">
                <span>Paper Width:</span>
                <span>{paperWidthMm}mm</span>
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

      <ConfirmModal
        open={Boolean(testConfirmMsg)}
        title="Confirm Receipt Printer Mode"
        message={testConfirmMsg ?? ""}
        confirmLabel="Yes, Print Test"
        cancelLabel="Cancel"
        variant="warning"
        busy={loading}
        onCancel={() => setTestConfirmMsg(null)}
        onConfirm={async () => {
          setLoading(true);
          try {
            const res = await printViaWindowsLocalSpooler({
              printerName: selectedPrinter,
              mode: printMode,
              paperWidthMm,
              store,
              testPrint: true,
              confirmMode: true,
            });
            setTestConfirmMsg(null);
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
            setLoading(false);
          }
        }}
      />
    </div>
  );
}
