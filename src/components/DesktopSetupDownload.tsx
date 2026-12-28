"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileArchive,
  Monitor,
  ShieldCheck,
  X,
} from "lucide-react";
import { BRAND_CONFIG } from "@/lib/brand";
import { WhatsAppIcon } from "@/components/FloatingWhatsAppButton";

type TriggerVariant = "hero" | "card" | "demo" | "footer";

const VARIANT_CLASSES: Record<TriggerVariant, string> = {
  hero: "inline-flex items-center gap-2 rounded-xl border border-sky-400/50 bg-sky-500/15 px-4 py-3.5 text-sm font-extrabold text-sky-100 shadow-sm transition hover:border-sky-300 hover:bg-sky-500/25 cursor-pointer",
  card: "inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-extrabold text-white transition hover:bg-emerald-700 cursor-pointer",
  demo: "inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-extrabold text-emerald-900 transition hover:bg-emerald-100 cursor-pointer",
  footer:
    "inline-flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-xs font-extrabold text-sky-200 transition hover:bg-sky-500/25 cursor-pointer",
};

const VARIANT_LABELS: Record<TriggerVariant, string> = {
  hero: "Download PC Setup (.exe)",
  card: "Download PC Setup (.exe)",
  demo: `Download Windows PC Setup (${BRAND_CONFIG.desktopSetupSizeLabel})`,
  footer: "Windows PC Setup (.exe)",
};

export function DesktopDownloadTrigger({
  variant = "hero",
  label,
  className,
}: {
  variant?: TriggerVariant;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  async function handleCopySha() {
    try {
      await navigator.clipboard.writeText(BRAND_CONFIG.desktopSetupSha256);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2000);
    } catch {
      // Ignore clipboard errors in restricted browsers
    }
  }

  const Icon = variant === "demo" ? Download : Monitor;
  const iconClass =
    variant === "hero" || variant === "footer"
      ? "h-4 w-4 text-sky-300"
      : variant === "demo"
        ? "h-4 w-4 text-emerald-700"
        : "h-3.5 w-3.5";

  return (
    <>
      <a
        href={BRAND_CONFIG.desktopSetupUrl}
        download={BRAND_CONFIG.desktopSetupFileName}
        onClick={() => setOpen(true)}
        className={className || VARIANT_CLASSES[variant]}
      >
        <Icon className={iconClass} />
        <span>{label || VARIANT_LABELS[variant]}</span>
      </a>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="desktop-download-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-slate-950 px-5 py-4 text-white">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                    <Monitor className="h-5 w-5" />
                  </div>
                  <div>
                    <h3
                      id="desktop-download-title"
                      className="text-sm font-extrabold sm:text-base"
                    >
                      Downloading BillBadshah POS Desktop
                    </h3>
                    <p className="text-xs text-slate-300">
                      Windows 10 / 11 (64-bit) &middot; {BRAND_CONFIG.desktopSetupSizeLabel} &middot; Offline Ready
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close download guide"
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 p-5 text-slate-700">
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={BRAND_CONFIG.desktopSetupUrl}
                    download={BRAND_CONFIG.desktopSetupFileName}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-emerald-700"
                  >
                    <Download className="h-4 w-4" />
                    Download .EXE Again (4.4 MB)
                  </a>
                  <a
                    href={BRAND_CONFIG.desktopSetupZipUrl}
                    download={BRAND_CONFIG.desktopSetupZipFileName}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-extrabold text-slate-800 transition hover:bg-slate-100"
                  >
                    <FileArchive className="h-4 w-4 text-sky-600" />
                    Download .ZIP Mirror
                  </a>
                </div>

                <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs">
                  <div className="flex items-center gap-1.5 font-extrabold text-amber-900">
                    <ShieldCheck className="h-4 w-4 text-amber-600" />
                    Quick 2-Click Install Guide (New Release Notice)
                  </div>
                  <ol className="list-inside list-decimal space-y-1.5 leading-relaxed text-amber-950">
                    <li>
                      <strong>If Chrome pauses or says &ldquo;not commonly downloaded&rdquo;:</strong> click{" "}
                      <span className="rounded bg-white px-1.5 py-0.5 font-bold ring-1 ring-amber-300">
                        &#8942;
                      </span>{" "}
                      (3 dots) &rarr; <strong>Keep / Download anyway</strong>. Or use the{" "}
                      <strong>.ZIP Mirror</strong> button above.
                    </li>
                    <li>
                      <strong>Double-click</strong>{" "}
                      <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">
                        BillBadshah-POS-Setup.exe
                      </code>{" "}
                      &rarr; if Windows Defender SmartScreen appears, click{" "}
                      <strong>More info &rarr; Run anyway</strong> to install in 10 seconds.
                    </li>
                  </ol>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-bold text-slate-700">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Verified Official File (SHA-256)
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySha}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      {copiedHash ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy Hash
                        </>
                      )}
                    </button>
                  </div>
                  <div className="mt-1 break-all font-mono text-[10px] text-slate-500">
                    {BRAND_CONFIG.desktopSetupSha256}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                  <a
                    href={BRAND_CONFIG.whatsappDemoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-bold text-emerald-700 hover:underline"
                  >
                    <WhatsAppIcon className="h-4 w-4 text-[#25D366]" />
                    Need install help? WhatsApp Support ({BRAND_CONFIG.supportPhone})
                  </a>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
