"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Camera, Check, Keyboard, Repeat, X } from "lucide-react";

interface MobileScannerModalProps {
  open: boolean;
  onClose: () => void;
  onScan: (code: string) => void;
  continuousDefault?: boolean;
  lastScanStatus?: string | null;
}

const SAMPLE_BARCODES = [
  { label: "Colgate 200g", code: "8901314010520" },
  { label: "Maggi 70g", code: "8901058851298" },
  { label: "Tata Salt 1kg", code: "8904043901015" },
];

/** Pops caused by our own history.back() on close, which must not close a reopened scanner. */
let selfBackPending = 0;
const selfBackEvents = new WeakSet<Event>();
let popGuardInstalled = false;
function ensurePopGuard() {
  if (popGuardInstalled) return;
  popGuardInstalled = true;
  window.addEventListener("popstate", (e) => {
    if (selfBackPending > 0) {
      selfBackPending -= 1;
      selfBackEvents.add(e);
    }
  });
}

export function MobileScannerModal({
  open,
  onClose,
  onScan,
  continuousDefault = true,
  lastScanStatus = null,
}: MobileScannerModalProps) {
  const [error, setError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");
  const [continuous, setContinuous] = useState(continuousDefault);
  const lastScannedRef = useRef<{ code: string; time: number }>({
    code: "",
    time: 0,
  });
  const continuousRef = useRef(continuous);
  const onScanRef = useRef(onScan);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    continuousRef.current = continuous;
    onScanRef.current = onScan;
    onCloseRef.current = onClose;
  }, [continuous, onScan, onClose]);

  // A unique id per mount, so a late clear() from a closed scanner can never wipe a newly opened one.
  const readerId = `pos-camera-reader-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const readerRef = useRef<HTMLDivElement | null>(null);

  // Phone Back button closes the scanner instead of leaving the page.
  useEffect(() => {
    if (!open) return;
    ensurePopGuard();
    let closedByBack = false;
    window.history.pushState({ bbScannerModal: true }, "");
    const onPop = (e: PopStateEvent) => {
      if (selfBackEvents.has(e)) return;
      closedByBack = true;
      onCloseRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (!closedByBack && window.history.state?.bbScannerModal) {
        selfBackPending += 1;
        window.history.back();
      }
    };
  }, [open]);

  // Block pull-to-refresh while the camera is open.
  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const body = document.body;
    const prev = [html.style.overscrollBehaviorY, body.style.overscrollBehaviorY];
    html.style.overscrollBehaviorY = "none";
    body.style.overscrollBehaviorY = "none";
    return () => {
      html.style.overscrollBehaviorY = prev[0];
      body.style.overscrollBehaviorY = prev[1];
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    let isStopped = false;
    let html5Qr: import("html5-qrcode").Html5Qrcode | null = null;
    let startPromise: Promise<unknown> | null = null;
    const container = readerRef.current;

    const releaseCamera = async () => {
      const inst = html5Qr;
      html5Qr = null;
      if (inst) {
        try {
          if (inst.isScanning) await inst.stop();
        } catch {
          // Already stopped
        }
        try {
          inst.clear();
        } catch {
          // Element already removed
        }
      }
      container?.querySelectorAll("video").forEach((video) => {
        const stream = video.srcObject as MediaStream | null;
        stream?.getTracks().forEach((t) => t.stop());
        video.srcObject = null;
      });
    };

    async function startScanner() {
      try {
        setError(null);
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import(
          "html5-qrcode"
        );
        if (isStopped) return;

        html5Qr = new Html5Qrcode(readerId, {
          verbose: false,
          formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.QR_CODE,
          ],
        });

        startPromise = html5Qr.start(
          { facingMode: "environment" },
          {
            fps: 15,
            qrbox: { width: 270, height: 150 },
          },
          (decodedText) => {
            const now = Date.now();
            if (
              lastScannedRef.current.code === decodedText &&
              now - lastScannedRef.current.time < 1300
            ) {
              return;
            }
            lastScannedRef.current = { code: decodedText, time: now };
            if (typeof navigator !== "undefined" && "vibrate" in navigator) {
              navigator.vibrate(60);
            }
            if (isStopped) return;
            onScanRef.current(decodedText.trim());
            if (!continuousRef.current) {
              onCloseRef.current();
            }
          },
          () => {}
        );
        await startPromise;
        if (isStopped) await releaseCamera();
      } catch (err) {
        if (isStopped) {
          await releaseCamera();
          return;
        }
        const msg =
          err instanceof Error
            ? err.message
            : typeof err === "string"
            ? err
            : "Camera access denied or unavailable.";
        setError(
          `Camera unavailable (${msg}). Enter or test a packaged barcode below.`
        );
      }
    }

    startScanner();

    return () => {
      isStopped = true;
      // Wait for a pending camera start before stopping, otherwise the stream keeps running after close.
      Promise.resolve(startPromise)
        .catch(() => {})
        .finally(() => {
          void releaseCamera();
        });
    };
  }, [open, readerId]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto overscroll-contain bg-slate-950/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-semibold">
                Live Barcode / QR Scanner
              </h3>
              <p className="text-[11px] text-slate-300">
                Scan ready-made FMCG packs (EAN-13) or store tags
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-slate-700">
              <Repeat className="h-3.5 w-3.5 text-emerald-600" />
              Continuous Multi-Item Scan
            </span>
            <button
              type="button"
              onClick={() => setContinuous((v) => !v)}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition cursor-pointer ${
                continuous
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-200 text-slate-700"
              }`}
            >
              {continuous ? "ON" : "OFF"}
            </button>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
            <div ref={readerRef} id={readerId} className="min-h-[220px] w-full" />
          </div>

          {lastScanStatus && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
              <Check className="h-4 w-4 text-emerald-600 shrink-0" />
              <span className="truncate">{lastScanStatus}</span>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {error}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (manualCode.trim()) {
                onScan(manualCode.trim());
                setManualCode("");
                if (!continuous) onClose();
              }
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Keyboard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Type or paste EAN barcode..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              Scan
            </button>
          </form>

          {/* Quick sample FMCG test barcodes */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Quick Test:
            </span>
            {SAMPLE_BARCODES.map((b) => (
              <button
                key={b.code}
                type="button"
                onClick={() => {
                  onScan(b.code);
                  if (!continuous) onClose();
                }}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-emerald-400 hover:bg-emerald-50 cursor-pointer"
              >
                {b.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            Done Scanning
          </button>
        </div>
      </div>
    </div>
  );
}
