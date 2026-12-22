"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, Printer } from "lucide-react";
import { formatINR } from "@/lib/format";

export interface ReportsPayload {
  periodDays: number;
  summary: {
    invoiceCount: number;
    grossSales: number;
    returnsTotal: number;
    netSales: number;
    totalTax: number;
    purchaseInputTax: number;
    netGstPayable: number;
    totalDiscount: number;
    totalCogs: number;
    totalExpenses: number;
    totalPurchases: number;
    grossProfit: number;
    netProfit: number;
  };
  payments: {
    cash: number;
    upi: number;
    card: number;
    creditDue: number;
  };
  gstr1: {
    b2bCount: number;
    b2bTotal: number;
    b2cCount: number;
    b2cTotal: number;
    slabs: Array<{
      rate: number;
      taxableValue: number;
      cgst: number;
      sgst: number;
      taxAmount: number;
      grossValue: number;
    }>;
  };
  orderTypeBreakdown?: Array<{
    orderType: string;
    count: number;
    total: number;
  }>;
  topProducts?: Array<{
    productName: string;
    qty: number;
    revenue: number;
    foodCost: number;
  }>;
}

export function ReportsGstClient({ initialData }: { initialData: ReportsPayload }) {
  const [data, setData] = useState<ReportsPayload>(initialData);
  const [loading, setLoading] = useState(false);

  async function loadPeriod(days: number) {
    setLoading(true);
    try {
      const res = await fetch(`/api/pos/reports?days=${days}`);
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }

  function downloadCsv() {
    const rows = [
      ["GST Rate (%)", "Taxable Value", "CGST", "SGST", "Total GST", "Invoice Value"],
      ...data.gstr1.slabs.map((s) => [
        `${s.rate}%`,
        s.taxableValue.toFixed(2),
        s.cgst.toFixed(2),
        s.sgst.toFixed(2),
        s.taxAmount.toFixed(2),
        s.grossValue.toFixed(2),
      ]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `GSTR1_Summary_${data.periodDays}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const s = data.summary;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div>
          <h1 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
            <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
            GST (GSTR-1 / CGST-SGST) &amp; Profit &amp; Loss Reports
          </h1>
          <p className="text-xs text-slate-500">
            CA-ready slab-wise tax breakup, B2B vs B2C summary, purchase input credit &amp; real net profit.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {[7, 30, 90, 365].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => void loadPeriod(d)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer ${
                data.periodDays === d
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700"
              }`}
            >
              {d === 365 ? "1 Year" : `${d} Days`}
            </button>
          ))}
          <button
            type="button"
            onClick={downloadCsv}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export GSTR CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {loading && (
          <div className="text-xs font-semibold text-indigo-600">Updating report...</div>
        )}

        {/* P&L KPIs */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Net Sales ({s.invoiceCount} bills)</div>
            <div className="mt-1 text-xl font-black text-slate-900 tabular-nums">
              {formatINR(s.netSales)}
            </div>
            <div className="text-[10px] text-slate-400">
              Returns: {formatINR(s.returnsTotal)}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Cost of Goods (COGS)</div>
            <div className="mt-1 text-xl font-black text-slate-800 tabular-nums">
              {formatINR(s.totalCogs)}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Shop Expenses</div>
            <div className="mt-1 text-xl font-black text-rose-700 tabular-nums">
              {formatINR(s.totalExpenses)}
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="text-xs font-bold text-emerald-800">Estimated Net Profit</div>
            <div
              className={`mt-1 text-xl font-black tabular-nums ${
                s.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"
              }`}
            >
              {formatINR(s.netProfit)}
            </div>
          </div>

          <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4">
            <div className="text-xs font-bold text-indigo-800">Net GST Payable</div>
            <div className="mt-1 text-xl font-black text-indigo-800 tabular-nums">
              {formatINR(s.netGstPayable)}
            </div>
            <div className="text-[10px] text-indigo-700">
              Output {formatINR(s.totalTax)} − Input {formatINR(s.purchaseInputTax)}
            </div>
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

        {/* Channel Mix & Top Products Food Cost */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Channel &amp; Order Mode Mix
            </h2>
            {(data.orderTypeBreakdown?.length ?? 0) === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No channel sales recorded in this period.
              </p>
            ) : (
              <div className="space-y-2">
                {data.orderTypeBreakdown?.map((row) => (
                  <div
                    key={row.orderType}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-extrabold text-slate-900">
                        {row.orderType}
                      </span>
                      <span className="ml-2 text-slate-500">
                        ({row.count} bills)
                      </span>
                    </div>
                    <span className="font-black text-emerald-700 tabular-nums">
                      {formatINR(row.total)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Top Selling Items &amp; Food Cost %
            </h2>
            {(data.topProducts?.length ?? 0) === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No product sales recorded in this period.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2 pr-2">Item</th>
                      <th className="py-2 px-2 text-right">Qty</th>
                      <th className="py-2 px-2 text-right">Revenue</th>
                      <th className="py-2 pl-2 text-right">Cost / Margin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.topProducts?.map((tp) => {
                      const costPct =
                        tp.revenue > 0 ? Math.round((tp.foodCost / tp.revenue) * 100) : 0;
                      return (
                        <tr key={tp.productName}>
                          <td className="py-2 pr-2 font-bold text-slate-900 truncate max-w-[160px]">
                            {tp.productName}
                          </td>
                          <td className="py-2 px-2 text-right tabular-nums text-slate-600">
                            {tp.qty}
                          </td>
                          <td className="py-2 px-2 text-right font-bold text-slate-900 tabular-nums">
                            {formatINR(tp.revenue)}
                          </td>
                          <td className="py-2 pl-2 text-right tabular-nums text-emerald-700 font-semibold">
                            {formatINR(tp.foodCost)} ({costPct}%)
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
