"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  Download,
  FileSpreadsheet,
  Minus,
  Printer,
  Search,
  TrendingUp,
} from "lucide-react";
import { formatINR } from "@/lib/format";
import type { ReportPreset, ReportsPayload } from "@/lib/reports-service";
import { subscribeStoreRealtime } from "@/components/StoreRealtimeBridge";

export function ReportsGstClient({
  initialData,
}: {
  initialData: ReportsPayload;
}) {
  const [data, setData] = useState<ReportsPayload>(initialData);
  const [loading, setLoading] = useState(false);
  const [fromInput, setFromInput] = useState(initialData.fromDate);
  const [toInput, setToInput] = useState(initialData.toDate);

  useEffect(() => {
    setData(initialData);
    setFromInput(initialData.fromDate);
    setToInput(initialData.toDate);
  }, [initialData]);

  useEffect(() => {
    const unsubscribe = subscribeStoreRealtime((ev) => {
      if (!ev.type || ev.type === "bill" || ev.type === "sync") {
        void loadPreset(data.preset, fromInput, toInput);
      }
    });
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.preset, fromInput, toInput]);
  const [prodSearch, setProdSearch] = useState("");
  const [prodSort, setProdSort] = useState<
    "PROFIT_DESC" | "PROFIT_ASC" | "MARGIN_DESC" | "QTY_DESC" | "REVENUE_DESC"
  >("PROFIT_DESC");

  async function loadPreset(preset: ReportPreset, customFrom?: string, customTo?: string) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ preset });
      if (preset === "custom" && customFrom) {
        params.set("from", customFrom);
        params.set("to", customTo || customFrom);
      }
      const res = await fetch(`/api/pos/reports?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const next: ReportsPayload = await res.json();
        setData(next);
        setFromInput(next.fromDate);
        setToInput(next.toDate);
      }
    } finally {
      setLoading(false);
    }
  }

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    const list = (data.productProfits ?? []).filter((p) =>
      !q
        ? true
        : p.productName.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
    );
    return [...list].sort((a, b) => {
      if (prodSort === "PROFIT_ASC") return a.profit - b.profit;
      if (prodSort === "MARGIN_DESC") return b.marginPct - a.marginPct;
      if (prodSort === "QTY_DESC") return b.qty - a.qty;
      if (prodSort === "REVENUE_DESC") return b.revenue - a.revenue;
      return b.profit - a.profit;
    });
  }, [data.productProfits, prodSearch, prodSort]);

  function downloadCsv(kind: "GSTR1" | "PROFIT") {
    const rows =
      kind === "GSTR1"
        ? [
            [
              "GST Rate (%)",
              "Taxable Value",
              "CGST",
              "SGST",
              "Total GST",
              "Invoice Value",
            ],
            ...data.gstr1.slabs.map((s) => [
              `${s.rate}%`,
              s.taxableValue.toFixed(2),
              s.cgst.toFixed(2),
              s.sgst.toFixed(2),
              s.taxAmount.toFixed(2),
              s.grossValue.toFixed(2),
            ]),
          ]
        : [
            [
              "Product Name",
              "Category",
              "Qty Sold",
              "Avg Cost Price",
              "Avg MRP",
              "Avg Selling Price",
              "Revenue",
              "Total Cost",
              "GST Tax",
              "Net Profit",
              "Margin %",
              "Customer MRP Savings",
            ],
            ...filteredProducts.map((p) => [
              `"${p.productName.replace(/"/g, '""')}"`,
              `"${p.category.replace(/"/g, '""')}"`,
              String(p.qty),
              p.avgCostPrice.toFixed(2),
              p.avgMrp.toFixed(2),
              p.avgSellingPrice.toFixed(2),
              p.revenue.toFixed(2),
              p.totalCost.toFixed(2),
              p.taxAmount.toFixed(2),
              p.profit.toFixed(2),
              `${p.marginPct}%`,
              p.mrpSavings.toFixed(2),
            ]),
          ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download =
      kind === "GSTR1"
        ? `GSTR1_${data.fromDate}_to_${data.toDate}.csv`
        : `Product_Profit_Report_${data.fromDate}_to_${data.toDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const s = data.summary;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="no-print space-y-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
              Accounting, Profit &amp; Loss, Product Margin &amp; GST Reports
            </h1>
            <p className="text-xs text-slate-500">
              Today / Monthly / Yearly &amp; Custom Date profit, Cost vs MRP vs Selling Price margin, Month-over-Month growth/downfall &amp; GSTR-1.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadCsv("PROFIT")}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export Profit CSV
            </button>
            <button
              type="button"
              onClick={() => downloadCsv("GSTR1")}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export GSTR CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
          </div>
        </div>

        {/* Date Filter Presets & Custom Range */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(
            [
              { key: "today", label: "Today" },
              { key: "yesterday", label: "Yesterday" },
              { key: "7d", label: "7 Days" },
              { key: "month", label: "This Month" },
              { key: "year", label: "1 Year" },
            ] as const
          ).map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => void loadPreset(p.key)}
              className={`rounded-lg px-3 py-1.5 font-bold cursor-pointer ${
                data.preset === p.key
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {p.label}
            </button>
          ))}

          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
            <Calendar className="h-3.5 w-3.5 text-slate-500" />
            <input
              type="date"
              value={fromInput}
              onChange={(e) => setFromInput(e.target.value)}
              className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] outline-none"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              value={toInput}
              onChange={(e) => setToInput(e.target.value)}
              className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] outline-none"
            />
            <button
              type="button"
              onClick={() => void loadPreset("custom", fromInput, toInput)}
              className="rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-700 cursor-pointer"
            >
              Apply
            </button>
          </div>

          <span className="ml-auto text-[11px] font-semibold text-slate-500">
            Showing: {data.fromDate} to {data.toDate}
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {loading && (
          <div className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700">
            Loading report data...
          </div>
        )}

        {/* Top Accounting & P&L KPIs */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-[11px] text-slate-500">
              Net Sales ({s.invoiceCount} bills)
            </div>
            <div className="mt-1 text-lg font-black text-slate-900 tabular-nums">
              {formatINR(s.netSales)}
            </div>
            <div className="text-[10px] text-slate-400">
              Returns: {formatINR(s.returnsTotal)}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-[11px] text-slate-500">Cost of Goods (COGS)</div>
            <div className="mt-1 text-lg font-black text-slate-800 tabular-nums">
              {formatINR(s.totalCogs)}
            </div>
            <div className="text-[10px] text-slate-400">
              Purchases: {formatINR(s.totalPurchases)}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-[11px] text-slate-500">Shop Expenses</div>
            <div className="mt-1 text-lg font-black text-rose-700 tabular-nums">
              {formatINR(s.totalExpenses)}
            </div>
            <div className="text-[10px] text-slate-400">
              MRP Savings: {formatINR(s.totalMrpSavings)}
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="text-[11px] font-bold text-emerald-800">
              Net Profit ({s.profitMarginPct}%)
            </div>
            <div
              className={`mt-1 text-lg font-black tabular-nums ${
                s.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"
              }`}
            >
              {formatINR(s.netProfit)}
            </div>
            <div className="text-[10px] text-emerald-800">
              Gross: {formatINR(s.grossProfit)}
            </div>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
            <div className="text-[11px] font-bold text-amber-800">
              Pending Udhaar Due
            </div>
            <div className="mt-1 text-lg font-black text-amber-900 tabular-nums">
              {formatINR(s.pendingReceivable)}
            </div>
            <div className="text-[10px] text-amber-700">
              Cash {formatINR(data.payments.cash)} · UPI {formatINR(data.payments.upi)}
            </div>
          </div>

          <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4">
            <div className="text-[11px] font-bold text-indigo-800">
              Net GST Payable
            </div>
            <div className="mt-1 text-lg font-black text-indigo-800 tabular-nums">
              {formatINR(s.netGstPayable)}
            </div>
            <div className="text-[10px] text-indigo-700">
              Out {formatINR(s.totalTax)} − In {formatINR(s.purchaseInputTax)}
            </div>
          </div>
        </div>

        {/* Product-Wise Cost, MRP, Selling Price & Profit Table */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3 text-xs">
            <div>
              <h2 className="font-extrabold text-slate-900">
                Product-Wise Cost Price, MRP, Selling Price &amp; Profit ({filteredProducts.length} items)
              </h2>
              <p className="text-[11px] text-slate-500">
                Har product par Cost, MRP, Sell Price aur Net Profit check karein.
              </p>
            </div>
            <div className="no-print flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={prodSearch}
                  onChange={(e) => setProdSearch(e.target.value)}
                  placeholder="Filter product or category..."
                  className="rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs outline-none focus:border-emerald-600"
                />
              </div>
              <select
                value={prodSort}
                onChange={(e) =>
                  setProdSort(
                    e.target.value as
                      | "PROFIT_DESC"
                      | "PROFIT_ASC"
                      | "MARGIN_DESC"
                      | "QTY_DESC"
                      | "REVENUE_DESC"
                  )
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold outline-none"
              >
                <option value="PROFIT_DESC">Highest Profit ₹</option>
                <option value="PROFIT_ASC">Lowest Profit ₹</option>
                <option value="MARGIN_DESC">Highest Margin %</option>
                <option value="REVENUE_DESC">Highest Sales ₹</option>
                <option value="QTY_DESC">Most Qty Sold</option>
              </select>
            </div>
          </div>
          <div className="overflow-x-auto max-h-[380px]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-3 py-2.5 text-center">Qty Sold</th>
                  <th className="px-3 py-2.5 text-right">Cost Price</th>
                  <th className="px-3 py-2.5 text-right">MRP</th>
                  <th className="px-3 py-2.5 text-right">Sell Price</th>
                  <th className="px-3 py-2.5 text-right">Sales Revenue</th>
                  <th className="px-3 py-2.5 text-right">Total Cost</th>
                  <th className="px-4 py-2.5 text-right">Profit &amp; Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((p) => (
                  <tr key={`${p.productName}-${p.category}`} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <div className="font-bold text-slate-900">{p.productName}</div>
                      <div className="text-[10px] text-slate-500">{p.category}</div>
                    </td>
                    <td className="px-3 py-2.5 text-center font-semibold tabular-nums">
                      {p.qty}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                      {formatINR(p.avgCostPrice)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-500">
                      {formatINR(p.avgMrp)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                      {formatINR(p.avgSellingPrice)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums text-slate-900">
                      {formatINR(p.revenue)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                      {formatINR(p.totalCost)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      <div
                        className={`font-extrabold ${
                          p.profit >= 0 ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        {formatINR(p.profit)}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-500">
                        {p.marginPct}% margin
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredProducts.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400">
                      No product sales found in this date range.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* 12-Month Growth / Downfall Comparison */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3 text-xs">
            <span className="flex items-center gap-1.5 font-extrabold text-slate-900">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              Month-by-Month Profit &amp; Sales Comparison (Last 12 Months)
            </span>
            <span className="text-[11px] text-slate-500">
              Compare karein kis month sales ya profit up/down gaya
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Month</th>
                  <th className="px-3 py-2.5 text-center">Bills</th>
                  <th className="px-3 py-2.5 text-right">Net Sales</th>
                  <th className="px-3 py-2.5 text-right">COGS Cost</th>
                  <th className="px-3 py-2.5 text-right">Expenses</th>
                  <th className="px-3 py-2.5 text-right">Net Profit</th>
                  <th className="px-4 py-2.5 text-right">Month Trend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.monthlyComparison.map((m) => (
                  <tr key={m.monthKey} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-extrabold text-slate-900">
                      {m.monthLabel}
                    </td>
                    <td className="px-3 py-2.5 text-center tabular-nums text-slate-600">
                      {m.invoiceCount}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums text-slate-900">
                      {formatINR(m.sales)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                      {formatINR(m.cogs)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-rose-700">
                      {formatINR(m.expenses)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-extrabold tabular-nums ${
                        m.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      {formatINR(m.netProfit)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {m.profitDeltaPct === null ? (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                          <Minus className="h-3 w-3" /> Base
                        </span>
                      ) : m.trend === "DOWN" ? (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                          <ArrowDownRight className="h-3 w-3" />
                          {m.profitDeltaPct}% Down
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          <ArrowUpRight className="h-3 w-3" />
                          +{m.profitDeltaPct}% Up
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* GSTR-1 Slab Table */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3 text-xs">
            <span className="font-bold text-slate-800">
              GST Rate-Wise Summary (GSTR-1 Ready)
            </span>
            <span className="text-slate-600">
              B2B (With GSTIN): <strong>{data.gstr1.b2bCount}</strong> ({formatINR(data.gstr1.b2bTotal)}) ·
              B2C Retail: <strong>{data.gstr1.b2cCount}</strong> ({formatINR(data.gstr1.b2cTotal)})
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">GST Slab</th>
                  <th className="px-4 py-2.5 text-right">Taxable Value</th>
                  <th className="px-4 py-2.5 text-right">CGST</th>
                  <th className="px-4 py-2.5 text-right">SGST</th>
                  <th className="px-4 py-2.5 text-right">Total Tax</th>
                  <th className="px-4 py-2.5 text-right">Gross Invoice Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.gstr1.slabs.map((sl) => (
                  <tr key={sl.rate} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-extrabold text-slate-900">
                      GST {sl.rate}%
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatINR(sl.taxableValue)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatINR(sl.cgst)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatINR(sl.sgst)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-indigo-700 tabular-nums">
                      {formatINR(sl.taxAmount)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-extrabold tabular-nums">
                      {formatINR(sl.grossValue)}
                    </td>
                  </tr>
                ))}
                {data.gstr1.slabs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      No taxable invoices in selected period.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
