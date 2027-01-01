"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Barcode,
  Bell,
  CheckCircle2,
  ChefHat,
  Cpu,
  Pause,
  Play,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  Smartphone,
  Sparkles,
  UtensilsCrossed,
  Wifi,
  Zap,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import {
  CATEGORY_DEMOS,
  resolveCategoryDemo,
  type CategoryDemoConfig,
  type CategoryDemoSlot,
} from "@/lib/category-demos";

const STEP_LABELS = [
  { id: 0, title: "1. Book / Scan", note: "Table, Tag, Pass or Item" },
  { id: 1, title: "2. Order & Tax", note: "Live Cart, KOT & GST" },
  { id: 2, title: "3. Payment", note: "UPI QR / Card / Cash" },
  { id: 3, title: "4. Print Bill", note: "80mm Thermal + Sync" },
] as const;

function inr(n: number) {
  const s = Math.round(n).toString();
  if (s.length <= 3) return `₹${s}`;
  return `₹${s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${s.slice(-3)}`;
}

function MiniDiningTable3D({
  slot,
  selected,
}: {
  slot: CategoryDemoSlot;
  selected: boolean;
}) {
  const cap = slot.capacity ?? 4;
  const used = slot.used ?? (slot.status === "FREE" ? 0 : cap);
  const isReady = slot.status === "READY";
  const isBusy = slot.status !== "FREE";
  const accent = isReady
    ? "#059669"
    : isBusy
    ? "#ea580c"
    : "#0d9488";

  return (
    <div
      className={`rounded-xl border p-1.5 transition-all duration-300 ${
        selected
          ? "border-orange-500 bg-orange-50/70 ring-2 ring-orange-200 shadow-xs"
          : isReady
          ? "border-emerald-300 bg-emerald-50/50"
          : isBusy
          ? "border-orange-200 bg-white"
          : "border-slate-200 bg-white"
      }`}
    >
      <div className="flex items-center justify-between text-[8px] font-extrabold">
        <span style={{ color: accent }}>{slot.label}</span>
        <span className="text-slate-500">{used}/{cap}</span>
      </div>
      {/* Mini 3D Table Surface + Chairs */}
      <div className="my-1.5 flex flex-col items-center">
        <div className="mb-0.5 flex gap-1">
          {Array.from({ length: Math.min(2, Math.ceil(cap / 2)) }).map((_, i) => (
            <span
              key={i}
              className="h-1.5 w-3 rounded-t-sm"
              style={{
                backgroundColor: i < used ? accent : "#cbd5e1",
              }}
            />
          ))}
        </div>
        <div
          className="flex h-5 w-11 items-center justify-center rounded-md border text-[8.5px] font-black text-white shadow-xs"
          style={{
            backgroundColor: accent,
            borderColor: accent,
          }}
        >
          {slot.amount ? inr(slot.amount) : "FREE"}
        </div>
        <div className="mt-0.5 flex gap-1">
          {Array.from({ length: Math.min(2, Math.floor(cap / 2)) }).map((_, i) => (
            <span
              key={i}
              className="h-1.5 w-3 rounded-b-sm"
              style={{
                backgroundColor: i + 2 < used ? accent : "#cbd5e1",
              }}
            />
          ))}
        </div>
      </div>
      <div className="truncate text-center text-[8px] font-bold text-slate-700">
        {slot.sub}
      </div>
    </div>
  );
}

