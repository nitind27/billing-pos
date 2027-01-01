"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  MessageSquare,
  Plus,
  Search,
  Smartphone,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { PaymentMode } from "@prisma/client";
import type {
  CustomerLedgerSummaryDTO,
  LedgerEntryDTO,
} from "@/types/pos";
import { formatDateTime, formatINR } from "@/lib/format";
import { useOfflineSync } from "@/components/OfflineSyncProvider";
import { generateClientOpId } from "@/lib/offline-store";

interface OpenInvoiceRow {
  id: string;
  invoiceNo: string;
  grandTotal: number;
  paidAmount: number;
  dueAmount: number;
  paymentStatus: string;
  createdAt: string;
}

interface CustomerLedgerClientProps {
  initialCustomers: CustomerLedgerSummaryDTO[];
  initialSummary: {
    totalCustomers: number;
    customersWithDue: number;
    totalReceivable: number;
    totalBilled: number;
    totalPaid: number;
  };
}

export function CustomerLedgerClient({
  initialCustomers,
  initialSummary,
}: CustomerLedgerClientProps) {
  const offlineSync = useOfflineSync();
  const [customers, setCustomers] =
    useState<CustomerLedgerSummaryDTO[]>(initialCustomers);
  const [summary, setSummary] = useState(initialSummary);

  useEffect(() => {
    setCustomers(initialCustomers);
    setSummary(initialSummary);
  }, [initialCustomers, initialSummary]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<
    "ALL" | "DUE" | "SETTLED" | "FIXED" | "SUPPLIER"
  >("ALL");
  const [sortBy, setSortBy] = useState<
    "DUE_DESC" | "DUE_ASC" | "PAID_DESC" | "NAME_ASC"
  >("DUE_DESC");
  const [entryFilter, setEntryFilter] = useState<"ALL" | "CREDIT" | "DEBIT">("ALL");

  const displayedCustomers = useMemo(() => {
    const cached = offlineSync?.snapshot?.customers;
    let list = customers;
    if (cached && cached.length > 0) {
      const snapMap = new Map(cached.map((c) => [c.id, c]));
      const updated = customers.map((c) => snapMap.get(c.id) ?? c);
      if (!search.trim() && filter === "ALL") {
        const existingIds = new Set(updated.map((c) => c.id));
        const extras = cached.filter((c) => !existingIds.has(c.id));
        list = extras.length > 0 ? [...extras, ...updated] : updated;
      } else {
        list = updated;
      }
    }
    return [...list].sort((a, b) => {
      switch (sortBy) {
        case "DUE_ASC":
          return a.balanceDue - b.balanceDue || a.name.localeCompare(b.name);
        case "PAID_DESC":
          return b.totalPaid - a.totalPaid;
        case "NAME_ASC":
          return a.name.localeCompare(b.name);
        default:
          return b.balanceDue - a.balanceDue || a.name.localeCompare(b.name);
      }
    });
  }, [offlineSync, customers, search, filter, sortBy]);

  const [selectedCustomer, setSelectedCustomer] =
    useState<CustomerLedgerSummaryDTO | null>(null);
  const [entries, setEntries] = useState<LedgerEntryDTO[]>([]);
  const [openInvoices, setOpenInvoices] = useState<OpenInvoiceRow[]>([]);
  const [loadingPassbook, setLoadingPassbook] = useState(false);

  // Settle / Add Entry form inside passbook
  const [entryType, setEntryType] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [entryAmount, setEntryAmount] = useState("");
  const [entryMode, setEntryMode] = useState<PaymentMode>("CASH");
  const [entryDate, setEntryDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [entryNote, setEntryNote] = useState("");
  const [submittingEntry, setSubmittingEntry] = useState(false);
  const [sendingReminder, setSendingReminder] = useState<
    "WHATSAPP" | "SMS" | null
  >(null);
  const [entryError, setEntryError] = useState<string | null>(null);
  const [entrySuccess, setEntrySuccess] = useState<string | null>(null);
  const [lastPaymentReceipt, setLastPaymentReceipt] = useState<{
    customerName: string;
    phone: string;
    amount: number;
    mode: PaymentMode;
    dateIso: string;
    remainingDue: number;
  } | null>(null);

  async function handleSendReminder(channel: "WHATSAPP" | "SMS") {
    if (!selectedCustomer) return;
    setSendingReminder(channel);
    setEntryError(null);
    setEntrySuccess(null);
    try {
      const res = await fetch("/api/pos/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          purpose: "REMINDER",
          customerId: selectedCustomer.id,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setEntryError(data.error || `Failed to send ${channel} reminder.`);
        return;
      }
      if (data.status === "WA_LINK" && data.fallbackUrl) {
        window.open(data.fallbackUrl, "_blank", "noopener,noreferrer");
        setEntrySuccess("Opened WhatsApp reminder message.");
      } else {
        setEntrySuccess(
          `${channel} payment reminder sent via ${data.provider}!`
        );
      }
    } catch {
      setEntryError("Network error while sending reminder.");
    } finally {
      setSendingReminder(null);
    }
  }

  // Add Customer / Party Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newCustomer, setNewCustomer] = useState({
    partyType: "CUSTOMER" as "CUSTOMER" | "SUPPLIER",
    name: "",
    phone: "",
    gstin: "",
    creditLimit: "",
    isFixed: true,
    address: "",
    openingDue: "",
    note: "",
  });
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const reloadLedger = useCallback(async (qVal = search, fVal = filter) => {
    try {
      const params = new URLSearchParams();
      if (qVal.trim()) params.set("q", qVal.trim());
      if (fVal !== "ALL") params.set("filter", fVal);
      const res = await fetch(`/api/pos/ledger?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setCustomers(data.customers);
        setSummary(data.summary);
      }
    } catch {
      const cached = offlineSync?.snapshot?.customers;
      if (cached && cached.length > 0) {
        setCustomers(cached);
      }
    }
  }, [search, filter, offlineSync?.snapshot?.customers]);

  async function openPassbook(cust: CustomerLedgerSummaryDTO) {
    setSelectedCustomer(cust);
    setLoadingPassbook(true);
    setEntryError(null);
    setEntrySuccess(null);
    setLastPaymentReceipt(null);
    setEntryType("CREDIT");
    setEntryDate(new Date().toISOString().slice(0, 10));
    setEntryAmount(cust.balanceDue > 0 ? String(cust.balanceDue) : "");
    setEntryNote("");

    try {
      const res = await fetch(`/api/pos/ledger/${cust.id}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedCustomer(data.customer);
        setEntries(data.entries);
        setOpenInvoices(data.openInvoices);
      }
    } finally {
      setLoadingPassbook(false);
    }
  }

  async function handleRecordLedgerEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCustomer) return;
    setEntryError(null);
    setEntrySuccess(null);
    setSubmittingEntry(true);

    const amountNum = Number(entryAmount) || 0;
    const queueOfflinePayment = () => {
      if (entryType !== "CREDIT") {
        setEntryError(
          "Adding manual DEBIT charges requires internet. Collecting payments (CREDIT) works offline."
        );
        return;
      }
      if (amountNum <= 0) {
        setEntryError("Enter a valid payment amount.");
        return;
      }
      const nextDue = Number(
        Math.max(0, selectedCustomer.balanceDue - amountNum).toFixed(2)
      );
      const nextCust: CustomerLedgerSummaryDTO = {
        ...selectedCustomer,
        totalPaid: Number((selectedCustomer.totalPaid + amountNum).toFixed(2)),
        balanceDue: nextDue,
        updatedAt: new Date().toISOString(),
      };
      setSelectedCustomer(nextCust);
      setCustomers((prev) =>
        prev.map((c) => (c.id === nextCust.id ? nextCust : c))
      );
      offlineSync?.updateCachedCustomers((prev) =>
        prev.map((c) => (c.id === nextCust.id ? nextCust : c))
      );
      offlineSync?.enqueueOp({
        type: "LEDGER_PAYMENT",
        label: `Payment ${formatINR(amountNum)} • ${selectedCustomer.name}`,
        payload: {
          customerId: selectedCustomer.id,
          amount: amountNum,
          paymentMode: entryMode,
          note: entryNote,
        },
      });
      setEntrySuccess(
        `Offline: Payment of ${formatINR(amountNum)} recorded & queued for sync ✓`
      );
      setEntryAmount("");
      setEntryNote("");
    };

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        queueOfflinePayment();
        return;
      }

      const res = await fetch(`/api/pos/ledger/${selectedCustomer.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: entryType,
          amount: amountNum,
          paymentMode: entryMode,
          note: entryNote,
          paymentDate: entryDate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEntryError(data.error || "Failed to record transaction.");
        return;
      }

      const settledMsg =
        data.customer?.balanceDue <= 0
          ? `Payment Done ✓ ${formatINR(amountNum)} received · Account Settled!`
          : `Payment Done ✓ ${formatINR(amountNum)} received · Due: ${formatINR(data.customer?.balanceDue ?? 0)}`;
      setEntrySuccess(
        entryType === "CREDIT"
          ? settledMsg
          : `Credit charge of ${formatINR(amountNum)} added.`
      );
      if (entryType === "CREDIT") {
        setLastPaymentReceipt({
          customerName: selectedCustomer.name,
          phone: selectedCustomer.phone,
          amount: amountNum,
          mode: entryMode,
          dateIso: entryDate || new Date().toISOString().slice(0, 10),
          remainingDue: Number(data.customer?.balanceDue ?? 0),
        });
      } else {
        setLastPaymentReceipt(null);
      }
      setEntryAmount("");
      setEntryNote("");

      // Refresh passbook & list without page reload
      setSelectedCustomer(data.customer);
      await reloadLedger(search, filter);
      const passRes = await fetch(`/api/pos/ledger/${data.customer.id}`);
      if (passRes.ok) {
        const passData = await passRes.json();
        setSelectedCustomer(passData.customer);
        setEntries(passData.entries);
        setOpenInvoices(passData.openInvoices);
      }
    } catch {
      queueOfflinePayment();
    } finally {
      setSubmittingEntry(false);
    }
  }

  async function handleCreateCustomer(e: React.FormEvent) {
    e.preventDefault();
    setAddError(null);
    setAddingCustomer(true);

    const queueOfflineCustomer = () => {
      if (!newCustomer.phone.trim()) {
        setAddError("Customer phone number is required.");
        return;
      }
      const localId = generateClientOpId("offline_cust");
      const openingDue = Math.max(0, Number(newCustomer.openingDue) || 0);
      const localCustomer: CustomerLedgerSummaryDTO = {
        id: localId,
        partyType: newCustomer.partyType,
        name: newCustomer.name.trim() || "Customer",
        phone: newCustomer.phone.trim(),
        gstin: newCustomer.gstin.trim().toUpperCase() || null,
        address: newCustomer.address.trim() || null,
        creditLimit: Math.max(0, Number(newCustomer.creditLimit) || 0),
        isFixed: newCustomer.isFixed,
        notes: newCustomer.note.trim() || null,
        totalBilled: openingDue,
        totalPaid: 0,
        balanceDue: openingDue,
        updatedAt: new Date().toISOString(),
        _count: { invoices: 0, ledgerEntries: openingDue > 0 ? 1 : 0 },
      };
      setCustomers((prev) => [localCustomer, ...prev]);
      offlineSync?.updateCachedCustomers((prev) => [localCustomer, ...prev]);
      offlineSync?.enqueueOp({
        type: "CUSTOMER_CREATE",
        label: `New Customer • ${localCustomer.name}`,
        payload: {
          localId,
          name: localCustomer.name,
          phone: localCustomer.phone,
          address: localCustomer.address,
          openingDue,
          note: newCustomer.note || "Opening balance entry",
        },
      });
      setAddModalOpen(false);
      setNewCustomer({
        partyType: "CUSTOMER",
        name: "",
        phone: "",
        gstin: "",
        creditLimit: "",
        isFixed: true,
        address: "",
        openingDue: "",
        note: "",
      });
      setSelectedCustomer(localCustomer);
      setEntries([]);
      setOpenInvoices([]);
    };

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        queueOfflineCustomer();
        return;
      }

      const res = await fetch("/api/pos/ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partyType: newCustomer.partyType,
          name: newCustomer.name,
          phone: newCustomer.phone,
          gstin: newCustomer.gstin,
          creditLimit: Number(newCustomer.creditLimit) || 0,
          isFixed: newCustomer.isFixed,
          address: newCustomer.address,
          openingDue: Number(newCustomer.openingDue) || 0,
          note: newCustomer.note || "Opening balance entry",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAddError(data.error || "Failed to add customer.");
        return;
      }
      setAddModalOpen(false);
      setNewCustomer({
        partyType: "CUSTOMER",
        name: "",
        phone: "",
        gstin: "",
        creditLimit: "",
        isFixed: true,
        address: "",
        openingDue: "",
        note: "",
      });
      await reloadLedger(search, filter);
      await openPassbook(data.customer);
    } catch {
      queueOfflineCustomer();
    } finally {
      setAddingCustomer(false);
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header & KPIs */}
      <div className="shrink-0 space-y-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Customer Credit &amp; Settlement Ledger
            </h1>
            <p className="text-xs text-slate-500">
              Track customer balances due, partial payments, and receive cash or UPI settlements in real time
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <UserPlus className="h-4 w-4" />
            Add Customer Account
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
            <div className="flex items-center justify-between text-[11px] font-semibold text-rose-700">
              <span>Total Receivable Due</span>
              <Wallet className="h-4 w-4" />
            </div>
            <div className="mt-1 text-xl font-extrabold text-rose-800 tabular-nums">
              {formatINR(summary.totalReceivable)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>Accounts With Due</span>
              <Users className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">
              {summary.customersWithDue} / {summary.totalCustomers}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-semibold text-slate-500">
              Total Billed Volume
            </div>
            <div className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">
              {formatINR(summary.totalBilled)}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
            <div className="text-[11px] font-semibold text-emerald-700">
              Total Collected
            </div>
            <div className="mt-1 text-xl font-extrabold text-emerald-800 tabular-nums">
              {formatINR(summary.totalPaid)}
            </div>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[140px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                const v = e.target.value;
                setSearch(v);
                reloadLedger(v, filter);
              }}
              placeholder="Search customer by name or mobile number..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                { key: "ALL", label: "All Parties" },
                { key: "FIXED", label: "Fixed Customers" },
                { key: "SUPPLIER", label: "Suppliers" },
                { key: "DUE", label: "Balance Due" },
                { key: "SETTLED", label: "Settled" },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => {
                  setFilter(f.key);
                  reloadLedger(search, f.key);
                }}
                className={`rounded-lg px-3 py-2 font-semibold transition cursor-pointer ${
                  filter === f.key
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {f.label}
              </button>
            ))}

            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as "DUE_DESC" | "DUE_ASC" | "PAID_DESC" | "NAME_ASC"
                )
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600"
            >
              <option value="DUE_DESC">Sort: Highest Due</option>
              <option value="DUE_ASC">Sort: Lowest Due</option>
              <option value="PAID_DESC">Sort: Paid High → Low</option>
              <option value="NAME_ASC">Sort: Name A → Z</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Split: Customer List + Passbook Panel */}
      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3 text-center">Bills</th>
                  <th className="px-4 py-3 text-right">Total Billed</th>
                  <th className="px-4 py-3 text-right">Total Paid</th>
                  <th className="px-4 py-3 text-right">Balance Due</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedCustomers.map((c) => {
                  const isSelected = selectedCustomer?.id === c.id;
                  return (
                    <tr
                      key={c.id}
                      onClick={() => openPassbook(c)}
                      className={`cursor-pointer transition ${
                        isSelected ? "bg-emerald-50/70" : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{c.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {c.phone}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center tabular-nums text-slate-600">
                        {c._count?.invoices ?? 0}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                        {formatINR(c.totalBilled)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-emerald-700 font-medium">
                        {formatINR(c.totalPaid)}
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold tabular-nums">
                        {c.balanceDue <= 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />
                            Payment Done
                          </span>
                        ) : (
                          <span className="text-rose-600">
                            {formatINR(c.balanceDue)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openPassbook(c);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-emerald-500 hover:text-emerald-700 cursor-pointer"
                        >
                          {c.balanceDue > 0 ? "Settle / Receive" : "View Passbook"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {customers.length === 0 && (
              <div className="py-12 text-center text-sm text-slate-500">
                No customer accounts found. Create a Credit / Partial bill on the
                Billing Counter or click &ldquo;Add Customer Account&rdquo;.
              </div>
            )}
          </div>
        </div>

        {/* Right Customer Passbook & Settlement Drawer */}
        {selectedCustomer && (
          <aside className="flex w-full max-w-md shrink-0 flex-col border-l border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
              <div className="flex items-center gap-2 min-w-0">
                <BookOpen className="h-5 w-5 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold">
                    {selectedCustomer.name}
                  </h2>
                  <p className="text-[11px] text-slate-300">
                    {selectedCustomer.phone} · Due:{" "}
                    <strong className="text-amber-300">
                      {formatINR(selectedCustomer.balanceDue)}
                    </strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {selectedCustomer.balanceDue > 0 && (
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-indigo-50/60 px-3.5 py-2 text-[11px]">
                <span className="font-semibold text-indigo-900">
                  Send Payment Reminder:
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={sendingReminder !== null}
                    onClick={() => handleSendReminder("WHATSAPP")}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2 py-1 font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer disabled:opacity-60"
                  >
                    <MessageSquare className="h-3 w-3" />
                    {sendingReminder === "WHATSAPP" ? "..." : "WhatsApp"}
                  </button>
                  <button
                    type="button"
                    disabled={sendingReminder !== null}
                    onClick={() => handleSendReminder("SMS")}
                    className="inline-flex items-center gap-1 rounded-md border border-indigo-300 bg-white px-2 py-1 font-bold text-indigo-700 hover:bg-indigo-50 cursor-pointer disabled:opacity-60"
                  >
                    <Smartphone className="h-3 w-3" />
                    {sendingReminder === "SMS" ? "..." : "SMS"}
                  </button>
                </div>
              </div>
            )}

            {/* Receive Payment / Add Charge Form */}
            <form
              onSubmit={handleRecordLedgerEntry}
              className="shrink-0 space-y-2.5 border-b border-slate-200 bg-slate-50 p-3.5 text-xs"
            >
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setEntryType("CREDIT")}
                  className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 font-bold cursor-pointer ${
                    entryType === "CREDIT"
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-slate-300 bg-white text-slate-700"
                  }`}
                >
                  <ArrowDownLeft className="h-3.5 w-3.5" />
                  Receive Payment
                </button>
                <button
                  type="button"
                  onClick={() => setEntryType("DEBIT")}
                  className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 font-bold cursor-pointer ${
                    entryType === "DEBIT"
                      ? "border-rose-600 bg-rose-600 text-white"
                      : "border-slate-300 bg-white text-slate-700"
                  }`}
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  Add Credit Due
                </button>
              </div>

              {entryError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-rose-700">
                  {entryError}
                </div>
              )}
              {entrySuccess && (
                <div className="space-y-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 font-semibold text-emerald-900">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{entrySuccess}</span>
                  </div>
                  {lastPaymentReceipt && (
                    <div className="flex items-center justify-between gap-2 border-t border-emerald-200 pt-1.5 text-[11px] font-medium text-emerald-800">
                      <span>
                        Date: <strong>{lastPaymentReceipt.dateIso}</strong> · Mode:{" "}
                        <strong>{lastPaymentReceipt.mode}</strong>
                      </span>
                      {lastPaymentReceipt.phone && (
                        <button
                          type="button"
                          onClick={() => {
                            const digits = lastPaymentReceipt.phone.replace(/\D/g, "");
                            const waNum =
                              digits.length === 10 ? `91${digits}` : digits;
                            const msg = `Payment Done ✓ Thank you ${lastPaymentReceipt.customerName}! Received ${formatINR(lastPaymentReceipt.amount)} (${lastPaymentReceipt.mode}) on ${lastPaymentReceipt.dateIso}. Remaining Balance: ${formatINR(lastPaymentReceipt.remainingDue)}.`;
                            window.open(
                              `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`,
                              "_blank",
                              "noopener,noreferrer"
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          <MessageSquare className="h-3 w-3" />
                          Send Receipt
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  required
                  min={1}
                  step="0.01"
                  value={entryAmount}
                  onChange={(e) => setEntryAmount(e.target.value)}
                  placeholder="Amount (₹)"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-bold outline-none focus:border-emerald-600"
                />
                {entryType === "CREDIT" ? (
                  <select
                    value={entryMode}
                    onChange={(e) =>
                      setEntryMode(e.target.value as PaymentMode)
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-semibold outline-none"
                  >
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="CARD">Card</option>
                  </select>
                ) : (
                  <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 px-2 text-[10px] font-semibold text-slate-500">
                    Added to Due
                  </div>
                )}
                <input
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-[11px] font-semibold text-slate-700 outline-none focus:border-emerald-600"
                  title="Payment / Entry Date"
                />
              </div>

              {entryType === "CREDIT" && selectedCustomer.balanceDue > 0 && (
                <div className="flex items-center gap-1.5 text-[10px]">
                  <span className="text-slate-500">Quick fill:</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEntryAmount(
                        String(Number((selectedCustomer.balanceDue / 2).toFixed(2)))
                      )
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-0.5 font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    50% Half ({formatINR(selectedCustomer.balanceDue / 2)})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEntryAmount(String(selectedCustomer.balanceDue))
                    }
                    className="rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                  >
                    Full ({formatINR(selectedCustomer.balanceDue)})
                  </button>
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={entryNote}
                  onChange={(e) => setEntryNote(e.target.value)}
                  placeholder="Reference note (optional)"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-emerald-600"
                />
                <button
                  type="submit"
                  disabled={submittingEntry}
                  className={`rounded-lg px-4 py-1.5 font-bold text-white cursor-pointer disabled:opacity-60 ${
                    entryType === "CREDIT"
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : "bg-rose-600 hover:bg-rose-700"
                  }`}
                >
                  {submittingEntry ? "Saving..." : "Save"}
                </button>
              </div>
            </form>

            {/* Open Partial / Due Bills */}
            {openInvoices.length > 0 && (
              <div className="shrink-0 border-b border-slate-200 bg-amber-50/60 px-3.5 py-2 text-[11px]">
                <div className="font-bold text-amber-900 mb-1">
                  Open Credit Invoices ({openInvoices.length})
                </div>
                <div className="space-y-1 max-h-24 overflow-y-auto">
                  {openInvoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between text-slate-700"
                    >
                      <span className="font-mono font-semibold">
                        {inv.invoiceNo}
                      </span>
                      <span className="tabular-nums">
                        Paid {formatINR(inv.paidAmount)} ·{" "}
                        <strong className="text-rose-700">
                          Due {formatINR(inv.dueAmount)}
                        </strong>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Passbook Entry Filter + List */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3.5 py-2 text-[11px]">
              <span className="font-bold text-slate-600">
                Passbook ({entries.length})
              </span>
              <div className="flex gap-1">
                {(
                  [
                    { key: "ALL", label: "All" },
                    { key: "CREDIT", label: "Payments ✓" },
                    { key: "DEBIT", label: "Udhaar Bills" },
                  ] as const
                ).map((ef) => (
                  <button
                    key={ef.key}
                    type="button"
                    onClick={() => setEntryFilter(ef.key)}
                    className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer ${
                      entryFilter === ef.key
                        ? "bg-slate-900 text-white"
                        : "bg-white text-slate-600 border border-slate-200"
                    }`}
                  >
                    {ef.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-3.5">
              {loadingPassbook ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Loading passbook...
                </div>
              ) : entries.filter(
                  (e) => entryFilter === "ALL" || e.type === entryFilter
                ).length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No ledger transactions found.
                </div>
              ) : (
                entries
                  .filter((e) => entryFilter === "ALL" || e.type === entryFilter)
                  .map((e) => (
                    <div
                      key={e.id}
                      className="flex items-center justify-between py-2.5 text-xs"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                              e.type === "CREDIT"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-rose-100 text-rose-700"
                            }`}
                          >
                            {e.type === "CREDIT" ? "PAYMENT DONE" : "UDHAAR DUE"}
                          </span>
                          <span className="truncate">
                            {e.note || (e.type === "DEBIT" ? "Bill Due" : "Payment Received")}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-500">
                          {formatDateTime(e.createdAt)} · {e.paymentMode}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`font-bold tabular-nums ${
                            e.type === "CREDIT"
                              ? "text-emerald-700"
                              : "text-rose-600"
                          }`}
                        >
                          {e.type === "CREDIT" ? "-" : "+"}
                          {formatINR(e.amount)}
                        </div>
                        <div
                          className={`text-[10px] tabular-nums ${
                            e.balanceAfter <= 0
                              ? "font-semibold text-emerald-700"
                              : "text-slate-400"
                          }`}
                        >
                          {e.balanceAfter <= 0
                            ? "Settled ✓"
                            : `Bal: ${formatINR(e.balanceAfter)}`}
                        </div>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Add Customer Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-bold">Add Fixed Customer / Supplier Account</h3>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCustomer} className="space-y-3 p-5 text-xs">
              {addError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                  {addError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                {(["CUSTOMER", "SUPPLIER"] as const).map((pt) => (
                  <button
                    key={pt}
                    type="button"
                    onClick={() =>
                      setNewCustomer((c) => ({ ...c, partyType: pt }))
                    }
                    className={`rounded-lg border py-2 font-bold cursor-pointer ${
                      newCustomer.partyType === pt
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    {pt === "CUSTOMER" ? "Fixed Customer" : "Supplier / Party"}
                  </button>
                ))}
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Party Name *
                </label>
                <input
                  required
                  value={newCustomer.name}
                  onChange={(e) =>
                    setNewCustomer((c) => ({ ...c, name: e.target.value }))
                  }
                  placeholder="Full name / Shop name"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Mobile Number *
                  </label>
                  <input
                    required
                    value={newCustomer.phone}
                    onChange={(e) =>
                      setNewCustomer((c) => ({ ...c, phone: e.target.value }))
                    }
                    placeholder="10-digit mobile"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Customer GSTIN (B2B)
                  </label>
                  <input
                    value={newCustomer.gstin}
                    onChange={(e) =>
                      setNewCustomer((c) => ({
                        ...c,
                        gstin: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="Optional GSTIN"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase outline-none focus:border-emerald-600"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Opening Due (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={newCustomer.openingDue}
                    onChange={(e) =>
                      setNewCustomer((c) => ({ ...c, openingDue: e.target.value }))
                    }
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Credit Limit (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="100"
                    value={newCustomer.creditLimit}
                    onChange={(e) =>
                      setNewCustomer((c) => ({ ...c, creditLimit: e.target.value }))
                    }
                    placeholder="0 = Unlimited"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Address / Note
                </label>
                <input
                  value={newCustomer.address}
                  onChange={(e) =>
                    setNewCustomer((c) => ({ ...c, address: e.target.value }))
                  }
                  placeholder="Optional"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingCustomer}
                  className="rounded-xl bg-emerald-600 px-5 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {addingCustomer ? "Saving..." : "Create Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
