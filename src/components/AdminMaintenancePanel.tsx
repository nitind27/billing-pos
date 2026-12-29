"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  Power,
  Save,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import type { MaintenancePublicState } from "@/lib/maintenance-server";

function isoToLocalInputValue(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function localInputToIso(val: string): string | null {
  if (!val.trim()) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function formatReadable(val: string): string {
  if (!val.trim()) return "Not set";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "Invalid date";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

const MESSAGE_PRESETS = [
  {
    label: "Scheduled Upgrade",
    title: "Scheduled System Maintenance",
    message:
      "BillBadshah POS will undergo scheduled server & billing performance upgrades. Please save your bills in advance. Normal service will resume right after the maintenance window.",
  },
  {
    label: "Database Backup",
    title: "Database Maintenance & Optimization",
    message:
      "We are optimizing our cloud servers for faster GST invoicing and real-time sync. Website & cloud login will remain temporarily paused during this maintenance window.",
  },
  {
    label: "New Feature Update",
    title: "New POS Release Deployment",
    message:
      "We are deploying exciting new GST reports, inventory alerts & billing improvements. Services will be back online shortly.",
  },
];

export function AdminMaintenancePanel() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEnabled, setIsEnabled] = useState(false);
  const [bannerEnabled, setBannerEnabled] = useState(false);
  const [autoLockInWindow, setAutoLockInWindow] = useState(false);
  const [title, setTitle] = useState("Scheduled System Maintenance");
  const [message, setMessage] = useState("");
  const [startAtLocal, setStartAtLocal] = useState("");
  const [endAtLocal, setEndAtLocal] = useState("");
  const [supportPhone, setSupportPhone] = useState("+91 81048 16470");
  const [supportEmail, setSupportEmail] = useState("support@billbadshah.in");
  const [liveState, setLiveState] = useState<MaintenancePublicState | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  useEffect(() => {
    fetch("/api/admin/maintenance")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const m = data?.maintenance as MaintenancePublicState | undefined;
        if (m) {
          setLiveState(m);
          setIsEnabled(m.isEnabled);
          setBannerEnabled(m.bannerEnabled);
          setAutoLockInWindow(m.autoLockInWindow);
          setTitle(m.title);
          setMessage(m.message);
          setStartAtLocal(isoToLocalInputValue(m.startAt));
          setEndAtLocal(isoToLocalInputValue(m.endAt));
          setSupportPhone(m.supportPhone || "+91 81048 16470");
          setSupportEmail(m.supportEmail || "support@billbadshah.in");
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function saveChanges(overrides?: Partial<{
    isEnabled: boolean;
    bannerEnabled: boolean;
    autoLockInWindow: boolean;
  }>) {
    setSaving(true);
    setFeedback(null);
    const nextEnabled =
      overrides?.isEnabled !== undefined ? overrides.isEnabled : isEnabled;
    const nextBanner =
      overrides?.bannerEnabled !== undefined
        ? overrides.bannerEnabled
        : bannerEnabled;
    const nextAutoLock =
      overrides?.autoLockInWindow !== undefined
        ? overrides.autoLockInWindow
        : autoLockInWindow;

    try {
      const res = await fetch("/api/admin/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isEnabled: nextEnabled,
          bannerEnabled: nextBanner,
          autoLockInWindow: nextAutoLock,
          title,
          message,
          startAt: localInputToIso(startAtLocal),
          endAt: localInputToIso(endAtLocal),
          supportPhone,
          supportEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          ok: false,
          text: data.error || "Failed saving maintenance settings.",
        });
        return;
      }
      const m = data.maintenance as MaintenancePublicState;
      setLiveState(m);
      setIsEnabled(m.isEnabled);
      setBannerEnabled(m.bannerEnabled);
      setAutoLockInWindow(m.autoLockInWindow);
      setFeedback({
        ok: true,
        text: m.isMaintenanceActive
          ? "Maintenance Mode is now ACTIVE — all non-admin users see the Maintenance Page."
          : m.isBannerVisible
          ? "Scheduled Maintenance Notice Banner is now LIVE for all users."
          : "All maintenance locks & banners are OFF. Site is 100% live.",
      });
      window.dispatchEvent(new Event("bb-maintenance-updated"));
    } catch {
      setFeedback({ ok: false, text: "Network error saving maintenance config." });
    } finally {
      setSaving(false);
    }
  }

  function applyDurationHours(hours: number) {
    const base = startAtLocal ? new Date(startAtLocal) : new Date();
    const startVal = Number.isNaN(base.getTime()) ? new Date() : base;
    if (!startAtLocal) {
      setStartAtLocal(isoToLocalInputValue(startVal.toISOString()));
    }
    const endDate = new Date(startVal.getTime() + hours * 3600 * 1000);
    setEndAtLocal(isoToLocalInputValue(endDate.toISOString()));
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-xs text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading Maintenance Controls...
      </div>
    );
  }

  const effectiveActive = Boolean(liveState?.isMaintenanceActive);
  const effectiveBanner = Boolean(liveState?.isBannerVisible);

  return (
    <div className="space-y-6">
      {/* Live Status Banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5 shadow-xs ${
          effectiveActive
            ? "border-rose-300 bg-rose-50"
            : effectiveBanner
            ? "border-amber-300 bg-amber-50"
            : "border-emerald-200 bg-emerald-50"
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
              effectiveActive
                ? "bg-rose-600 text-white"
                : effectiveBanner
                ? "bg-amber-500 text-white"
                : "bg-emerald-600 text-white"
            }`}
          >
            {effectiveActive ? (
              <Wrench className="h-5 w-5" />
            ) : effectiveBanner ? (
              <AlertTriangle className="h-5 w-5" />
            ) : (
              <ShieldCheck className="h-5 w-5" />
            )}
          </div>
          <div>
            <div className="text-sm font-black text-slate-900">
              {effectiveActive
                ? "Website Maintenance Mode is ACTIVE"
                : effectiveBanner
                ? "Scheduled Maintenance Banner is Visible to All Users"
                : "Website & POS Services are Fully Online"}
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              {effectiveActive
                ? "All store owners, staff & visitors see the Maintenance Page. Only Super Admin can access /admin."
                : effectiveBanner
                ? "Users see a top announcement bar with your maintenance date-time window while continuing to bill normally."
                : "Turn on a notice banner before downtime, or toggle Maintenance Mode to lock all user pages immediately."}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => {
            const next = !isEnabled;
            setIsEnabled(next);
            void saveChanges({ isEnabled: next });
          }}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold shadow-sm transition cursor-pointer disabled:opacity-60 ${
            isEnabled
              ? "bg-emerald-600 text-white hover:bg-emerald-700"
              : "bg-rose-600 text-white hover:bg-rose-700"
          }`}
        >
          <Power className="h-4 w-4" />
          {isEnabled ? "Turn OFF Maintenance Mode (Go Live)" : "Turn ON Maintenance Mode Now"}
        </button>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-bold ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: Config Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveChanges();
          }}
          className="lg:col-span-2 space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs text-xs"
        >
          <div>
            <h2 className="text-sm font-black text-slate-900">
              Maintenance Message &amp; Date-Time Schedule
            </h2>
            <p className="text-[11px] text-slate-500">
              Super Admin can broadcast a scheduled downtime date-time range to all users or lock the entire site into Maintenance Mode.
            </p>
          </div>

          {/* 3 Toggle Switches */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 hover:border-rose-300">
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={(e) => setIsEnabled(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-rose-600"
              />
              <div>
                <div className="font-bold text-slate-900">Maintenance Mode ON</div>
                <div className="text-[10px] text-slate-500">
                  Immediately lock website &amp; POS with Maintenance UI.
                </div>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 hover:border-amber-300">
              <input
                type="checkbox"
                checked={bannerEnabled}
                onChange={(e) => setBannerEnabled(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-amber-600"
              />
              <div>
                <div className="font-bold text-slate-900">Show Notice Banner</div>
                <div className="text-[10px] text-slate-500">
                  Show top schedule banner across all pages for users.
                </div>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 hover:border-indigo-300">
              <input
                type="checkbox"
                checked={autoLockInWindow}
                onChange={(e) => setAutoLockInWindow(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-indigo-600"
              />
              <div>
                <div className="font-bold text-slate-900">Auto-Lock in Window</div>
                <div className="text-[10px] text-slate-500">
                  Auto-enable Maintenance Page between Start &amp; End time.
                </div>
              </div>
            </label>
          </div>

          {/* Quick Message Presets */}
          <div>
            <span className="mb-1.5 block font-bold text-slate-700">
              Quick Message Templates:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {MESSAGE_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setTitle(p.title);
                    setMessage(p.message);
                  }}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block font-bold text-slate-700">
              Maintenance Headline / Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Scheduled System Maintenance"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="mb-1 block font-bold text-slate-700">
              Message Shown to All Users
            </label>
            <textarea
              rows={3}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Explain why maintenance is happening and when services will return..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-600"
            />
          </div>

          {/* Date-Time Range */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                <CalendarClock className="h-4 w-4 text-amber-600" />
                Maintenance Date &amp; Time Range
              </div>
              <div className="flex flex-wrap gap-1">
                {[0.5, 1, 2, 4].map((hrs) => (
                  <button
                    key={hrs}
                    type="button"
                    onClick={() => applyDurationHours(hrs)}
                    className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    +{hrs === 0.5 ? "30m" : `${hrs}h`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setStartAtLocal("");
                    setEndAtLocal("");
                  }}
                  className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                >
                  Clear Dates
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">
                  From Date &amp; Time (Start)
                </label>
                <input
                  type="datetime-local"
                  value={startAtLocal}
                  onChange={(e) => setStartAtLocal(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">
                  To Date &amp; Time (Back Online)
                </label>
                <input
                  type="datetime-local"
                  value={endAtLocal}
                  onChange={(e) => setEndAtLocal(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-emerald-600"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-slate-700">
                Support Helpline Number
              </label>
              <input
                type="text"
                value={supportPhone}
                onChange={(e) => setSupportPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-700">
                Support Email
              </label>
              <input
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {saving ? "Saving..." : "Save & Publish Settings"}
            </button>
          </div>
        </form>

        {/* Right: Live Visual Preview */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Eye className="h-4 w-4 text-amber-600" />
              User Notice Banner Preview
            </div>
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] text-amber-950">
              <div className="font-extrabold">{title || "Maintenance Notice"}</div>
              <div className="mt-1 text-amber-900">
                {message || "Your maintenance message will appear here."}
              </div>
              {(startAtLocal || endAtLocal) && (
                <div className="mt-2 inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-[10px] font-bold text-amber-900 border border-amber-200">
                  <Clock className="h-3 w-3" />
                  {formatReadable(startAtLocal)} &rarr; {formatReadable(endAtLocal)}
                </div>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 p-5 text-white shadow-sm">
            <div className="mb-3 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-400">
              <span>Full Maintenance Screen Preview</span>
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-amber-300">
                Locked View
              </span>
            </div>
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
              <Wrench className="h-5 w-5" />
            </div>
            <div className="text-center text-sm font-black">
              {title || "Scheduled System Maintenance"}
            </div>
            <p className="mt-1.5 text-center text-[11px] text-slate-300 line-clamp-4">
              {message}
            </p>
            {(startAtLocal || endAtLocal) && (
              <div className="mt-3 rounded-xl border border-white/10 bg-slate-950/60 p-2.5 text-[10px] space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Start:</span>
                  <strong className="text-white">{formatReadable(startAtLocal)}</strong>
                </div>
                <div className="flex justify-between text-emerald-300">
                  <span>Back Online:</span>
                  <strong>{formatReadable(endAtLocal)}</strong>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
