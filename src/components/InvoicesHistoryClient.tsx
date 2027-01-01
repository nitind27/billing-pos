"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  BadgePercent,
  Ban,
  Banknote,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Eye,
  Printer,
  QrCode,
  ReceiptText,
  RefreshCw,
  Search,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import type { InvoiceDTO, StoreDTO } from "@/types/pos";
import { computeItemCustomerSaving, formatDateTime, formatINR } from "@/lib/format";
import { InvoiceReceiptModal } from "@/components/InvoiceReceiptModal";
import { ReturnExchangeModal } from "@/components/ReturnExchangeModal";
import { ConfirmModal } from "@/components/ConfirmModal";

import { useOfflineSync } from "@/components/OfflineSyncProvider";
import { subscribeStoreRealtime } from "@/components/StoreRealtimeBridge";

type DateRangeKey = "TODAY" | "YESTERDAY" | "7D" | "ALL" | "CUSTOM";

function isThaliOrCombo(name: string, category?: string): boolean {
  const text = `${name} ${category ?? ""}`.toLowerCase();
  return (
    text.includes("thali") ||
    text.includes("combo") ||
    text.includes("platter") ||
    text.includes("meal")
  );
}

function UrlQueryFilterSync({
  onApply,
}: {
  onApply: (range?: DateRangeKey, mode?: string) => void;
}) {
  const searchParams = useSearchParams();
  const rangeParam = searchParams.get("range");
  const modeParam = searchParams.get("mode");
  useEffect(() => {
    if (!rangeParam && !modeParam) return;
    const validRange: DateRangeKey | undefined =
      rangeParam === "TODAY" ||
      rangeParam === "YESTERDAY" ||
      rangeParam === "7D" ||
      rangeParam === "ALL"
        ? rangeParam
        : undefined;
    const validMode =
      modeParam && ["ALL", "CASH", "UPI", "CARD", "SPLIT", "CREDIT"].includes(modeParam.toUpperCase())
        ? modeParam.toUpperCase()
        : undefined;
    onApply(validRange, validMode);
  }, [rangeParam, modeParam, onApply]);
  return null;
}

interface InvoicesHistoryClientProps {
  store: StoreDTO;
  initialInvoices: InvoiceDTO[];
  catalogMeta?: Array<{ id: string; name: string; category: string }>;
}

