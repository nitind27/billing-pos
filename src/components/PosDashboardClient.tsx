"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArchiveX,
  ArrowRight,
  Banknote,
  BookOpen,
  CalendarClock,
  CreditCard,
  IndianRupee,
  MessageSquare,
  Package,
  QrCode,
  Receipt,
  Wallet,
} from "lucide-react";
import type {
  DeadStockAlertItem,
  ExpiryAlertItem,
} from "@/lib/alerts-service";
import type {
  InvoiceDTO,
  ProductDTO,
  StoreDTO,
  StoreReminderDTO,
} from "@/types/pos";
import { formatDateTime, formatINR } from "@/lib/format";
import { useOfflineSync } from "@/components/OfflineSyncProvider";
import { ProductThumb } from "@/components/ProductThumb";
import { subscribeStoreRealtime } from "@/components/StoreRealtimeBridge";

interface PosDashboardClientProps {
  store: StoreDTO;
  summary: {
    todaySales: number;
    todayBills: number;
    todayTax: number;
    todayCreditGiven: number;
    totalReceivableDue: number;
    cashTotal: number;
    upiTotal: number;
    cardTotal: number;
    totalProducts: number;
    lowStockCount: number;
    expiring25Count?: number;
    deadStockCount?: number;
    totalDeadStockValue?: number;
  };
  lowStockProducts: ProductDTO[];
  recentInvoices: InvoiceDTO[];
  expiryAlerts?: ExpiryAlertItem[];
  deadStockAlerts?: DeadStockAlertItem[];
  dueReminders?: StoreReminderDTO[];
}

