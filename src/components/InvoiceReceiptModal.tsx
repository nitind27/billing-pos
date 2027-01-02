"use client";

import { useEffect, useRef, useState } from "react";
import {
  FileText,
  MessageSquare,
  Printer,
  Receipt,
  Ruler,
  Smartphone,
  X,
} from "lucide-react";
import type { InvoiceDTO, StoreDTO } from "@/types/pos";
import {
  buildUpiLink,
  computeGroceryGstBreakup,
  computeInvoiceSavings,
  computeItemCustomerSaving,
  formatDateTime,
  formatINR,
  isGroceryStoreCategory,
} from "@/lib/format";
import {
  autoConnectUsbThermalPrinter,
  autoPrintToPairedThermalPrinter,
  buildEscPosReceiptBytesWithLogo,
  getSavedPrinterLabel,
  getSavedWindowsPrinter,
  isAutoPrintPrinterEnabled,
  isWebBluetoothSupported,
  isWebSerialSupported,
  pairBleThermalPrinter,
  pairSerialPrinter,
  pairWebUsbPrinter,
  printViaWindowsLocalSpooler,
  renderStoreLogoForPrint,
  setAutoPrintPrinterEnabled,
  widthModeForPaperMm,
} from "@/lib/thermal-printer";
import { QrCodeImage } from "@/components/QrCodeImage";
import { UsbPrinterSetupModal } from "@/components/UsbPrinterSetupModal";
import { PaperSizeSetting, usePaperWidthMm } from "@/components/PaperSizeSetting";
import { ConfirmModal } from "@/components/ConfirmModal";

interface InvoiceReceiptModalProps {
  invoice: InvoiceDTO | null;
  store: StoreDTO | null;
  autoPrint?: boolean;
  onAutoPrintComplete?: () => void;
  onClose: () => void;
}

