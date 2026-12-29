"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Mail,
  Phone,
  RefreshCw,
  ShieldAlert,
  Wrench,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { BRAND_CONFIG } from "@/lib/brand";
import type { MaintenancePublicState } from "@/lib/maintenance-server";

interface MaintenanceApiResponse extends MaintenancePublicState {
  viewerRole?: string | null;
}

function formatDateTimeRangeLabel(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatCountdown(targetIso: string | null, nowMs: number): string | null {
  if (!targetIso || nowMs <= 0) return null;
  const target = new Date(targetIso).getTime();
  if (Number.isNaN(target) || target <= nowMs) return null;
  const totalSec = Math.floor((target - nowMs) / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (days > 0) return `${days}d ${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s`;
  return `${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s`;
}

export function MaintenanceGate() {
  const pathname = usePathname();
  const [state, setState] = useState<MaintenanceApiResponse | null>(null);
  const [nowMs, setNowMs] = useState(0);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const [adminLoginBypass, setAdminLoginBypass] = useState(false);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch("/api/maintenance", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as MaintenanceApiResponse;
      setState(data);
    } catch {
      // Ignore offline errors so offline POS continues seamlessly
    }
  }, []);

  useEffect(() => {
    void loadState();
    const timer = window.setInterval(() => void loadState(), 20000);
    const onUpdated = () => void loadState();
    window.addEventListener("bb-maintenance-updated", onUpdated);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("bb-maintenance-updated", onUpdated);
    };
  }, [loadState, pathname]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const isAdminQuery =
      pathname === "/login" &&
      new URLSearchParams(window.location.search).get("admin") === "1";
    setAdminLoginBypass(isAdminQuery);
  }, [pathname]);

  useEffect(() => {
    if (!state?.isMaintenanceActive && !state?.isBannerVisible) return;
    setNowMs(Date.now());
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [state?.isMaintenanceActive, state?.isBannerVisible]);

  if (!state) return null;

  const isAdminRoute = pathname?.startsWith("/admin");
  const isSuperAdmin = state.viewerRole === "SUPER_ADMIN";
  const bannerKey = `${state.title}|${state.message}|${state.startAt ?? ""}|${state.endAt ?? ""}`;

  const startLabel = formatDateTimeRangeLabel(state.startAt);
  const endLabel = formatDateTimeRangeLabel(state.endAt);
  const countdown = formatCountdown(state.endAt, nowMs);

  // Full-screen Maintenance Lock Page for all non-admin users across every page
  const shouldShowFullLock =
    state.isMaintenanceActive &&
    !isAdminRoute &&
    !isSuperAdmin &&
    !adminLoginBypass;

  if (shouldShowFullLock) {
    return (
      <div className="fixed inset-0 z-[9999] flex flex-col justify-between overflow-y-auto bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 p-4 text-white sm:p-8">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BrandLogo sizeClass="h-9 w-9" />
            <div>
              <div className="text-sm font-black tracking-tight text-white">
                {BRAND_CONFIG.appName}
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                System Status Notice
              </div>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/15 px-3 py-1 text-[11px] font-bold text-amber-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
            Maintenance Mode Active
          </span>
        </div>

        <main className="mx-auto my-8 w-full max-w-2xl rounded-3xl border border-white/10 bg-slate-900/80 p-6 shadow-2xl backdrop-blur-md sm:p-10">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/15 text-amber-300 shadow-lg">
            <Wrench className="h-8 w-8 animate-pulse" />
          </div>

          <h1 className="text-center text-2xl font-black tracking-tight text-white sm:text-3xl">
            {state.title || "Scheduled System Maintenance"}
          </h1>

          <p className="mx-auto mt-3 max-w-xl whitespace-pre-line text-center text-sm leading-relaxed text-slate-300 sm:text-base">
            {state.message}
          </p>

          {(startLabel || endLabel) && (
            <div className="mt-6 rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <div className="mb-3 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                <CalendarClock className="h-4 w-4" />
                Scheduled Maintenance Window
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {startLabel && (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Started / Starts At
                    </div>
                    <div className="mt-1 text-sm font-extrabold text-white">
                      {startLabel}
                    </div>
                  </div>
                )}
                {endLabel && (
                  <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/30 px-4 py-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      Expected Back Online
                    </div>
                    <div className="mt-1 text-sm font-extrabold text-emerald-200">
                      {endLabel}
                    </div>
                  </div>
                )}
              </div>

              {countdown && (
                <div className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-300">
                  <Clock className="h-4 w-4" />
                  <span>Estimated Time Remaining:</span>
                  <span className="font-mono text-sm font-black text-white">
                    {countdown}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                void loadState();
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg hover:bg-emerald-400 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              Check Status &amp; Refresh
            </button>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-4 border-t border-white/10 pt-4 text-xs text-slate-400">
            {state.supportPhone && (
              <a
                href={`tel:${state.supportPhone.replace(/\s+/g, "")}`}
                className="inline-flex items-center gap-1.5 hover:text-white"
              >
                <Phone className="h-3.5 w-3.5 text-emerald-400" />
                {state.supportPhone}
              </a>
            )}
            {state.supportEmail && (
              <a
                href={`mailto:${state.supportEmail}`}
                className="inline-flex items-center gap-1.5 hover:text-white"
              >
                <Mail className="h-3.5 w-3.5 text-emerald-400" />
                {state.supportEmail}
              </a>
            )}
          </div>
        </main>

        <footer className="mx-auto flex w-full max-w-2xl items-center justify-between text-[11px] text-slate-500">
          <span>&copy; {nowMs ? new Date(nowMs).getFullYear() : 2026} {BRAND_CONFIG.appName}</span>
          <Link
            href="/login?admin=1"
            onClick={() => setAdminLoginBypass(true)}
            className="font-semibold text-slate-400 hover:text-emerald-300"
          >
            Super Admin Access &rarr;
          </Link>
        </footer>
      </div>
    );
  }

  // Super Admin bypass ribbon when full Maintenance Mode is LIVE
  if (state.isMaintenanceActive && isSuperAdmin && !isAdminRoute) {
    return (
      <div className="relative z-[900] flex flex-wrap items-center justify-between gap-2 bg-amber-500 px-4 py-1.5 text-xs font-bold text-slate-950">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4" />
          <span>
            Maintenance Mode is LIVE for users (Super Admin Bypass Active)
            {endLabel ? ` · Scheduled till ${endLabel}` : ""}
          </span>
        </div>
        <Link
          href="/admin?tab=MAINTENANCE"
          className="rounded-md bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-white hover:bg-slate-800"
        >
          Manage Maintenance &rarr;
        </Link>
      </div>
    );
  }

  // Scheduled Upcoming Maintenance Banner visible across all user pages
  if (state.isBannerVisible && dismissedKey !== bannerKey && !isAdminRoute) {
    return (
      <div className="relative z-[900] border-b border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 px-3 py-2 text-xs text-amber-950 shadow-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-start gap-2 sm:items-center">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white sm:mt-0">
              <AlertTriangle className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <span className="font-extrabold text-amber-950">
                {state.title}:
              </span>{" "}
              <span className="font-medium text-amber-900">{state.message}</span>
              {(startLabel || endLabel) && (
                <span className="ml-2 inline-flex flex-wrap items-center gap-1 rounded-md border border-amber-300 bg-white/90 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                  <CalendarClock className="h-3 w-3 text-amber-600" />
                  {startLabel && <span>{startLabel}</span>}
                  {startLabel && endLabel && <span>&rarr;</span>}
                  {endLabel && <span>{endLabel}</span>}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDismissedKey(bannerKey)}
            className="rounded-md p-1 text-amber-700 hover:bg-amber-200/60 cursor-pointer"
            title="Dismiss notice"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return null;
}

export function MaintenanceActiveBadge({
  active,
  banner,
}: {
  active: boolean;
  banner: boolean;
}) {
  if (active) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
        <Wrench className="h-3 w-3" />
        Maintenance ON
      </span>
    );
  }
  if (banner) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
        <CalendarClock className="h-3 w-3" />
        Notice Active
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
      <CheckCircle2 className="h-3 w-3" />
      All Systems Online
    </span>
  );
}
