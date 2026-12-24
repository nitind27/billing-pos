"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArchiveX,
  CalendarClock,
  Flame,
  IndianRupee,
  PackageCheck,
  RefreshCw,
  ShoppingCart,
} from "lucide-react";
import type { StoreSmartAlerts } from "@/lib/alerts-service";
import { formatINR } from "@/lib/format";
import { ProductThumb } from "@/components/ProductThumb";

interface SmartAlertsClientProps {
  initialAlerts: StoreSmartAlerts;
}

export function SmartAlertsClient({ initialAlerts }: SmartAlertsClientProps) {
  const [alerts, setAlerts] = useState<StoreSmartAlerts>(initialAlerts);
  const [tab, setTab] = useState<"REORDER" | "EXPIRY" | "DEAD">("REORDER");
  const [refreshing, setRefreshing] = useState(false);

  async function refreshAlerts() {
    setRefreshing(true);
    try {
      const res = await fetch("/api/pos/alerts");
      if (res.ok) {
        const data = (await res.json()) as StoreSmartAlerts;
        setAlerts(data);
      }
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div>
          <h1 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            Smart Stock Alerts, Expiry &amp; Dead Stock Radar
          </h1>
          <p className="text-xs text-slate-500">
            Automatic inventory health: expiring items, velocity-based reorder suggestions, and slow/unsold stock locking cash.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/pos/purchases"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <ShoppingCart className="h-4 w-4" />
            Create Purchase Inward
          </Link>
          <button
            type="button"
            onClick={refreshAlerts}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {/* Top KPI Cards */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => setTab("REORDER")}
            className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
              tab === "REORDER"
                ? "border-amber-500 bg-amber-50 ring-2 ring-amber-200"
                : "border-slate-200 bg-white hover:border-amber-300"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold text-amber-800">
              <span>Low Stock / Reorder</span>
              <PackageCheck className="h-4 w-4" />
            </div>
            <div className="mt-1.5 text-2xl font-black text-slate-900">
              {alerts.counts.lowAndOutOfStock} Items
            </div>
            <div className="mt-0.5 text-[11px] text-slate-600">
              Est. budget: {formatINR(alerts.counts.totalReorderBudget)}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab("EXPIRY")}
            className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
              tab === "EXPIRY"
                ? "border-rose-500 bg-rose-50 ring-2 ring-rose-200"
                : "border-slate-200 bg-white hover:border-rose-300"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold text-rose-700">
              <span>Expired / Expiring</span>
              <CalendarClock className="h-4 w-4" />
            </div>
            <div className="mt-1.5 text-2xl font-black text-slate-900">
              {alerts.counts.expired + alerts.counts.expiringSoon} Items
            </div>
            <div className="mt-0.5 text-[11px] text-rose-700 font-semibold">
              {alerts.counts.expired} expired · {alerts.counts.expiringSoon} within 25d
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab("DEAD")}
            className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
              tab === "DEAD"
                ? "border-indigo-500 bg-indigo-50 ring-2 ring-indigo-200"
                : "border-slate-200 bg-white hover:border-indigo-300"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold text-indigo-800">
              <span>Dead / Unsold Stock</span>
              <ArchiveX className="h-4 w-4" />
            </div>
            <div className="mt-1.5 text-2xl font-black text-slate-900">
              {alerts.counts.deadStock} Items
            </div>
            <div className="mt-0.5 text-[11px] text-slate-600">
              No sale in 60 days
            </div>
          </button>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>Cash Stuck in Dead Stock</span>
              <IndianRupee className="h-4 w-4 text-rose-600" />
            </div>
            <div className="mt-1.5 text-2xl font-black text-rose-700">
              {formatINR(alerts.counts.totalDeadStockValue)}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              Run discount offers to recover cash
            </div>
          </div>
        </div>

        {/* Active Tab Table */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          {tab === "REORDER" && (
            <div className="overflow-x-auto">
              <div className="border-b border-slate-100 bg-amber-50/60 px-4 py-2.5 text-xs font-bold text-amber-900">
                Low Stock &amp; 14-Day Velocity Reorder Recommendations
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Product</th>
                    <th className="px-4 py-2.5 text-center">Current Stock</th>
                    <th className="px-4 py-2.5 text-center">Sold (30d)</th>
                    <th className="px-4 py-2.5 text-center">Days Cover</th>
                    <th className="px-4 py-2.5 text-center">Suggested Order</th>
                    <th className="px-4 py-2.5 text-right">Est. Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {alerts.reorderAlerts.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <ProductThumb src={item.imageUrl} alt={item.name} sizeClass="h-9 w-9" />
                          <div>
                            <div className="font-bold text-slate-900">{item.name}</div>
                            <div className="text-[10px] text-slate-500">
                              {item.barcode} · {item.category}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-center font-bold">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] ${
                            item.stockQty <= 0
                              ? "bg-rose-100 text-rose-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {item.stockQty} {item.unit}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-center tabular-nums">
                        {item.soldLast30Days} ({item.avgDailySales}/day)
                      </td>
                      <td className="px-4 py-2.5 text-center font-semibold">
                        {item.daysOfCover !== null ? `${item.daysOfCover}d` : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-extrabold text-emerald-700">
                          +{item.suggestedReorderQty} {item.unit}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums">
                        {formatINR(item.estimatedReorderCost)}
                      </td>
                    </tr>
                  ))}
                  {alerts.reorderAlerts.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-emerald-700 font-semibold">
                        All products have healthy stock levels!
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === "EXPIRY" && (
            <div className="overflow-x-auto">
              <div className="border-b border-slate-100 bg-rose-50/60 px-4 py-2.5 text-xs font-bold text-rose-900">
                Expired &amp; Expiring Products (Next 60 Days)
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Product</th>
                    <th className="px-4 py-2.5 text-center">Stock Left</th>
                    <th className="px-4 py-2.5 text-center">Expiry Date</th>
                    <th className="px-4 py-2.5 text-center">Status</th>
                    <th className="px-4 py-2.5 text-right">Stock Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {alerts.expiryAlerts.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <ProductThumb src={item.imageUrl} alt={item.name} sizeClass="h-9 w-9" />
                          <div>
                            <div className="font-bold text-slate-900">{item.name}</div>
                            <div className="text-[10px] text-slate-500">{item.barcode}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-center font-bold">
                        {item.stockQty} {item.unit}
                      </td>
                      <td className="px-4 py-2.5 text-center font-mono">
                        {item.expiryDate.slice(0, 10)}
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                            item.severity === "EXPIRED"
                              ? "bg-rose-600 text-white"
                              : item.severity === "CRITICAL_7D"
                              ? "bg-rose-100 text-rose-800"
                              : item.severity === "SOON_25D"
                              ? "bg-orange-100 text-orange-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {item.daysUntilExpiry < 0
                            ? `EXPIRED (${Math.abs(item.daysUntilExpiry)}d ago)`
                            : `${item.daysUntilExpiry} days left`}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold">
                        {formatINR(item.stockQty * (item.costPrice || item.sellingPrice))}
                      </td>
                    </tr>
                  ))}
                  {alerts.expiryAlerts.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500">
                        No expired or near-expiry products found in next 60 days.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === "DEAD" && (
            <div className="overflow-x-auto">
              <div className="border-b border-slate-100 bg-indigo-50/60 px-4 py-2.5 text-xs font-bold text-indigo-900">
                Dead / Slow-Moving Stock (Zero Sales in Last 60 Days)
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Product</th>
                    <th className="px-4 py-2.5 text-center">Unsold Qty</th>
                    <th className="px-4 py-2.5 text-center">Days Idle</th>
                    <th className="px-4 py-2.5 text-right">Sell Price</th>
                    <th className="px-4 py-2.5 text-right">Blocked Capital</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {alerts.deadStockAlerts.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <ProductThumb src={item.imageUrl} alt={item.name} sizeClass="h-9 w-9" />
                          <div>
                            <div className="font-bold text-slate-900">{item.name}</div>
                            <div className="text-[10px] text-slate-500">
                              {item.category} · {item.barcode}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-center font-bold">
                        {item.stockQty} {item.unit}
                      </td>
                      <td className="px-4 py-2.5 text-center text-indigo-700 font-semibold">
                        {item.daysSinceLastSale ?? 60}+ days
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatINR(item.sellingPrice)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-extrabold text-rose-700 tabular-nums">
                        {formatINR(item.blockedCapital)}
                      </td>
                    </tr>
                  ))}
                  {alerts.deadStockAlerts.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-emerald-700 font-semibold">
                        Great! No unsold dead stock items found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Fast Movers Section */}
        {alerts.fastMovers.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Flame className="h-4 w-4 text-emerald-600" />
              Top Selling / Fast-Moving Products (30 Days)
            </h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {alerts.fastMovers.slice(0, 6).map((fm) => (
                <div
                  key={fm.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <ProductThumb src={fm.imageUrl} alt={fm.name} sizeClass="h-8 w-8" />
                    <div className="min-w-0">
                      <div className="truncate font-bold text-slate-900">{fm.name}</div>
                      <div className="text-[10px] text-slate-500">
                        {fm.soldLast30Days} {fm.unit} sold · {fm.stockQty} left
                      </div>
                    </div>
                  </div>
                  <span className="font-extrabold text-emerald-700 tabular-nums">
                    {formatINR(fm.revenueLast30Days)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
