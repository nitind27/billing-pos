"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Package,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { formatINR } from "@/lib/format";

interface NotificationPayload {
  isHospitality?: boolean;
  totalUnread: number;
  hospitalityOrdersSummary?: {
    count: number;
    orders: Array<{
      id: string;
      kotNo: string;
      tableName: string | null;
      customerName: string;
      customerPhone: string | null;
      status: string;
      notes: string | null;
      totalAmount: number;
      createdAt: string;
    }>;
  };
  expirySummary: {
    expired: number;
    in7Days: number;
    in15Days: number;
    in30Days: number;
    items: Array<{
      id: string;
      name: string;
      stockQty: number;
      unit: string;
      expiryDate: string;
      daysUntilExpiry: number;
      severity: string;
    }>;
  };
  lowStockSummary: {
    count: number;
    items: Array<{
      id: string;
      name: string;
      stockQty: number;
      lowStockAt: number;
      unit: string;
    }>;
  };
  udhaarDueSummary: {
    count: number;
    totalDue: number;
    customers: Array<{
      id: string;
      name: string;
      phone: string;
      partyType: string;
      balanceDue: number;
    }>;
  };
  reminders: Array<{
    id: string;
    title: string;
    message: string;
    type: string;
    dueAt: string | null;
    targetPhone: string | null;
    targetName: string | null;
  }>;
  monthlySummary: {
    monthLabel: string;
    daysLeftInMonth: number;
    isMonthEndWindow: boolean;
    netSales: number;
    totalExpenses: number;
    netProfit: number;
    profitMarginPct: number;
    profitDeltaPct: number | null;
    trend: "UP" | "DOWN" | "FLAT";
  };
}