export function PosDashboardClient({
  store,
  summary: initialSummary,
  lowStockProducts: initialLowStock,
  recentInvoices: initialRecent,
  expiryAlerts = [],
  deadStockAlerts = [],
  dueReminders = [],
}: PosDashboardClientProps) {
  const offlineSync = useOfflineSync();
  const [liveSummary, setLiveSummary] = useState(initialSummary);
  const [liveLowStock, setLiveLowStock] = useState(initialLowStock);
  const [liveRecent, setLiveRecent] = useState(initialRecent);

  useEffect(() => {
    setLiveSummary(initialSummary);
    setLiveLowStock(initialLowStock);
    setLiveRecent(initialRecent);
  }, [initialSummary, initialLowStock, initialRecent]);

  useEffect(() => {
    let active = true;
    const pullSummary = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      fetch("/api/pos/summary", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!active || !data?.summary) return;
          setLiveSummary((prev) => ({ ...prev, ...data.summary }));
          if (Array.isArray(data.lowStockProducts)) {
            setLiveLowStock(data.lowStockProducts.slice(0, 10));
          }
          if (Array.isArray(data.recentInvoices)) {
            setLiveRecent(data.recentInvoices.slice(0, 8));
          }
        })
        .catch(() => {});
    };
    pullSummary();
    const timer = setInterval(pullSummary, 8000);
    const onFocus = () => pullSummary();
    const unsubscribe = subscribeStoreRealtime(() => pullSummary());
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      active = false;
      clearInterval(timer);
      unsubscribe();
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [store.id]);

  const { summary, lowStockProducts, recentInvoices } = useMemo(() => {
    const snap = offlineSync?.snapshot;
    if (!snap) {
      return {
        summary: liveSummary,
        lowStockProducts: liveLowStock,
        recentInvoices: liveRecent,
      };
    }

    const offlineInvs = snap.invoices.filter((i) =>
      i.id.startsWith("offline_inv_")
    );
    const shouldUseCached =
      !offlineSync.online || offlineInvs.length > 0 || offlineSync.queue.length > 0;
    if (!shouldUseCached) {
      return {
        summary: liveSummary,
        lowStockProducts: liveLowStock,
        recentInvoices: liveRecent,
      };
    }

    const today = new Date();
    const isToday = (iso: string) => {
      const d = new Date(iso);
      return (
        d.getFullYear() === today.getFullYear() &&
        d.getMonth() === today.getMonth() &&
        d.getDate() === today.getDate()
      );
    };

    if (!offlineSync.online) {
      const todayPaid = snap.invoices.filter(
        (i) => i.status === "PAID" && i.docType !== "ESTIMATE" && isToday(i.createdAt)
      );
      let sales = 0;
      let tax = 0;
      let credit = 0;
      let cash = 0;
      let upi = 0;
      let card = 0;
      for (const inv of todayPaid) {
        sales += inv.grandTotal;
        tax += inv.taxAmount;
        credit += inv.dueAmount;
        cash += inv.cashPaid;
        upi += inv.upiPaid;
        card += inv.cardPaid;
      }
      const low = snap.products.filter((p) => p.stockQty <= p.lowStockAt);
      const dueSum = snap.customers.reduce((s, c) => s + c.balanceDue, 0);
      return {
        summary: {
          todaySales: sales,
          todayBills: todayPaid.length,
          todayTax: tax,
          todayCreditGiven: credit,
          totalReceivableDue: dueSum,
          cashTotal: cash,
          upiTotal: upi,
          cardTotal: card,
          totalProducts: snap.products.length,
          lowStockCount: low.length,
        },
        lowStockProducts: low.slice(0, 10),
        recentInvoices: snap.invoices.slice(0, 8),
      };
    }

    // Online + un-synced offline bills: merge deltas onto server KPIs
    const extraToday = offlineInvs.filter(
      (i) => i.docType !== "ESTIMATE" && isToday(i.createdAt)
    );
    return {
      summary: {
        ...liveSummary,
        todaySales:
          liveSummary.todaySales +
          extraToday.reduce((s, i) => s + i.grandTotal, 0),
        todayBills: liveSummary.todayBills + extraToday.length,
        todayTax:
          liveSummary.todayTax +
          extraToday.reduce((s, i) => s + i.taxAmount, 0),
        todayCreditGiven:
          liveSummary.todayCreditGiven +
          extraToday.reduce((s, i) => s + i.dueAmount, 0),
        cashTotal:
          liveSummary.cashTotal +
          extraToday.reduce((s, i) => s + i.cashPaid, 0),
        upiTotal:
          liveSummary.upiTotal +
          extraToday.reduce((s, i) => s + i.upiPaid, 0),
        cardTotal:
          liveSummary.cardTotal +
          extraToday.reduce((s, i) => s + i.cardPaid, 0),
      },
      lowStockProducts: liveLowStock,
      recentInvoices: [...offlineInvs, ...liveRecent].slice(0, 8),
    };
  }, [offlineSync, liveSummary, liveLowStock, liveRecent]);

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            Daily Counter Summary · {store.name}
          </h1>
          <p className="text-xs text-slate-500">
            Live today&apos;s sales, payment collections, receivable balances &amp; low-stock alerts
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/pos/ledger"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <BookOpen className="h-4 w-4 text-amber-600" />
            Customer Ledger
          </Link>
          <Link
            href="/pos/billing"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            Open Billing Counter
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Today&apos;s Sales</span>
            <IndianRupee className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatINR(summary.todaySales)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Incl. GST {formatINR(summary.todayTax)}
          </div>
        </div>

        <Link
          href="/pos/invoices?range=TODAY"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-indigo-400"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Today&apos;s Bills</span>
            <Receipt className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
            {summary.todayBills}
          </div>
          <div className="mt-0.5 text-[11px] font-semibold text-indigo-700">
            View Today All Bills →
          </div>
        </Link>

        <Link
          href="/pos/ledger"
          className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-xs transition hover:border-rose-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-rose-700">
            <span>Receivable Due</span>
            <Wallet className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-extrabold text-rose-700 tabular-nums">
            {formatINR(summary.totalReceivableDue)}
          </div>
          <div className="mt-0.5 text-[11px] text-rose-600">
            Open customer ledger →
          </div>
        </Link>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active Catalog</span>
            <Package className="h-4 w-4 text-slate-700" />
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
            {summary.totalProducts}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            SKUs ready for scan
          </div>
        </div>

        <div className="col-span-1 min-[380px]:col-span-2 lg:col-span-1 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Low Stock Alerts</span>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-amber-600 tabular-nums">
            {summary.lowStockCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Items at or below threshold
          </div>
        </div>
      </div>

      {/* Today's Payment Split */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Link
          href="/pos/invoices?range=TODAY&mode=CASH"
          className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-emerald-400"
        >
          <div className="rounded-xl bg-emerald-50 p-3 text-emerald-700">
            <Banknote className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Cash Drawer →</div>
            <div className="text-lg font-bold text-slate-900 tabular-nums">
              {formatINR(summary.cashTotal)}
            </div>
          </div>
        </Link>

        <Link
          href="/pos/invoices?range=TODAY&mode=UPI"
          className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-indigo-400"
        >
          <div className="rounded-xl bg-indigo-50 p-3 text-indigo-700">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">UPI / QR →</div>
            <div className="text-lg font-bold text-slate-900 tabular-nums">
              {formatINR(summary.upiTotal)}
            </div>
          </div>
        </Link>

        <Link
          href="/pos/invoices?range=TODAY&mode=CARD"
          className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-amber-400"
        >
          <div className="rounded-xl bg-amber-50 p-3 text-amber-700">
            <CreditCard className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Card / POS →</div>
            <div className="text-lg font-bold text-slate-900 tabular-nums">
              {formatINR(summary.cardTotal)}
            </div>
          </div>
        </Link>
      </div>

      {/* Bottom Split: Recent Bills & Low Stock */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Recent Bills</h2>
            <Link
              href="/pos/invoices"
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              View All
            </Link>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {recentInvoices.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between py-2.5"
              >
                <div>
                  <div className="font-mono font-bold text-slate-900">
                    {inv.invoiceNo}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {inv.customerName} · {formatDateTime(inv.createdAt)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-slate-900 tabular-nums">
                    {formatINR(inv.grandTotal)}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500">
                    {inv.paymentMode}
                    {inv.dueAmount > 0 ? ` · Due ${formatINR(inv.dueAmount)}` : ""}
                  </div>
                </div>
              </div>
            ))}
            {recentInvoices.length === 0 && (
              <div className="py-8 text-center text-slate-400">
                No bills generated yet today.
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              Low Stock Items
            </h2>
            <Link
              href="/pos/products"
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Manage Stock
            </Link>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {lowStockProducts.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <ProductThumb
                    src={p.imageUrl}
                    alt={p.name}
                    sizeClass="h-9 w-9"
                    roundedClass="rounded-lg"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-900">
                      {p.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {[p.size, p.color, p.sku].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                    p.stockQty === 0
                      ? "bg-rose-50 text-rose-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {p.stockQty} left
                </span>
              </div>
            ))}
            {lowStockProducts.length === 0 && (
              <div className="py-8 text-center text-emerald-600 font-medium">
                All items have healthy stock levels.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Expiry (25d), Non-Selling Dead Stock & Udhar Due Reminders */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* 25-Day Expiry Alerts */}
        <div className="rounded-2xl border border-rose-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-rose-900">
              <CalendarClock className="h-4 w-4 text-rose-600" />
              Expiring (&le; 25 Days)
            </h2>
            <Link
              href="/pos/alerts"
              className="text-xs font-semibold text-rose-700 hover:underline"
            >
              {summary.expiring25Count ?? expiryAlerts.length} Alert(s) &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {expiryAlerts.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 py-2"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-slate-900">
                    {item.name}
                  </div>
                  <div className="text-[10.5px] text-slate-500">
                    {item.stockQty} {item.unit} &middot; Exp{" "}
                    {item.expiryDate.slice(0, 10)}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    item.daysUntilExpiry < 0
                      ? "bg-rose-600 text-white"
                      : item.daysUntilExpiry <= 7
                      ? "bg-rose-100 text-rose-800"
                      : item.daysUntilExpiry <= 25
                      ? "bg-orange-100 text-orange-800"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {item.daysUntilExpiry < 0
                    ? `Expired ${Math.abs(item.daysUntilExpiry)}d`
                    : `${item.daysUntilExpiry}d left`}
                </span>
              </div>
            ))}
            {expiryAlerts.length === 0 && (
              <div className="py-6 text-center text-emerald-600 font-medium">
                No expired or 25-day expiring stock.
              </div>
            )}
          </div>
        </div>

        {/* Non-Selling / Dead Stock */}
        <div className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-indigo-950">
              <ArchiveX className="h-4 w-4 text-indigo-600" />
              Not Selling / Dead Stock
            </h2>
            <Link
              href="/pos/alerts"
              className="text-xs font-semibold text-indigo-700 hover:underline"
            >
              {formatINR(summary.totalDeadStockValue ?? 0)} stuck &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {deadStockAlerts.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 py-2"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-slate-900">
                    {item.name}
                  </div>
                  <div className="text-[10.5px] text-slate-500">
                    {item.stockQty} {item.unit} unsold &middot; {item.category}
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-[10.5px] font-bold text-indigo-800 tabular-nums">
                  {formatINR(item.blockedCapital)}
                </span>
              </div>
            ))}
            {deadStockAlerts.length === 0 && (
              <div className="py-6 text-center text-emerald-600 font-medium">
                All stock is moving actively.
              </div>
            )}
          </div>
        </div>

        {/* Udhar / Credit Payment Due Reminders */}
        <div className="rounded-2xl border border-amber-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-amber-950">
              <BookOpen className="h-4 w-4 text-amber-600" />
              Udhar Payment Reminders
            </h2>
            <Link
              href="/pos/reminders"
              className="text-xs font-semibold text-amber-700 hover:underline"
            >
              All Reminders &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {dueReminders.slice(0, 6).map((rem) => {
              const dueTime = rem.dueAt ? new Date(rem.dueAt).getTime() : null;
              const isOverdue = dueTime !== null && dueTime < Date.now();
              const phoneDigits = (rem.targetPhone ?? "").replace(/\D/g, "");
              const waHref =
                phoneDigits.length >= 10
                  ? `https://wa.me/91${phoneDigits.slice(-10)}?text=${encodeURIComponent(
                      `Namaste ${rem.targetName || ""}, gentle reminder from ${store.name}: ${rem.message}`
                    )}`
                  : null;
              return (
                <div
                  key={rem.id}
                  className="flex items-center justify-between gap-2 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-900">
                      {rem.title}
                    </div>
                    <div className="truncate text-[10.5px] text-slate-500">
                      {rem.dueAt
                        ? `Due: ${rem.dueAt.slice(0, 10)}${isOverdue ? " (Overdue)" : ""}`
                        : "Pending Due"}
                    </div>
                  </div>
                  {waHref ? (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100"
                    >
                      <MessageSquare className="h-3 w-3" />
                      Remind
                    </a>
                  ) : (
                    <Link
                      href="/pos/ledger"
                      className="shrink-0 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-800"
                    >
                      Ledger
                    </Link>
                  )}
                </div>
              );
            })}
            {dueReminders.length === 0 && (
              <div className="py-6 text-center text-slate-400 font-medium">
                No Udhar payment reminders due soon.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
