/* eslint-disable @next/next/no-img-element */
import { BRAND_CONFIG } from "@/lib/brand";

interface BrandLogoProps {
  sizeClass?: string;
  showWordmark?: boolean;
  wordmarkSize?: string;
  subtitle?: string;
  darkText?: boolean;
}

export function BrandLogo({
  sizeClass = "h-10 w-10",
  showWordmark = false,
  wordmarkSize = "text-xl",
  subtitle,
  darkText = false,
}: BrandLogoProps) {
  return (
    <div className="inline-flex items-center gap-2.5">
      <div
        className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-900 shadow-md ring-1 ring-emerald-500/30 ${sizeClass}`}
      >
        <img
          src={BRAND_CONFIG.logoSrc}
          alt="BillBadshah Logo"
          className="h-full w-full object-cover"
        />
      </div>
      {showWordmark && (
        <div className="min-w-0">
          <div
            className={`font-extrabold tracking-tight leading-tight ${wordmarkSize} ${
              darkText ? "text-slate-900" : "text-white"
            }`}
          >
            Bill<span className="text-emerald-500">Badshah</span>
          </div>
          {subtitle && (
            <div
              className={`text-[11px] font-medium truncate ${
                darkText ? "text-slate-500" : "text-emerald-300"
              }`}
            >
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