export function InvoicesHistoryClient({
  store,
  initialInvoices,
  catalogMeta = [],
}: InvoicesHistoryClientProps) {
  const offlineSync = useOfflineSync();
  const [invoices, setInvoices] = useState<InvoiceDTO[]>(initialInvoices);
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState<DateRangeKey>("ALL");
  const [customDate, setCustomDate] = useState("");
  const [modeFilter, setModeFilter] = useState("ALL");
  const [itemFilter, setItemFilter] = useState("ALL");
  const [payStatusFilter, setPayStatusFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [showItemBreakdown, setShowItemBreakdown] = useState(false);
  const [showDiscountTracker, setShowDiscountTracker] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [deletedIds, setDeletedIds] = useState<string[]>([]);
  const [liveSynced, setLiveSynced] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceDTO | null>(null);
  const [returnTargetInvoice, setReturnTargetInvoice] = useState<InvoiceDTO | null>(null);
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<InvoiceDTO | null>(null);
  const [voiding, setVoiding] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<InvoiceDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const handleUrlSync = useMemo(
    () => (range?: DateRangeKey, mode?: string) => {
      if (range) setDateRange(range);
      if (mode) setModeFilter(mode);
    },
    []
  );

  const productCategoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of catalogMeta) {
      map.set(p.id, p.category);
      map.set(p.name.trim().toLowerCase(), p.category);
    }
    for (const p of offlineSync?.snapshot?.products ?? []) {
      map.set(p.id, p.category);
      map.set(p.name.trim().toLowerCase(), p.category);
    }
    return map;
  }, [catalogMeta, offlineSync?.snapshot?.products]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of catalogMeta) {
      if (p.category?.trim()) set.add(p.category.trim());
    }
    for (const p of offlineSync?.snapshot?.products ?? []) {
      if (p.category?.trim()) set.add(p.category.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [catalogMeta, offlineSync?.snapshot?.products]);

  useEffect(() => {
    setInvoices(initialInvoices);
  }, [initialInvoices]);

  const mergedInvoices = useMemo(() => {
    const deletedSet = new Set(deletedIds);
    const byId = new Map<string, InvoiceDTO>();
    // Only fall back to local offline snapshot when offline or before first live sync
    const shouldMergeSnapshot =
      !liveSynced && (offlineSync ? !offlineSync.online : false);
    if (shouldMergeSnapshot) {
      const cached = offlineSync?.snapshot?.invoices ?? [];
      for (const inv of cached) {
        if (!deletedSet.has(inv.id)) {
          byId.set(inv.id, inv);
        }
      }
    }
    // Live server state always wins
    for (const inv of invoices) {
      if (!deletedSet.has(inv.id)) {
        byId.set(inv.id, inv);
      }
    }
    return Array.from(byId.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [invoices, offlineSync, deletedIds, liveSynced]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const yesterdayStart = todayStart - 86400000;
    const sevenDaysStart = todayStart - 6 * 86400000;

    return mergedInvoices.filter((inv) => {
      if (dateRange !== "ALL") {
        const d = new Date(inv.createdAt);
        const ts = d.getTime();
        if (dateRange === "TODAY" && ts < todayStart) return false;
        if (dateRange === "YESTERDAY" && (ts < yesterdayStart || ts >= todayStart)) return false;
        if (dateRange === "7D" && ts < sevenDaysStart) return false;
        if (dateRange === "CUSTOM" && customDate) {
          const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
          if (ymd !== customDate) return false;
        }
      }

      if (modeFilter !== "ALL") {
        const matchesPaidSplit =
          (modeFilter === "CASH" && inv.cashPaid > 0) ||
          (modeFilter === "UPI" && inv.upiPaid > 0) ||
          (modeFilter === "CARD" && inv.cardPaid > 0);
        if (inv.paymentMode !== modeFilter && !matchesPaidSplit) return false;
      }

      if (statusFilter === "CANCELLED") {
        if (inv.status !== "CANCELLED") return false;
      } else if (statusFilter === "ACTIVE") {
        if (inv.status === "CANCELLED") return false;
      }
      if (payStatusFilter !== "ALL" && inv.paymentStatus !== payStatusFilter)
        return false;

      if (itemFilter !== "ALL") {
        const matchesItem = inv.items.some((it) => {
          const cat =
            (it.productId ? productCategoryMap.get(it.productId) : undefined) ??
            productCategoryMap.get(it.productName.trim().toLowerCase()) ??
            "";
          if (itemFilter === "THALI") return isThaliOrCombo(it.productName, cat);
          if (itemFilter === "SINGLE") return !isThaliOrCombo(it.productName, cat);
          return cat === itemFilter;
        });
        if (!matchesItem) return false;
      }

      if (!q) return true;
      return (
        inv.invoiceNo.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        (inv.customerPhone ?? "").toLowerCase().includes(q) ||
        (inv.tableName ?? "").toLowerCase().includes(q) ||
        (inv.kotNo ?? "").toLowerCase().includes(q) ||
        inv.items.some((it) => it.productName.toLowerCase().includes(q))
      );
    });
  }, [
    mergedInvoices,
    dateRange,
    customDate,
    search,
    modeFilter,
    itemFilter,
    payStatusFilter,
    statusFilter,
    productCategoryMap,
  ]);

  const breakdown = useMemo(() => {
    const active = filtered.filter((i) => i.status !== "CANCELLED");
    let totalSales = 0;
    let cashTotal = 0;
    let upiTotal = 0;
    let cardTotal = 0;
    let creditDue = 0;
    let thaliQty = 0;
    let thaliAmount = 0;
    let singleQty = 0;
    let singleAmount = 0;
    const itemMap = new Map<
      string,
      { name: string; category: string; unit: string; qty: number; amount: number; isThali: boolean }
    >();
    const discountRows: Array<{
      id: string;
      invoice: InvoiceDTO;
      customerName: string;
      customerPhone: string | null;
      productName: string;
      qty: number;
      unit: string;
      unitPrice: number;
      discountPct: number;
      cashDiscount: number;
    }> = [];
    let totalCashDiscountGiven = 0;

    for (const inv of active) {
      totalSales += inv.grandTotal;
      cashTotal += inv.cashPaid;
      upiTotal += inv.upiPaid;
      cardTotal += inv.cardPaid;
      creditDue += inv.dueAmount;
      for (const it of inv.items) {
        const itSaving = computeItemCustomerSaving(
          it,
          inv.subtotal,
          inv.discountAmount
        );
        if (itSaving.discountOff > 0.01) {
          totalCashDiscountGiven += itSaving.discountOff;
          discountRows.push({
            id: `${inv.id}-${it.id}`,
            invoice: inv,
            customerName: inv.customerName || "Walk-in Customer",
            customerPhone: inv.customerPhone ?? null,
            productName: it.productName,
            qty: it.qty,
            unit: it.unit || "pcs",
            unitPrice: it.unitPrice,
            discountPct: it.discountPct,
            cashDiscount: Number(itSaving.discountOff.toFixed(2)),
          });
        }
        const cat =
          (it.productId ? productCategoryMap.get(it.productId) : undefined) ??
          productCategoryMap.get(it.productName.trim().toLowerCase()) ??
          "General";
        const thali = isThaliOrCombo(it.productName, cat);
        if (thali) {
          thaliQty += it.qty;
          thaliAmount += it.lineTotal;
        } else {
          singleQty += it.qty;
          singleAmount += it.lineTotal;
        }
        const key = it.productName.trim().toLowerCase();
        const prev = itemMap.get(key);
        if (prev) {
          prev.qty += it.qty;
          prev.amount += it.lineTotal;
        } else {
          itemMap.set(key, {
            name: it.productName,
            category: cat,
            unit: it.unit || "pcs",
            qty: it.qty,
            amount: it.lineTotal,
            isThali: thali,
          });
        }
      }
    }
    const itemsSold = Array.from(itemMap.values()).sort((a, b) => b.amount - a.amount);
    return {
      billCount: active.length,
      totalSales,
      cashTotal,
      upiTotal,
      cardTotal,
      creditDue,
      thaliQty,
      thaliAmount,
      singleQty,
      singleAmount,
      itemsSold,
      discountRows,
      totalCashDiscountGiven: Number(totalCashDiscountGiven.toFixed(2)),
    };
  }, [filtered, productCategoryMap]);

  useEffect(() => {
    void refreshLiveInvoices(true);
    const unsubscribe = subscribeStoreRealtime((ev) => {
      if (!ev.type || ev.type === "bill" || ev.type === "sync" || ev.type === "order") {
        void refreshLiveInvoices(true);
      }
    });
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void refreshLiveInvoices(true);
      }
    };
    const onOnline = () => void refreshLiveInvoices(true);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refreshLiveInvoices(silent = false) {
    if (!silent) {
      setRefreshing(true);
      setActionMsg(null);
    }
    try {
      const res = await fetch("/api/pos/invoices", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (!silent) {
          setActionMsg({
            ok: false,
            text: data.error || "Could not refresh bills list.",
          });
        }
        return;
      }
      const fresh: InvoiceDTO[] = data.invoices ?? [];
      setInvoices(fresh);
      setLiveSynced(true);
      setDeletedIds([]);
      offlineSync?.updateCachedInvoices(() => fresh);
    } catch {
      setActionMsg({ ok: false, text: "Network error while refreshing bills." });
    } finally {
      setRefreshing(false);
    }
  }

  function handleVoidInvoice(inv: InvoiceDTO) {
    setVoidTarget(inv);
  }

  async function confirmVoidInvoice() {
    if (!voidTarget) return;
    setVoiding(true);
    setActionMsg(null);
    try {
      const res = await fetch(`/api/pos/invoices/${voidTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "CANCELLED" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionMsg({
          ok: false,
          text: data.error || "Failed to cancel bill.",
        });
        setVoidTarget(null);
        return;
      }
      const updated: InvoiceDTO = data.invoice;
      setInvoices((prev) => {
        const exists = prev.some((i) => i.id === updated.id);
        return exists
          ? prev.map((i) => (i.id === updated.id ? updated : i))
          : [updated, ...prev];
      });
      offlineSync?.updateCachedInvoices((prev) =>
        prev.map((i) => (i.id === updated.id ? updated : i))
      );
      setActionMsg({
        ok: true,
        text: `Bill #${updated.invoiceNo} cancelled — stock & balance restored ✓`,
      });
      setVoidTarget(null);
      void offlineSync?.refreshSnapshot();
    } catch {
      setActionMsg({ ok: false, text: "Network error cancelling bill." });
      setVoidTarget(null);
    } finally {
      setVoiding(false);
    }
  }

  async function confirmDeleteInvoice() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleting(true);
    setActionMsg(null);
    try {
      const res = await fetch(`/api/pos/invoices/${target.id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionMsg({
          ok: false,
          text: data.error || "Failed to delete bill.",
        });
        setDeleteTarget(null);
        return;
      }
      setDeletedIds((prev) => [...prev, target.id]);
      setSelectedIds((prev) => prev.filter((id) => id !== target.id));
      setInvoices((prev) => prev.filter((i) => i.id !== target.id));
      offlineSync?.updateCachedInvoices((prev) =>
        prev.filter((i) => i.id !== target.id)
      );
      if (selectedInvoice?.id === target.id) setSelectedInvoice(null);
      setActionMsg({
        ok: true,
        text: `Bill #${target.invoiceNo} deleted permanently (product stock unchanged) ✓`,
      });
      setDeleteTarget(null);
      void offlineSync?.refreshSnapshot();
    } catch {
      setActionMsg({ ok: false, text: "Network error deleting bill." });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedVisibleCount = useMemo(
    () => filtered.filter((inv) => selectedIdSet.has(inv.id)).length,
    [filtered, selectedIdSet]
  );
  const allFilteredSelected =
    filtered.length > 0 && selectedVisibleCount === filtered.length;

  function toggleSelectAllFiltered() {
    const filteredIds = filtered.map((inv) => inv.id);
    if (allFilteredSelected) {
      const fSet = new Set(filteredIds);
      setSelectedIds((prev) => prev.filter((id) => !fSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  }

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function confirmBulkDeleteInvoices() {
    if (selectedIds.length === 0) return;
    setBulkDeleting(true);
    setActionMsg(null);
    try {
      const res = await fetch("/api/pos/invoices", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionMsg({
          ok: false,
          text: data.error || "Failed to delete selected bills.",
        });
        setBulkDeleteOpen(false);
        return;
      }
      const removed: string[] = Array.isArray(data.deletedIds)
        ? data.deletedIds
        : selectedIds;
      const removedSet = new Set(removed);
      setDeletedIds((prev) => Array.from(new Set([...prev, ...removed])));
      setInvoices((prev) => prev.filter((i) => !removedSet.has(i.id)));
      offlineSync?.updateCachedInvoices((prev) =>
        prev.filter((i) => !removedSet.has(i.id))
      );
      if (selectedInvoice && removedSet.has(selectedInvoice.id)) {
        setSelectedInvoice(null);
      }
      setSelectedIds((prev) => prev.filter((id) => !removedSet.has(id)));
      setActionMsg({
        ok: true,
        text: `${removed.length} bill(s) deleted permanently (product stock unchanged) ✓`,
      });
      setBulkDeleteOpen(false);
      void offlineSync?.refreshSnapshot();
    } catch {
      setActionMsg({ ok: false, text: "Network error deleting selected bills." });
      setBulkDeleteOpen(false);
    } finally {
      setBulkDeleting(false);
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <Suspense fallback={null}>
        <UrlQueryFilterSync onApply={handleUrlSync} />
      </Suspense>
      <div className="shrink-0 space-y-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {dateRange === "TODAY" ? "Today All Bills & Sold Summary" : "Bills & Invoices History"}
            </h1>
            <p className="text-xs text-slate-500">
              Cash, UPI, Card, Thali/Category filters &amp; daily sold item breakdown with 1-click thermal / A4 reprint
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                setReturnTargetInvoice(null);
                setReturnModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Return / Exchange (Scan)
            </button>
            <Link
              href="/pos/ledger"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-500 hover:text-emerald-700"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Customer Ledger
            </Link>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void refreshLiveInvoices()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
              title="Fetch latest bills without reloading page"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <div className="text-xs font-semibold text-slate-600">
              Showing {filtered.length} bills
            </div>
          </div>
        </div>

        {/* Date Range Pills + Multi-Filter Row */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "TODAY", label: "Today Bills" },
              { key: "YESTERDAY", label: "Yesterday" },
              { key: "7D", label: "Last 7 Days" },
              { key: "ALL", label: "All Dates" },
            ] as const
          ).map((d) => (
            <button
              key={d.key}
              type="button"
              onClick={() => {
                setDateRange(d.key);
                setCustomDate("");
              }}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer ${
                dateRange === d.key
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {d.label}
            </button>
          ))}
          <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600">
            <Calendar className="h-3 w-3" />
            <input
              type="date"
              value={customDate}
              onChange={(e) => {
                setCustomDate(e.target.value);
                setDateRange(e.target.value ? "CUSTOM" : "ALL");
              }}
              className="bg-transparent text-xs outline-none"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <button
              type="button"
              onClick={() => setShowDiscountTracker((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-bold cursor-pointer ${
                showDiscountTracker
                  ? "border-amber-400 bg-amber-100 text-amber-950"
                  : "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
              }`}
              title="See customer-wise and product-wise cash discounts given"
            >
              <BadgePercent className="h-3.5 w-3.5" />
              Cash Discounts ({formatINR(breakdown.totalCashDiscountGiven)} · {breakdown.discountRows.length})
              {showDiscountTracker ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setShowItemBreakdown((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
            >
              <UtensilsCrossed className="h-3.5 w-3.5" />
              {dateRange === "TODAY" ? "Aaj Kya Kitna Becha" : "Items Sold Breakdown"} ({breakdown.itemsSold.length})
              {showItemBreakdown ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[140px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Bill #, Customer Name, Table #, Phone, or Item/Thali..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
            />
          </div>

          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          >
            <option value="ALL">All Pay Modes</option>
            <option value="CASH">Cash</option>
            <option value="UPI">UPI</option>
            <option value="CARD">Card</option>
            <option value="SPLIT">Split</option>
            <option value="CREDIT">Credit</option>
          </select>

          <select
            value={itemFilter}
            onChange={(e) => setItemFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          >
            <option value="ALL">All Items &amp; Thalis</option>
            <option value="THALI">Thali / Combo / Meal</option>
            <option value="SINGLE">Single Items Only</option>
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                Category: {cat}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          >
            <option value="ALL">All Bills</option>
            <option value="ACTIVE">Active Bills Only</option>
            <option value="CANCELLED">Cancelled Bills Only</option>
          </select>

          <select
            value={payStatusFilter}
            onChange={(e) => setPayStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          >
            <option value="ALL">All Payment Status</option>
            <option value="PAID">Fully Paid</option>
            <option value="PARTIAL">Partial Payment</option>
            <option value="DUE">Full Due</option>
          </select>
        </div>

        {/* Live Filtered Collection & Thali/Item Summary Strip */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
              <ReceiptText className="h-3 w-3 text-slate-600" />
              Active Bills ({breakdown.billCount})
            </div>
            <div className="text-sm font-black text-slate-900 tabular-nums">
              {formatINR(breakdown.totalSales)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModeFilter((m) => (m === "CASH" ? "ALL" : "CASH"))}
            className={`rounded-xl border px-3 py-2 text-left cursor-pointer ${
              modeFilter === "CASH" ? "border-emerald-500 bg-emerald-50" : "border-slate-200 bg-white"
            }`}
          >
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-emerald-700">
              <Banknote className="h-3 w-3" /> Cash
            </div>
            <div className="text-sm font-black text-emerald-800 tabular-nums">
              {formatINR(breakdown.cashTotal)}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setModeFilter((m) => (m === "UPI" ? "ALL" : "UPI"))}
            className={`rounded-xl border px-3 py-2 text-left cursor-pointer ${
              modeFilter === "UPI" ? "border-indigo-500 bg-indigo-50" : "border-slate-200 bg-white"
            }`}
          >
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-indigo-700">
              <QrCode className="h-3 w-3" /> UPI QR
            </div>
            <div className="text-sm font-black text-indigo-800 tabular-nums">
              {formatINR(breakdown.upiTotal)}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setModeFilter((m) => (m === "CARD" ? "ALL" : "CARD"))}
            className={`rounded-xl border px-3 py-2 text-left cursor-pointer ${
              modeFilter === "CARD" ? "border-sky-500 bg-sky-50" : "border-slate-200 bg-white"
            }`}
          >
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-sky-700">
              <CreditCard className="h-3 w-3" /> Card
            </div>
            <div className="text-sm font-black text-sky-800 tabular-nums">
              {formatINR(breakdown.cardTotal)}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setItemFilter((f) => (f === "THALI" ? "ALL" : "THALI"))}
            className={`rounded-xl border px-3 py-2 text-left cursor-pointer ${
              itemFilter === "THALI" ? "border-amber-500 bg-amber-50" : "border-amber-200 bg-amber-50/40"
            }`}
          >
            <div className="text-[10px] font-bold uppercase text-amber-800">
              Thali / Combo ({Number(breakdown.thaliQty.toFixed(1))})
            </div>
            <div className="text-sm font-black text-amber-900 tabular-nums">
              {formatINR(breakdown.thaliAmount)}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setItemFilter((f) => (f === "SINGLE" ? "ALL" : "SINGLE"))}
            className={`rounded-xl border px-3 py-2 text-left cursor-pointer ${
              itemFilter === "SINGLE" ? "border-slate-800 bg-slate-100" : "border-slate-200 bg-white"
            }`}
          >
            <div className="text-[10px] font-bold uppercase text-slate-600">
              Other Items ({Number(breakdown.singleQty.toFixed(1))})
            </div>
            <div className="text-sm font-black text-slate-900 tabular-nums">
              {formatINR(breakdown.singleAmount)}
            </div>
          </button>
        </div>

        {showDiscountTracker && (
          <div className="max-h-64 overflow-y-auto rounded-xl border border-amber-200 bg-amber-50/40 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-amber-950">
              <span>
                Customer &amp; Product Cash Discount Register — Total:{" "}
                {formatINR(breakdown.totalCashDiscountGiven)}
              </span>
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Clear Filter
                </button>
              )}
            </div>
            {breakdown.discountRows.length === 0 ? (
              <div className="text-xs text-slate-500">
                No cash discounts found in the filtered bills.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-amber-200/80 bg-white">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-amber-100/70 text-[10px] font-bold uppercase text-amber-950">
                    <tr>
                      <th className="px-2.5 py-1.5">Customer</th>
                      <th className="px-2.5 py-1.5">Product</th>
                      <th className="px-2.5 py-1.5 text-center">Qty</th>
                      <th className="px-2.5 py-1.5 text-right">Cash Disc</th>
                      <th className="px-2.5 py-1.5 text-right">Bill # / Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {breakdown.discountRows.map((row) => (
                      <tr key={row.id} className="hover:bg-amber-50/40">
                        <td className="px-2.5 py-1.5 font-bold text-slate-900">
                          <button
                            type="button"
                            onClick={() => setSearch(row.customerName)}
                            className="text-left hover:text-emerald-700 hover:underline cursor-pointer"
                          >
                            {row.customerName}
                          </button>
                          {row.customerPhone && (
                            <div className="text-[10px] font-normal text-slate-500 tabular-nums">
                              {row.customerPhone}
                            </div>
                          )}
                        </td>
                        <td className="px-2.5 py-1.5 font-semibold text-slate-800">
                          <button
                            type="button"
                            onClick={() => setSearch(row.productName)}
                            className="text-left hover:text-emerald-700 hover:underline cursor-pointer"
                          >
                            {row.productName}
                          </button>
                        </td>
                        <td className="px-2.5 py-1.5 text-center tabular-nums text-slate-600">
                          {Number(row.qty.toFixed(2))} {row.unit}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-extrabold text-emerald-700 tabular-nums">
                          -{formatINR(row.cashDiscount)}
                          {row.discountPct > 0 && (
                            <span className="ml-1 text-[9.5px] font-semibold text-slate-500">
                              ({Number(row.discountPct.toFixed(1))}%)
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-1.5 text-right tabular-nums">
                          <button
                            type="button"
                            onClick={() => setSelectedInvoice(row.invoice)}
                            className="font-bold text-indigo-700 hover:underline cursor-pointer"
                          >
                            #{row.invoice.invoiceNo}
                          </button>
                          <div className="text-[9.5px] text-slate-400">
                            {formatDateTime(row.invoice.createdAt)}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {showItemBreakdown && (
          <div className="max-h-48 overflow-y-auto rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
            <div className="mb-2 flex items-center justify-between text-xs font-extrabold text-slate-800">
              <span>Sold Items Breakdown (Click any item to filter bills)</span>
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Clear Filter
                </button>
              )}
            </div>
            {breakdown.itemsSold.length === 0 ? (
              <div className="text-xs text-slate-500">No sold items in current filter.</div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {breakdown.itemsSold.map((it) => (
                  <button
                    key={it.name}
                    type="button"
                    onClick={() => setSearch(it.name)}
                    className={`rounded-lg border px-2.5 py-1 text-left text-[11px] font-bold cursor-pointer ${
                      it.isThali
                        ? "border-amber-300 bg-amber-100/80 text-amber-950"
                        : "border-slate-200 bg-white text-slate-800 hover:border-emerald-400"
                    }`}
                  >
                    <span>{it.name}</span>{" "}
                    <span className="text-emerald-700">
                      × {Number(it.qty.toFixed(2))} {it.unit}
                    </span>{" "}
                    <span className="text-slate-500">({formatINR(it.amount)})</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-rose-900">
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1.5 text-[11px] font-black text-white">
                {selectedIds.length}
              </span>
              <span>
                {selectedIds.length} bill{selectedIds.length > 1 ? "s" : ""} selected
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setBulkDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-extrabold text-white shadow-xs hover:bg-rose-700 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Selected ({selectedIds.length})
              </button>
            </div>
          </div>
        )}

        {actionMsg && (
          <div
            className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              actionMsg.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            <span>{actionMsg.text}</span>
            <button
              type="button"
              onClick={() => setActionMsg(null)}
              className="rounded p-0.5 hover:bg-black/5 cursor-pointer"
              title="Dismiss"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-auto p-4 sm:p-6">
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-10 px-3 py-3 text-center">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAllFiltered}
                    className="h-4 w-4 rounded accent-rose-600 cursor-pointer"
                    title="Select all visible bills"
                  />
                </th>
                <th className="px-4 py-3">Bill No</th>
                <th className="px-4 py-3">Date &amp; Time</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3 text-center">Items</th>
                <th className="px-4 py-3 text-center">Mode</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Paid / Due</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((inv) => {
                const isChecked = selectedIdSet.has(inv.id);
                return (
                <tr
                  key={inv.id}
                  className={
                    isChecked
                      ? "bg-rose-50/50 hover:bg-rose-50/80"
                      : "hover:bg-slate-50/80"
                  }
                >
                  <td className="w-10 px-3 py-3 text-center">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleSelectOne(inv.id)}
                      className="h-4 w-4 rounded accent-rose-600 cursor-pointer"
                      aria-label={`Select bill ${inv.invoiceNo}`}
                    />
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-slate-900">
                    <div className="flex items-center gap-1.5">
                      <span>{inv.invoiceNo}</span>
                      {inv.docType === "ESTIMATE" && (
                        <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-sans text-[9px] font-bold text-indigo-800">
                          ESTIMATE
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {formatDateTime(inv.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">
                      {inv.customerName}
                    </div>
                    {inv.customerPhone && (
                      <div className="text-[10px] text-slate-500">
                        {inv.customerPhone}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center tabular-nums">
                    {Number(
                      inv.items.reduce((s, i) => s + i.qty, 0).toFixed(2)
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                      {inv.paymentMode}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-slate-900 tabular-nums">
                    {formatINR(inv.grandTotal)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <div className="text-emerald-700 font-semibold">
                      {formatINR(inv.paidAmount)}
                    </div>
                    {inv.dueAmount > 0 && (
                      <div className="text-[10px] font-bold text-rose-600">
                        Due: {formatINR(inv.dueAmount)}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        inv.status === "CANCELLED"
                          ? "bg-slate-100 text-slate-500"
                          : inv.paymentStatus === "PAID"
                          ? "bg-emerald-50 text-emerald-700"
                          : inv.paymentStatus === "PARTIAL"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {inv.status === "CANCELLED"
                        ? "CANCELLED"
                        : inv.paymentStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setSelectedInvoice(inv)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-emerald-500 hover:text-emerald-700 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <Printer className="h-3.5 w-3.5" />
                      </button>
                      {inv.status === "PAID" && (
                        <>
                          {inv.docType === "ESTIMATE" && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await fetch(`/api/pos/invoices/${inv.id}`, {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ action: "CONVERT_ESTIMATE" }),
                                });
                                if (res.ok) {
                                  const data = await res.json();
                                  setInvoices((prev) => [
                                    data.invoice,
                                    ...prev.map((x) =>
                                      x.id === inv.id ? { ...x, status: "CANCELLED" as const } : x
                                    ),
                                  ]);
                                  offlineSync?.updateCachedInvoices((prev) => [
                                    data.invoice,
                                    ...prev.map((x) =>
                                      x.id === inv.id ? { ...x, status: "CANCELLED" as const } : x
                                    ),
                                  ]);
                                  setSelectedInvoice(data.invoice);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                            >
                              Convert Bill
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setReturnTargetInvoice(inv);
                              setReturnModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                            title="Return or Exchange Items in this Bill"
                          >
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                            Return
                          </button>
                          <button
                            type="button"
                            onClick={() => handleVoidInvoice(inv)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-amber-50 hover:text-amber-600 cursor-pointer"
                            title="Cancel / Void Bill"
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(inv)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        title="Delete Bill Permanently"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>

          {filtered.length === 0 && (
            <div className="py-12 text-center text-sm text-slate-500">
              No bills found yet. Create your first bill on the Billing Counter!
            </div>
          )}
        </div>
      </div>

      <InvoiceReceiptModal
        invoice={selectedInvoice}
        store={store}
        onClose={() => setSelectedInvoice(null)}
      />

      <ReturnExchangeModal
        open={returnModalOpen}
        store={store}
        initialInvoice={returnTargetInvoice}
        onClose={() => {
          setReturnModalOpen(false);
          setReturnTargetInvoice(null);
        }}
      />

      <ConfirmModal
        open={Boolean(voidTarget)}
        title={voidTarget ? `Cancel Bill #${voidTarget.invoiceNo}?` : "Cancel Bill?"}
        message={
          voidTarget
            ? `Cancel bill #${voidTarget.invoiceNo} (${voidTarget.customerName})?\n\nConfirming will mark this bill CANCELLED, add all billed item quantities back into stock, and reverse any balance due.`
            : ""
        }
        confirmLabel="Yes, Cancel & Add Stock"
        variant="warning"
        busy={voiding}
        onCancel={() => {
          if (!voiding) setVoidTarget(null);
        }}
        onConfirm={confirmVoidInvoice}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete Bill #${deleteTarget.invoiceNo}?` : "Delete Bill?"}
        message={
          deleteTarget
            ? `Delete bill #${deleteTarget.invoiceNo} (${deleteTarget.customerName}) permanently?\n\nNOTE: Deleting a bill without a Product Return will NOT add items back into stock. If items were returned, please use Return or Cancel Bill first.`
            : ""
        }
        confirmLabel="Delete Bill (No Stock Add)"
        variant="danger"
        busy={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={confirmDeleteInvoice}
      />

      <ConfirmModal
        open={bulkDeleteOpen}
        title={`Delete ${selectedIds.length} Selected Bill${selectedIds.length > 1 ? "s" : ""}?`}
        message={`Permanently delete ${selectedIds.length} selected bill(s)?\n\nNOTE: Deleting bills without a Product Return will NOT add items back into product stock. Customer udhaar/billing totals will be adjusted cleanly.`}
        confirmLabel={`Yes, Delete ${selectedIds.length} Bill(s)`}
        variant="danger"
        busy={bulkDeleting}
        onCancel={() => {
          if (!bulkDeleting) setBulkDeleteOpen(false);
        }}
        onConfirm={confirmBulkDeleteInvoices}
      />
    </div>
  );
}
