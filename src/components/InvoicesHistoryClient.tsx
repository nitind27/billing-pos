"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowLeftRight, Ban, BookOpen, Eye, Printer, RefreshCw, Search, Trash2 } from "lucide-react";
import type { InvoiceDTO, StoreDTO } from "@/types/pos";
import { formatDateTime, formatINR } from "@/lib/format";
import { InvoiceReceiptModal } from "@/components/InvoiceReceiptModal";
import { ReturnExchangeModal } from "@/components/ReturnExchangeModal";
import { ConfirmModal } from "@/components/ConfirmModal";

import { useOfflineSync } from "@/components/OfflineSyncProvider";

interface InvoicesHistoryClientProps {
  store: StoreDTO;
  initialInvoices: InvoiceDTO[];
}

export function InvoicesHistoryClient({
  store,
  initialInvoices,
}: InvoicesHistoryClientProps) {
  const offlineSync = useOfflineSync();
  const [invoices, setInvoices] = useState<InvoiceDTO[]>(initialInvoices);
  const [search, setSearch] = useState("");
  const [modeFilter, setModeFilter] = useState("ALL");
  const [payStatusFilter, setPayStatusFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [refreshing, setRefreshing] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [deletedIds, setDeletedIds] = useState<string[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceDTO | null>(
    null
  );
  const [returnTargetInvoice, setReturnTargetInvoice] =
    useState<InvoiceDTO | null>(null);
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<InvoiceDTO | null>(null);
  const [voiding, setVoiding] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<InvoiceDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const mergedInvoices = useMemo(() => {
    const deletedSet = new Set(deletedIds);
    const byId = new Map<string, InvoiceDTO>();
    const cached = offlineSync?.snapshot?.invoices ?? [];
    for (const inv of cached) {
      if (!deletedSet.has(inv.id)) {
        byId.set(inv.id, inv);
      }
    }
    // Live state always wins over stale offline snapshot cache
    for (const inv of invoices) {
      if (!deletedSet.has(inv.id)) {
        byId.set(inv.id, inv);
      }
    }
    return Array.from(byId.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [invoices, offlineSync?.snapshot?.invoices, deletedIds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mergedInvoices.filter((inv) => {
      if (modeFilter !== "ALL" && inv.paymentMode !== modeFilter) return false;
      if (statusFilter === "CANCELLED") {
        if (inv.status !== "CANCELLED") return false;
      } else if (statusFilter === "ACTIVE") {
        if (inv.status === "CANCELLED") return false;
      }
      if (payStatusFilter !== "ALL" && inv.paymentStatus !== payStatusFilter)
        return false;
      if (!q) return true;
      return (
        inv.invoiceNo.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        (inv.customerPhone ?? "").toLowerCase().includes(q)
      );
    });
  }, [mergedInvoices, search, modeFilter, payStatusFilter, statusFilter]);

  async function refreshLiveInvoices() {
    setRefreshing(true);
    setActionMsg(null);
    try {
      const res = await fetch("/api/pos/invoices", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionMsg({
          ok: false,
          text: data.error || "Could not refresh bills list.",
        });
        return;
      }
      const fresh: InvoiceDTO[] = data.invoices ?? [];
      setInvoices(fresh);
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
      setInvoices((prev) => prev.filter((i) => i.id !== target.id));
      offlineSync?.updateCachedInvoices((prev) =>
        prev.filter((i) => i.id !== target.id)
      );
      if (selectedInvoice?.id === target.id) setSelectedInvoice(null);
      setActionMsg({
        ok: true,
        text: `Bill #${target.invoiceNo} deleted permanently ✓`,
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

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="shrink-0 space-y-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Bills &amp; Invoices History
            </h1>
            <p className="text-xs text-slate-500">
              View, reprint 80mm thermal / A4 tax invoices, check partial payments, or cancel bills
            </p>
          </div>
          <div className="flex items-center gap-3">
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

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Bill No, customer name, or phone..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
            />
          </div>

          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          >
            <option value="ALL">All Modes</option>
            <option value="CASH">Cash</option>
            <option value="UPI">UPI</option>
            <option value="CARD">Card</option>
            <option value="SPLIT">Split</option>
            <option value="CREDIT">Credit</option>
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

        {actionMsg && (
          <div
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              actionMsg.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {actionMsg.text}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-auto p-4 sm:p-6">
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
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
              {filtered.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/80">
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
              ))}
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
            ? `Cancel bill #${voidTarget.invoiceNo} (${voidTarget.customerName})?\n\nThis will mark the bill CANCELLED, restore item stock, and reverse any balance due.`
            : ""
        }
        confirmLabel="Cancel Bill"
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
            ? `Permanently delete bill #${deleteTarget.invoiceNo} (${deleteTarget.customerName})?\n\n${
                deleteTarget.status === "CANCELLED"
                  ? "This cancelled bill record will be removed permanently."
                  : "Stock quantities and any pending customer balance will be restored before removing this bill."
              }`
            : ""
        }
        confirmLabel="Delete Bill"
        variant="danger"
        busy={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={confirmDeleteInvoice}
      />
    </div>
  );
}