export function CategoryPos3DShowcase({
  categorySlug,
  onSelectCategory,
  cityName,
  showCategorySwitcher = false,
}: {
  categorySlug?: string;
  onSelectCategory?: (slug: string) => void;
  cityName?: string;
  showCategorySwitcher?: boolean;
}) {
  const [internalSlug, setInternalSlug] = useState<string>(
    categorySlug || CATEGORY_DEMOS[1].slug
  );
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);

  const effectiveSlug = categorySlug || internalSlug;

  useEffect(() => {
    if (categorySlug) {
      setInternalSlug(categorySlug);
      setStep(0);
    }
  }, [categorySlug]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setStep((prev) => (prev + 1) % 4);
    }, 2600);
    return () => window.clearInterval(id);
  }, [playing]);

  const activeConfig: CategoryDemoConfig = useMemo(
    () => resolveCategoryDemo(effectiveSlug),
    [effectiveSlug]
  );

  function pickCategory(slug: string) {
    setInternalSlug(slug);
    setStep(0);
    setPlaying(true);
    onSelectCategory?.(slug);
  }

  const displayStoreName = cityName
    ? `${activeConfig.storeName} (${cityName})`
    : activeConfig.storeName;

  const visibleCount = step === 0 ? 1 : 3;
  const visibleItems = activeConfig.items.slice(0, visibleCount);
  const grandTotal = visibleItems.reduce((sum, it) => sum + it.price, 0);
  const fullTotal = activeConfig.items.reduce((sum, it) => sum + it.price, 0);
  const isHospitality = activeConfig.rendererKind === "HOSPITALITY_TABLES";
  const isPaying = step === 2;
  const isPaid = step === 3;

  const ribbonToneMap = {
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-900",
    amber: "border-amber-200 bg-amber-50 text-amber-900",
    indigo: "border-indigo-200 bg-indigo-50 text-indigo-900",
    rose: "border-rose-200 bg-rose-50 text-rose-900",
  } as const;

  return (
    <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-b from-slate-100 via-[#F4F6F9] to-slate-200/80 shadow-xl">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60 [background-image:linear-gradient(to_right,rgba(15,23,42,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.04)_1px,transparent_1px)] [background-size:32px_32px]"
      />

      {/* Category Switcher Bar */}
      {showCategorySwitcher && (
        <div className="relative z-10 border-b border-slate-800 bg-slate-950 px-3 py-3 text-white sm:px-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              Active Live Demo:{" "}
              <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-white">
                {activeConfig.shortName}
              </span>
            </div>
            <Link
              href={`/billing-software/${activeConfig.slug}`}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-extrabold text-slate-950 transition hover:bg-emerald-400"
            >
              Open Full {activeConfig.shortName} Page <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {CATEGORY_DEMOS.map((cat) => {
              const active = cat.slug === activeConfig.slug;
              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => pickCategory(cat.slug)}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                    active
                      ? "bg-emerald-500 text-slate-950 shadow-sm"
                      : "border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  {cat.shortName}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Stage Header & Controls */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold text-white"
              style={{ backgroundColor: activeConfig.accent }}
            >
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
              {activeConfig.shortName.toUpperCase()} LIVE SOFTWARE
            </span>
            <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
              {activeConfig.badgeText}
            </span>
          </div>
          <h3 className="mt-1 truncate text-sm font-extrabold text-slate-900 sm:text-base">
            {displayStoreName} — Real Web Counter + Android App + 80mm POS Printer
          </h3>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{playing ? "Pause" : "Auto Play"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setStep(0);
              setPlaying(true);
            }}
            aria-label="Restart Demo"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 4-Step Live Pipeline Strip */}
      <div className="relative z-10 grid grid-cols-2 gap-1.5 border-b border-slate-200 bg-slate-50 px-3 py-2 sm:grid-cols-4 sm:px-6">
        {STEP_LABELS.map((s) => {
          const active = step === s.id;
          const done = step > s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setStep(s.id);
                setPlaying(false);
              }}
              className={`flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 text-left transition cursor-pointer ${
                active
                  ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                  : done
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              <div className="min-w-0">
                <div className="truncate text-[11px] font-extrabold">{s.title}</div>
                <div
                  className={`truncate text-[9.5px] ${
                    active ? "text-emerald-300" : "text-slate-400"
                  }`}
                >
                  {s.note}
                </div>
              </div>
              {done && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
            </button>
          );
        })}
      </div>

      {/* 3D COUNTER STAGE: Real Web Desktop Monitor + Real Android App + 80mm Thermal POS Printer */}
      <div className="relative z-10 px-3 py-5 sm:px-6 sm:py-7">
        <div className="grid items-center gap-6 xl:grid-cols-[1.48fr_0.92fr] xl:[perspective:1600px]">
          {/* ==================== 1. 3D PC / DESKTOP MONITOR ==================== */}
          <div className="relative transition-transform duration-700 xl:[transform:rotateY(4deg)_rotateX(1deg)] xl:hover:[transform:rotateY(1deg)_rotateX(0deg)]">
            <div className="overflow-hidden rounded-2xl border-[5px] border-slate-900 bg-[#F4F6F9] shadow-[0_28px_60px_-12px_rgba(15,23,42,0.42)]">
              {/* REAL PosShell Header */}
              <div className="flex items-center justify-between gap-2 bg-slate-950 px-2.5 py-1.5 text-white">
                <div className="flex min-w-0 items-center gap-2">
                  <BrandLogo sizeClass="h-5 w-5" />
                  <span className="truncate text-[11px] font-extrabold tracking-tight">
                    {displayStoreName}
                  </span>
                  <span className="hidden sm:inline-block rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                    {activeConfig.shortName}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 text-[9.5px]">
                  <span className="inline-flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-emerald-400">
                    <Printer className="h-2.5 w-2.5" /> 80mm
                  </span>
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 font-bold text-emerald-300">
                    <Wifi className="h-2.5 w-2.5" /> Live
                  </span>
                  <Bell className="h-3 w-3 text-slate-400" />
                </div>
              </div>

              {/* REAL PosShell Body */}
              <div className="relative flex min-h-[345px]">
                {/* Left Sidebar */}
                <div className="hidden w-28 shrink-0 flex-col justify-between bg-slate-900 p-2 text-slate-300 sm:flex">
                  <div className="space-y-1">
                    {activeConfig.sidebarLinks.map((nav, idx) => {
                      const active =
                        isHospitality && step === 0 ? idx === 2 : idx === 1;
                      return (
                        <div
                          key={nav}
                          className={`truncate rounded-lg px-2 py-1 text-[9.5px] font-semibold ${
                            active
                              ? "bg-emerald-600 text-white font-bold shadow-xs"
                              : "text-slate-400"
                          }`}
                        >
                          {nav}
                        </div>
                      );
                    })}
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-1.5 text-[8.5px] text-slate-400">
                    <div className="font-bold text-white">Offline SQLite</div>
                    <div className="text-emerald-400">Auto Cron Sync ✓</div>
                  </div>
                </div>

                {/* Split POS Workspace */}
                <div className="relative grid flex-1 grid-cols-1 md:grid-cols-12">
                  {/* LEFT PANE: Profession-Specific Live Workspace */}
                  <div className="flex flex-col border-b border-slate-200 bg-[#F4F6F9] md:col-span-7 md:border-b-0 md:border-r">
                    {/* Search & Category Pills */}
                    <div className="space-y-1.5 border-b border-slate-200 bg-white p-2">
                      <div className="flex items-center gap-1.5">
                        <div className="flex flex-1 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-[9.5px] text-slate-500">
                          <Search className="h-3 w-3 shrink-0 text-slate-400" />
                          <span className="truncate">{activeConfig.searchPlaceholder}</span>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2 py-1 text-[9px] font-bold text-white">
                          <Barcode className="h-2.5 w-2.5 text-emerald-400" />
                          [F6]
                        </span>
                      </div>

                      <div className="flex gap-1 overflow-x-auto">
                        {activeConfig.categoryPills.map((pill, i) => (
                          <span
                            key={pill}
                            className={`shrink-0 rounded-md px-2 py-0.5 text-[9px] font-bold ${
                              i === 0
                                ? isHospitality
                                  ? "bg-orange-500 text-white"
                                  : "bg-emerald-600 text-white"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {pill}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Industry Specialty Ribbon (Unique per profession!) */}
                    <div className="grid grid-cols-3 gap-1 px-2 pt-2">
                      {activeConfig.specialtyRibbon.map((rb) => (
                        <div
                          key={rb.label}
                          className={`rounded-lg border px-1.5 py-1 text-[8px] ${
                            ribbonToneMap[rb.tone || "emerald"]
                          }`}
                        >
                          <div className="truncate font-semibold opacity-80">{rb.label}</div>
                          <div className="truncate font-extrabold">{rb.value}</div>
                        </div>
                      ))}
                    </div>

                    {/* BESPOKE SCREEN CONTENT BASED ON RENDERER KIND */}
                    {isHospitality ? (
                      <div className="flex flex-1 flex-col justify-between p-2 gap-2">
                        {/* Top: REAL 3D Floor Tables Grid */}
                        <div>
                          <div className="mb-1 flex items-center justify-between text-[8.5px] font-extrabold text-slate-600">
                            <span>FLOOR TABLES &amp; BOOKING MAP</span>
                            <span className="text-orange-600">
                              {step === 0 ? "Tap T2 -> Book Guest (4 Log)" : "Table T2 Running KOT #108"}
                            </span>
                          </div>
                          <div className="grid grid-cols-4 gap-1.5">
                            {activeConfig.slots.map((slot, idx) => (
                              <MiniDiningTable3D
                                key={slot.label}
                                slot={slot}
                                selected={idx === 1}
                              />
                            ))}
                          </div>
                        </div>

                        {/* Bottom: REAL Hospitality Menu / Thali Photo Cards */}
                        <div>
                          <div className="mb-1 flex items-center justify-between text-[8.5px] font-extrabold text-slate-600">
                            <span>MENU &amp; FIXED THALIS (VEG / NON-VEG)</span>
                            <span className="text-emerald-700">KDS Kitchen Synced ✓</span>
                          </div>
                          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                            {activeConfig.items.map((item, idx) => {
                              const inCart = idx < visibleCount;
                              return (
                                <div
                                  key={item.name}
                                  className={`rounded-xl border bg-white p-1.5 transition-all ${
                                    inCart
                                      ? "border-orange-500 ring-1 ring-orange-200"
                                      : "border-slate-200"
                                  }`}
                                >
                                  {/* Realistic Dish Visual */}
                                  <div
                                    className={`relative flex h-9 items-center justify-center rounded-lg bg-gradient-to-br ${item.tintClass} font-black text-[10px]`}
                                  >
                                    <UtensilsCrossed className="mr-1 h-3 w-3 opacity-60" />
                                    {item.iconLabel}
                                    <span className="absolute top-1 left-1 rounded bg-slate-950/85 px-1 font-mono text-[7px] text-amber-300">
                                      #{item.shortcode}
                                    </span>
                                  </div>
                                  <div className="mt-1 flex items-center gap-1">
                                    <span className="flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-[2px] border border-emerald-700 bg-emerald-50">
                                      <span className="h-1 w-1 rounded-full bg-emerald-700" />
                                    </span>
                                    <span className="truncate text-[9.5px] font-extrabold text-slate-900">
                                      {item.name}
                                    </span>
                                  </div>
                                  <div className="mt-1 flex items-center justify-between">
                                    <span className="text-[10px] font-black text-emerald-700">
                                      {inr(item.price)}
                                    </span>
                                    <span className="rounded-full bg-orange-500 px-1.5 py-0.5 text-[7.5px] font-extrabold text-white">
                                      {inCart ? "- 1 +" : "+ Add"}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-1 flex-col justify-between p-2 gap-2">
                        {/* Category-Specific Operational Selector Strip (Weights / Sizes / Gym Passes / Laundry Queue / HUID / Bays / Batches) */}
                        <div className="grid grid-cols-4 gap-1">
                          {activeConfig.slots.map((slot, idx) => {
                            const active =
                              (step === 0 && idx === 1) || slot.status === "ACTIVE";
                            return (
                              <div
                                key={slot.label}
                                className={`rounded-lg border px-1.5 py-1 text-[8.5px] transition ${
                                  active
                                    ? "border-emerald-500 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-200"
                                    : slot.status === "READY"
                                    ? "border-indigo-200 bg-white text-indigo-800"
                                    : "border-slate-200 bg-white text-slate-600"
                                }`}
                              >
                                <div className="truncate font-extrabold">{slot.label}</div>
                                <div className="truncate text-[7.5px] opacity-80">
                                  {slot.sub}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Product / Service Cards Grid with Distinct Visual Icon Tile */}
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                          {activeConfig.items.map((item, idx) => {
                            const inCart = idx < visibleCount;
                            return (
                              <div
                                key={item.name}
                                className={`flex flex-col justify-between rounded-xl border bg-white p-2 shadow-2xs transition-all duration-300 ${
                                  inCart
                                    ? "border-emerald-500 ring-1 ring-emerald-200"
                                    : "border-slate-200"
                                }`}
                              >
                                <div>
                                  <div className="flex items-center gap-1.5">
                                    <div
                                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${item.tintClass} text-[8.5px] font-black`}
                                    >
                                      {item.iconLabel}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="truncate text-[9.5px] font-extrabold text-slate-900">
                                        {item.name}
                                      </div>
                                      <div className="truncate text-[7.5px] text-slate-500">
                                        {item.meta}
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                <div className="mt-2 flex items-center justify-between gap-1 border-t border-slate-100 pt-1.5">
                                  <div>
                                    <div className="text-[10.5px] font-black tabular-nums text-slate-900">
                                      {inr(item.price)}
                                    </div>
                                    {item.mrp && item.mrp > item.price ? (
                                      <div className="text-[7.5px] text-slate-400 line-through">
                                        {inr(item.mrp)}
                                      </div>
                                    ) : (
                                      <div className="text-[7.5px] font-bold text-emerald-700">
                                        {item.stockBadge}
                                      </div>
                                    )}
                                  </div>
                                  <span
                                    className={`rounded-md px-1.5 py-0.5 text-[8px] font-extrabold text-white ${
                                      inCart ? "bg-emerald-600" : "bg-slate-900"
                                    }`}
                                  >
                                    {inCart ? "✓ Added" : "+ Add"}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* RIGHT PANE: Real PosBillingClient Active Bill / Checkout */}
                  <div className="flex flex-col justify-between bg-white p-2.5 md:col-span-5">
                    <div>
                      <div className="flex items-center justify-between gap-1 border-b border-slate-100 pb-1.5">
                        <div className="flex gap-1">
                          {activeConfig.orderTypes.slice(0, 2).map((ot, i) => (
                            <span
                              key={ot}
                              className={`rounded-md px-1.5 py-0.5 text-[8.5px] font-bold ${
                                i === 0
                                  ? "bg-slate-900 text-white"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {ot}
                            </span>
                          ))}
                        </div>
                        {activeConfig.tableOrBayLabel && (
                          <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[8.5px] font-extrabold text-orange-800">
                            {activeConfig.tableOrBayLabel}
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[9px] font-bold text-slate-700">
                        {activeConfig.customerLabel} · {activeConfig.customerPhone}
                      </div>

                      <div className="mt-2 space-y-1">
                        {visibleItems.map((it) => (
                          <div
                            key={it.name}
                            className="bb-pop flex items-center justify-between gap-1.5 rounded-lg border border-slate-100 bg-slate-50/70 px-2 py-1 text-[9.5px]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-bold text-slate-900">
                                {it.name}
                              </div>
                              <div className="text-[8px] text-slate-500">
                                {it.qty} · GST {it.gst}
                              </div>
                            </div>
                            <div className="shrink-0 font-extrabold tabular-nums text-slate-900">
                              {inr(it.price)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-2 space-y-1.5 border-t border-slate-200 pt-2">
                      {activeConfig.savingsNote && (
                        <div className="rounded bg-emerald-50 px-2 py-0.5 text-center text-[8.5px] font-extrabold text-emerald-800">
                          {activeConfig.savingsNote}
                        </div>
                      )}
                      <div className="flex items-center justify-between text-xs font-black text-slate-900">
                        <span>Net Payable</span>
                        <span className="tabular-nums text-emerald-700">
                          {inr(grandTotal)}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {activeConfig.hasKotButton && (
                          <span className="inline-flex items-center gap-0.5 rounded-lg border border-orange-300 bg-orange-50 px-1.5 py-1 text-[8.5px] font-extrabold text-orange-800">
                            <ChefHat className="h-2.5 w-2.5" /> KOT
                          </span>
                        )}
                        <span className="inline-flex items-center gap-0.5 rounded-lg border border-slate-300 bg-white px-1.5 py-1 text-[8.5px] font-bold text-slate-700">
                          <Zap className="h-2.5 w-2.5 text-amber-500" /> Fast Cash
                        </span>
                        <span className="flex-1 rounded-lg bg-emerald-600 px-2 py-1 text-center text-[9px] font-extrabold text-white">
                          {isPaid
                            ? "✓ Paid & Printed"
                            : isPaying
                            ? `Paying ${activeConfig.paymentMode}...`
                            : `Pay & Print [F8]`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Step 2 & 3 Real Payment Modal Overlay inside PC Screen */}
                  {(isPaying || isPaid) && (
                    <div className="bb-pop absolute inset-0 z-20 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-[1px]">
                      <div className="w-full max-w-[270px] rounded-2xl border border-slate-200 bg-white p-3.5 text-center shadow-2xl">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                          {activeConfig.paymentMode} Checkout · {displayStoreName}
                        </div>
                        <div className="mt-1 text-xl font-black tabular-nums text-emerald-700">
                          {inr(fullTotal)}
                        </div>
                        <div className="mx-auto mt-2 flex h-20 w-20 items-center justify-center rounded-xl border-2 border-emerald-500 bg-emerald-50 p-1.5">
                          {isPaid ? (
                            <CheckCircle2 className="h-12 w-12 text-emerald-600" />
                          ) : (
                            <QrCode className="h-14 w-14 text-slate-900" />
                          )}
                        </div>
                        <div className="mt-2 text-[10.5px] font-extrabold text-slate-900">
                          {isPaid
                            ? "Payment Verified · Auto Printing 80mm!"
                            : `Scan ${activeConfig.paymentMode} to Settle Directly`}
                        </div>
                        <div className="mt-0.5 text-[9px] text-slate-500">
                          {activeConfig.kotOrFlowNote}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="mx-auto hidden h-5 w-16 bg-gradient-to-b from-slate-700 to-slate-800 xl:block" />
            <div className="mx-auto hidden h-2 w-44 rounded-full bg-slate-400/80 shadow-md xl:block" />
          </div>

          {/* ==================== 2 & 3. 3D ANDROID MOBILE APP + 80MM POS PRINTER ==================== */}
          <div className="grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-[1.05fr_0.95fr] xl:[transform:rotateY(-5deg)_rotateX(1deg)]">
            {/* REAL FLUTTER MOBILE APP DISPLAY */}
            <div className="bb-float mx-auto w-full max-w-[270px] rounded-[2rem] border-[6px] border-slate-900 bg-[#F4F6F9] shadow-[0_24px_50px_rgba(15,23,42,0.38)] overflow-hidden">
              <div className="flex justify-center bg-slate-950 pt-1.5 pb-1">
                <div className="h-1.5 w-12 rounded-full bg-slate-700" />
              </div>

              <div className="flex items-center justify-between gap-1.5 bg-[#0F172A] px-2.5 py-2 text-white">
                <div className="flex min-w-0 items-center gap-1.5">
                  <BrandLogo sizeClass="h-6 w-6" />
                  <div className="min-w-0">
                    <div className="truncate text-[10px] font-extrabold leading-tight">
                      {activeConfig.storeName}
                    </div>
                    <div className="truncate text-[8.5px] font-semibold text-emerald-300">
                      {activeConfig.mobileRoleLabel}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-emerald-400 bg-emerald-950 px-1.5 py-0.5 text-[8px] font-black text-emerald-300">
                  ● LIVE
                </span>
              </div>

              <div className="space-y-2 p-2.5 min-h-[225px] flex flex-col justify-between">
                <div>
                  <div className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[9px] font-bold text-slate-600 flex items-center justify-between">
                    <span className="flex items-center gap-1 truncate">
                      <Smartphone className="h-3 w-3 text-emerald-600 shrink-0" />
                      {activeConfig.mobileActionTitle}
                    </span>
                  </div>

                  {/* Mobile App Screen tailored to Category */}
                  {isHospitality && step === 0 ? (
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      {activeConfig.slots.slice(0, 2).map((slot, idx) => (
                        <MiniDiningTable3D
                          key={slot.label}
                          slot={slot}
                          selected={idx === 1}
                        />
                      ))}
                    </div>
                  ) : step < 2 ? (
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      {activeConfig.items.slice(0, 2).map((item, idx) => {
                        const added = idx < visibleCount;
                        return (
                          <div
                            key={item.name}
                            className={`rounded-xl border bg-white p-2 shadow-2xs ${
                              added
                                ? isHospitality
                                  ? "border-orange-500"
                                  : "border-emerald-500"
                                : "border-slate-200"
                            }`}
                          >
                            <div
                              className={`mb-1 flex h-6 items-center justify-center rounded-md bg-gradient-to-br ${item.tintClass} text-[8.5px] font-black`}
                            >
                              {item.iconLabel}
                            </div>
                            <div className="truncate text-[9.5px] font-extrabold text-slate-900">
                              {item.name}
                            </div>
                            <div className="truncate text-[8px] text-slate-500">
                              {item.qty}
                            </div>
                            <div className="mt-1.5 flex items-center justify-between">
                              <span className="text-[10px] font-black text-emerald-700">
                                {inr(item.price)}
                              </span>
                              <span className="rounded-full bg-orange-500 px-1.5 py-0.5 text-[8px] font-extrabold text-white">
                                {added ? "- 1 +" : "+ Add"}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-2 rounded-xl border border-emerald-500 bg-emerald-50 p-2.5 text-center">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-white p-1 shadow-xs">
                        {isPaid ? (
                          <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                        ) : (
                          <QrCode className="h-9 w-9 text-slate-900" />
                        )}
                      </div>
                      <div className="mt-1.5 text-[10px] font-black text-slate-900">
                        {isPaid
                          ? `Bill Paid ${inr(fullTotal)} ✓`
                          : `UPI QR • ${inr(fullTotal)}`}
                      </div>
                      <div className="text-[8.5px] font-semibold text-emerald-700">
                        {isPaid
                          ? "Synced to Customer User Panel"
                          : "Customer scanning QR..."}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0F172A] px-2.5 py-1.5 text-white">
                  <div className="min-w-0">
                    <div className="truncate text-[9.5px] font-extrabold">
                      {visibleCount} Items · {inr(grandTotal)}
                    </div>
                    <div className="truncate text-[7.5px] text-slate-400">
                      {isPaid ? "Receipt Ready" : "Tap View & Bill"}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg bg-emerald-600 px-2 py-1 text-[8.5px] font-extrabold text-white">
                    {isPaid ? "Done ✓" : "View & Bill"}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-4 border-t border-slate-200 bg-white py-1.5 text-center text-[8px] font-bold">
                {activeConfig.mobileTabLabels.map((lbl, idx) => (
                  <div
                    key={lbl}
                    className={idx === 1 ? "text-emerald-700 font-extrabold" : "text-slate-400"}
                  >
                    {lbl}
                  </div>
                ))}
              </div>
            </div>

            {/* 3D 80MM THERMAL POS PRINTER & MACHINE */}
            <div className="mx-auto flex w-full max-w-[260px] flex-col items-center">
              <div className="w-full rounded-t-2xl border border-slate-700 bg-gradient-to-b from-slate-800 to-slate-900 p-3 text-white shadow-xl">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-extrabold">
                    <Cpu className="h-3.5 w-3.5 text-emerald-400" />
                    80mm Thermal POS
                  </div>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isPaid ? "animate-ping bg-emerald-400" : "bg-emerald-500"
                    }`}
                  />
                </div>
                <div className="mt-1 truncate text-[9px] text-slate-300">
                  {activeConfig.posMachineLabel}
                </div>
                <div className="mt-2.5 h-2.5 w-full rounded-full bg-black shadow-inner ring-1 ring-white/15" />
              </div>

              <div
                key={`${activeConfig.slug}-${isPaid ? "printed" : "preview"}`}
                className={`w-[90%] rounded-b-lg border-x border-b border-stone-300 bg-[#fbf8f0] px-3 py-2.5 font-mono text-[9.5px] text-stone-900 shadow-xl transition-all duration-500 ${
                  isPaid ? "bb-print opacity-100" : "opacity-90"
                }`}
              >
                <div className="border-b border-dashed border-stone-400 pb-1 text-center">
                  <div className="truncate text-[10.5px] font-black">{displayStoreName}</div>
                  <div className="text-[8px] text-stone-600">
                    TAX INVOICE · {activeConfig.hsnLabel}
                  </div>
                </div>
                <div className="my-1.5 space-y-0.5 text-[9px]">
                  {activeConfig.items.slice(0, visibleCount).map((it) => (
                    <div key={it.name} className="flex justify-between gap-1">
                      <span className="truncate">
                        {it.name} ({it.qty})
                      </span>
                      <span className="shrink-0 font-bold">{inr(it.price)}</span>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between border-t border-dashed border-stone-400 pt-1 text-[10px] font-black">
                  <span>NET AMT ({activeConfig.paymentMode})</span>
                  <span>{inr(grandTotal)}</span>
                </div>
                {activeConfig.savingsNote && (
                  <div className="mt-1 rounded bg-stone-200/70 py-0.5 text-center text-[8px] font-bold">
                    {activeConfig.savingsNote}
                  </div>
                )}
                <div className="mt-1 text-center text-[8px] font-bold text-emerald-700">
                  {isPaid ? "✓ AUTO PRINTED & SYNCED" : "Ready to Print..."}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
