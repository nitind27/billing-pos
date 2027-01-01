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
  LayoutDashboard,
  Pause,
  Play,
  Printer,
  QrCode,
  ReceiptText,
  RotateCcw,
  Search,
  Sparkles,
  Wifi,
  Zap,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { DemoItemArtwork } from "@/components/DemoItemArtwork";
import {
  CATEGORY_DEMOS,
  resolveCategoryDemo,
  type CategoryDemoConfig,
  type CategoryDemoSlot,
} from "@/lib/category-demos";

function inr(n: number) {
  const s = Math.round(n).toString();
  if (s.length <= 3) return `₹${s}`;
  return `₹${s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${s.slice(-3)}`;
}

function MiniFloorCard3D({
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
  const accent = isReady ? "#059669" : isBusy ? "#ea580c" : "#0d9488";

  return (
    <div
      className={`rounded-xl border p-2 transition-all duration-300 ${
        selected
          ? "border-orange-500 bg-orange-50/70 ring-2 ring-orange-200 shadow-xs"
          : isReady
          ? "border-emerald-300 bg-emerald-50/50"
          : isBusy
          ? "border-orange-200 bg-white"
          : "border-slate-200 bg-white"
      }`}
    >
      <div className="flex items-center justify-between text-[9px] font-extrabold">
        <span style={{ color: accent }}>{slot.label}</span>
        <span className="text-slate-500">{used}/{cap}</span>
      </div>
      <div className="my-1.5 flex flex-col items-center">
        <div className="mb-0.5 flex gap-1">
          {Array.from({ length: Math.min(2, Math.ceil(cap / 2)) }).map((_, i) => (
            <span
              key={i}
              className="h-1.5 w-3.5 rounded-t-sm"
              style={{ backgroundColor: i < used ? accent : "#cbd5e1" }}
            />
          ))}
        </div>
        <div
          className="flex h-6 w-14 items-center justify-center rounded-md text-[9px] font-black text-white shadow-xs"
          style={{ backgroundColor: accent }}
        >
          {slot.amount ? inr(slot.amount) : "FREE"}
        </div>
        <div className="mt-0.5 flex gap-1">
          {Array.from({ length: Math.min(2, Math.floor(cap / 2)) }).map((_, i) => (
            <span
              key={i}
              className="h-1.5 w-3.5 rounded-b-sm"
              style={{ backgroundColor: i + 2 < used ? accent : "#cbd5e1" }}
            />
          ))}
        </div>
      </div>
      <div className="truncate text-center text-[8.5px] font-bold text-slate-700">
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
    categorySlug || CATEGORY_DEMOS[3].slug
  );
  // 0: Dashboard Home | 1: Floor Booking / Stock | 2: POS Billing Menu (Images) | 3: Live Ops (KDS/Alerts) & UPI Payment | 4: Bills, Profit & 80mm Print
  const [screen, setScreen] = useState(0);
  const [playing, setPlaying] = useState(true);

  const effectiveSlug = categorySlug || internalSlug;

  useEffect(() => {
    if (categorySlug) {
      setInternalSlug(categorySlug);
      setScreen(0);
    }
  }, [categorySlug]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setScreen((prev) => (prev + 1) % 5);
    }, 3400);
    return () => window.clearInterval(id);
  }, [playing]);

  const cfg: CategoryDemoConfig = useMemo(
    () => resolveCategoryDemo(effectiveSlug),
    [effectiveSlug]
  );

  function pickCategory(slug: string) {
    setInternalSlug(slug);
    setScreen(0);
    setPlaying(true);
    onSelectCategory?.(slug);
  }

  const displayStoreName = cityName
    ? `${cfg.shortName} (${cityName})`
    : cfg.shortName;

  const totalCartAmt = cfg.items.slice(0, 3).reduce((s, it) => s + it.price, 0);
  const isHospitality = cfg.rendererKind === "HOSPITALITY_TABLES";
  const isPrinted = screen === 4;

  const screenTabs = [
    { id: 0, label: "1. Dashboard", note: "Live KPIs & Launch" },
    { id: 1, label: `2. ${cfg.screen2NavLabel}`, note: cfg.hasFloorBookingScreen ? "Floor & Booking" : "Stock & Margins" },
    { id: 2, label: "3. Menu & Billing", note: "Image Cards + Cart" },
    { id: 3, label: `4. ${cfg.screen4NavLabel}`, note: "Queue & UPI QR" },
    { id: 4, label: "5. Bills & Print", note: "GST + 80mm Slip" },
  ] as const;

  const ribbonToneMap = {
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-900",
    amber: "border-amber-200 bg-amber-50 text-amber-900",
    indigo: "border-indigo-200 bg-indigo-50 text-indigo-900",
    rose: "border-rose-200 bg-rose-50 text-rose-900",
  } as const;

  // Map sidebar click inside PC Monitor to real demo screens
  function handleSidebarClick(navIndex: number) {
    setPlaying(false);
    if (navIndex === 0) setScreen(0);
    else if (navIndex === 1) setScreen(2);
    else if (navIndex === 2) setScreen(1);
    else if (navIndex === 3) setScreen(cfg.hasFloorBookingScreen ? 3 : 4);
    else if (navIndex === 4) setScreen(3);
    else setScreen(4);
  }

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
              Active Full Software Tour:{" "}
              <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-white">
                {cfg.shortName}
              </span>
            </div>
            <Link
              href={`/billing-software/${cfg.slug}`}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-extrabold text-slate-950 transition hover:bg-emerald-400"
            >
              Open Full {cfg.shortName} Page <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {CATEGORY_DEMOS.map((cat) => {
              const active = cat.slug === cfg.slug;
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
              style={{ backgroundColor: cfg.accent }}
            >
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
              {cfg.shortName.toUpperCase()} — FULL WORKING SOFTWARE
            </span>
            <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
              {cfg.badgeText}
            </span>
          </div>
          <h3 className="mt-1 truncate text-sm font-extrabold text-slate-900 sm:text-base">
            {displayStoreName} — Dashboard, {cfg.screen2NavLabel}, Image Menu, Payment &amp; Bills
          </h3>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{playing ? "Pause Tour" : "Auto Tour"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setScreen(0);
              setPlaying(true);
            }}
            aria-label="Restart Tour"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 5-Screen Interactive Navigation Strip */}
      <div className="relative z-10 grid grid-cols-2 gap-1.5 border-b border-slate-200 bg-slate-50 px-3 py-2 sm:grid-cols-5 sm:px-6">
        {screenTabs.map((s) => {
          const active = screen === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setScreen(s.id);
                setPlaying(false);
              }}
              className={`flex items-center justify-between gap-1 rounded-xl border px-2.5 py-1.5 text-left transition cursor-pointer ${
                active
                  ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                  : "border-slate-200 bg-white text-slate-700 hover:border-emerald-400"
              }`}
            >
              <div className="min-w-0">
                <div className="truncate text-[11px] font-extrabold">{s.label}</div>
                <div
                  className={`truncate text-[9px] ${
                    active ? "text-emerald-300" : "text-slate-400"
                  }`}
                >
                  {s.note}
                </div>
              </div>
              {active && (
                <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-400" />
              )}
            </button>
          );
        })}
      </div>

      {/* 3D STAGE: FULL WORKING PC MONITOR + SYNCED MOBILE APP + 80MM POS PRINTER */}
      <div className="relative z-10 px-3 py-5 sm:px-6 sm:py-7">
        <div className="grid items-center gap-6 xl:grid-cols-[1.52fr_0.88fr] xl:[perspective:1600px]">
          {/* ==================== 1. 3D PC / DESKTOP MONITOR (REAL MULTI-SCREEN WEB POS) ==================== */}
          <div className="relative transition-transform duration-700 xl:[transform:rotateY(3.5deg)_rotateX(1deg)] xl:hover:[transform:rotateY(0.5deg)_rotateX(0deg)]">
            <div className="overflow-hidden rounded-2xl border-[5px] border-slate-900 bg-[#F4F6F9] shadow-[0_28px_60px_-12px_rgba(15,23,42,0.42)]">
              {/* REAL PosShell Top Titlebar */}
              <div className="flex items-center justify-between gap-2 bg-slate-950 px-2.5 py-1.5 text-white">
                <div className="flex min-w-0 items-center gap-2">
                  <BrandLogo sizeClass="h-5 w-5" />
                  <span className="truncate text-[11px] font-extrabold tracking-tight">
                    {displayStoreName}
                  </span>
                  <span className="hidden sm:inline-block rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                    {cfg.hsnLabel}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 text-[9.5px]">
                  <span className="inline-flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-emerald-400">
                    <Printer className="h-2.5 w-2.5" /> 80mm Ready
                  </span>
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 font-bold text-emerald-300">
                    <Wifi className="h-2.5 w-2.5" /> Live
                  </span>
                  <Bell className="h-3 w-3 text-slate-400" />
                </div>
              </div>

              {/* REAL PosShell Workspace: Left Dark Sidebar + Active Route View */}
              <div className="flex min-h-[385px]">
                {/* REAL Clickable Sidebar matching exact Category Nav Terminology */}
                <div className="hidden w-32 shrink-0 flex-col justify-between bg-slate-900 p-2 text-slate-300 sm:flex">
                  <div className="space-y-1">
                    <div className="px-1.5 text-[8.5px] font-bold uppercase tracking-wider text-slate-500">
                      {cfg.shortName}
                    </div>
                    {cfg.sidebarLinks.map((nav, idx) => {
                      const isActive =
                        (screen === 0 && idx === 0) ||
                        (screen === 2 && idx === 1) ||
                        (screen === 1 && idx === 2) ||
                        (screen === 3 && (idx === 3 || idx === 4)) ||
                        (screen === 4 && idx >= cfg.sidebarLinks.length - 2);
                      return (
                        <button
                          key={nav}
                          type="button"
                          onClick={() => handleSidebarClick(idx)}
                          className={`block w-full truncate rounded-lg px-2 py-1 text-left text-[9.5px] font-semibold transition cursor-pointer ${
                            isActive
                              ? "bg-emerald-600 text-white font-bold shadow-xs"
                              : "text-slate-300 hover:bg-slate-800"
                          }`}
                        >
                          {nav}
                        </button>
                      );
                    })}
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-1.5 text-[8px] text-slate-400">
                    <div className="font-bold text-white">Offline SQLite</div>
                    <div className="text-emerald-400">Cron Sync ✓</div>
                  </div>
                </div>

                {/* ACTIVE SCREEN CONTENT INSIDE PC MONITOR */}
                <div className="min-w-0 flex-1 overflow-hidden bg-[#F4F6F9]">
                  {/* -------- SCREEN 0: REAL PosCommandCenterClient DASHBOARD -------- */}
                  {screen === 0 && (
                    <div className="bb-rise p-3 space-y-2.5">
                      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 p-3 text-white shadow-md">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-black sm:text-sm">
                                {displayStoreName}
                              </span>
                              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[8.5px] font-bold text-emerald-300">
                                {cfg.hsnLabel}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[9px] text-slate-300">
                              {cfg.tagline}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setScreen(2);
                              setPlaying(false);
                            }}
                            className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[9.5px] font-extrabold text-slate-950 cursor-pointer"
                          >
                            Open {cfg.sidebarLinks[1]} →
                          </button>
                        </div>

                        <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                          {cfg.dashboardKpis.map((k) => (
                            <div
                              key={k.label}
                              className={`rounded-xl p-2 ring-1 ${
                                k.highlight === "rose"
                                  ? "bg-rose-500/15 ring-rose-400/30"
                                  : k.highlight === "amber"
                                  ? "bg-amber-500/15 ring-amber-400/30"
                                  : "bg-white/10 ring-white/10"
                              }`}
                            >
                              <div className="truncate text-[8.5px] text-slate-300">
                                {k.label}
                              </div>
                              <div className="mt-0.5 text-xs font-black tabular-nums text-white">
                                {k.value}
                              </div>
                              <div className="truncate text-[8px] text-emerald-300">
                                {k.sub}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Quick Action Workspace Launch Grid */}
                      <div>
                        <div className="mb-1 flex items-center justify-between text-[9px] font-extrabold uppercase tracking-wider text-slate-500">
                          <span className="flex items-center gap-1">
                            <LayoutDashboard className="h-3 w-3 text-emerald-600" />
                            Quick Workspace Launch ({cfg.shortName})
                          </span>
                          <span className="text-emerald-700">Click any module</span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                          {cfg.quickLaunchLabels.map((ql, idx) => (
                            <button
                              key={ql}
                              type="button"
                              onClick={() => handleSidebarClick(idx % 5)}
                              className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-left text-[9.5px] font-bold text-slate-800 hover:border-emerald-400 cursor-pointer"
                            >
                              <span className="truncate">{ql}</span>
                              <ArrowRight className="h-3 w-3 shrink-0 text-emerald-600" />
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* -------- SCREEN 1: FLOOR TABLES / ROOMS / BAYS OR STOCK / EXPIRY / HUID -------- */}
                  {screen === 1 && (
                    <div className="bb-rise p-3 space-y-2.5">
                      <div className="rounded-xl bg-slate-900 px-3 py-2 text-white flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold">
                            {cfg.screen2Title}
                          </div>
                          <div className="truncate text-[8.5px] text-slate-300">
                            {cfg.screen2Subtitle}
                          </div>
                        </div>
                        <span className="rounded-lg bg-emerald-500 px-2 py-1 text-[9px] font-extrabold text-slate-950">
                          + Add New
                        </span>
                      </div>

                      {cfg.hasFloorBookingScreen ? (
                        <>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {cfg.slots.map((slot, idx) => (
                              <MiniFloorCard3D
                                key={slot.label}
                                slot={slot}
                                selected={idx === 1}
                              />
                            ))}
                          </div>
                          <div className="rounded-xl border border-emerald-200 bg-white p-2.5 space-y-1.5">
                            <div className="flex items-center justify-between text-[9.5px] font-extrabold text-slate-900">
                              <span>Counter Unpaid / Active Bookings</span>
                              <span className="text-orange-600">{cfg.tableOrBayLabel} Active</span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-2.5 py-1.5 text-[9px]">
                              <div>
                                <div className="font-extrabold text-slate-900">
                                  {cfg.tableOrBayLabel} · {cfg.customerLabel}
                                </div>
                                <div className="text-slate-600">
                                  {cfg.items.slice(0, 2).map((i) => `${i.qty} ${i.name}`).join(", ")}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 font-extrabold text-white">
                                <span className="rounded bg-emerald-600 px-1.5 py-0.5">CASH Done</span>
                                <span className="rounded bg-indigo-600 px-1.5 py-0.5">UPI Done</span>
                              </div>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="space-y-2">
                          <div className="grid grid-cols-3 gap-1.5">
                            {cfg.specialtyRibbon.map((rb) => (
                              <div
                                key={rb.label}
                                className={`rounded-lg border px-2 py-1 text-[8.5px] ${
                                  ribbonToneMap[rb.tone || "emerald"]
                                }`}
                              >
                                <div className="truncate opacity-80">{rb.label}</div>
                                <div className="truncate font-extrabold">{rb.value}</div>
                              </div>
                            ))}
                          </div>
                          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                            <div className="grid grid-cols-12 bg-slate-50 px-2.5 py-1.5 text-[8.5px] font-extrabold uppercase text-slate-500 border-b border-slate-200">
                              <div className="col-span-6">Item / Image / Spec</div>
                              <div className="col-span-2 text-center">Stock</div>
                              <div className="col-span-2 text-right">Rate</div>
                              <div className="col-span-2 text-right">Profit</div>
                            </div>
                            <div className="divide-y divide-slate-100">
                              {cfg.items.map((it) => (
                                <div
                                  key={it.name}
                                  className="grid grid-cols-12 items-center gap-1 px-2.5 py-1.5 text-[9px]"
                                >
                                  <div className="col-span-6 flex items-center gap-1.5 min-w-0">
                                    <div className="h-7 w-10 shrink-0 overflow-hidden rounded border border-slate-100">
                                      <DemoItemArtwork art={it.artKey} className="h-full w-full" />
                                    </div>
                                    <div className="min-w-0">
                                      <div className="truncate font-extrabold text-slate-900">
                                        {it.name}
                                      </div>
                                      <div className="truncate text-[8px] text-slate-500">
                                        {it.meta}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="col-span-2 text-center">
                                    <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[8px] font-bold text-emerald-700">
                                      {it.stockBadge}
                                    </span>
                                  </div>
                                  <div className="col-span-2 text-right font-extrabold tabular-nums">
                                    {inr(it.price)}
                                  </div>
                                  <div className="col-span-2 text-right font-extrabold text-emerald-700 tabular-nums">
                                    +{inr(Math.max(0, it.price - it.costPrice))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* -------- SCREEN 2: REAL PosBillingClient SPLIT MENU (WITH IMAGE ARTWORK) + CART -------- */}
                  {screen === 2 && (
                    <div className="bb-rise grid h-full grid-cols-1 md:grid-cols-12">
                      {/* Left Catalog Grid with Rich Artwork */}
                      <div className="flex flex-col border-b border-slate-200 md:col-span-7 md:border-b-0 md:border-r">
                        <div className="space-y-1.5 border-b border-slate-200 bg-white p-2">
                          <div className="flex items-center gap-1.5">
                            <div className="flex flex-1 items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-[9px] text-slate-500">
                              <Search className="h-3 w-3 shrink-0" />
                              <span className="truncate">{cfg.searchPlaceholder}</span>
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2 py-1 text-[8.5px] font-bold text-white">
                              <Barcode className="h-2.5 w-2.5 text-emerald-400" /> [F6]
                            </span>
                          </div>
                          <div className="flex gap-1 overflow-x-auto">
                            {cfg.categoryPills.map((pill, i) => (
                              <span
                                key={pill}
                                className={`shrink-0 rounded-md px-2 py-0.5 text-[8.5px] font-bold ${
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

                        <div className="grid grid-cols-2 gap-1.5 p-2">
                          {cfg.items.map((item, idx) => {
                            const inCart = idx < 3;
                            return (
                              <div
                                key={item.name}
                                className={`flex flex-col justify-between rounded-xl border bg-white p-1.5 shadow-2xs ${
                                  inCart
                                    ? isHospitality
                                      ? "border-orange-500 ring-1 ring-orange-200"
                                      : "border-emerald-500 ring-1 ring-emerald-200"
                                    : "border-slate-200"
                                }`}
                              >
                                <div>
                                  <div className="relative overflow-hidden rounded-lg border border-slate-100">
                                    <DemoItemArtwork art={item.artKey} className="h-12 w-full" />
                                    <span className="absolute top-1 left-1 rounded bg-slate-950/85 px-1 font-mono text-[7.5px] font-bold text-amber-300">
                                      #{item.shortcode}
                                    </span>
                                    <span className="absolute top-1 right-1 rounded bg-white/90 px-1 text-[7.5px] font-bold text-slate-700">
                                      {item.stockBadge}
                                    </span>
                                  </div>
                                  <div className="mt-1 flex items-center gap-1">
                                    {item.foodType && (
                                      <span className="flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-[2px] border border-emerald-700 bg-emerald-50">
                                        <span className="h-1 w-1 rounded-full bg-emerald-700" />
                                      </span>
                                    )}
                                    <span className="truncate text-[9.5px] font-extrabold text-slate-900">
                                      {item.name}
                                    </span>
                                  </div>
                                  <div className="truncate text-[8px] text-slate-500">
                                    {item.meta}
                                  </div>
                                </div>
                                <div className="mt-1 flex items-center justify-between border-t border-slate-100 pt-1">
                                  <div className="flex items-baseline gap-1">
                                    <span className="text-[10px] font-black text-emerald-700 tabular-nums">
                                      {inr(item.price)}
                                    </span>
                                    {item.mrp && item.mrp > item.price && (
                                      <span className="text-[8px] text-slate-400 line-through">
                                        {inr(item.mrp)}
                                      </span>
                                    )}
                                  </div>
                                  <span
                                    className={`rounded-full px-1.5 py-0.5 text-[7.5px] font-extrabold text-white ${
                                      inCart
                                        ? isHospitality
                                          ? "bg-orange-500"
                                          : "bg-emerald-600"
                                        : "bg-slate-900"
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

                      {/* Right Cart Panel */}
                      <div className="flex flex-col justify-between bg-white p-2.5 md:col-span-5">
                        <div>
                          <div className="flex items-center justify-between gap-1 border-b border-slate-100 pb-1">
                            <div className="flex gap-1">
                              {cfg.orderTypes.slice(0, 2).map((ot, i) => (
                                <span
                                  key={ot}
                                  className={`rounded px-1.5 py-0.5 text-[8px] font-bold ${
                                    i === 0
                                      ? "bg-slate-900 text-white"
                                      : "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {ot}
                                </span>
                              ))}
                            </div>
                            {cfg.tableOrBayLabel && (
                              <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[8px] font-extrabold text-orange-800">
                                {cfg.tableOrBayLabel}
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[8.5px] font-bold text-slate-700">
                            {cfg.customerLabel} · {cfg.customerPhone}
                          </div>
                          <div className="mt-1.5 space-y-1">
                            {cfg.items.slice(0, 3).map((it) => (
                              <div
                                key={it.name}
                                className="flex items-center justify-between rounded border border-slate-100 bg-slate-50/70 px-1.5 py-1 text-[9px]"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="truncate font-bold text-slate-900">
                                    {it.name}
                                  </div>
                                  <div className="text-[7.5px] text-slate-500">
                                    {it.qty} · GST {it.gst}
                                  </div>
                                </div>
                                <span className="shrink-0 font-extrabold tabular-nums">
                                  {inr(it.price)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="mt-2 space-y-1.5 border-t border-slate-200 pt-1.5">
                          {cfg.savingsNote && (
                            <div className="rounded bg-emerald-50 px-1.5 py-0.5 text-center text-[8px] font-extrabold text-emerald-800">
                              {cfg.savingsNote}
                            </div>
                          )}
                          <div className="flex items-center justify-between text-xs font-black">
                            <span>Net Payable</span>
                            <span className="text-emerald-700 tabular-nums">
                              {inr(totalCartAmt)}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {cfg.hasKotButton && (
                              <span className="inline-flex items-center gap-0.5 rounded-lg border border-orange-300 bg-orange-50 px-1.5 py-1 text-[8px] font-extrabold text-orange-800">
                                <ChefHat className="h-2.5 w-2.5" /> KOT
                              </span>
                            )}
                            <span className="inline-flex items-center gap-0.5 rounded-lg border border-slate-300 bg-white px-1.5 py-1 text-[8px] font-bold text-slate-700">
                              <Zap className="h-2.5 w-2.5 text-amber-500" /> Fast Cash
                            </span>
                            <span className="flex-1 rounded-lg bg-emerald-600 px-2 py-1 text-center text-[8.5px] font-extrabold text-white">
                              Pay &amp; Print [F8]
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* -------- SCREEN 3: LIVE KDS / ALERTS + DIRECT UPI PAYMENT -------- */}
                  {screen === 3 && (
                    <div className="bb-rise grid h-full gap-2.5 p-3 md:grid-cols-12">
                      {/* Left: KDS / Expiry / Queue */}
                      <div className="space-y-2 md:col-span-7">
                        <div className="rounded-xl bg-slate-900 px-3 py-2 text-white">
                          <div className="text-xs font-extrabold">{cfg.screen4Title}</div>
                          <div className="text-[8.5px] text-emerald-300">{cfg.kotOrFlowNote}</div>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {cfg.slots.map((slot) => (
                            <div
                              key={slot.label}
                              className="rounded-xl border border-slate-200 bg-white p-2 text-[9px]"
                            >
                              <div className="flex items-center justify-between font-extrabold text-slate-900">
                                <span>{slot.label}</span>
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[7.5px] font-bold ${
                                    slot.status === "READY"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : slot.status === "ACTIVE"
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {slot.status}
                                </span>
                              </div>
                              <div className="mt-0.5 text-slate-500">{slot.sub}</div>
                            </div>
                          ))}
                        </div>
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-[9px] text-emerald-900">
                          <div className="font-extrabold">Realtime Socket Sync Active ✓</div>
                          <div className="mt-0.5 text-emerald-800">
                            {cfg.gstSummaryLine}
                          </div>
                        </div>
                      </div>

                      {/* Right: Direct Merchant UPI QR Payment Box */}
                      <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-300 bg-white p-3 text-center shadow-xs md:col-span-5">
                        <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-slate-500">
                          Collect via {cfg.paymentMode}
                        </div>
                        <div className="mt-0.5 text-lg font-black text-emerald-700 tabular-nums">
                          {inr(totalCartAmt)}
                        </div>
                        <div className="my-2 flex h-20 w-20 items-center justify-center rounded-xl border-2 border-emerald-500 bg-emerald-50">
                          <QrCode className="h-14 w-14 text-slate-900" />
                        </div>
                        <div className="text-[9.5px] font-extrabold text-slate-900">
                          {cfg.customerLabel}
                        </div>
                        <div className="mt-1 rounded-lg bg-emerald-600 px-3 py-1 text-[9px] font-extrabold text-white">
                          ✓ Mark Paid &amp; Print 80mm
                        </div>
                      </div>
                    </div>
                  )}

                  {/* -------- SCREEN 4: REAL INVOICES HISTORY, PROFIT & GST REPORTS -------- */}
                  {screen === 4 && (
                    <div className="bb-rise p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                        <div>
                          <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                            <ReceiptText className="h-3.5 w-3.5 text-emerald-600" />
                            Bills, Profit &amp; GST Tax Summary
                          </div>
                          <div className="text-[8.5px] text-slate-500">
                            {cfg.gstSummaryLine}
                          </div>
                        </div>
                        <span className="rounded-lg bg-emerald-600 px-2 py-1 text-[8.5px] font-extrabold text-white">
                          ✓ 80mm Thermal Printed
                        </span>
                      </div>

                      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                        <div className="grid grid-cols-12 border-b border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[8px] font-extrabold uppercase text-slate-500">
                          <div className="col-span-2">Bill #</div>
                          <div className="col-span-5">Customer &amp; Items</div>
                          <div className="col-span-2 text-center">Mode</div>
                          <div className="col-span-3 text-right">Amount / Profit</div>
                        </div>
                        <div className="divide-y divide-slate-100">
                          {cfg.recentBills.map((b) => (
                            <div
                              key={b.billNo}
                              className="grid grid-cols-12 items-center px-2.5 py-2 text-[9px]"
                            >
                              <div className="col-span-2 font-mono font-bold text-slate-900">
                                {b.billNo}
                              </div>
                              <div className="col-span-5 min-w-0 pr-1">
                                <div className="truncate font-extrabold text-slate-900">
                                  {b.customer}
                                </div>
                                <div className="truncate text-[8px] text-slate-500">
                                  {b.summary}
                                </div>
                              </div>
                              <div className="col-span-2 text-center">
                                <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[7.5px] font-bold text-emerald-700">
                                  {b.mode}
                                </span>
                              </div>
                              <div className="col-span-3 text-right tabular-nums">
                                <div className="font-black text-slate-900">{inr(b.total)}</div>
                                <div className="text-[8px] font-bold text-emerald-700">
                                  Profit +{inr(b.profit)}
                                </div>
                              </div>
                            </div>
                          ))}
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

          {/* ==================== 2 & 3. 3D FLUTTER MOBILE APP + 80MM POS PRINTER ==================== */}
          <div className="grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-[1.05fr_0.95fr] xl:[transform:rotateY(-4.5deg)_rotateX(1deg)]">
            {/* SYNCED FLUTTER MOBILE APP */}
            <div className="bb-float mx-auto w-full max-w-[275px] rounded-[2rem] border-[6px] border-slate-900 bg-[#F4F6F9] shadow-[0_24px_50px_rgba(15,23,42,0.38)] overflow-hidden">
              <div className="flex justify-center bg-slate-950 pt-1.5 pb-1">
                <div className="h-1.5 w-12 rounded-full bg-slate-700" />
              </div>

              <div className="flex items-center justify-between gap-1.5 bg-[#0F172A] px-2.5 py-2 text-white">
                <div className="flex min-w-0 items-center gap-1.5">
                  <BrandLogo sizeClass="h-6 w-6" />
                  <div className="min-w-0">
                    <div className="truncate text-[10px] font-extrabold leading-tight">
                      {cfg.storeName}
                    </div>
                    <div className="truncate text-[8.5px] font-semibold text-emerald-300">
                      {cfg.mobileRoleLabel}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-emerald-400 bg-emerald-950 px-1.5 py-0.5 text-[8px] font-black text-emerald-300">
                  ● LIVE
                </span>
              </div>

              {/* Mobile App Screen Synced to Active Step */}
              <div className="space-y-2 p-2.5 min-h-[245px] flex flex-col justify-between">
                {screen === 0 && (
                  <div className="space-y-2">
                    <div className="rounded-xl bg-[#0F172A] p-2.5 text-white">
                      <div className="text-[8px] uppercase text-emerald-300 font-bold">
                        Today&apos;s Sales ({cfg.shortName})
                      </div>
                      <div className="mt-0.5 text-base font-black text-emerald-400">
                        {cfg.dashboardKpis[0]?.value}
                      </div>
                      <div className="text-[8.5px] text-slate-300">
                        {cfg.dashboardKpis[0]?.sub}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {cfg.quickLaunchLabels.slice(0, 4).map((q) => (
                        <div
                          key={q}
                          className="rounded-xl border border-slate-200 bg-white p-2 text-center text-[8.5px] font-extrabold text-slate-800"
                        >
                          {q}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {screen === 1 && (
                  <div className="space-y-1.5">
                    <div className="text-[9px] font-extrabold text-slate-800">
                      {cfg.screen2NavLabel}
                    </div>
                    {cfg.hasFloorBookingScreen ? (
                      <div className="grid grid-cols-2 gap-1.5">
                        {cfg.slots.slice(0, 4).map((slot, idx) => (
                          <MiniFloorCard3D key={slot.label} slot={slot} selected={idx === 1} />
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {cfg.items.slice(0, 3).map((it) => (
                          <div
                            key={it.name}
                            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5"
                          >
                            <div className="h-7 w-9 shrink-0 overflow-hidden rounded">
                              <DemoItemArtwork art={it.artKey} className="h-full w-full" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[9px] font-extrabold text-slate-900">
                                {it.name}
                              </div>
                              <div className="truncate text-[7.5px] text-slate-500">
                                {it.stockBadge} · {inr(it.price)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {screen === 2 && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {cfg.items.slice(0, 2).map((item) => (
                      <div
                        key={item.name}
                        className="rounded-xl border border-orange-500 bg-white p-1.5 shadow-2xs"
                      >
                        <div className="overflow-hidden rounded-lg">
                          <DemoItemArtwork art={item.artKey} className="h-11 w-full" />
                        </div>
                        <div className="mt-1 truncate text-[9px] font-extrabold text-slate-900">
                          {item.name}
                        </div>
                        <div className="mt-1 flex items-center justify-between">
                          <span className="text-[9.5px] font-black text-emerald-700">
                            {inr(item.price)}
                          </span>
                          <span className="rounded-full bg-orange-500 px-1.5 py-0.5 text-[7.5px] font-extrabold text-white">
                            - 1 +
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {screen === 3 && (
                  <div className="rounded-xl border border-emerald-500 bg-emerald-50 p-2.5 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-lg bg-white p-1 shadow-xs">
                      <QrCode className="h-11 w-11 text-slate-900" />
                    </div>
                    <div className="mt-1.5 text-[10px] font-black text-slate-900">
                      Scan &amp; Pay {inr(totalCartAmt)}
                    </div>
                    <div className="text-[8px] font-semibold text-emerald-700">
                      {cfg.kotOrFlowNote}
                    </div>
                  </div>
                )}

                {screen === 4 && (
                  <div className="space-y-1.5">
                    <div className="rounded-xl bg-emerald-600 p-2.5 text-center text-white">
                      <CheckCircle2 className="mx-auto h-6 w-6" />
                      <div className="mt-1 text-[10px] font-black">
                        Bill Paid &amp; 80mm Printed ✓
                      </div>
                      <div className="text-[8px] text-emerald-100">
                        Synced to Customer User App
                      </div>
                    </div>
                    {cfg.recentBills.slice(0, 2).map((b) => (
                      <div
                        key={b.billNo}
                        className="flex justify-between rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[8.5px]"
                      >
                        <span className="truncate font-bold">{b.customer}</span>
                        <span className="font-black text-emerald-700">{inr(b.total)}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Sticky Mobile Cart Bar */}
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0F172A] px-2.5 py-1.5 text-white">
                  <div className="min-w-0">
                    <div className="truncate text-[9.5px] font-extrabold">
                      3 Items · {inr(totalCartAmt)}
                    </div>
                    <div className="truncate text-[7.5px] text-slate-400">
                      {isPrinted ? "Printed ✓" : "Tap View & Bill"}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg bg-emerald-600 px-2 py-1 text-[8.5px] font-extrabold text-white">
                    {isPrinted ? "Done ✓" : "View & Bill"}
                  </span>
                </div>
              </div>

              {/* REAL Clickable Bottom Navigation inside Mobile Phone */}
              <div className="grid grid-cols-4 border-t border-slate-200 bg-white py-1.5 text-center text-[8px] font-bold">
                {cfg.mobileTabLabels.map((lbl, idx) => {
                  const mapIdx = idx === 0 ? 0 : idx === 1 ? (cfg.hasFloorBookingScreen ? 1 : 2) : idx === 2 ? (cfg.hasFloorBookingScreen ? 2 : 1) : 4;
                  const active = screen === mapIdx;
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => {
                        setScreen(mapIdx);
                        setPlaying(false);
                      }}
                      className={`cursor-pointer ${
                        active ? "text-emerald-700 font-extrabold" : "text-slate-400"
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3D 80MM THERMAL POS PRINTER */}
            <div className="mx-auto flex w-full max-w-[260px] flex-col items-center">
              <div className="w-full rounded-t-2xl border border-slate-700 bg-gradient-to-b from-slate-800 to-slate-900 p-3 text-white shadow-xl">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-extrabold">
                    <Cpu className="h-3.5 w-3.5 text-emerald-400" />
                    80mm Thermal POS
                  </div>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isPrinted ? "animate-ping bg-emerald-400" : "bg-emerald-500"
                    }`}
                  />
                </div>
                <div className="mt-1 truncate text-[9px] text-slate-300">
                  {cfg.posMachineLabel}
                </div>
                <div className="mt-2.5 h-2.5 w-full rounded-full bg-black shadow-inner ring-1 ring-white/15" />
              </div>

              <div
                key={`${cfg.slug}-${isPrinted ? "printed" : "preview"}`}
                className={`w-[92%] rounded-b-lg border-x border-b border-stone-300 bg-[#fbf8f0] px-2.5 py-2.5 font-mono text-[8.5px] text-stone-900 shadow-xl transition-all duration-500 ${
                  isPrinted ? "bb-print opacity-100" : "opacity-90"
                }`}
              >
                <div className="border-b border-dashed border-stone-400 pb-1 text-center">
                  <div className="truncate text-[9.5px] font-black">{displayStoreName}</div>
                  <div className="text-[7.5px] text-stone-600">
                    TAX INVOICE · {cfg.hsnLabel}
                  </div>
                </div>
                <div className="mt-1.5 grid grid-cols-12 border-b border-dashed border-stone-300 pb-0.5 text-[7.5px] font-extrabold text-stone-700">
                  <span className="col-span-6">Item</span>
                  <span className="col-span-3 text-right">Qty</span>
                  <span className="col-span-3 text-right">Amt</span>
                </div>
                <div className="divide-y divide-dotted divide-stone-300">
                  {cfg.items.slice(0, 3).map((it) => (
                    <div
                      key={it.name}
                      className="grid grid-cols-12 items-center gap-1 py-1.5 text-[8.25px]"
                    >
                      <span className="col-span-6 truncate font-semibold">
                        {it.name}
                      </span>
                      <span className="col-span-3 text-right whitespace-nowrap text-stone-600">
                        {it.qty}
                      </span>
                      <span className="col-span-3 text-right font-bold whitespace-nowrap">
                        {inr(it.price)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between border-t border-dashed border-stone-400 pt-1.5 text-[9px] font-black">
                  <span>NET AMT ({cfg.paymentMode})</span>
                  <span>{inr(totalCartAmt)}</span>
                </div>
                {cfg.savingsNote && (
                  <div className="mt-1 rounded bg-stone-200/70 py-0.5 text-center text-[7.5px] font-bold">
                    {cfg.savingsNote}
                  </div>
                )}
                <div className="mt-1 text-center text-[7.5px] font-bold text-emerald-700">
                  {isPrinted ? "✓ AUTO PRINTED & SYNCED" : "Ready to Print..."}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