export function InvoiceReceiptModal({
  invoice,
  store,
  autoPrint = false,
  onAutoPrintComplete,
  onClose,
}: InvoiceReceiptModalProps) {
  const [format, setFormat] = useState<"THERMAL" | "A4">(() => {
    if (typeof window !== "undefined") {
      if (window.localStorage.getItem("vb_printer_format") === "A4") return "A4";
    }
    return "THERMAL";
  });
  const paperWidthMm = usePaperWidthMm();
  const [paperSizeOpen, setPaperSizeOpen] = useState(false);
  const [printingUsb, setPrintingUsb] = useState(false);
  const [printerLabel, setPrinterLabel] = useState<string | null>(() =>
    getSavedPrinterLabel()
  );
  const [hasPairedPort, setHasPairedPort] = useState(false);
  const [autoThermalOn, setAutoThermalOn] = useState(() =>
    isAutoPrintPrinterEnabled()
  );
  const [showPrinterGuide, setShowPrinterGuide] = useState(false);
  const [usbSetupOpen, setUsbSetupOpen] = useState(false);
  const [printConfirm, setPrintConfirm] = useState<{
    message: string;
    printerName: string;
    mode: "GDI" | "RAW";
  } | null>(null);
  const [sendPhone, setSendPhone] = useState("");
  const [sendingChannel, setSendingChannel] = useState<
    "WHATSAPP" | "SMS" | null
  >(null);
  const [sendFeedback, setSendFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [bwLogoSrc, setBwLogoSrc] = useState<string | null>(null);
  const printedInvoiceIdRef = useRef<string | null>(null);
  const onAutoPrintCompleteRef = useRef(onAutoPrintComplete);

  const rawLogoForThermal = invoice?.store?.logoUrl || store?.logoUrl || null;
  useEffect(() => {
    let active = true;
    const logoTask = rawLogoForThermal
      ? renderStoreLogoForPrint(rawLogoForThermal, paperWidthMm)
      : Promise.resolve({ pngBase64: "", escPosBytes: new Uint8Array(0) });
    logoTask
      .then((res) => {
        if (!active) return;
        setBwLogoSrc(res.pngBase64 ? `data:image/png;base64,${res.pngBase64}` : null);
      })
      .catch(() => {
        if (active) setBwLogoSrc(null);
      });
    return () => {
      active = false;
    };
  }, [rawLogoForThermal, paperWidthMm]);

  useEffect(() => {
    onAutoPrintCompleteRef.current = onAutoPrintComplete;
  }, [onAutoPrintComplete]);

  useEffect(() => {
    let alive = true;
    const checkPaired = async () => {
      const live = await autoConnectUsbThermalPrinter({ allowPrompt: false });
      const winPrinter = getSavedWindowsPrinter();
      if (!alive) return;
      setHasPairedPort(live.connected);
      setAutoThermalOn(isAutoPrintPrinterEnabled());
      if (live.printerName) setPrinterLabel(live.printerName);
      else if (winPrinter) setPrinterLabel(winPrinter.name);
      else if (getSavedPrinterLabel()) setPrinterLabel(getSavedPrinterLabel());
    };
    void checkPaired();
    return () => {
      alive = false;
    };
  }, [invoice]);

  useEffect(() => {
    if (!invoice || !autoPrint) return;
    const invoiceId = invoice.id;
    const timer = window.setTimeout(async () => {
      if (printedInvoiceIdRef.current === invoiceId) return;
      printedInvoiceIdRef.current = invoiceId;

      if (isAutoPrintPrinterEnabled()) {
        const widthMode = widthModeForPaperMm(paperWidthMm);
        await autoConnectUsbThermalPrinter({ allowPrompt: false });
        const winPrinter = getSavedWindowsPrinter();
        if (winPrinter) {
          const res = await printViaWindowsLocalSpooler({
            printerName: winPrinter.name,
            mode: winPrinter.mode,
            paperWidthMm,
            invoice,
            store,
          });
          if (res.ok) {
            setSendFeedback({
              ok: true,
              text: `Auto-printed directly to "${winPrinter.name}" ✓`,
            });
            onAutoPrintCompleteRef.current?.();
            return;
          }
        }
        const bytes = await buildEscPosReceiptBytesWithLogo(invoice, store, widthMode);
        const direct = await autoPrintToPairedThermalPrinter(bytes);
        if (direct.ok) {
          setSendFeedback({
            ok: true,
            text: `Auto-printed directly via ${
              direct.via === "BLE"
                ? "Bluetooth"
                : direct.via === "USB"
                ? "Direct USB"
                : "USB/COM"
            } thermal printer ✓`,
          });
          onAutoPrintCompleteRef.current?.();
          return;
        }
      }

      for (let i = 0; i < 6; i++) {
        if (!document.querySelector("#printable-area [data-qr-pending='1']")) break;
        await new Promise((r) => setTimeout(r, 80));
      }
      const imgs = Array.from(
        document.querySelectorAll<HTMLImageElement>("#printable-area img")
      );
      await Promise.all(
        imgs.map((img) =>
          img.complete ? Promise.resolve() : img.decode().catch(() => undefined)
        )
      );
      window.print();
      onAutoPrintCompleteRef.current?.();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [invoice, autoPrint, paperWidthMm, store]);

  if (!invoice) return null;

  const targetPhone = sendPhone.trim() || invoice.customerPhone || "";

  async function handleSendReceipt(channel: "WHATSAPP" | "SMS") {
    if (!invoice) return;
    if (!targetPhone) {
      setSendFeedback({
        ok: false,
        text: "Enter customer mobile number below to send receipt.",
      });
      return;
    }
    setSendingChannel(channel);
    setSendFeedback(null);
    try {
      const res = await fetch("/api/pos/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          purpose: "INVOICE",
          invoiceId: invoice.id,
          phone: targetPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setSendFeedback({
          ok: false,
          text: data.error || `Failed to send ${channel}.`,
        });
        return;
      }
      if (data.status === "WA_LINK" && data.fallbackUrl) {
        window.open(data.fallbackUrl, "_blank", "noopener,noreferrer");
        setSendFeedback({
          ok: true,
          text: "Opened WhatsApp with formatted bill receipt.",
        });
      } else {
        setSendFeedback({
          ok: true,
          text: `${channel} receipt sent via ${data.provider}!`,
        });
      }
    } catch {
      setSendFeedback({
        ok: false,
        text: "Network error while sending receipt.",
      });
    } finally {
      setSendingChannel(null);
    }
  }

  function changeFormat(next: "THERMAL" | "A4", widthMm = paperWidthMm) {
    setFormat(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        "vb_printer_format",
        next === "A4" ? "A4" : widthModeForPaperMm(widthMm)
      );
    }
  }

  function handlePrintBill() {
    if (format === "THERMAL" && getSavedWindowsPrinter()) {
      void handleUsbSerialPrint();
      return;
    }
    void (async () => {
      for (let i = 0; i < 6; i++) {
        if (!document.querySelector("#printable-area [data-qr-pending='1']")) break;
        await new Promise((r) => setTimeout(r, 80));
      }
      const imgs = Array.from(
        document.querySelectorAll<HTMLImageElement>("#printable-area img")
      );
      await Promise.all(
        imgs.map((img) =>
          img.complete ? Promise.resolve() : img.decode().catch(() => undefined)
        )
      );
      window.print();
    })();
  }

  async function handleUsbSerialPrint() {
    if (!invoice) return;
    setPrintingUsb(true);
    setSendFeedback(null);
    try {
      const widthMode = widthModeForPaperMm(paperWidthMm);
      await autoConnectUsbThermalPrinter({ allowPrompt: true });
      const winPrinter = getSavedWindowsPrinter();
      if (winPrinter) {
        const send = (confirmMode: boolean) =>
          printViaWindowsLocalSpooler({
            printerName: winPrinter.name,
            mode: winPrinter.mode,
            paperWidthMm,
            invoice,
            store,
            confirmMode,
          });
        const winRes = await send(false);
        if (winRes.needsModeConfirm) {
          setPrintConfirm({
            message: `${winRes.error}\n\nConfirm that the printer is in Receipt mode to print this bill.`,
            printerName: winPrinter.name,
            mode: winPrinter.mode,
          });
          return;
        }
        if (winRes.ok) {
          setHasPairedPort(true);
          setSendFeedback({
            ok: true,
            text: `Printed ${paperWidthMm}mm bill on "${winPrinter.name}" ✓`,
          });
          return;
        }
        if (winRes.error) {
          setSendFeedback({ ok: false, text: winRes.error });
          return;
        }
      }

      const bytes = await buildEscPosReceiptBytesWithLogo(invoice, store, widthMode);
      // Try already-saved / paired BLE/Serial/WebUSB printer (no popup!)
      const existing = await autoPrintToPairedThermalPrinter(bytes);
      if (existing.ok) {
        setHasPairedPort(true);
        setSendFeedback({
          ok: true,
          text: `Printed directly to connected ${existing.via === "BLE" ? "Bluetooth" : existing.via === "USB" ? "USB" : "USB/COM"} printer!`,
        });
        return;
      }

      // Open friendly PeriPeri / Windows USB Printer auto-detector modal instead of empty serial dialog
      setUsbSetupOpen(true);
    } catch {
      setUsbSetupOpen(true);
    } finally {
      setPrintingUsb(false);
    }
  }

  async function handlePairBlePrinter() {
    setPrintingUsb(true);
    setSendFeedback(null);
    try {
      const paired = await pairBleThermalPrinter();
      if (!paired.ok) {
        setShowPrinterGuide(true);
        setSendFeedback({ ok: false, text: paired.error || "BLE pairing failed." });
        return;
      }
      setPrinterLabel(paired.label);
      setHasPairedPort(true);
      setAutoThermalOn(true);
      if (invoice) {
        const widthMode = widthModeForPaperMm(paperWidthMm);
        const bytes = await buildEscPosReceiptBytesWithLogo(invoice, store, widthMode);
        const printed = await autoPrintToPairedThermalPrinter(bytes);
        setSendFeedback(
          printed.ok
            ? {
                ok: true,
                text: `Connected to ${paired.label} & printed! Auto-Print ON.`,
              }
            : {
                ok: true,
                text: `Connected to ${paired.label}. If PeriPage prints blank via BLE, use PeriPage Windows Driver + 58mm Print.`,
              }
        );
      }
    } finally {
      setPrintingUsb(false);
    }
  }

  const activeStore = invoice.store ?? store;
  const activeLogoUrl = activeStore?.logoUrl || store?.logoUrl || null;
  const storeName = activeStore?.name ?? "BillBadshah Store";
  const upiUri = activeStore?.upiId
    ? buildUpiLink({
        upiId: activeStore.upiId,
        upiName: activeStore.upiName || storeName,
        amount: invoice.grandTotal,
        invoiceNo: invoice.invoiceNo,
      })
    : "";

  const verifyQrData = JSON.stringify({
    inv: invoice.invoiceNo,
    store: storeName,
    total: invoice.grandTotal,
    date: invoice.createdAt,
  });

  const cgst = Number((invoice.taxAmount / 2).toFixed(2));
  const sgst = Number((invoice.taxAmount - cgst).toFixed(2));
  const totalQty = invoice.items.reduce((sum, i) => sum + i.qty, 0);
  const isGrocery = isGroceryStoreCategory(activeStore);
  const savings = computeInvoiceSavings(invoice);
  const mrpSavings = savings.totalSaved;
  const gstBreakup = isGrocery ? computeGroceryGstBreakup(invoice) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 backdrop-blur-xs">
      <div className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Top Action Bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-semibold">
                Invoice #{invoice.invoiceNo}
              </h3>
              <p className="text-[11px] text-slate-300">
                Petpooja / Vyapar style dual-format receipt
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg bg-slate-800 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => changeFormat("THERMAL")}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium transition ${
                  format === "THERMAL"
                    ? "bg-emerald-600 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Receipt className="h-3.5 w-3.5" />
                Bill {paperWidthMm}mm
              </button>
              <button
                type="button"
                onClick={() => changeFormat("A4")}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium transition ${
                  format === "A4"
                    ? "bg-emerald-600 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                A4
              </button>
            </div>

            <button
              type="button"
              onClick={() => setPaperSizeOpen((v) => !v)}
              title="Bill paper size — ek baar set karein, har print isi size me"
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                paperSizeOpen
                  ? "border-emerald-500 bg-emerald-900/60 text-emerald-100"
                  : "border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700"
              }`}
            >
              <Ruler className="h-3.5 w-3.5 text-emerald-400" />
              Paper Size
            </button>

            <button
              type="button"
              onClick={handleUsbSerialPrint}
              disabled={printingUsb}
              title="Direct ESC/POS USB or Bluetooth COM Auto-Connect Print"
              className={`hidden sm:flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                hasPairedPort
                  ? "border-emerald-500/70 bg-emerald-950/60 text-emerald-200 hover:bg-emerald-900/70"
                  : "border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700"
              }`}
            >
              <Printer className="h-3.5 w-3.5 text-emerald-400" />
              {printingUsb
                ? "Printing..."
                : hasPairedPort
                ? "Auto USB/BT Print"
                : "Connect USB/BT"}
            </button>

            {isWebBluetoothSupported() && (
              <button
                type="button"
                onClick={handlePairBlePrinter}
                disabled={printingUsb}
                title="Pair Bluetooth BLE Thermal Printer (58mm / 80mm)"
                className="hidden sm:flex items-center gap-1 rounded-lg border border-indigo-400/50 bg-indigo-950/70 px-2.5 py-1.5 text-xs font-semibold text-indigo-100 hover:bg-indigo-900 cursor-pointer"
              >
                BT BLE
              </button>
            )}

            <button
              type="button"
              onClick={() => setUsbSetupOpen(true)}
              className="rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
              title="USB / Thermal Printer Auto-Connect Setup"
            >
              {printerLabel ? `Printer: ${printerLabel.slice(0, 14)}` : "Printer Setup"}
            </button>

            <button
              type="button"
              onClick={handlePrintBill}
              disabled={printingUsb}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              {printingUsb ? "Printing..." : "Print Bill"}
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

        {paperSizeOpen && (
          <div className="no-print border-b border-slate-200 bg-white px-4 py-2.5">
            <PaperSizeSetting
              onSaved={(mm) => {
                changeFormat("THERMAL", mm);
                setSendFeedback({
                  ok: true,
                  text: `Paper size ${mm}mm saved — ab har bill isi size me print hoga ✓`,
                });
              }}
            />
          </div>
        )}

        {/* WhatsApp & SMS Receipt Share Strip */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs">
          <div className="flex items-center gap-2">
            <input
              type="tel"
              value={sendPhone}
              onChange={(e) => setSendPhone(e.target.value)}
              placeholder={
                invoice.customerPhone || "Customer mobile for WhatsApp / SMS"
              }
              className="w-48 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs outline-none focus:border-emerald-600"
            />
            <button
              type="button"
              disabled={sendingChannel !== null}
              onClick={() => handleSendReceipt("WHATSAPP")}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer disabled:opacity-60"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              {sendingChannel === "WHATSAPP" ? "Sending..." : "WhatsApp"}
            </button>
            <button
              type="button"
              disabled={sendingChannel !== null}
              onClick={() => handleSendReceipt("SMS")}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-800 hover:bg-indigo-100 cursor-pointer disabled:opacity-60"
            >
              <Smartphone className="h-3.5 w-3.5" />
              {sendingChannel === "SMS" ? "Sending..." : "SMS"}
            </button>
          </div>
          {sendFeedback && (
            <span
              className={`font-semibold ${
                sendFeedback.ok ? "text-emerald-700" : "text-rose-600"
              }`}
            >
              {sendFeedback.text}
            </span>
          )}
        </div>

        {/* Thermal / PeriPage Auto-Connect Status & Quick Setup Panel */}
        {(showPrinterGuide || hasPairedPort) && (
          <div className="no-print border-b border-slate-200 bg-emerald-50/60 px-4 py-2 text-[11px] text-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-900">
                  Thermal Auto-Connect:
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    hasPairedPort
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {hasPairedPort
                    ? `Paired (${printerLabel || "Ready"})`
                    : "Not paired via COM/BLE"}
                </span>
                <label className="inline-flex items-center gap-1 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoThermalOn}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setAutoThermalOn(next);
                      setAutoPrintPrinterEnabled(next);
                    }}
                    className="h-3.5 w-3.5 accent-emerald-600"
                  />
                  Auto-Print to paired printer without popup
                </label>
              </div>
              <div className="flex items-center gap-1.5">
                {isWebSerialSupported() && (
                  <button
                    type="button"
                    onClick={async () => {
                      let paired = await pairSerialPrinter();
                      if (!paired.ok) {
                        paired = await pairWebUsbPrinter();
                      }
                      if (paired.ok) {
                        setPrinterLabel(paired.label);
                        setHasPairedPort(true);
                        setAutoThermalOn(true);
                        setSendFeedback({
                          ok: true,
                          text: `Paired ${paired.label} — future bills auto-connect!`,
                        });
                      } else if (paired.error) {
                        setSendFeedback({ ok: false, text: paired.error });
                      }
                    }}
                    className="rounded-md bg-slate-900 px-2 py-1 text-[10px] font-bold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Re-Pair USB / COM Port
                  </button>
                )}
                {isWebBluetoothSupported() && (
                  <button
                    type="button"
                    onClick={handlePairBlePrinter}
                    className="rounded-md bg-indigo-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    Pair BT BLE
                  </button>
                )}
              </div>
            </div>
            {showPrinterGuide && (
              <div className="mt-1.5 rounded-lg border border-emerald-200 bg-white p-2 text-[10.5px] leading-relaxed text-slate-600">
                <strong className="text-slate-900">
                  USB / 58mm Thermal Printer Auto-Connect Guide:
                </strong>{" "}
                <strong>1) Direct USB ESC/POS (COM Port):</strong> Click{" "}
                <em>Connect USB/BT</em> once and select your printer&apos;s USB / COM port — Chrome remembers it and auto-connects every bill automatically.{" "}
                <strong>2) Windows USB Driver (POS-58 / 80mm):</strong> Install the printer&apos;s{" "}
                <em>Windows USB Driver</em>, set it as{" "}
                <strong>Default Printer (58mm / 80mm)</strong>, choose the matching paper size above, and launch Chrome with{" "}
                <code className="rounded bg-slate-100 px-1">--kiosk-printing</code> for zero-click instant prints.{" "}
                <strong>3) Android App:</strong> Enable your thermal printer&apos;s Print Service (or RawBT) in Android Settings &rarr; Printing.
              </div>
            )}
          </div>
        )}

        {/* Scrollable Preview Area */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-3 sm:p-6">
          <div id="printable-area">
            {(() => {
              const isCompact58 = paperWidthMm < 68;
              const previewMaxPx = isCompact58
                ? 292
                : Math.min(430, Math.round(paperWidthMm * 4.75));
              return (
                <>
                  <style>{
                    format === "A4"
                      ? `@media print { @page { size: A4; margin: 12mm; } }`
                      : `@media print { @page { size: ${paperWidthMm}mm auto; margin: 0; } #printable-area { width: ${paperWidthMm}mm !important; margin: 0 !important; padding: 0 !important; } .bb-thermal-receipt { box-sizing: border-box !important; width: ${paperWidthMm}mm !important; max-width: ${paperWidthMm}mm !important; padding: ${
                          isCompact58 ? "2.4mm 2.8mm" : "3mm 3.8mm"
                        } !important; font-family: Arial, Helvetica, sans-serif !important; font-size: ${
                          isCompact58 ? "7.6pt" : "8.2pt"
                        } !important; line-height: 1.28 !important; word-break: normal !important; overflow-wrap: break-word !important; } .bb-thermal-receipt table { width: 100% !important; table-layout: fixed !important; } .bb-thermal-receipt th, .bb-thermal-receipt td { white-space: nowrap; vertical-align: middle !important; line-height: 1.22 !important; } .bb-thermal-receipt td:first-child, .bb-thermal-receipt th:first-child { white-space: normal; word-break: normal; overflow-wrap: break-word; } .bb-thermal-receipt img { display: inline-block !important; opacity: 1 !important; max-width: 42mm !important; print-color-adjust: exact; -webkit-print-color-adjust: exact; } }`
                  }</style>
                  {format !== "A4" ? (
                    /* Auto-responsive Thermal Receipt (58mm 2-line / 80mm grid) */
                    <div
                      className={`bb-thermal-receipt mx-auto w-full rounded-md border border-slate-200 bg-white text-slate-900 shadow-sm print:mx-0 print:border-0 print:shadow-none ${
                        isCompact58
                          ? "px-3.5 py-3 text-[9px] leading-snug"
                          : "px-4 py-3.5 text-[10px] leading-snug"
                      }`}
                      style={{ maxWidth: `${previewMaxPx}px` }}
                    >
                      <div className="border-b border-dashed border-slate-400 pb-2 text-center">
                        {activeLogoUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={bwLogoSrc || activeLogoUrl}
                            alt={storeName}
                            className={`mx-auto mb-1.5 w-auto rounded object-contain ${
                              isCompact58 ? "max-h-12 max-w-[140px]" : "max-h-16 max-w-[200px]"
                            }`}
                            style={{
                              imageRendering: bwLogoSrc ? "pixelated" : "auto",
                              filter: bwLogoSrc ? "none" : "grayscale(1) contrast(2.2)",
                              printColorAdjust: "exact",
                              WebkitPrintColorAdjust: "exact",
                            }}
                          />
                        )}
                        {invoice.docType === "ESTIMATE" && (
                          <div className="mb-1 inline-block rounded border border-slate-800 px-1.5 py-0.5 text-[9px] font-bold uppercase">
                            ESTIMATE / QUOTATION
                          </div>
                        )}
                        <div
                          className={`font-bold uppercase break-words ${
                            isCompact58 ? "text-[13px]" : "text-[15px]"
                          }`}
                        >
                          {storeName}
                        </div>
                        {activeStore?.tagline && (
                          <div className="text-[9px] text-slate-700">
                            {activeStore.tagline}
                          </div>
                        )}
                        {activeStore?.address && (
                          <div className="mx-auto max-w-[92%] text-[9px] leading-snug text-slate-600 break-normal [overflow-wrap:break-word]">
                            {activeStore.address}
                            {activeStore.city ? `, ${activeStore.city}` : ""}
                          </div>
                        )}
                        <div className="text-[9.5px] text-slate-700">
                          Ph: {activeStore?.phone || "-"}
                          {activeStore?.altPhone ? ` / ${activeStore.altPhone}` : ""}
                        </div>
                        {activeStore?.gstin && (
                          <div className="text-[9.5px] font-semibold">
                            {isGrocery ? "GST NO. :" : "GSTIN:"} {activeStore.gstin}
                          </div>
                        )}
                        {activeStore?.defaultHsn && (
                          <div className="text-[9px] font-semibold text-slate-700">
                            HSN/SAC: {activeStore.defaultHsn}
                          </div>
                        )}
                        {isGrocery && (
                          <div className="mt-1 border-t border-dashed border-slate-300 pt-1 text-[10px] font-extrabold tracking-widest uppercase">
                            {invoice.docType === "ESTIMATE" ? "ESTIMATE" : "TAX INVOICE"}
                          </div>
                        )}
                      </div>

                      <div className="space-y-0.5 border-b border-dashed border-slate-400 py-1.5 text-[10px]">
                        <div className="flex flex-wrap items-center justify-between gap-x-2">
                          <span>
                            Bill No: <strong>{invoice.invoiceNo}</strong>
                          </span>
                          <span className="font-semibold uppercase">
                            {isGrocery ? `MODE : ${invoice.paymentMode}` : invoice.paymentMode}
                          </span>
                        </div>
                        <div>Date: {formatDateTime(invoice.createdAt)}</div>
                        <div className="flex flex-wrap items-center justify-between gap-x-2">
                          <span className="break-words">
                            Customer: {invoice.customerName}
                          </span>
                          {invoice.customerPhone && (
                            <span className="tabular-nums">
                              {invoice.customerPhone}
                            </span>
                          )}
                        </div>
                        {invoice.notes && (
                          <div className="mt-0.5 text-[9.5px] italic text-slate-600 break-words">
                            Note: {invoice.notes}
                          </div>
                        )}
                      </div>

                      {isGrocery ? (
                          <div className="border-b border-dashed border-slate-400 py-1.5 text-[9.25px]">
                            <table className="w-full table-fixed border-collapse">
                              <colgroup>
                                <col style={{ width: isCompact58 ? "38%" : "40%" }} />
                                <col style={{ width: "13%" }} />
                                <col style={{ width: "15%" }} />
                                <col style={{ width: "16%" }} />
                                <col style={{ width: isCompact58 ? "18%" : "16%" }} />
                              </colgroup>
                              <thead>
                                <tr className="border-b border-dashed border-slate-300 text-left font-bold text-slate-800">
                                  <th className="py-1 pr-1.5 align-middle">Particulars</th>
                                  <th className="py-1 px-0.5 text-right align-middle whitespace-nowrap">Qty</th>
                                  <th className="py-1 px-0.5 text-right align-middle whitespace-nowrap">MRP</th>
                                  <th className="py-1 px-0.5 text-right align-middle whitespace-nowrap">Rate</th>
                                  <th className="py-1 pl-0.5 text-right align-middle whitespace-nowrap">Amount</th>
                                </tr>
                              </thead>
                              <tbody>
                                {invoice.items.map((item) => {
                                  const unitSuffix =
                                    item.unit && item.unit !== "pcs" ? ` ${item.unit}` : "";
                                  const itemSaving = computeItemCustomerSaving(
                                    item,
                                    invoice.subtotal,
                                    invoice.discountAmount
                                  );
                                  return (
                                    <tr
                                      key={item.id}
                                      className="border-b border-dotted border-slate-200 last:border-b-0 align-top"
                                    >
                                      <td className="py-1.5 pr-1.5 align-top font-semibold uppercase leading-snug break-words text-slate-900">
                                        {item.productName}
                                        {item.packSize ? ` ${item.packSize}` : ""}
                                        {isCompact58 ? unitSuffix : ""}
                                        {(itemSaving.discountOff > 0.01 || itemSaving.totalSaved > 0.01) && (
                                          <div className="mt-0.5 text-[7.5px] font-bold normal-case leading-tight text-emerald-700">
                                            {itemSaving.discountOff > 0.01
                                              ? `Cash Disc: -Rs.${itemSaving.discountOff.toFixed(2)}`
                                              : ""}
                                            {itemSaving.discountOff > 0.01 && itemSaving.mrpOff > 0.01
                                              ? ` · Saved: Rs.${itemSaving.totalSaved.toFixed(2)}`
                                              : itemSaving.discountOff <= 0.01
                                              ? `Saved: Rs.${itemSaving.totalSaved.toFixed(2)}`
                                              : ""}
                                          </div>
                                        )}
                                      </td>
                                      <td className="py-1.5 px-0.5 text-right align-top whitespace-nowrap tabular-nums text-slate-800">
                                        {item.qty}
                                        {isCompact58 ? "" : unitSuffix}
                                      </td>
                                      <td className="py-1.5 px-0.5 text-right align-top whitespace-nowrap tabular-nums text-slate-700">
                                        {itemSaving.effectiveMrp.toFixed(1)}
                                      </td>
                                      <td className="py-1.5 px-0.5 text-right align-top whitespace-nowrap tabular-nums">
                                        {item.unitPrice.toFixed(2)}
                                      </td>
                                      <td className="py-1.5 pl-0.5 text-right align-top font-bold whitespace-nowrap tabular-nums text-slate-900">
                                        {item.lineTotal.toFixed(2)}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                      ) : isCompact58 ? (
                        /* 58mm Two-Line Clean Receipt Layout (prevents Qty wrapping underneath columns) */
                        <div className="border-b border-dashed border-slate-400 py-1.5 text-[9.25px]">
                          <div className="flex items-center justify-between border-b border-dashed border-slate-300 pb-1 font-bold text-slate-700">
                            <span>Item / Qty × Rate</span>
                            <span>Amt</span>
                          </div>
                          <div className="divide-y divide-dotted divide-slate-200">
                            {invoice.items.map((item) => {
                              const unitSuffix =
                                item.unit && item.unit !== "pcs" ? ` ${item.unit}` : "";
                              const itemSaving = computeItemCustomerSaving(
                                item,
                                invoice.subtotal,
                                invoice.discountAmount
                              );
                              return (
                                <div key={item.id} className="py-1.5 space-y-0.5">
                                  <div className="font-semibold leading-snug break-words text-slate-900">
                                    {item.productName}
                                    {(item.size || item.color || item.packSize) && (
                                      <span className="ml-1 font-normal text-[8.5px] text-slate-500">
                                        ({[item.packSize, item.size, item.color]
                                          .filter(Boolean)
                                          .join(" / ")})
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center justify-between gap-2 text-[8.75px] text-slate-700 tabular-nums">
                                    <span>
                                      {item.qty}
                                      {unitSuffix} × {item.unitPrice.toFixed(0)}
                                      {item.mrp > item.unitPrice && (
                                        <span className="ml-1 text-[8px] text-slate-400 line-through">
                                          MRP {item.mrp.toFixed(0)}
                                        </span>
                                      )}
                                      {(item.discountPct > 0 || itemSaving.discountOff > 0.01) && (
                                        <span className="ml-1 text-[8px] font-bold text-emerald-700">
                                          (Disc -Rs.{itemSaving.discountOff.toFixed(2)}
                                          {item.discountPct > 0
                                            ? ` / ${Number(item.discountPct.toFixed(1))}%`
                                            : ""}
                                          )
                                        </span>
                                      )}
                                    </span>
                                    <span className="font-bold text-slate-900 whitespace-nowrap">
                                      {item.lineTotal.toFixed(2)}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        /* 80mm+ Fixed-Proportion 4-Column Receipt Table */
                        <table className="w-full table-fixed border-b border-dashed border-slate-400 py-1.5 text-[9.5px]">
                          <colgroup>
                            <col style={{ width: "42%" }} />
                            <col style={{ width: "16%" }} />
                            <col style={{ width: "20%" }} />
                            <col style={{ width: "22%" }} />
                          </colgroup>
                          <thead>
                            <tr className="border-b border-dashed border-slate-300 text-left">
                              <th className="py-1 pr-1.5">Item</th>
                              <th className="py-1 px-0.5 text-center">Qty</th>
                              <th className="py-1 px-0.5 text-right">Rate</th>
                              <th className="py-1 pl-0.5 text-right">Amt</th>
                            </tr>
                          </thead>
                          <tbody>
                            {invoice.items.map((item) => {
                              const itemSaving = computeItemCustomerSaving(
                                item,
                                invoice.subtotal,
                                invoice.discountAmount
                              );
                              return (
                              <tr
                                key={item.id}
                                className="border-b border-dotted border-slate-200 last:border-b-0 align-top"
                              >
                                <td className="py-1.5 pr-1.5 break-words">
                                  <div className="font-semibold leading-snug">
                                    {item.productName}
                                  </div>
                                  {(item.size || item.color || item.packSize) && (
                                    <div className="text-[8.5px] text-slate-500">
                                      {[item.packSize, item.size, item.color]
                                        .filter(Boolean)
                                        .join(" / ")}
                                    </div>
                                  )}
                                  {(itemSaving.discountOff > 0.01 || itemSaving.mrpOff > 0.01) && (
                                    <div className="mt-0.5 text-[7.8px] font-bold text-emerald-700">
                                      {itemSaving.discountOff > 0.01
                                        ? `Cash Disc: -Rs.${itemSaving.discountOff.toFixed(2)}${
                                            item.discountPct > 0
                                              ? ` (${Number(item.discountPct.toFixed(1))}%)`
                                              : ""
                                          }`
                                        : `MRP Save: Rs.${itemSaving.mrpOff.toFixed(2)}`}
                                    </div>
                                  )}
                                </td>
                                <td className="py-1.5 px-0.5 text-center whitespace-nowrap tabular-nums">
                                  {item.qty}
                                  {item.unit && item.unit !== "pcs"
                                    ? ` ${item.unit}`
                                    : ""}
                                </td>
                                <td className="py-1.5 px-0.5 text-right whitespace-nowrap tabular-nums">
                                  <div>{item.unitPrice.toFixed(0)}</div>
                                  {item.mrp > item.unitPrice && (
                                    <div className="text-[8px] text-slate-400 line-through">
                                      {item.mrp.toFixed(0)}
                                    </div>
                                  )}
                                </td>
                                <td className="py-1.5 pl-0.5 text-right font-semibold whitespace-nowrap tabular-nums">
                                  {item.lineTotal.toFixed(2)}
                                </td>
                              </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}

                      {isGrocery ? (
                        <>
                          <div
                            className={`border-b border-dashed border-slate-400 py-2 ${
                              isCompact58 ? "text-[10px]" : "text-[10.5px]"
                            }`}
                          >
                            <div className="grid grid-cols-12 items-start gap-1">
                              <div className="col-span-5 text-[9.5px] leading-snug">
                                <div className="font-semibold">Tot Items/Qty</div>
                                <div className="tabular-nums font-bold">
                                  {invoice.items.length} / {totalQty.toFixed(3)}
                                </div>
                              </div>
                              <div className="col-span-7 space-y-0.5 tabular-nums">
                                <div className="flex justify-between">
                                  <span>Amount In MRP :</span>
                                  <span>{savings.mrpTotal.toFixed(2)}</span>
                                </div>
                                {invoice.discountAmount > 0 && (
                                  <div className="flex justify-between text-emerald-700">
                                    <span>Discount :</span>
                                    <span>-{invoice.discountAmount.toFixed(2)}</span>
                                  </div>
                                )}
                                <div className="flex justify-between">
                                  <span>Other Chrg. :</span>
                                  <span>{(invoice.roundOff || 0).toFixed(2)}</span>
                                </div>
                                <div
                                  className={`flex justify-between border-t border-slate-300 pt-0.5 font-extrabold ${
                                    isCompact58 ? "text-[11px]" : "text-[12px]"
                                  }`}
                                >
                                  <span>Net Amt :</span>
                                  <span>{invoice.grandTotal.toFixed(2)}</span>
                                </div>
                              </div>
                            </div>
                          </div>

                          <div
                            className={`space-y-0.5 border-b border-dashed border-slate-400 py-1.5 tabular-nums ${
                              isCompact58 ? "text-[9.5px]" : "text-[10px]"
                            }`}
                          >
                            <div className="font-bold">Payment Details :</div>
                            <div className="grid grid-cols-2 gap-x-3">
                              <div className="flex justify-between">
                                <span>Cash Amt.:</span>
                                <span>{invoice.cashPaid.toFixed(2)}</span>
                              </div>
                              <div className="flex justify-between">
                                <span>UPI Amt.:</span>
                                <span>{invoice.upiPaid.toFixed(2)}</span>
                              </div>
                              <div className="flex justify-between">
                                <span>Bill Amt.:</span>
                                <span>{invoice.grandTotal.toFixed(2)}</span>
                              </div>
                              <div className="flex justify-between">
                                <span>Card Amt.:</span>
                                <span>{invoice.cardPaid.toFixed(2)}</span>
                              </div>
                            </div>
                            {(invoice.dueAmount > 0 || invoice.paymentMode === "CREDIT") && (
                              <div className="flex justify-between font-bold text-rose-700">
                                <span>Balance Due ({invoice.paymentStatus}) :</span>
                                <span>{invoice.dueAmount.toFixed(2)}</span>
                              </div>
                            )}
                          </div>

                          {mrpSavings > 0 && (
                            <div className="border-b border-dashed border-slate-400 py-2 text-center">
                              <div className="text-[11.5px] font-extrabold tracking-wide text-slate-900">
                                YOU HAVE SAVED Rs. {mrpSavings.toFixed(2)}
                              </div>
                              <div className="text-[8.5px] font-semibold text-emerald-700">
                                {savings.mrpSavings > 0 && savings.totalDiscountSavings > 0
                                  ? `(MRP Off Rs.${savings.mrpSavings.toFixed(2)} + Disc Rs.${savings.totalDiscountSavings.toFixed(2)})`
                                  : "(Aapki Kul Bachat)"}
                              </div>
                            </div>
                          )}

                          {gstBreakup && gstBreakup.rows.length > 0 && invoice.taxAmount > 0 && (
                            <div
                              className={`border-b border-dashed border-slate-400 py-1.5 tabular-nums ${
                                isCompact58 ? "text-[8.5px]" : "text-[9.5px]"
                              }`}
                            >
                              <div className="mb-1 text-center font-bold uppercase tracking-tight">
                                ==== GST BREAKUP ({activeStore?.taxInclusive ? "INCLUSIVE" : "EXCLUSIVE"}) ====
                              </div>
                              <div className="grid grid-cols-5 border-b border-dashed border-slate-300 pb-0.5 font-bold">
                                <span>GST%</span>
                                <span className="text-right">Taxable</span>
                                <span className="text-right">CGST</span>
                                <span className="text-right">SGST</span>
                                <span className="text-right">NET</span>
                              </div>
                              {gstBreakup.rows.map((r) => (
                                <div key={r.gstRate} className="grid grid-cols-5 py-0.5">
                                  <span>{r.gstRate}%</span>
                                  <span className="text-right">{r.taxableValue.toFixed(2)}</span>
                                  <span className="text-right">{r.cgst.toFixed(2)}</span>
                                  <span className="text-right">{r.sgst.toFixed(2)}</span>
                                  <span className="text-right">{r.netAmount.toFixed(2)}</span>
                                </div>
                              ))}
                              <div className="mt-0.5 grid grid-cols-5 border-t border-dashed border-slate-300 pt-0.5 font-bold">
                                <span>NET</span>
                                <span className="text-right">
                                  {gstBreakup.totals.taxableValue.toFixed(2)}
                                </span>
                                <span className="text-right">
                                  {gstBreakup.totals.cgst.toFixed(2)}
                                </span>
                                <span className="text-right">
                                  {gstBreakup.totals.sgst.toFixed(2)}
                                </span>
                                <span className="text-right">
                                  {gstBreakup.totals.netAmount.toFixed(2)}
                                </span>
                              </div>
                            </div>
                          )}
                        </>
                      ) : (
                        <div
                          className={`space-y-0.5 border-b border-dashed border-slate-400 py-2 ${
                            isCompact58 ? "text-[10px]" : "text-[11px]"
                          }`}
                        >
                          <div className="flex justify-between gap-2">
                            <span>
                              Items: {invoice.items.length} (Qty: {totalQty})
                            </span>
                            <span className="tabular-nums whitespace-nowrap">
                              {formatINR(invoice.subtotal)}
                            </span>
                          </div>
                          {savings.totalDiscountSavings > 0 && (
                            <div className="flex justify-between gap-2 font-semibold text-emerald-700">
                              <span>Cash Discount Given</span>
                              <span className="tabular-nums whitespace-nowrap">
                                -{formatINR(savings.totalDiscountSavings)}
                              </span>
                            </div>
                          )}
                          {invoice.taxAmount > 0 && (
                            <>
                              <div className="flex justify-between gap-2 text-slate-600">
                                <span>CGST (Incl/Tax)</span>
                                <span className="tabular-nums whitespace-nowrap">
                                  {formatINR(cgst)}
                                </span>
                              </div>
                              <div className="flex justify-between gap-2 text-slate-600">
                                <span>SGST (Incl/Tax)</span>
                                <span className="tabular-nums whitespace-nowrap">
                                  {formatINR(sgst)}
                                </span>
                              </div>
                            </>
                          )}
                          {invoice.roundOff !== 0 && (
                            <div className="flex justify-between gap-2 text-slate-600">
                              <span>Round Off</span>
                              <span className="tabular-nums whitespace-nowrap">
                                {invoice.roundOff > 0 ? "+" : ""}
                                {invoice.roundOff.toFixed(2)}
                              </span>
                            </div>
                          )}
                          <div
                            className={`flex justify-between border-t border-slate-300 pt-1 font-bold ${
                              isCompact58 ? "text-xs" : "text-sm"
                            }`}
                          >
                            <span>NET PAYABLE</span>
                            <span className="tabular-nums whitespace-nowrap">
                              {formatINR(invoice.grandTotal)}
                            </span>
                          </div>
                          {(invoice.dueAmount > 0 || invoice.paymentMode === "CREDIT") && (
                            <>
                              <div className="flex justify-between font-semibold text-emerald-700">
                                <span>Paid Now</span>
                                <span className="tabular-nums whitespace-nowrap">
                                  {formatINR(invoice.paidAmount)}
                                </span>
                              </div>
                              <div className="flex justify-between font-bold text-rose-700">
                                <span>Balance Due ({invoice.paymentStatus})</span>
                                <span className="tabular-nums whitespace-nowrap">
                                  {formatINR(invoice.dueAmount)}
                                </span>
                              </div>
                            </>
                          )}
                          {mrpSavings > 0 && (
                            <div className="mt-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-center text-[9.5px] font-extrabold text-emerald-800">
                              <div>YOU SAVED {formatINR(mrpSavings)} ON THIS BILL!</div>
                              {savings.mrpSavings > 0 && savings.totalDiscountSavings > 0 && (
                                <div className="text-[8.5px] font-semibold text-emerald-700">
                                  MRP Off {formatINR(savings.mrpSavings)} + Discount{" "}
                                  {formatINR(savings.totalDiscountSavings)}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* UPI or Verify QR */}
                      <div className="flex flex-col items-center py-2 text-center">
                        {upiUri ? (
                          <>
                            <div className="mb-1 text-[9.5px] font-bold uppercase">
                              Scan &amp; Pay via UPI
                            </div>
                            <QrCodeImage
                              value={upiUri}
                              size={isCompact58 ? 78 : 92}
                              alt="UPI Payment QR"
                            />
                            <div className="mt-1 text-[9px] text-slate-600 break-all">
                              UPI ID: {activeStore?.upiId}
                            </div>
                          </>
                        ) : (
                          <>
                            <QrCodeImage
                              value={verifyQrData}
                              size={isCompact58 ? 74 : 84}
                              alt="Bill QR"
                            />
                            <div className="mt-1 text-[8.5px] text-slate-500">
                              Digital Bill Verification QR
                            </div>
                          </>
                        )}
                        <p className="mt-1.5 text-[9.5px] font-bold leading-snug text-slate-800">
                          {isGrocery
                            ? "*** Thank You!! Visit Again!! ***"
                            : activeStore?.footerNote || "Thank you for shopping with us!"}
                        </p>
                        {isGrocery && (
                          <div className="mt-1.5 w-full border-t border-dashed border-slate-300 pt-1 text-left text-[8px] leading-snug text-slate-600 break-words">
                            <div className="font-bold underline">Terms &amp; Condition :-</div>
                            <div>
                              {activeStore?.footerNote ||
                                "Goods once purchased can be exchanged/returned along with original invoice as per store policy."}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* A4 Tax Invoice (Auto-Responsive Desktop & Mobile Preview) */
                    <div className="mx-auto w-full max-w-[740px] rounded-lg border border-slate-300 bg-white p-5 text-xs text-slate-900 shadow-sm sm:p-8 print:border-slate-400 print:p-6 print:shadow-none">
                      <div className="flex flex-col gap-3 border-b-2 border-slate-800 pb-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex items-start gap-3">
                          {activeStore?.logoUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={activeStore.logoUrl}
                              alt={storeName}
                              className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1 sm:h-14 sm:w-14"
                            />
                          )}
                          <div>
                            <div className="inline-block rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                              {invoice.docType === "ESTIMATE"
                                ? "Quotation / Estimate"
                                : "Tax Invoice"}
                            </div>
                            <h2 className="mt-1.5 text-lg font-bold text-slate-900 sm:text-xl">
                              {storeName}
                            </h2>
                            {activeStore?.tagline && (
                              <p className="text-[11px] font-medium text-slate-500">
                                {activeStore.tagline}
                              </p>
                            )}
                            {activeStore?.address && (
                              <p className="text-slate-600">
                                {activeStore.address}
                                {activeStore.city ? `, ${activeStore.city}` : ""}
                                {activeStore.state ? `, ${activeStore.state}` : ""}
                              </p>
                            )}
                            <p className="mt-0.5 text-slate-700">
                              Phone: {activeStore?.phone || "-"}
                              {activeStore?.altPhone ? ` / ${activeStore.altPhone}` : ""}
                              {activeStore?.gstin && (
                                <span className="ml-3 font-semibold">
                                  GSTIN: {activeStore.gstin}
                                </span>
                              )}
                              {activeStore?.defaultHsn && (
                                <span className="ml-3 text-slate-600">
                                  Default HSN: <strong>{activeStore.defaultHsn}</strong>
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="sm:text-right">
                          <div className="text-sm font-bold text-slate-900">
                            #{invoice.invoiceNo}
                          </div>
                          <div className="text-slate-600">
                            {formatDateTime(invoice.createdAt)}
                          </div>
                          <div className="mt-1 inline-block rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                            {invoice.status} · {invoice.paymentMode}
                          </div>
                        </div>
                      </div>

                      <div className="my-4 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 sm:gap-4">
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            Bill To
                          </div>
                          <div className="mt-0.5 text-sm font-bold text-slate-900">
                            {invoice.customerName}
                          </div>
                          {invoice.customerPhone && (
                            <div className="text-slate-600">
                              Phone: {invoice.customerPhone}
                            </div>
                          )}
                          {invoice.customerGstin && (
                            <div className="font-semibold text-slate-700">
                              GSTIN: {invoice.customerGstin}
                            </div>
                          )}
                        </div>
                        <div className="sm:text-right">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            Payment Summary
                          </div>
                          <div className="mt-0.5 text-slate-700">
                            Mode: <strong>{invoice.paymentMode}</strong>
                          </div>
                          {invoice.cashier?.name && (
                            <div className="text-slate-600">
                              Billed By: {invoice.cashier.name}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="overflow-x-auto -mx-2 px-2 sm:mx-0 sm:px-0">
                        <table className="min-w-[560px] w-full border-collapse border border-slate-300 text-xs">
                          <thead>
                            <tr className="bg-slate-900 text-white">
                              <th className="border border-slate-700 px-2.5 py-2 text-left">
                                #
                              </th>
                              <th className="border border-slate-700 px-2.5 py-2 text-left">
                                Garment / Product
                              </th>
                              <th className="border border-slate-700 px-2.5 py-2 text-center">
                                HSN
                              </th>
                              <th className="border border-slate-700 px-2.5 py-2 text-center">
                                Qty
                              </th>
                              <th className="border border-slate-700 px-2.5 py-2 text-right">
                                MRP
                              </th>
                              <th className="border border-slate-700 px-2.5 py-2 text-right">
                                Rate
                              </th>
                              <th className="border border-slate-700 px-2.5 py-2 text-right">
                                Cash Disc / Saved
                              </th>
                              <th className="border border-slate-700 px-2.5 py-2 text-right">
                                GST
                              </th>
                              <th className="border border-slate-700 px-2.5 py-2 text-right">
                                Amount
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {invoice.items.map((item, idx) => (
                              <tr key={item.id} className="border-b border-slate-200">
                                <td className="border border-slate-200 px-2.5 py-2">
                                  {idx + 1}
                                </td>
                                <td className="border border-slate-200 px-2.5 py-2">
                                  <div className="font-semibold text-slate-900">
                                    {item.productName}
                                  </div>
                                  <div className="text-[10px] text-slate-500">
                                    {[
                                      item.packSize ? `Pack: ${item.packSize}` : null,
                                      item.size ? `Size: ${item.size}` : null,
                                      item.color ? `Color: ${item.color}` : null,
                                      item.barcode ? `BC: ${item.barcode}` : null,
                                    ]
                                      .filter(Boolean)
                                      .join(" | ")}
                                  </div>
                                </td>
                                <td className="border border-slate-200 px-2.5 py-2 text-center">
                                  {item.hsnCode || activeStore?.defaultHsn || "-"}
                                </td>
                                <td className="border border-slate-200 px-2.5 py-2 text-center font-medium whitespace-nowrap tabular-nums">
                                  {item.qty} {item.unit && item.unit !== "pcs" ? item.unit : ""}
                                </td>
                                <td className="border border-slate-200 px-2.5 py-2 text-right text-slate-500 whitespace-nowrap tabular-nums">
                                  {formatINR(item.mrp)}
                                </td>
                                <td className="border border-slate-200 px-2.5 py-2 text-right whitespace-nowrap tabular-nums">
                                  {formatINR(item.unitPrice)}
                                </td>
                                <td className="border border-slate-200 px-2.5 py-2 text-right font-bold text-emerald-700 whitespace-nowrap tabular-nums">
                                  {(() => {
                                    const s = computeItemCustomerSaving(
                                      item,
                                      invoice.subtotal,
                                      invoice.discountAmount
                                    );
                                    if (s.discountOff > 0.01 && s.mrpOff > 0.01) {
                                      return (
                                        <div>
                                          <div>Disc -{formatINR(s.discountOff)}</div>
                                          <div className="text-[10px] font-medium text-emerald-600">
                                            Saved {formatINR(s.totalSaved)}
                                          </div>
                                        </div>
                                      );
                                    }
                                    if (s.discountOff > 0.01) {
                                      return `Disc -${formatINR(s.discountOff)}`;
                                    }
                                    return s.totalSaved > 0 ? formatINR(s.totalSaved) : "-";
                                  })()}
                                </td>
                                <td className="border border-slate-200 px-2.5 py-2 text-right whitespace-nowrap tabular-nums">
                                  {item.gstRate}%
                                </td>
                                <td className="border border-slate-200 px-2.5 py-2 text-right font-semibold whitespace-nowrap tabular-nums">
                                  {formatINR(item.lineTotal)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row">
                  <div className="flex items-center gap-3 rounded-lg border border-slate-200 p-3">
                    <QrCodeImage
                      value={upiUri || verifyQrData}
                      size={88}
                      alt="Invoice QR"
                    />
                    <div className="text-[11px] text-slate-600">
                      <div className="font-bold text-slate-900">
                        {upiUri ? "Scan to Pay via UPI" : "Verified Digital Invoice"}
                      </div>
                      {activeStore?.upiId && <div>UPI ID: {activeStore.upiId}</div>}
                      {invoice.notes && (
                        <div className="mt-1 font-medium text-slate-700">
                          Note: {invoice.notes}
                        </div>
                      )}
                      <div className="mt-1 max-w-[230px]">
                        {activeStore?.footerNote}
                      </div>
                      {activeStore?.signatureText && (
                        <div className="mt-3 pt-2 border-t border-slate-300 text-[10px] font-bold text-slate-800">
                          Authorized Signatory: {activeStore.signatureText}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="w-full max-w-[270px] space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    {isGrocery && (
                      <div className="flex justify-between text-slate-600">
                        <span>Amount In MRP ({invoice.items.length} / {totalQty.toFixed(3)})</span>
                        <span className="font-medium tabular-nums">
                          {formatINR(savings.mrpTotal)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-slate-600">Subtotal</span>
                      <span className="font-medium tabular-nums">
                        {formatINR(invoice.subtotal)}
                      </span>
                    </div>
                    {savings.totalDiscountSavings > 0 && (
                      <div className="flex justify-between font-semibold text-emerald-700">
                        <span>Total Cash Discount</span>
                        <span className="tabular-nums">
                          -{formatINR(savings.totalDiscountSavings)}
                        </span>
                      </div>
                    )}
                    {invoice.taxAmount > 0 && (
                      <>
                        <div className="flex justify-between text-slate-600">
                          <span>CGST</span>
                          <span className="tabular-nums">{formatINR(cgst)}</span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>SGST</span>
                          <span className="tabular-nums">{formatINR(sgst)}</span>
                        </div>
                      </>
                    )}
                    <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-bold text-slate-900">
                      <span>{isGrocery ? "Net Amt" : "Grand Total"}</span>
                      <span className="tabular-nums">
                        {formatINR(invoice.grandTotal)}
                      </span>
                    </div>
                    {(invoice.dueAmount > 0 || invoice.paymentMode === "CREDIT") && (
                      <>
                        <div className="flex justify-between text-emerald-700 font-semibold">
                          <span>Amount Paid</span>
                          <span className="tabular-nums">
                            {formatINR(invoice.paidAmount)}
                          </span>
                        </div>
                        <div className="flex justify-between text-rose-700 font-bold">
                          <span>Balance Due ({invoice.paymentStatus})</span>
                          <span className="tabular-nums">
                            {formatINR(invoice.dueAmount)}
                          </span>
                        </div>
                      </>
                    )}
                    {mrpSavings > 0 && (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-center text-[11px] font-extrabold text-emerald-800">
                        <div>
                          {isGrocery
                            ? `YOU HAVE SAVED ${formatINR(mrpSavings)}`
                            : `YOU SAVED ${formatINR(mrpSavings)}!`}
                        </div>
                        {isGrocery ? (
                          <div className="text-[9.5px] font-semibold text-emerald-700">
                            {savings.mrpSavings > 0 && savings.totalDiscountSavings > 0
                              ? `MRP Off ${formatINR(savings.mrpSavings)} + Discount ${formatINR(savings.totalDiscountSavings)}`
                              : `(Aapki Kul Bachat: ${formatINR(mrpSavings)})`}
                          </div>
                        ) : (
                          savings.mrpSavings > 0 &&
                          savings.totalDiscountSavings > 0 && (
                            <div className="text-[9.5px] font-semibold text-emerald-700">
                              MRP Off {formatINR(savings.mrpSavings)} + Discount{" "}
                              {formatINR(savings.totalDiscountSavings)}
                            </div>
                          )
                        )}
                      </div>
                    )}
                  </div>
                </div>
                {isGrocery && gstBreakup && gstBreakup.rows.length > 0 && invoice.taxAmount > 0 && (
                  <div className="mt-4 rounded-lg border border-slate-300 p-3">
                    <div className="mb-2 text-center text-[11px] font-bold uppercase tracking-wide text-slate-800">
                      GST Breakup ({activeStore?.taxInclusive ? "Inclusive" : "Exclusive"})
                    </div>
                    <table className="w-full border-collapse text-[11px] tabular-nums">
                      <thead>
                        <tr className="border-b border-slate-300 text-slate-600">
                          <th className="py-1 text-left">GST%</th>
                          <th className="py-1 text-right">Taxable Value</th>
                          <th className="py-1 text-right">CGST Amt.</th>
                          <th className="py-1 text-right">SGST Amt.</th>
                          <th className="py-1 text-right">NET Amt.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {gstBreakup.rows.map((r) => (
                          <tr key={r.gstRate} className="border-b border-slate-200">
                            <td className="py-1">{r.gstRate}%</td>
                            <td className="py-1 text-right">{r.taxableValue.toFixed(2)}</td>
                            <td className="py-1 text-right">{r.cgst.toFixed(2)}</td>
                            <td className="py-1 text-right">{r.sgst.toFixed(2)}</td>
                            <td className="py-1 text-right font-semibold">{r.netAmount.toFixed(2)}</td>
                          </tr>
                        ))}
                        <tr className="font-bold text-slate-900">
                          <td className="pt-1">NET</td>
                          <td className="pt-1 text-right">{gstBreakup.totals.taxableValue.toFixed(2)}</td>
                          <td className="pt-1 text-right">{gstBreakup.totals.cgst.toFixed(2)}</td>
                          <td className="pt-1 text-right">{gstBreakup.totals.sgst.toFixed(2)}</td>
                          <td className="pt-1 text-right">{gstBreakup.totals.netAmount.toFixed(2)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
                </>
              );
            })()}
          </div>
        </div>
      </div>

      <UsbPrinterSetupModal
        open={usbSetupOpen}
        store={invoice.store ?? store}
        hasActiveInvoice
        onClose={() => setUsbSetupOpen(false)}
        onConnected={(label) => {
          setPrinterLabel(label);
          setHasPairedPort(true);
          setAutoThermalOn(true);
          setSendFeedback({
            ok: true,
            text: `Connected "${label}" — Auto-Print ON ✓`,
          });
        }}
      />

      <ConfirmModal
        open={Boolean(printConfirm)}
        title="Confirm Receipt Printer Mode"
        message={printConfirm?.message ?? ""}
        confirmLabel="Yes, Print Bill"
        cancelLabel="Cancel"
        variant="warning"
        busy={printingUsb}
        onCancel={() => setPrintConfirm(null)}
        onConfirm={async () => {
          if (!printConfirm || !invoice) return;
          setPrintingUsb(true);
          try {
            const winRes = await printViaWindowsLocalSpooler({
              printerName: printConfirm.printerName,
              mode: printConfirm.mode,
              paperWidthMm,
              invoice,
              store,
              confirmMode: true,
            });
            setPrintConfirm(null);
            if (winRes.ok) {
              setHasPairedPort(true);
              setSendFeedback({
                ok: true,
                text: `Printed ${paperWidthMm}mm bill on "${printConfirm.printerName}" ✓`,
              });
            }
          } finally {
            setPrintingUsb(false);
          }
        }}
      />
    </div>
  );
}
