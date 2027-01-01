"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Lock, Unlock } from "lucide-react";
import type { ShiftRegisterDTO } from "@/types/pos";
import { formatDateTime, formatINR } from "@/lib/format";

interface LiveShiftStats {
  invoiceCount: number;
  totalSales: number;
  totalCash: number;
  totalUpi: number;
  totalCard: number;
  totalCredit: number;
  totalExpenses: number;
  expectedCash: number;
}

interface ShiftRegisterClientProps {
  initialOpenShift: ShiftRegisterDTO | null;
  initialLiveStats: LiveShiftStats | null;
  initialHistory: ShiftRegisterDTO[];
}

export function ShiftRegisterClient({
  initialOpenShift,
  initialLiveStats,
  initialHistory,
}: ShiftRegisterClientProps) {
  const [openShift, setOpenShift] = useState<ShiftRegisterDTO | null>(initialOpenShift);
  const [liveStats, setLiveStats] = useState<LiveShiftStats | null>(initialLiveStats);
  const [history, setHistory] = useState<ShiftRegisterDTO[]>(initialHistory);

  useEffect(() => {
    setOpenShift(initialOpenShift);
    setLiveStats(initialLiveStats);
    setHistory(initialHistory);
  }, [initialOpenShift, initialLiveStats, initialHistory]);
  const [openingCash, setOpeningCash] = useState("1000");
  const [actualCash, setActualCash] = useState(
    initialLiveStats ? String(initialLiveStats.expectedCash) : ""
  );
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch("/api/pos/shift");
    if (res.ok) {
      const data = await res.json();
      setOpenShift(data.openShift);
      setLiveStats(data.liveStats);
      setHistory(data.history ?? []);
      if (data.liveStats) setActualCash(String(data.liveStats.expectedCash));
    }
  }

  async function handleOpenShift(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/pos/shift", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "OPEN",
          openingCash: Number(openingCash) || 0,
          notes: notes.trim() || null,
        }),
      });
      if (res.ok) {
        setNotes("");
        setMsg("Register Shift opened!");
        await refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCloseShift(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/pos/shift", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CLOSE",
          actualCash: Number(actualCash) || 0,
          notes: notes.trim() || null,
        }),
      });
      if (res.ok) {
        setNotes("");
        setMsg("Day-End Register Closed & Z-Report saved!");
        await refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto bg-slate-50 p-4 sm:p-6 space-y-5">
      <div className="rounded-2xl bg-slate-900 p-5 text-white">
        <h1 className="flex items-center gap-2 text-lg font-extrabold">
          <Lock className="h-5 w-5 text-emerald-400" />
          Day-End Shift Register &amp; Z-Report
        </h1>
        <p className="text-xs text-slate-300">
          Petpooja-style Counter Shift reconciliation · Verify Opening Cash + Cash Sales − Expenses vs Counted Drawer Cash
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          {msg}
        </div>
      )}

      {openShift && liveStats ? (
        <form
          onSubmit={handleCloseShift}
          className="rounded-2xl border-2 border-emerald-500 bg-white p-5 shadow-xs space-y-4 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-extrabold text-emerald-800">
              <Unlock className="h-4 w-4" />
              Active Shift Opened by {openShift.openedBy} · {formatDateTime(openShift.openedAt)}
            </div>
            <span className="rounded-full bg-emerald-100 px-3 py-1 font-extrabold text-emerald-800">
              {liveStats.invoiceCount} Bills
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-slate-500">Opening Cash</div>
              <div className="text-base font-black">{formatINR(openShift.openingCash)}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-slate-500">Cash Sales</div>
              <div className="text-base font-black text-emerald-700">{formatINR(liveStats.totalCash)}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-slate-50 p-0 text-slate-500">UPI / Card</div>
              <div className="text-base font-black">{formatINR(liveStats.totalUpi + liveStats.totalCard)}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-slate-500">Cash Expenses</div>
              <div className="text-base font-black text-rose-600">-{formatINR(liveStats.totalExpenses)}</div>
            </div>
            <div className="rounded-xl bg-indigo-50 p-3">
              <div className="text-indigo-700 font-bold">Expected Drawer Cash</div>
              <div className="text-base font-black text-indigo-900">{formatINR(liveStats.expectedCash)}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-slate-500">Total Sales</div>
              <div className="text-base font-black">{formatINR(liveStats.totalSales)}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="number"
              required
              value={actualCash}
              onChange={(e) => setActualCash(e.target.value)}
              placeholder="Counted Actual Drawer Cash ₹"
              className="rounded-xl border border-slate-300 px-3 py-2.5 font-bold"
            />
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Closing notes (Optional)"
              className="rounded-xl border border-slate-300 px-3 py-2.5"
            />
            <button
              type="submit"
              disabled={busy}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" /> Close Shift &amp; Save Z-Report
            </button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={handleOpenShift}
          className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs text-xs"
        >
          <input
            type="number"
            required
            value={openingCash}
            onChange={(e) => setOpeningCash(e.target.value)}
            placeholder="Opening Drawer Cash ₹"
            className="w-full sm:w-56 rounded-xl border border-slate-300 px-3 py-2.5 font-bold"
          />
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Opening notes"
            className="min-w-0 w-full sm:w-auto sm:flex-1 rounded-xl border border-slate-300 px-3 py-2.5"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-emerald-600 px-5 py-2.5 font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
          >
            Open New Register Shift
          </button>
        </form>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs text-xs">
        <h3 className="mb-3 text-sm font-extrabold text-slate-900">Closed Shifts &amp; Z-Reports</h3>
        <div className="divide-y divide-slate-100">
          {history.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <div className="font-bold text-slate-900">
                  {s.openedBy} → {s.closedBy || "OPEN"} ({s.invoiceCount} bills)
                </div>
                <div className="text-[11px] text-slate-500">
                  {formatDateTime(s.openedAt)}
                  {s.closedAt ? ` to ${formatDateTime(s.closedAt)}` : ""}
                </div>
              </div>
              <div className="flex items-center gap-4 text-right">
                <div>
                  <div className="text-[10px] text-slate-400">Sales</div>
                  <div className="font-bold">{formatINR(s.totalSales)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Expected</div>
                  <div className="font-bold">{formatINR(s.expectedCash)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Variance</div>
                  <div
                    className={`font-extrabold ${
                      (s.variance ?? 0) < 0
                        ? "text-rose-600"
                        : "text-emerald-700"
                    }`}
                  >
                    {s.variance === null ? "—" : formatINR(s.variance)}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
