"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  ShoppingBag,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";
import type { DiningTableDTO, KitchenOrderDTO, ProductDTO } from "@/types/pos";
import { formatDateTime, formatINR } from "@/lib/format";
import { ConfirmModal } from "@/components/ConfirmModal";
import { subscribeStoreRealtime } from "@/components/StoreRealtimeBridge";

interface LiveOrdersListClientProps {
  initialOrders: KitchenOrderDTO[];
  initialTables: DiningTableDTO[];
  catalogProducts: ProductDTO[];
  userRole: string;
}

export function LiveOrdersListClient({
  initialOrders,
  initialTables,
  catalogProducts,
  userRole,
}: LiveOrdersListClientProps) {
  const isChef = userRole === "CHEF";
  const isWaiter = userRole === "WAITER";
  const canSettleOrCreate = !isChef && !isWaiter;

  const [orders, setOrders] = useState<KitchenOrderDTO[]>(initialOrders);
  const [tables, setTables] = useState<DiningTableDTO[]>(initialTables);
  const [search, setSearch] = useState("");
  const [tableFilter, setTableFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<
    "ACTIVE" | "ALL" | "PREPARING" | "READY" | "SERVED" | "CANCELLED"
  >("ACTIVE");
  const [channelFilter, setChannelFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState<"TODAY" | "ALL">("TODAY");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<KitchenOrderDTO | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [newChannel, setNewChannel] = useState<
    "SWIGGY" | "ZOMATO" | "WHATSAPP" | "DIRECT"
  >("DIRECT");
  const [newType, setNewType] = useState<"DELIVERY" | "TAKEAWAY" | "ONLINE">(
    "TAKEAWAY"
  );
  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [address, setAddress] = useState("");
  const [selectedProdId, setSelectedProdId] = useState(
    catalogProducts[0]?.id ?? ""
  );
  const [qty, setQty] = useState("1");

  const refresh = useCallback(async (clearNotice = false) => {
    setLoading(true);
    if (clearNotice) setMsg(null);
    try {
      const [kRes, tRes] = await Promise.all([
        fetch("/api/pos/kots", { cache: "no-store" }),
        fetch("/api/pos/tables", { cache: "no-store" }),
      ]);
      if (kRes.ok) {
        const kd = await kRes.json();
        if (Array.isArray(kd.orders)) setOrders(kd.orders);
      }
      if (tRes.ok) {
        const td = await tRes.json();
        if (Array.isArray(td.tables)) setTables(td.tables);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setOrders(initialOrders);
    setTables(initialTables);
  }, [initialOrders, initialTables]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 8000);
    const unsubscribe = subscribeStoreRealtime((ev) => {
      if (!ev.type || ev.type === "order" || ev.type === "table" || ev.type === "bill" || ev.type === "sync") {
        void refresh();
      }
    });
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, [refresh]);

  const tableOptions = useMemo(() => {
    const names = new Set<string>();
    for (const t of tables) {
      if (t.tableName?.trim()) names.add(t.tableName.trim());
    }
    for (const o of orders) {
      if (o.tableName?.trim()) names.add(o.tableName.trim());
    }
    return Array.from(names).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true })
    );
  }, [tables, orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();

    return orders.filter((o) => {
      if (dateFilter === "TODAY") {
        if (new Date(o.createdAt).getTime() < todayStart) return false;
      }

      const isSettled = Boolean(o.invoiceId) || o.status === "SERVED";
      if (statusFilter === "ACTIVE") {
        if (o.status === "CANCELLED" || isSettled) return false;
      } else if (statusFilter === "SERVED") {
        if (!isSettled) return false;
      } else if (statusFilter !== "ALL") {
        if (o.status !== statusFilter) return false;
      }

      if (tableFilter === "NO_TABLE") {
        if (o.tableName && o.tableName.trim() !== "") return false;
      } else if (tableFilter !== "ALL") {
        if ((o.tableName ?? "").trim() !== tableFilter) return false;
      }

      if (channelFilter === "DINE_IN") {
        if (o.orderType !== "DINE_IN") return false;
      } else if (channelFilter === "TAKEAWAY") {
        if (o.orderType !== "TAKEAWAY") return false;
      } else if (channelFilter === "ONLINE") {
        if (o.channel === "COUNTER" && o.orderType === "DINE_IN") return false;
      }

      if (!q) return true;
      return (
        o.customerName.toLowerCase().includes(q) ||
        (o.customerPhone ?? "").toLowerCase().includes(q) ||
        (o.tableName ?? "").toLowerCase().includes(q) ||
        o.kotNo.toLowerCase().includes(q) ||
        o.items.some((i) => i.productName.toLowerCase().includes(q))
      );
    });
  }, [orders, search, tableFilter, statusFilter, channelFilter, dateFilter]);

  const metrics = useMemo(() => {
    const active = orders.filter(
      (o) => o.status !== "CANCELLED" && o.status !== "SERVED" && !o.invoiceId
    );
    const preparing = active.filter((o) => o.status === "PREPARING").length;
    const ready = active.filter((o) => o.status === "READY").length;
    const settledCount = orders.filter(
      (o) => o.status === "SERVED" || Boolean(o.invoiceId)
    ).length;
    const pendingValue = active.reduce((s, o) => s + o.totalAmount, 0);
    return {
      activeCount: active.length,
      preparing,
      ready,
      settledCount,
      pendingValue,
    };
  }, [orders]);

  async function updateStatus(id: string, status: KitchenOrderDTO["status"]) {
    setBusyId(id);
    try {
      const res = await fetch("/api/pos/kots", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (res.ok) {
        setMsg({ ok: true, text: `Order updated to ${status} ✓` });
        await refresh();
      }
    } finally {
      setBusyId(null);
      setCancelTarget(null);
    }
  }

  async function settleOrderToBill(
    order: KitchenOrderDTO,
    mode: "CASH" | "UPI" | "CARD"
  ) {
    setBusyId(order.id);
    try {
      const res = await fetch("/api/pos/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          docType: "TAX_INVOICE",
          orderType:
            order.channel !== "COUNTER" ? order.channel : order.orderType,
          kotId: order.id,
          kotNo: order.kotNo,
          tableId: order.tableId,
          tableName: order.tableName,
          customerName: order.customerName || `${order.channel} Guest`,
          customerPhone: order.customerPhone,
          paymentMode: mode,
          cashPaid: mode === "CASH" ? order.totalAmount : 0,
          upiPaid: mode === "UPI" ? order.totalAmount : 0,
          cardPaid: mode === "CARD" ? order.totalAmount : 0,
          items: order.items.map((i) => ({
            productId: i.productId,
            productName: i.productName,
            unit: i.unit,
            unitPrice: i.unitPrice,
            gstRate: i.gstRate,
            qty: i.qty,
            discountPct: 0,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setMsg({
          ok: true,
          text: `Payment Done (${mode}) · ${order.customerName} -> Bill ${data.invoice?.invoiceNo ?? "PAID"} ✓`,
        });
        await refresh();
      } else {
        setMsg({ ok: false, text: data.error || "Could not settle order." });
      }
    } finally {
      setBusyId(null);
    }
  }

  async function createNewOrder() {
    const prod = catalogProducts.find((p) => p.id === selectedProdId);
    if (!prod) return;
    const res = await fetch("/api/pos/kots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderType: newType,
        channel: newChannel,
        customerName: custName.trim() || `${newChannel} Guest`,
        customerPhone: custPhone.trim() || undefined,
        deliveryAddress: address.trim() || undefined,
        items: [
          {
            productId: prod.id,
            productName: prod.name,
            unit: prod.unit,
            unitPrice: prod.sellingPrice,
            gstRate: prod.gstRate,
            qty: Number(qty) || 1,
          },
        ],
      }),
    });
    if (res.ok) {
      setNewOrderOpen(false);
      setCustName("");
      setCustPhone("");
      setAddress("");
      setMsg({ ok: true, text: "New incoming order added to Live Orders ✓" });
      await refresh();
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#F4F6F9]">
      {/* Header */}
      <div className="shrink-0 space-y-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
              <ShoppingBag className="h-5 w-5 text-emerald-600" />
              Live Incoming Orders List
            </h1>
            <p className="text-xs text-slate-500">
              Table orders, Waiter KOTs, Takeaway &amp; Online orders — Name aur Table No. filter ke saath live auto-update
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/pos/tables"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-emerald-500"
            >
              <UtensilsCrossed className="h-3.5 w-3.5" />
              Tables View
            </Link>
            <Link
              href="/pos/invoices?range=TODAY"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-emerald-500"
            >
              <ReceiptText className="h-3.5 w-3.5" />
              Today Bills
            </Link>
            <button
              type="button"
              onClick={() => void refresh(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            {canSettleOrCreate && (
              <button
                type="button"
                onClick={() => setNewOrderOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                New Takeaway / Online
              </button>
            )}
          </div>
        </div>

        {/* Summary KPI Bar */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2">
            <div className="text-[10px] font-bold uppercase text-amber-800">
              Active Open Orders
            </div>
            <div className="text-base font-black text-amber-950 tabular-nums">
              {metrics.activeCount}
            </div>
          </div>
          <div className="rounded-xl border border-orange-200 bg-orange-50/70 px-3 py-2">
            <div className="text-[10px] font-bold uppercase text-orange-800">
              Preparing (Kitchen)
            </div>
            <div className="text-base font-black text-orange-950 tabular-nums">
              {metrics.preparing}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2">
            <div className="text-[10px] font-bold uppercase text-emerald-800">
              Ready to Serve
            </div>
            <div className="text-base font-black text-emerald-900 tabular-nums">
              {metrics.ready}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[10px] font-bold uppercase text-slate-500">
              Pending Counter Value
            </div>
            <div className="text-base font-black text-slate-900 tabular-nums">
              {formatINR(metrics.pendingValue)}
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2">
            <div className="text-[10px] font-bold uppercase text-indigo-800">
              Settled / Paid
            </div>
            <div className="text-base font-black text-indigo-950 tabular-nums">
              {metrics.settledCount}
            </div>
          </div>
        </div>

        {/* Direct Filters: Name Search + Table # + Status + Channel + Date */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Customer Name, Phone, Table No, KOT #, or Dish..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
            />
          </div>

          <select
            value={tableFilter}
            onChange={(e) => setTableFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 outline-none"
          >
            <option value="ALL">All Tables &amp; Counters</option>
            <option value="NO_TABLE">Takeaway / Delivery Only</option>
            {tableOptions.map((t) => (
              <option key={t} value={t}>
                Table: {t}
              </option>
            ))}
          </select>

          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none"
          >
            <option value="ALL">All Channels</option>
            <option value="DINE_IN">Dine-In (Tables)</option>
            <option value="TAKEAWAY">Takeaway</option>
            <option value="ONLINE">Online / App / Delivery</option>
          </select>

          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as "TODAY" | "ALL")}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none"
          >
            <option value="TODAY">Today Orders</option>
            <option value="ALL">All History</option>
          </select>
        </div>

        {/* Status Pills */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              { key: "ACTIVE", label: "Active / Open" },
              { key: "PREPARING", label: "Preparing" },
              { key: "READY", label: "Ready" },
              { key: "SERVED", label: "Paid / Settled" },
              { key: "CANCELLED", label: "Cancelled" },
              { key: "ALL", label: "All Orders" },
            ] as const
          ).map((st) => (
            <button
              key={st.key}
              type="button"
              onClick={() => setStatusFilter(st.key)}
              className={`rounded-lg px-3 py-1 font-bold cursor-pointer ${
                statusFilter === st.key
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {st.label}
            </button>
          ))}
          <span className="ml-auto text-xs font-semibold text-slate-500">
            Showing {filteredOrders.length} orders
          </span>
        </div>

        {msg && (
          <div
            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${
              msg.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            <span>{msg.text}</span>
            <button
              type="button"
              onClick={() => setMsg(null)}
              className="rounded p-0.5 hover:bg-black/5 cursor-pointer"
              title="Dismiss"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {/* Orders List Table / Cards */}
      <div className="flex-1 overflow-auto p-4 sm:p-6">
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Order / KOT #</th>
                <th className="px-4 py-3">Table / Channel</th>
                <th className="px-4 py-3">Customer Name</th>
                <th className="px-4 py-3">Items Ordered</th>
                {!isChef && <th className="px-4 py-3 text-right">Amount</th>}
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Quick Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.map((o) => {
                const isSettled = Boolean(o.invoiceId) || o.status === "SERVED";
                const isCancelled = o.status === "CANCELLED";
                return (
                  <tr key={o.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-mono font-extrabold text-slate-900">
                        {o.kotNo}
                      </div>
                      <div className="flex items-center gap-1 text-[10.5px] text-slate-500">
                        <Clock className="h-3 w-3" />
                        {formatDateTime(o.createdAt)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {o.tableName ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900">
                          <UtensilsCrossed className="h-3 w-3" />
                          {o.tableName}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-extrabold text-indigo-800">
                          {o.channel} · {o.orderType}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">
                        {o.customerName}
                      </div>
                      {o.customerPhone && (
                        <div className="text-[10.5px] text-slate-500">
                          {o.customerPhone}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <div className="font-semibold text-slate-800">
                        {o.items
                          .map((i) => `${i.qty}× ${i.productName}`)
                          .join(", ")}
                      </div>
                      {o.notes && (
                        <div className="text-[10px] text-slate-500 truncate">
                          Note: {o.notes}
                        </div>
                      )}
                    </td>
                    {!isChef && (
                      <td className="px-4 py-3 text-right font-black text-slate-900 tabular-nums">
                        {formatINR(o.totalAmount)}
                      </td>
                    )}
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          isCancelled
                            ? "bg-rose-100 text-rose-700"
                            : isSettled
                            ? "bg-emerald-100 text-emerald-800"
                            : o.status === "READY"
                            ? "bg-sky-100 text-sky-800"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {o.status === "PREPARING" && (
                          <ChefHat className="h-3 w-3" />
                        )}
                        {isSettled ? "PAID / SETTLED" : o.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {!isCancelled && !isSettled ? (
                        <div className="inline-flex flex-wrap items-center justify-end gap-1">
                          {o.status === "PREPARING" && !isWaiter && (
                            <button
                              type="button"
                              disabled={busyId === o.id}
                              onClick={() => void updateStatus(o.id, "READY")}
                              className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2 py-1 text-[10.5px] font-bold text-white hover:bg-sky-700 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Ready
                            </button>
                          )}
                          {canSettleOrCreate && (
                            <>
                              {(["CASH", "UPI", "CARD"] as const).map((pm) => (
                                <button
                                  key={pm}
                                  type="button"
                                  disabled={busyId === o.id}
                                  onClick={() => void settleOrderToBill(o, pm)}
                                  className={`rounded-lg px-2 py-1 text-[10.5px] font-extrabold text-white cursor-pointer disabled:opacity-50 ${
                                    pm === "CASH"
                                      ? "bg-emerald-600 hover:bg-emerald-700"
                                      : pm === "UPI"
                                      ? "bg-indigo-600 hover:bg-indigo-700"
                                      : "bg-slate-800 hover:bg-slate-900"
                                  }`}
                                >
                                  {pm}
                                </button>
                              ))}
                              <button
                                type="button"
                                disabled={busyId === o.id}
                                onClick={() => setCancelTarget(o)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                title="Cancel Order"
                              >
                                <XCircle className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-400">
                          {isSettled ? "Completed" : "Void"}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {filteredOrders.length === 0 && (
            <div className="py-14 text-center text-xs text-slate-500">
              Is filter me abhi koi order nahi mila. Search clear karein ya naya order punch karein.
            </div>
          )}
        </div>
      </div>

      {/* New Takeaway / Online Order Modal */}
      {newOrderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 space-y-3 shadow-2xl">
            <h3 className="text-sm font-extrabold text-slate-900">
              New Incoming / Takeaway / Online Order
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <select
                value={newChannel}
                onChange={(e) =>
                  setNewChannel(e.target.value as typeof newChannel)
                }
                className="rounded-xl border border-slate-300 px-2.5 py-2"
              >
                <option value="DIRECT">Direct / Counter</option>
                <option value="SWIGGY">Swiggy</option>
                <option value="ZOMATO">Zomato</option>
                <option value="WHATSAPP">WhatsApp</option>
              </select>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as typeof newType)}
                className="rounded-xl border border-slate-300 px-2.5 py-2"
              >
                <option value="TAKEAWAY">Takeaway</option>
                <option value="DELIVERY">Delivery</option>
                <option value="ONLINE">Online</option>
              </select>
            </div>
            <input
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
              placeholder="Customer name"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={custPhone}
              onChange={(e) => setCustPhone(e.target.value)}
              placeholder="Phone number"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Delivery address / Pickup note"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-3 gap-2 text-xs">
              <select
                value={selectedProdId}
                onChange={(e) => setSelectedProdId(e.target.value)}
                className="col-span-2 rounded-xl border border-slate-300 px-2.5 py-2"
              >
                {catalogProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatINR(p.sellingPrice)})
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                min="1"
                className="rounded-xl border border-slate-300 px-2.5 py-2"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewOrderOpen(false)}
                className="flex-1 rounded-xl border border-slate-300 py-2 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void createNewOrder()}
                className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-extrabold text-white cursor-pointer"
              >
                Create Order
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title={cancelTarget ? `Cancel Order ${cancelTarget.kotNo}?` : "Cancel Order?"}
        message={
          cancelTarget
            ? `Cancel order ${cancelTarget.kotNo} (${cancelTarget.customerName})? This will remove it from active tables and kitchen queue.`
            : ""
        }
        confirmLabel="Yes, Cancel Order"
        variant="danger"
        busy={Boolean(busyId)}
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => {
          if (cancelTarget) void updateStatus(cancelTarget.id, "CANCELLED");
        }}
      />
    </div>
  );
}
