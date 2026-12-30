"use client";

import { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";
import type { ExpenseDTO } from "@/types/pos";
import { formatDateTime, formatINR } from "@/lib/format";
import { ConfirmModal } from "@/components/ConfirmModal";
import { subscribeStoreRealtime } from "@/components/StoreRealtimeBridge";

interface CashbookSummary {
  todayCashSales: number;
  todayUpiSales: number;
  todayCashRefunds: number;
  todayCashExpenses: number;
  todayTotalExpenses: number;
  netCashInDrawer: number;
}

interface ExpensesCashbookClientProps {
  initialExpenses: ExpenseDTO[];
  initialCashbook: CashbookSummary;
}

const EXPENSE_CATEGORIES = [
  "Rent & Electricity",
  "Tea & Staff Snacks",
  "Transport & Auto",
  "Packaging & Carry Bags",
  "Staff Salary / Advance",
  "Shop Maintenance",
  "Supplier Cash Paid",
  "General Expense",
];

export function ExpensesCashbookClient({
  initialExpenses,
  initialCashbook,
}: ExpensesCashbookClientProps) {
  const [expenses, setExpenses] = useState<ExpenseDTO[]>(initialExpenses);
  const [cashbook, setCashbook] = useState<CashbookSummary>(initialCashbook);

  useEffect(() => {
    setExpenses(initialExpenses);
    setCashbook(initialCashbook);
  }, [initialExpenses, initialCashbook]);

  useEffect(() => {
    const unsubscribe = subscribeStoreRealtime((ev) => {
      if (!ev.type || ev.type === "bill" || ev.type === "sync") {
        void reload();
      }
    });
    return () => unsubscribe();
  }, []);
  const [title, setTitle] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ExpenseDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState("CASH");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterSearch, setFilterSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("ALL");
  const [filterMode, setFilterMode] = useState("ALL");

  const filteredExpenses = expenses.filter((ex) => {
    if (filterCategory !== "ALL" && ex.category !== filterCategory) return false;
    if (filterMode !== "ALL" && ex.paymentMode !== filterMode) return false;
    const q = filterSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      ex.title.toLowerCase().includes(q) ||
      ex.category.toLowerCase().includes(q) ||
      (ex.note || "").toLowerCase().includes(q)
    );
  });

  async function reload() {
    const res = await fetch("/api/pos/expenses?days=60");
    if (res.ok) {
      const data = await res.json();
      setExpenses(data.expenses);
      setCashbook(data.cashbook);
    }
  }

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/pos/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          category,
          amount: Number(amount) || 0,
          paymentMode,
          note,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to add expense.");
        return;
      }
      setTitle("");
      setAmount("");
      setNote("");
      await reload();
    } catch {
      setError("Network error saving expense.");
    } finally {
      setSaving(false);
    }
  }

  function handleDelete(ex: ExpenseDTO) {
    setDeleteTarget(ex);
  }

  async function confirmDeleteExpense() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await fetch(`/api/pos/expenses?id=${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
      });
      setDeleteTarget(null);
      await reload();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <h1 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
          <Wallet className="h-5 w-5 text-emerald-600" />
          Daily Cashbook &amp; Shop Expenses (Vyapar Cash Register)
        </h1>
        <p className="text-xs text-slate-500">
          Track tea, electricity, transport, salaries, and live cash-in-drawer balance.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {/* Cashbook KPIs */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <ArrowDownLeft className="h-4 w-4" />
              Today Cash In
            </div>
            <div className="mt-1 text-2xl font-black text-slate-900 tabular-nums">
              {formatINR(cashbook.todayCashSales)}
            </div>
            <div className="text-[11px] text-slate-500">
              UPI today: {formatINR(cashbook.todayUpiSales)}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-1 text-xs font-semibold text-rose-700">
              <ArrowUpRight className="h-4 w-4" />
              Today Expenses
            </div>
            <div className="mt-1 text-2xl font-black text-rose-700 tabular-nums">
              {formatINR(cashbook.todayTotalExpenses)}
            </div>
            <div className="text-[11px] text-slate-500">
              Cash expenses: {formatINR(cashbook.todayCashExpenses)}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-semibold text-amber-700">
              Today Cash Refunds
            </div>
            <div className="mt-1 text-2xl font-black text-amber-700 tabular-nums">
              {formatINR(cashbook.todayCashRefunds)}
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="text-xs font-bold text-emerald-800">
              Net Cash in Drawer
            </div>
            <div className="mt-1 text-2xl font-black text-emerald-700 tabular-nums">
              {formatINR(cashbook.netCashInDrawer)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Add Expense Form */}
          <form
            onSubmit={handleAddExpense}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs text-xs h-fit"
          >
            <h2 className="text-sm font-bold text-slate-900">Record New Expense</h2>
            {error && (
              <div className="rounded-lg bg-rose-50 px-3 py-2 text-rose-700 font-semibold">
                {error}
              </div>
            )}
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Expense Title *
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Evening Tea, Electricity Bill, Auto Fare"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-600"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs outline-none focus:border-emerald-600"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Mode</label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs outline-none focus:border-emerald-600"
                >
                  <option value="CASH">Cash Drawer</option>
                  <option value="UPI">UPI / GPay</option>
                  <option value="BANK">Bank / Card</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Amount ₹ *</label>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Note</label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional note"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-600"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {saving ? "Saving..." : "Save Expense"}
            </button>
          </form>

          {/* Expense History List */}
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
              <div className="text-xs font-bold text-slate-700">
                Expenses ({filteredExpenses.length} of {expenses.length})
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <input
                  type="text"
                  value={filterSearch}
                  onChange={(e) => setFilterSearch(e.target.value)}
                  placeholder="Search title / note..."
                  className="w-36 rounded-lg border border-slate-300 bg-white px-2.5 py-1 outline-none focus:border-emerald-600"
                />
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1 font-semibold outline-none"
                >
                  <option value="ALL">All Categories</option>
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={filterMode}
                  onChange={(e) => setFilterMode(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1 font-semibold outline-none"
                >
                  <option value="ALL">All Modes</option>
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="CARD">Card</option>
                </select>
              </div>
            </div>
            <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
              {filteredExpenses.map((ex) => (
                <div
                  key={ex.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-xs hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900">{ex.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {ex.category} · {ex.paymentMode} · {formatDateTime(ex.spentAt)}
                      {ex.recordedBy ? ` · By ${ex.recordedBy}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-extrabold text-rose-700 tabular-nums">
                      -{formatINR(ex.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(ex)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      title="Delete expense"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              {filteredExpenses.length === 0 && (
                <div className="py-12 text-center text-xs text-slate-400">
                  No expenses match current filter.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Expense Entry?"
        message={
          deleteTarget
            ? `Delete expense "${deleteTarget.title}" (${formatINR(deleteTarget.amount)}) from cashbook?`
            : ""
        }
        confirmLabel="Delete Expense"
        busy={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={confirmDeleteExpense}
      />
    </div>
  );
}
