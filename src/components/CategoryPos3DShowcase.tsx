"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Monitor,
  Pause,
  Play,
  Printer,
  QrCode,
  RotateCcw,
  Smartphone,
  Sparkles,
  Wifi,
} from "lucide-react";
import {
  CATEGORY_DEMOS,
  resolveCategoryDemo,
  type CategoryDemoConfig,
} from "@/lib/category-demos";

const STEP_LABELS = [
  { id: 0, title: "1. Book / Scan", short: "Book Order" },
  { id: 1, title: "2. Live Cart & GST", short: "Order & Tax" },
  { id: 2, title: "3. Instant Payment", short: "UPI / Pay" },
  { id: 3, title: "4. Bill & 3D Print", short: "Bill Printed" },
] as const;

function inr(n: number) {
  const s = Math.round(n).toString();
  if (s.length <= 3) return `₹${s}`;
  return `₹${s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${s.slice(-3)}`;
}

export function CategoryPos3DShowcase({
  categorySlug,
  cityName,
  showCategorySwitcher = false,
  compactHeader = false,
}: {
  categorySlug?: string;
  cityName?: string;
  showCategorySwitcher?: boolean;
  compactHeader?: boolean;
}) {
  const [selectedSlug, setSelectedSlug] = useState<string>(
    categorySlug || CATEGORY_DEMOS[1].slug
  );
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (categorySlug) {
      setSelectedSlug(categorySlug);
      setStep(0);
    }
  }, [categorySlug]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setStep((prev) => (prev + 1) % 4);
    }, 2400);
    return () => window.clearInterval(id);
  }, [playing]);

  const activeConfig: CategoryDemoConfig = useMemo(
    () => resolveCategoryDemo(showCategorySwitcher ? selectedSlug : categorySlug),
    [showCategorySwitcher, selectedSlug, categorySlug]
  );

  const displayStoreName = cityName
    ? `${activeConfig.storeName} · ${cityName}`
    : activeConfig.storeName;

  const grandTotal = useMemo(
    () => activeConfig.items.reduce((sum, it) => sum + it.price, 0),
    [activeConfig.items]
  );

  const visibleItemCount = step === 0 ? 2 : 3;
  const isPayingOrPaid = step >= 2;
  const isPaid = step >= 3;

  return (
    <div className="relative overflow-hidden rounded-3xl border border-slate-800 bg-[#050d0a] text-white shadow-2xl">
      {/* Dynamic Ambient Category Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-35 blur-3xl transition-colors duration-500"
        style={{ background: activeConfig.accent }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl"
      />

      {/* Category Switcher Bar (Homepage Interactive Mode) */}
      {showCategorySwitcher && (
        <div className="relative z-10 border-b border-white/10 bg-black/30 px-3 py-3 sm:px-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              Interactive 3D Multi-Device Live Demo · Select Industry
            </div>
            <Link
              href={`/billing-software/${activeConfig.slug}`}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-emerald-300 ring-1 ring-emerald-400/30 transition hover:bg-emerald-500/30"
            >
              Open {activeConfig.shortName} Page <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {CATEGORY_DEMOS.map((cat) => {
              const active = cat.slug === activeConfig.slug;
              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => {
                    setSelectedSlug(cat.slug);
                    setStep(0);
                    setPlaying(true);
                  }}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                    active
                      ? "text-slate-950 shadow-sm"
                      : "border border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"
                  }`}
                  style={active ? { backgroundColor: cat.accent } : undefined}
                >
                  {cat.shortName}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Stage Header + Playback Controls */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold text-slate-950"
              style={{ backgroundColor: activeConfig.accent }}
            >
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-950" />
              LIVE 3D {activeConfig.shortName.toUpperCase()}
            </span>
            {!compactHeader && (
              <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300">
                {activeConfig.badgeText}
              </span>
            )}
          </div>
          <h3 className="mt-1 truncate text-sm font-extrabold text-white sm:text-base">
            {displayStoreName} — Book Order → Payment → 80mm Print Flow
          </h3>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? "Pause 3D Demo" : "Play 3D Demo"}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 text-[11px] font-bold text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{playing ? "Pause" : "Play"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setStep(0);
              setPlaying(true);
            }}
            aria-label="Restart 3D Demo"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive 4-Step Pipeline Strip */}
      <div className="relative z-10 grid grid-cols-2 gap-1.5 border-b border-white/10 bg-black/20 px-4 py-2.5 sm:grid-cols-4 sm:px-6">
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
              className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[11px] font-bold transition cursor-pointer ${
                active
                  ? "border-white/30 bg-white/10 text-white shadow-sm"
                  : done
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-white/5 bg-white/[0.02] text-slate-400 hover:bg-white/[0.06]"
              }`}
            >
              <span className="truncate">{s.title}</span>
              {active && (
                <span
                  className="h-2 w-2 shrink-0 animate-ping rounded-full"
                  style={{ backgroundColor: activeConfig.accent }}
                />
              )}
              {done && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
            </button>
          );
        })}
      </div>

      {/* 3D Perspective Hardware Stage: Desktop PC + Synced Mobile App + Thermal POS Printer */}
      <div className="relative z-10 p-4 sm:p-6">
        <div className="grid items-center gap-5 lg:grid-cols-[1.35fr_0.95fr] lg:[perspective:1400px]">
          {/* 1. 3D PC / Counter Desktop Display */}
          <div className="relative transition-transform duration-700 lg:[transform:rotateY(5deg)_rotateX(1.5deg)] lg:hover:[transform:rotateY(1deg)_rotateX(0deg)]">
            <div className="overflow-hidden rounded-2xl border-2 border-slate-700/80 bg-[#0b1612] shadow-[0_24px_60px_rgba(0,0,0,0.6)]">
              {/* PC Monitor Window Titlebar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-950 px-3 py-2 text-[10.5px]">
                <div className="flex items-center gap-2 min-w-0">
                  <Monitor className="h-3.5 w-3.5 shrink-0" style={{ color: activeConfig.accent }} />
                  <span className="truncate font-extrabold text-white">
                    {activeConfig.pcPanelTitle}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9.5px] font-bold text-emerald-300">
                    <Wifi className="h-2.5 w-2.5" /> Synced Live
                  </span>
                  <span className="hidden sm:inline rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9.5px] text-slate-300">
                    {activeConfig.hsnLabel}
                  </span>
                </div>
              </div>

              {/* PC POS Split Screen */}
              <div className="grid gap-3 p-3 sm:grid-cols-12">
                {/* Left: Category-Specific Workspace Grid */}
                <div className="space-y-2.5 sm:col-span-6">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Live Operations · {activeConfig.shortName}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {activeConfig.slots.map((slot, idx) => {
                      const activeSlot = idx === (step % 2 === 0 ? 0 : 1) || slot.status === "ACTIVE";
                      return (
                        <div
                          key={slot.label}
                          className={`rounded-xl border p-2 transition-all duration-300 ${
                            activeSlot
                              ? "border-white/25 bg-white/[0.08]"
                              : slot.status === "READY"
                              ? "border-emerald-500/30 bg-emerald-500/10"
                              : "border-white/10 bg-white/[0.02]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-[10.5px] font-extrabold text-white">
                              {slot.label}
                            </span>
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{
                                backgroundColor:
                                  slot.status === "READY"
                                    ? "#34d399"
                                    : activeSlot
                                    ? activeConfig.accent
                                    : "#64748b",
                              }}
                            />
                          </div>
                          <div className="mt-0.5 truncate text-[9.5px] text-slate-400">
                            {slot.sub}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Flow Status Banner */}
                  <div className="rounded-xl border border-white/10 bg-black/35 px-2.5 py-2 text-[10.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-300">
                        {activeConfig.customerLabel}
                      </span>
                      <span
                        className="font-extrabold"
                        style={{ color: activeConfig.accent }}
                      >
                        {isPaid
                          ? "Settled ✓"
                          : isPayingOrPaid
                          ? `Awaiting ${activeConfig.paymentMode}`
                          : "Live Entry..."}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-[9.5px] text-slate-400">
                      {activeConfig.kotOrFlowNote}
                    </div>
                  </div>
                </div>

                {/* Right: PC Live Bill Cart */}
                <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-slate-950/75 p-2.5 sm:col-span-6">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between border-b border-white/10 pb-1.5 text-[10px] font-bold text-slate-400">
                      <span>ACTIVE BILL ITEMS</span>
                      <span className="text-emerald-300">{visibleItemCount} Items</span>
                    </div>
                    <div className="space-y-1.5">
                      {activeConfig.items.slice(0, visibleItemCount).map((item, i) => (
                        <div
                          key={item.name}
                          className="bb-pop flex items-start justify-between gap-2 rounded-lg bg-white/[0.04] px-2 py-1.5"
                          style={{ animationDelay: `${i * 80}ms` }}
                        >
                          <div className="min-w-0">
                            <div className="truncate text-[11px] font-bold text-white">
                              {item.name}
                            </div>
                            <div className="truncate text-[9.5px] text-slate-400">
                              {item.meta} · {item.qty}
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="text-[11px] font-extrabold tabular-nums text-white">
                              {inr(item.price)}
                            </div>
                            <div className="text-[9px] text-slate-400">GST {item.gst}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-2.5 border-t border-white/10 pt-2">
                    {activeConfig.savingsNote && (
                      <div className="mb-1 rounded bg-emerald-500/15 px-2 py-0.5 text-center text-[9.5px] font-bold text-emerald-300">
                        {activeConfig.savingsNote}
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] font-bold text-slate-300">
                        Net Payable
                      </span>
                      <span
                        className="text-base font-black tabular-nums"
                        style={{ color: activeConfig.accent }}
                      >
                        {inr(grandTotal)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            {/* PC Monitor Stand Base */}
            <div className="mx-auto hidden h-2.5 w-24 rounded-b-lg bg-slate-700/80 lg:block" />
            <div className="mx-auto hidden h-1.5 w-40 rounded-full bg-slate-800 lg:block" />
          </div>

          {/* 2 & 3. Floating 3D Mobile App + Live 80mm Thermal Printer Stack */}
          <div className="grid items-stretch gap-3.5 sm:grid-cols-2 lg:grid-cols-[1fr_0.92fr] lg:[transform:rotateY(-5deg)_rotateX(1.5deg)]">
            {/* Synced Mobile App */}
            <div className="bb-float flex flex-col justify-between rounded-[1.5rem] border-[3px] border-slate-700 bg-slate-950 p-3 shadow-2xl">
              <div>
                <div className="flex items-center justify-between border-b border-white/10 pb-2 text-[10px]">
                  <span className="flex items-center gap-1 font-extrabold text-white">
                    <Smartphone className="h-3 w-3" style={{ color: activeConfig.accent }} />
                    Mobile App
                  </span>
                  <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
                    {activeConfig.mobileRoleLabel}
                  </span>
                </div>

                {/* Animated Mobile Screen State */}
                <div className="mt-2.5 space-y-2">
                  {step < 2 ? (
                    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-center">
                      <div className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-xl border border-dashed border-white/25 bg-black/40">
                        <QrCode className="h-7 w-7 text-slate-300" />
                        <span
                          className="bb-scan absolute inset-x-1 h-0.5"
                          style={{ backgroundColor: activeConfig.accent }}
                        />
                      </div>
                      <div className="mt-2 text-[11px] font-extrabold text-white">
                        {activeConfig.mobileActionVerb}
                      </div>
                      <div className="mt-0.5 text-[9.5px] text-slate-400">
                        {step === 0
                          ? "Booking & syncing to PC Counter..."
                          : `${visibleItemCount} lines synced (${inr(grandTotal)})`}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-2.5 text-center">
                      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-white p-1.5 text-slate-950">
                        {isPaid ? (
                          <CheckCircle2 className="h-9 w-9 text-emerald-600" />
                        ) : (
                          <QrCode className="h-10 w-10 text-slate-900" />
                        )}
                      </div>
                      <div className="mt-2 text-[11px] font-extrabold text-white">
                        {isPaid
                          ? `${inr(grandTotal)} ${activeConfig.paymentMode} Done ✓`
                          : `Collect ${inr(grandTotal)} via ${activeConfig.paymentMode}`}
                      </div>
                      <div className="mt-0.5 text-[9.5px] text-emerald-300">
                        {isPaid
                          ? "Sent to Customer User Panel!"
                          : "Direct to Merchant Bank UPI"}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[9.5px] font-bold">
                <span className="text-slate-400">Live Link</span>
                <span style={{ color: activeConfig.accent }}>PC ↔ App Sync ✓</span>
              </div>
            </div>

            {/* 3D POS Thermal Printer & Auto Slip Output */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-700/80 bg-gradient-to-b from-slate-900 to-slate-950 p-3 shadow-2xl">
              <div className="flex items-center justify-between text-[10px]">
                <span className="flex items-center gap-1 font-extrabold text-white">
                  <Printer className="h-3.5 w-3.5 text-emerald-400" />
                  POS Printer
                </span>
                <span className="truncate text-[9px] font-semibold text-slate-400">
                  {activeConfig.posMachineLabel}
                </span>
              </div>

              {/* Printer Slot & Animated Receipt Paper */}
              <div className="mt-2 flex-1">
                <div className="mx-auto h-2 w-[90%] rounded-full bg-black ring-1 ring-white/15" />
                <div
                  key={`${activeConfig.slug}-${isPaid ? "paid" : "draft"}`}
                  className={`mx-auto -mt-0.5 w-[92%] rounded-b-lg bg-[#fbf8f0] px-2.5 py-2 font-mono text-[9.5px] text-stone-800 shadow-lg transition-all duration-500 ${
                    isPaid ? "bb-print opacity-100" : "opacity-80"
                  }`}
                >
                  <div className="border-b border-dashed border-stone-400 pb-1 text-center font-bold">
                    <div className="truncate text-[10px] text-stone-900">
                      {displayStoreName}
                    </div>
                    <div className="text-[8.5px] text-stone-500">
                      TAX INVOICE · {activeConfig.hsnLabel}
                    </div>
                  </div>
                  <div className="my-1.5 space-y-0.5">
                    {activeConfig.items.slice(0, visibleItemCount).map((it) => (
                      <div key={it.name} className="flex justify-between gap-1">
                        <span className="truncate">{it.name}</span>
                        <span className="shrink-0 font-bold">{inr(it.price)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between border-t border-dashed border-stone-400 pt-1 text-[10px] font-extrabold text-stone-950">
                    <span>TOTAL ({activeConfig.paymentMode})</span>
                    <span>{inr(grandTotal)}</span>
                  </div>
                  <div className="mt-1 text-center text-[8.5px] font-bold text-emerald-700">
                    {isPaid ? "✓ PRINTED & CUT AUTOMATICALLY" : "Preparing 80mm Receipt..."}
                  </div>
                </div>
              </div>

              <div className="mt-2.5 text-center text-[9.5px] font-semibold text-slate-400">
                58mm / 80mm USB &amp; Bluetooth Auto-Cut
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
