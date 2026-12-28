"use client";

import { Download, Monitor } from "lucide-react";
import { BRAND_CONFIG } from "@/lib/brand";

type TriggerVariant = "hero" | "card" | "demo" | "footer";
type PackageFormat = "zip" | "exe";

const VARIANT_CLASSES: Record<TriggerVariant, string> = {
  hero: "inline-flex items-center gap-2 rounded-xl border border-sky-400/50 bg-sky-500/15 px-4 py-3.5 text-sm font-extrabold text-sky-100 shadow-sm transition hover:border-sky-300 hover:bg-sky-500/25",
  card: "inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-extrabold text-white transition hover:bg-emerald-700",
  demo: "inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-extrabold text-emerald-900 transition hover:bg-emerald-100",
  footer:
    "inline-flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-xs font-extrabold text-sky-200 transition hover:bg-sky-500/25",
};

const VARIANT_LABELS: Record<TriggerVariant, string> = {
  hero: "Download Windows PC (.zip)",
  card: "Download PC Setup (.zip)",
  demo: `Download Windows Setup (${BRAND_CONFIG.desktopSetupSizeLabel} .zip)`,
  footer: "Windows PC Setup (.zip)",
};

export function DesktopDownloadTrigger({
  variant = "hero",
  format = "zip",
  label,
  className,
}: {
  variant?: TriggerVariant;
  format?: PackageFormat;
  label?: string;
  className?: string;
}) {
  const Icon = variant === "demo" ? Download : Monitor;
  const iconClass =
    variant === "hero" || variant === "footer"
      ? "h-4 w-4 text-sky-300"
      : variant === "demo"
        ? "h-4 w-4 text-emerald-700"
        : "h-3.5 w-3.5";

  const href =
    format === "exe"
      ? BRAND_CONFIG.desktopSetupUrl
      : BRAND_CONFIG.desktopSetupZipUrl;
  const fileName =
    format === "exe"
      ? BRAND_CONFIG.desktopSetupFileName
      : BRAND_CONFIG.desktopSetupZipFileName;

  return (
    <a
      href={href}
      download={fileName}
      className={className || VARIANT_CLASSES[variant]}
    >
      <Icon className={iconClass} />
      <span>{label || VARIANT_LABELS[variant]}</span>
    </a>
  );
}
