"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArchiveX,
  Boxes,
  CalendarClock,
  Flame,
  IndianRupee,
  PackageCheck,
  RefreshCw,
  Search,
  ShoppingCart,
} from "lucide-react";
import type { StoreSmartAlerts } from "@/lib/alerts-service";
import { formatINR } from "@/lib/format";
import { ProductThumb } from "@/components/ProductThumb";

interface SmartAlertsClientProps {
  initialAlerts: StoreSmartAlerts;
}

type AlertsTab = "REORDER" | "EXPIRY" | "DEAD" | "ALL_STOCK";
type ExpiryWindow = "ALL" | "EXPIRED" | "7D" | "15D" | "30D";
type ReorderFilter = "ALL" | "OUT" | "LOW" | "COVER_7D";
type AllStockFilter = "ALL" | "OUT" | "LOW" | "HEALTHY";
type AlertSort =
  | "DEFAULT"
  | "STOCK_ASC"
  | "STOCK_DESC"
  | "NAME_ASC"
  | "VALUE_DESC";

export function SmartAlertsClient({ initialAlerts }: SmartAlertsClientProps) {
  const [alerts, setAlerts] = useState<StoreSmartAlerts>(initialAlerts);

  useEffect(() => {
    setAlerts(initialAlerts);
  }, [initialAlerts]);
  const [tab, setTab] = useState<AlertsTab>("REORDER");
  const [refreshing, setRefreshing] = useState(false);
  const [adjustingId, setAdjustingId] = useState<string | null>(null);

  // Basic + Tab-specific filters
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [expiryWindow, setExpiryWindow] = useState<ExpiryWindow>("ALL");
  const [reorderFilter, setReorderFilter] = useState<ReorderFilter>("ALL");
  const [allStockFilter, setAllStockFilter] = useState<AllStockFilter>("ALL");
  const [sortBy, setSortBy] = useState<AlertSort>("DEFAULT");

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

  async function handleQuickStockAdjust(productId: string, delta: number) {
    setAdjustingId(productId);
    try {
      const res = await fetch(`/api/pos/products/${productId}/stock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qtyDelta: delta,
          type: delta > 0 ? "INWARD" : "ADJUSTMENT",
          note: "Quick adjustment from Smart Alerts",
        }),
      });
      if (res.ok) {
        await refreshAlerts();
      }
    } finally {
      setAdjustingId(null);
    }
  }

  const allCategories = useMemo(() => {
    const cats = new Set<string>();
    for (const r of alerts.reorderAlerts) if (r.category) cats.add(r.category);
    for (const e of alerts.expiryAlerts) if (e.category) cats.add(e.category);
    for (const d of alerts.deadStockAlerts) if (d.category) cats.add(d.category);
    for (const a of alerts.allStockItems || []) if (a.category) cats.add(a.category);
    return Array.from(cats).sort((a, b) => a.localeCompare(b));
  }, [alerts]);

  const qLower = search.trim().toLowerCase();

  function matchesQuery(item: {
    name: string;
    barcode: string;
    sku: string;
    category: string;
  }) {
    if (categoryFilter !== "ALL" && item.category !== categoryFilter) {
      return false;
    }
    if (!qLower) return true;
    return (
      item.name.toLowerCase().includes(qLower) ||
      item.barcode.toLowerCase().includes(qLower) ||
      item.sku.toLowerCase().includes(qLower) ||
      item.category.toLowerCase().includes(qLower)
    );
  }

  const filteredReorder = useMemo(() => {
    const list = alerts.reorderAlerts.filter((item) => {
      if (!matchesQuery(item)) return false;
      if (reorderFilter === "OUT" && item.stockQty > 0) return false;
      if (reorderFilter === "LOW" && (item.stockQty <= 0 || item.stockQty > item.lowStockAt))
        return false;
      if (
        reorderFilter === "COVER_7D" &&
        (item.daysOfCover === null || item.daysOfCover > 7)
      )
        return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === "STOCK_ASC") return a.stockQty - b.stockQty;
      if (sortBy === "STOCK_DESC") return b.stockQty - a.stockQty;
      if (sortBy === "NAME_ASC") return a.name.localeCompare(b.name);
      if (sortBy === "VALUE_DESC") return b.estimatedReorderCost - a.estimatedReorderCost;
      return 0;
    });
  }, [alerts.reorderAlerts, qLower, categoryFilter, reorderFilter, sortBy]);

  const filteredExpiry = useMemo(() => {
    const list = alerts.expiryAlerts.filter((item) => {
      if (!matchesQuery(item)) return false;
      if (expiryWindow === "EXPIRED" && item.daysUntilExpiry >= 0) return false;
      if (
        expiryWindow === "7D" &&
        (item.daysUntilExpiry < 0 || item.daysUntilExpiry > 7)
      )
        return false;
      if (
        expiryWindow === "15D" &&
        (item.daysUntilExpiry < 0 || item.daysUntilExpiry > 15)
      )
        return false;
      if (
        expiryWindow === "30D" &&
        (item.daysUntilExpiry < 0 || item.daysUntilExpiry > 30)
      )
        return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === "STOCK_ASC") return a.stockQty - b.stockQty;
      if (sortBy === "STOCK_DESC") return b.stockQty - a.stockQty;
      if (sortBy === "NAME_ASC") return a.name.localeCompare(b.name);
      if (sortBy === "VALUE_DESC")
        return (
          b.stockQty * (b.costPrice || b.sellingPrice) -
          a.stockQty * (a.costPrice || a.sellingPrice)
        );
      return a.daysUntilExpiry - b.daysUntilExpiry;
    });
  }, [alerts.expiryAlerts, qLower, categoryFilter, expiryWindow, sortBy]);

  const filteredDead = useMemo(() => {
    const list = alerts.deadStockAlerts.filter((item) => matchesQuery(item));
    return [...list].sort((a, b) => {
      if (sortBy === "STOCK_ASC") return a.stockQty - b.stockQty;
      if (sortBy === "STOCK_DESC") return b.stockQty - a.stockQty;
      if (sortBy === "NAME_ASC") return a.name.localeCompare(b.name);
      if (sortBy === "VALUE_DESC") return b.blockedCapital - a.blockedCapital;
      return b.blockedCapital - a.blockedCapital;
    });
  }, [alerts.deadStockAlerts, qLower, categoryFilter, sortBy]);

  const filteredAllStock = useMemo(() => {
    const list = (alerts.allStockItems || []).filter((item) => {
      if (!matchesQuery(item)) return false;
      if (allStockFilter !== "ALL" && item.status !== allStockFilter) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === "STOCK_ASC") return a.stockQty - b.stockQty;
      if (sortBy === "STOCK_DESC") return b.stockQty - a.stockQty;
      if (sortBy === "NAME_ASC") return a.name.localeCompare(b.name);
      if (sortBy === "VALUE_DESC")
        return b.stockQty * (b.costPrice || b.sellingPrice) - a.stockQty * (a.costPrice || a.sellingPrice);
      return 0;
    });
  }, [alerts.allStockItems, qLower, categoryFilter, allStockFilter, sortBy]);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div>
          <h1 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            Smart Stock Alerts, Expiry &amp; Full Inventory Watch
          </h1>
          <p className="text-xs text-slate-500">
            Filter &amp; inspect low stock, expiring items, unsold dead stock, and remaining healthy inventory right here.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/pos/products"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Boxes className="h-3.5 w-3.5" />
            Full Catalog
          </Link>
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
        {/* Top KPI Tabs */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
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

          <button
            type="button"
            onClick={() => setTab("ALL_STOCK")}
            className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
              tab === "ALL_STOCK"
                ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200"
                : "border-slate-200 bg-white hover:border-emerald-300"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold text-emerald-800">
              <span>All Remaining Stock</span>
              <Boxes className="h-4 w-4" />
            </div>
            <div className="mt-1.5 text-2xl font-black text-slate-900">
              {alerts.counts.totalActiveSkus ?? alerts.allStockItems?.length ?? 0} Items
            </div>
            <div className="mt-0.5 text-[11px] text-emerald-700 font-semibold">
              {alerts.counts.healthyStock ?? 0} healthy in stock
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

        {/* Basic Search, Category, Status/Expiry & Sort Filter Bar */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item name, barcode, SKU, category..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-emerald-600 focus:bg-white"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600"
            >
              <option value="ALL">All Categories</option>
              {allCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as AlertSort)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600"
            >
              <option value="DEFAULT">Sort: Recommended</option>
              <option value="STOCK_ASC">Stock: Low &rarr; High</option>
              <option value="STOCK_DESC">Stock: High &rarr; Low</option>
              <option value="VALUE_DESC">Value / Cost: High &rarr; Low</option>
              <option value="NAME_ASC">Name: A &rarr; Z</option>
            </select>
          </div>

          {tab === "REORDER" && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-bold text-slate-500">Filter:</span>
              {(
                [
                  { key: "ALL", label: "All Reorder Alerts" },
                  { key: "OUT", label: "Out of Stock (0)" },
                  { key: "LOW", label: "Low Stock (≤ Min)" },
                  { key: "COVER_7D", label: "≤ 7 Days Cover" },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setReorderFilter(f.key)}
                  className={`rounded-full border px-2.5 py-1 font-semibold cursor-pointer ${
                    reorderFilter === f.key
                      ? "border-amber-600 bg-amber-600 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          {tab === "EXPIRY" && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-bold text-slate-500">Expiry Window:</span>
              {(
                [
                  { key: "ALL", label: "All (≤ 60d)" },
                  { key: "EXPIRED", label: "Expired Only" },
                  { key: "7D", label: "≤ 7 Days" },
                  { key: "15D", label: "≤ 15 Days" },
                  { key: "30D", label: "≤ 1 Month" },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setExpiryWindow(f.key)}
                  className={`rounded-full border px-2.5 py-1 font-semibold cursor-pointer ${
                    expiryWindow === f.key
                      ? f.key === "EXPIRED"
                        ? "border-rose-600 bg-rose-600 text-white"
                        : "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          {tab === "ALL_STOCK" && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-bold text-slate-500">Stock Status:</span>
              {(
                [
                  { key: "ALL", label: "All Items" },
                  { key: "HEALTHY", label: "Healthy Stock ✓" },
                  { key: "LOW", label: "Low Stock" },
                  { key: "OUT", label: "Out of Stock" },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setAllStockFilter(f.key)}
                  className={`rounded-full border px-2.5 py-1 font-semibold cursor-pointer ${
                    allStockFilter === f.key
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Active Tab Table */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          {tab === "REORDER" && (
            <div className="overflow-x-auto">
              <div className="border-b border-slate-100 bg-amber-50/60 px-4 py-2.5 text-xs font-bold text-amber-900">
                Low Stock &amp; 14-Day Velocity Reorder Recommendations ({filteredReorder.length})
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
                  {filteredReorder.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <ProductThumb src={item.imageUrl} alt={item.name} sizeClass="h-9 w-9" />
                          <div>
                            <div className="font-bold text-slate-900">{item.name}</div>
                            <div className="text-[10px] text-slate-500">
                              {item.barcode} · {item.category} · Min {item.lowStockAt}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-center font-bold">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={adjustingId === item.id || item.stockQty <= 0}
                            onClick={() => void handleQuickStockAdjust(item.id, -1)}
                            className="h-6 w-6 rounded border border-slate-200 bg-slate-50 font-bold hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                          >
                            -
                          </button>
                          <span
                            className={`min-w-[64px] rounded-full px-2 py-0.5 text-[11px] ${
                              item.stockQty <= 0
                                ? "bg-rose-100 text-rose-700"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {item.stockQty} {item.unit}
                          </span>
                          <button
                            type="button"
                            disabled={adjustingId === item.id}
                            onClick={() => void handleQuickStockAdjust(item.id, 1)}
                            className="h-6 w-6 rounded border border-slate-200 bg-slate-50 font-bold hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                          >
                            +
                          </button>
                        </div>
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
                  {filteredReorder.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-emerald-700 font-semibold">
                        No reorder alerts match the current filter.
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
                Expired &amp; Expiring Products ({filteredExpiry.length})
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
                  {filteredExpiry.map((item) => (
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
                  {filteredExpiry.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500">
                        No expired or near-expiry products match this filter.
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
                Dead / Slow-Moving Stock ({filteredDead.length})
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
                  {filteredDead.map((item) => (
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
                  {filteredDead.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-emerald-700 font-semibold">
                        No unsold dead stock matches the current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === "ALL_STOCK" && (
            <div className="overflow-x-auto">
              <div className="border-b border-slate-100 bg-emerald-50/60 px-4 py-2.5 text-xs font-bold text-emerald-900">
                Complete Inventory Watch ({filteredAllStock.length} Products)
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Product</th>
                    <th className="px-4 py-2.5">Category</th>
                    <th className="px-4 py-2.5 text-center">Stock &amp; Quick Adjust</th>
                    <th className="px-4 py-2.5 text-center">Alert Min</th>
                    <th className="px-4 py-2.5 text-right">Sell Price</th>
                    <th className="px-4 py-2.5 text-right">Stock Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAllStock.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <ProductThumb src={item.imageUrl} alt={item.name} sizeClass="h-9 w-9" />
                          <div>
                            <div className="font-bold text-slate-900">{item.name}</div>
                            <div className="text-[10px] text-slate-500">
                              {item.barcode}
                              {item.expiryDate ? ` · Exp: ${item.expiryDate.slice(0, 10)}` : ""}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-700">
                        {item.category}
                      </td>
                      <td className="px-4 py-2.5 text-center font-bold">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={adjustingId === item.id || item.stockQty <= 0}
                            onClick={() => void handleQuickStockAdjust(item.id, -1)}
                            className="h-6 w-6 rounded border border-slate-200 bg-slate-50 font-bold hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                          >
                            -
                          </button>
                          <span
                            className={`min-w-[66px] rounded-full px-2 py-0.5 text-[11px] ${
                              item.status === "OUT"
                                ? "bg-rose-100 text-rose-700"
                                : item.status === "LOW"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {item.stockQty} {item.unit}
                          </span>
                          <button
                            type="button"
                            disabled={adjustingId === item.id}
                            onClick={() => void handleQuickStockAdjust(item.id, 1)}
                            className="h-6 w-6 rounded border border-slate-200 bg-slate-50 font-bold hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-center text-slate-500 tabular-nums">
                        {item.lowStockAt}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums">
                        {formatINR(item.sellingPrice)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-700">
                        {formatINR(item.stockQty * (item.costPrice || item.sellingPrice))}
                      </td>
                    </tr>
                  ))}
                  {filteredAllStock.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        No products match the current filter.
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