export function HeaderNotificationBell({
  isHospitality = false,
}: {
  isHospitality?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"ALL" | "STOCK" | "ORDERS" | "UDHAAR" | "PROFIT">("ALL");
  const [data, setData] = useState<NotificationPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    setLoading(true);
    try {
      const res = await fetch("/api/pos/notifications", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } catch {
      // Ignore offline errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
    const id = window.setInterval(() => {
      void loadNotifications();
    }, isHospitality ? 10_000 : 90_000);
    return () => window.clearInterval(id);
  }, [loadNotifications, isHospitality]);

  useEffect(() => {
    if (!open) return;
    void loadNotifications();
    function onDocClick(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open, loadNotifications]);

  const badgeCount = data?.totalUnread ?? 0;
  const expiryTotal =
    (data?.expirySummary.expired ?? 0) +
    (data?.expirySummary.in7Days ?? 0) +
    (data?.expirySummary.in15Days ?? 0) +
    (data?.expirySummary.in30Days ?? 0);

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
        title="Notifications: Expiry, Low Stock, Udhaar Due & Month Profit"
      >
        <Bell className={`h-3.5 w-3.5 ${badgeCount > 0 ? "text-amber-400" : "text-slate-300"}`} />
        {badgeCount > 0 && (
          <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 py-0.2 text-[10px] font-extrabold text-white">
            {badgeCount > 99 ? "99+" : badgeCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed right-3 top-14 z-[110] flex max-h-[82vh] w-[min(94vw,430px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-amber-400" />
              <div>
                <div className="text-xs font-extrabold">
                  Notifications &amp; Store Alerts
                </div>
                <div className="text-[10px] text-slate-300">
                  Expiry · Low Stock · Udhaar Reminders · Monthly Profit
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void loadNotifications()}
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 cursor-pointer"
                title="Refresh alerts"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex gap-1 border-b border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-bold">
            {[
              { id: "ALL" as const, label: `All (${badgeCount})` },
              ...(isHospitality || data?.isHospitality
                ? [
                    {
                      id: "ORDERS" as const,
                      label: `Live Orders (${data?.hospitalityOrdersSummary?.count ?? 0})`,
                    },
                  ]
                : [
                    {
                      id: "STOCK" as const,
                      label: `Stock/Exp (${expiryTotal + (data?.lowStockSummary.count ?? 0)})`,
                    },
                  ]),
              {
                id: "UDHAAR" as const,
                label: `Udhaar (${data?.udhaarDueSummary.count ?? 0})`,
              },
              { id: "PROFIT" as const, label: "Month P&L" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                  tab === t.id
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-200"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
            {(tab === "ALL" || tab === "ORDERS") &&
              (data?.hospitalityOrdersSummary?.orders?.length ?? 0) > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                    Live Table &amp; Kitchen Order Alerts
                  </div>
                  {data!.hospitalityOrdersSummary!.orders.map((ko) => (
                    <Link
                      key={ko.id}
                      href="/pos/tables"
                      onClick={() => setOpen(false)}
                      className="block rounded-xl border border-amber-300 bg-amber-50/70 p-2.5 hover:border-amber-500"
                    >
                      <div className="flex items-center justify-between font-extrabold text-slate-900">
                        <span>
                          {ko.tableName ? `${ko.tableName} · ` : ""}
                          {ko.customerName}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] ${
                            ko.status === "READY"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-200 text-amber-900"
                          }`}
                        >
                          {ko.status}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[10.5px] text-slate-600">
                        <span>
                          {ko.kotNo}
                          {ko.notes ? ` · ${ko.notes}` : ""}
                          {ko.customerPhone ? ` · 📞 ${ko.customerPhone}` : ""}
                        </span>
                        <span className="font-extrabold text-emerald-700">
                          {formatINR(ko.totalAmount)}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            {/* Monthly Profit / Month-End Accounting Alert */}
            {(tab === "ALL" || tab === "PROFIT") && data?.monthlySummary && (
              <Link
                href="/pos/reports"
                onClick={() => setOpen(false)}
                className={`block rounded-xl border p-3 transition hover:shadow-xs ${
                  data.monthlySummary.isMonthEndWindow
                    ? "border-indigo-300 bg-indigo-50/80"
                    : "border-emerald-200 bg-emerald-50/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-extrabold text-slate-900">
                    {data.monthlySummary.trend === "DOWN" ? (
                      <TrendingDown className="h-4 w-4 text-rose-600" />
                    ) : (
                      <TrendingUp className="h-4 w-4 text-emerald-600" />
                    )}
                    {data.monthlySummary.monthLabel} Profit Summary
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                    {data.monthlySummary.isMonthEndWindow
                      ? `Month Closing (${data.monthlySummary.daysLeftInMonth}d left)`
                      : `${data.monthlySummary.profitMarginPct}% Margin`}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <div className="text-slate-500">Sales</div>
                    <div className="font-bold text-slate-900 tabular-nums">
                      {formatINR(data.monthlySummary.netSales)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Expenses</div>
                    <div className="font-bold text-rose-700 tabular-nums">
                      {formatINR(data.monthlySummary.totalExpenses)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Net Profit</div>
                    <div
                      className={`font-extrabold tabular-nums ${
                        data.monthlySummary.netProfit >= 0
                          ? "text-emerald-700"
                          : "text-rose-700"
                      }`}
                    >
                      {formatINR(data.monthlySummary.netProfit)}
                    </div>
                  </div>
                </div>
                {data.monthlySummary.profitDeltaPct !== null && (
                  <div className="mt-1.5 text-[10.5px] font-semibold text-slate-600">
                    vs Last Month:{" "}
                    <span
                      className={
                        data.monthlySummary.profitDeltaPct >= 0
                          ? "text-emerald-700 font-bold"
                          : "text-rose-700 font-bold"
                      }
                    >
                      {data.monthlySummary.profitDeltaPct >= 0 ? "▲ +" : "▼ "}
                      {data.monthlySummary.profitDeltaPct}%
                    </span>{" "}
                    · View Full Report →
                  </div>
                )}
              </Link>
            )}

            {/* Expiry Alerts Summary */}
            {(tab === "ALL" || tab === "STOCK") && expiryTotal > 0 && data && (
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-extrabold text-rose-900">
                    <CalendarClock className="h-4 w-4 text-rose-600" />
                    Expiry Watch ({expiryTotal})
                  </span>
                  <Link
                    href="/pos/products"
                    onClick={() => setOpen(false)}
                    className="text-[11px] font-bold text-rose-700 hover:underline"
                  >
                    Filter in Catalog →
                  </Link>
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-center text-[10px] font-bold">
                  <div className="rounded-lg bg-white px-1.5 py-1 text-rose-700">
                    Expired: {data.expirySummary.expired}
                  </div>
                  <div className="rounded-lg bg-white px-1.5 py-1 text-amber-700">
                    7d: {data.expirySummary.in7Days}
                  </div>
                  <div className="rounded-lg bg-white px-1.5 py-1 text-orange-700">
                    15d: {data.expirySummary.in15Days}
                  </div>
                  <div className="rounded-lg bg-white px-1.5 py-1 text-slate-700">
                    30d: {data.expirySummary.in30Days}
                  </div>
                </div>
                <div className="divide-y divide-rose-100 rounded-lg bg-white/80 px-2.5">
                  {data.expirySummary.items.slice(0, 6).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between py-1.5 text-[11px]"
                    >
                      <span className="truncate font-semibold text-slate-800 pr-2">
                        {item.name} ({item.stockQty} {item.unit})
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                          item.daysUntilExpiry < 0
                            ? "bg-rose-100 text-rose-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {item.daysUntilExpiry < 0
                          ? `Expired ${Math.abs(item.daysUntilExpiry)}d ago`
                          : `${item.daysUntilExpiry}d left`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Low Stock / Reorder Alerts */}
            {(tab === "ALL" || tab === "STOCK") &&
              (data?.lowStockSummary.count ?? 0) > 0 &&
              data && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-extrabold text-amber-900">
                      <Package className="h-4 w-4 text-amber-600" />
                      Low Stock / Reorder ({data.lowStockSummary.count})
                    </span>
                    <Link
                      href="/pos/alerts"
                      onClick={() => setOpen(false)}
                      className="text-[11px] font-bold text-amber-800 hover:underline"
                    >
                      Open Alerts →
                    </Link>
                  </div>
                  <div className="divide-y divide-amber-100 rounded-lg bg-white/80 px-2.5">
                    {data.lowStockSummary.items.slice(0, 6).map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between py-1.5 text-[11px]"
                      >
                        <span className="truncate font-semibold text-slate-800 pr-2">
                          {item.name}
                        </span>
                        <span className="shrink-0 font-bold text-rose-700 tabular-nums">
                          {item.stockQty} / min {item.lowStockAt} {item.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {/* Parties / Udhaar Due Reminders */}
            {(tab === "ALL" || tab === "UDHAAR") &&
              (data?.udhaarDueSummary.count ?? 0) > 0 &&
              data && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-extrabold text-indigo-900">
                      <BookOpen className="h-4 w-4 text-indigo-600" />
                      Parties Udhaar Due ({data.udhaarDueSummary.count}) ·{" "}
                      {formatINR(data.udhaarDueSummary.totalDue)}
                    </span>
                    <Link
                      href="/pos/ledger"
                      onClick={() => setOpen(false)}
                      className="text-[11px] font-bold text-indigo-700 hover:underline"
                    >
                      Collect / Done →
                    </Link>
                  </div>
                  <div className="divide-y divide-indigo-100 rounded-lg bg-white/85 px-2.5">
                    {data.udhaarDueSummary.customers.slice(0, 6).map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between py-1.5 text-[11px]"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate font-bold text-slate-900">
                            {c.name}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {c.phone}
                          </div>
                        </div>
                        <span className="shrink-0 font-extrabold text-rose-700 tabular-nums">
                          {formatINR(c.balanceDue)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {/* Store & Admin Notices */}
            {(tab === "ALL" || tab === "PROFIT") &&
              (data?.reminders.length ?? 0) > 0 &&
              data && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-extrabold text-slate-800">
                      <AlertTriangle className="h-4 w-4 text-indigo-600" />
                      Reminders &amp; Notices ({data.reminders.length})
                    </span>
                    <Link
                      href="/pos/reminders"
                      onClick={() => setOpen(false)}
                      className="text-[11px] font-bold text-indigo-700 hover:underline"
                    >
                      Manage →
                    </Link>
                  </div>
                  <div className="space-y-1.5">
                    {data.reminders.slice(0, 5).map((r) => (
                      <div
                        key={r.id}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px]"
                      >
                        <div className="font-bold text-slate-900">{r.title}</div>
                        <div className="text-slate-600">{r.message}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {data && badgeCount === 0 && (
              <div className="flex flex-col items-center justify-center py-8 text-center text-slate-500">
                <CheckCircle2 className="mb-2 h-7 w-7 text-emerald-500" />
                <div className="font-bold text-slate-800">All Caught Up!</div>
                <div className="text-[11px]">
                  No expired stock, low inventory, or pending reminders right now.
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
