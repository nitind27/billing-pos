"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  Crown,
  MessageCircle,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import type { StoreReminderDTO } from "@/types/pos";
import { formatDateTime, formatINR } from "@/lib/format";
import { ConfirmModal } from "@/components/ConfirmModal";

interface RemindersClientProps {
  storeName: string;
  initialReminders: StoreReminderDTO[];
  subscriptionAlert: {
    planName: string;
    status: string;
    expiresAt: string | null;
    daysLeft: number | null;
  } | null;
  dueCustomers: Array<{
    id: string;
    name: string;
    phone: string;
    balanceDue: number;
    updatedAt: string;
  }>;
  stockCounts: {
    expired: number;
    expiringSoon: number;
    lowAndOutOfStock: number;
    deadStock: number;
  };
}

export function RemindersClient({
  storeName,
  initialReminders,
  subscriptionAlert,
  dueCustomers: initialDueCustomers,
  stockCounts: initialStockCounts,
}: RemindersClientProps) {
  const [reminders, setReminders] = useState<StoreReminderDTO[]>(initialReminders);
  const [deleteTarget, setDeleteTarget] = useState<StoreReminderDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [dueCustomers, setDueCustomers] = useState(initialDueCustomers);
  const [stockCounts, setStockCounts] = useState(initialStockCounts);

  useEffect(() => {
    setReminders(initialReminders);
    setDueCustomers(initialDueCustomers);
    setStockCounts(initialStockCounts);
  }, [initialReminders, initialDueCustomers, initialStockCounts]);
  const [loading, setLoading] = useState(false);

  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [type, setType] = useState<"GENERAL" | "PAYMENT_DUE" | "STOCK_EXPIRY">("GENERAL");
  const [targetName, setTargetName] = useState("");
  const [targetPhone, setTargetPhone] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [saving, setSaving] = useState(false);

  async function refresh() {
    setLoading(true);
    try {
      const res = await fetch("/api/pos/reminders");
      if (res.ok) {
        const d = await res.json();
        setReminders(d.reminders ?? []);
        setDueCustomers(d.dueCustomers ?? []);
        if (d.stockCounts) setStockCounts(d.stockCounts);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/pos/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          message: message || title,
          type,
          targetName,
          targetPhone,
          dueAt: dueAt || null,
        }),
      });
      if (res.ok) {
        setTitle("");
        setMessage("");
        setTargetName("");
        setTargetPhone("");
        setDueAt("");
        await refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(id: string, status: "DONE" | "DISMISSED" | "SENT") {
    const res = await fetch("/api/pos/reminders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) await refresh();
  }

  function deleteReminder(r: StoreReminderDTO) {
    setDeleteTarget(r);
  }

  async function confirmDeleteReminder() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/pos/reminders?id=${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
      });
      setDeleteTarget(null);
      if (res.ok) await refresh();
    } finally {
      setDeleting(false);
    }
  }

  function openWhatsApp(phone: string, text: string) {
    const clean = phone.replace(/\D/g, "");
    const num = clean.length === 10 ? `91${clean}` : clean;
    if (!num) return;
    window.open(
      `https://wa.me/${num}?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  const adminNotices = reminders.filter((r) => r.createdBy === "SUPER_ADMIN");
  const storeTasks = reminders.filter((r) => r.createdBy !== "SUPER_ADMIN");

  return (
    <div className="h-full overflow-y-auto bg-slate-50 p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div>
          <h1 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
            <Bell className="h-5 w-5 text-indigo-600" />
            Reminders, Follow-Ups &amp; Platform Notices
          </h1>
          <p className="text-xs text-slate-500">
            Track Super Admin renewal alerts, customer payment follow-ups, stock expiry tasks &amp; daily reminders.
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Subscription Status & Stock Health Watch */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {subscriptionAlert && (
          <div
            className={`rounded-2xl border p-4 shadow-xs ${
              subscriptionAlert.status === "EXPIRED" ||
              subscriptionAlert.status === "SUSPENDED" ||
              (subscriptionAlert.daysLeft !== null && subscriptionAlert.daysLeft <= 7)
                ? "border-rose-200 bg-rose-50"
                : "border-indigo-200 bg-indigo-50/70"
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-800">
                <Crown className="h-4 w-4 text-indigo-600" />
                Plan: {subscriptionAlert.planName}
              </div>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-extrabold text-slate-800 shadow-2xs">
                {subscriptionAlert.status}
              </span>
            </div>
            <p className="mt-2 text-xs font-semibold text-slate-700">
              {subscriptionAlert.daysLeft === null
                ? "No expiry date set."
                : subscriptionAlert.daysLeft < 0
                ? `Expired ${Math.abs(subscriptionAlert.daysLeft)} day(s) ago — contact Super Admin to renew.`
                : subscriptionAlert.daysLeft <= 7
                ? `Renewal Reminder: Expires in ${subscriptionAlert.daysLeft} day(s)!`
                : `Active — ${subscriptionAlert.daysLeft} day(s) remaining.`}
            </p>
          </div>
        )}

        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Inventory &amp; Expiry Watch
            </div>
            <Link
              href="/pos/alerts"
              className="text-xs font-bold text-amber-800 hover:underline"
            >
              Open Alerts →
            </Link>
          </div>
          <p className="mt-2 text-xs font-semibold text-slate-700">
            {stockCounts.lowAndOutOfStock} low/out stock · {stockCounts.expired} expired ·{" "}
            {stockCounts.expiringSoon} expiring soon · {stockCounts.deadStock} unsold
          </p>
        </div>
      </div>

      {/* Super Admin Notices */}
      {adminNotices.length > 0 && (
        <div className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-xs space-y-2.5">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-indigo-800">
            Super Admin Announcements &amp; Renewal Notices ({adminNotices.length})
          </h2>
          <div className="space-y-2">
            {adminNotices.map((n) => (
              <div
                key={n.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {n.type}
                    </span>
                    <span className="font-extrabold text-slate-900">{n.title}</span>
                  </div>
                  <p className="text-slate-700">{n.message}</p>
                  <div className="text-[10.5px] text-slate-500">
                    {formatDateTime(n.createdAt)}
                    {n.dueAt ? ` · Due: ${formatDateTime(n.dueAt)}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStatus(n.id, "DISMISSED")}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Create Custom Reminder */}
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 text-xs h-fit"
        >
          <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
            <Plus className="h-4 w-4 text-emerald-600" />
            Add Store Reminder
          </h2>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (e.g. Call supplier, GST return, Payment follow-up)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
          />
          <textarea
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Details / WhatsApp reminder note"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={type}
              onChange={(e) =>
                setType(e.target.value as "GENERAL" | "PAYMENT_DUE" | "STOCK_EXPIRY")
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 outline-none"
            >
              <option value="GENERAL">General Task</option>
              <option value="PAYMENT_DUE">Payment Follow-up</option>
              <option value="STOCK_EXPIRY">Stock / Purchase</option>
            </select>
            <input
              type="date"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-2 outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={targetName}
              onChange={(e) => setTargetName(e.target.value)}
              placeholder="Party Name (Optional)"
              className="rounded-lg border border-slate-300 px-2.5 py-2 outline-none"
            />
            <input
              value={targetPhone}
              onChange={(e) => setTargetPhone(e.target.value)}
              placeholder="WhatsApp Phone"
              className="rounded-lg border border-slate-300 px-2.5 py-2 outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-emerald-600 py-2.5 font-bold text-white hover:bg-emerald-700 cursor-pointer"
          >
            {saving ? "Saving..." : "Save Reminder"}
          </button>
        </form>

        {/* Right: Custom Reminders + Auto Customer Payment Reminders */}
        <div className="lg:col-span-2 space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
            <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
              <CalendarClock className="h-4 w-4 text-emerald-600" />
              Scheduled Store Follow-Ups ({storeTasks.length})
            </h2>
            {storeTasks.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No custom reminders yet. Add one on the left!
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {storeTasks.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            r.status === "DONE"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {r.status}
                        </span>
                        <span
                          className={`font-bold ${
                            r.status === "DONE" ? "line-through text-slate-400" : "text-slate-900"
                          }`}
                        >
                          {r.title}
                        </span>
                      </div>
                      <p className="mt-0.5 text-slate-600">{r.message}</p>
                      <div className="text-[10px] text-slate-400">
                        {r.targetName ? `${r.targetName} ` : ""}
                        {r.targetPhone ? `(${r.targetPhone}) ` : ""}
                        {r.dueAt ? `· Due ${new Date(r.dueAt).toLocaleDateString("en-IN")}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {r.targetPhone && (
                        <button
                          type="button"
                          onClick={() => {
                            openWhatsApp(
                              r.targetPhone!,
                              `Namaste ${r.targetName || ""},\nReminder from ${storeName}: ${r.message}`
                            );
                            void setStatus(r.id, "SENT");
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          <MessageCircle className="h-3 w-3" />
                          WA
                        </button>
                      )}
                      {r.status !== "DONE" && (
                        <button
                          type="button"
                          onClick={() => setStatus(r.id, "DONE")}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                          Done
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteReminder(r)}
                        className="rounded-lg border border-rose-200 p-1 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Delete Reminder"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
            <h2 className="text-sm font-extrabold text-slate-900">
              Pending Customer Payment Reminders ({dueCustomers.length})
            </h2>
            {dueCustomers.length === 0 ? (
              <p className="py-5 text-center text-xs text-slate-400">
                Zero pending Udhaar receivables!
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {dueCustomers.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{c.name}</div>
                      <div className="text-[11px] text-slate-500">{c.phone}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-rose-700 tabular-nums">
                        {formatINR(c.balanceDue)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          openWhatsApp(
                            c.phone,
                            `Namaste ${c.name},\nGentle payment reminder from ${storeName}. Pending balance: ${formatINR(c.balanceDue)}. Thank you!`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        <MessageCircle className="h-3 w-3" />
                        Remind
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Reminder?"
        message={
          deleteTarget
            ? `Delete reminder "${deleteTarget.title}" permanently?`
            : ""
        }
        confirmLabel="Delete Reminder"
        busy={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={confirmDeleteReminder}
      />
    </div>
  );
}
