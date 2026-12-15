"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  BookOpen,
  CreditCard,
  IndianRupee,
  Package,
  QrCode,
  Receipt,
  Wallet,
} from "lucide-react";
import type { InvoiceDTO, ProductDTO, StoreDTO } from "@/types/pos";
import { formatDateTime, formatINR } from "@/lib/format";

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
  };
  lowStockProducts: ProductDTO[];
  recentInvoices: InvoiceDTO[];
}

export function PosDashboardClient({
  store,
  summary,
  lowStockProducts,
  recentInvoices,
}: PosDashboardClientProps) {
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
        <div className="flex items-center gap-2">
          <Link
            href="/pos/ledger"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <BookOpen className="h-4 w-4 text-amber-600" />
            Customer Ledger
          </Link>
          <Link
            href="/pos"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            Open Billing Counter
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Today&apos;s Sales</span>
            <IndianRupee className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatINR(summary.todaySales)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Incl. GST {formatINR(summary.todayTax)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Today&apos;s Bills</span>
            <Receipt className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {summary.todayBills}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Credit today: {formatINR(summary.todayCreditGiven)}
          </div>
        </div>

        <Link
          href="/pos/ledger"
          className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-xs transition hover:border-rose-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-rose-700">
            <span>Receivable Due</span>
            <Wallet className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-rose-700 tabular-nums">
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
          <div className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {summary.totalProducts}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            SKUs ready for scan
          </div>
        </div>

        <div className="col-span-2 lg:col-span-1 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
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
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="rounded-xl bg-emerald-50 p-3 text-emerald-700">
            <Banknote className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Cash Drawer</div>
            <div className="text-lg font-bold text-slate-900 tabular-nums">
              {formatINR(summary.cashTotal)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="rounded-xl bg-indigo-50 p-3 text-indigo-700">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">UPI / QR</div>
            <div className="text-lg font-bold text-slate-900 tabular-nums">
              {formatINR(summary.upiTotal)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="rounded-xl bg-amber-50 p-3 text-amber-700">
            <CreditCard className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Card / POS</div>
            <div className="text-lg font-bold text-slate-900 tabular-nums">
              {formatINR(summary.cardTotal)}
            </div>
          </div>
        </div>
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
                className="flex items-center justify-between py-2.5"
              >
                <div>
                  <div className="font-semibold text-slate-900">{p.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {[p.size, p.color, p.sku].filter(Boolean).join(" · ")}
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
    </div>
  );
}
