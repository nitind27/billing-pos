"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Plus,
  ReceiptText,
  RefreshCw,
  ShoppingBag,
  XCircle,
} from "lucide-react";
import type { KitchenOrderDTO, ProductDTO } from "@/types/pos";
import { formatDateTime, formatINR } from "@/lib/format";
import { subscribeStoreRealtime } from "@/components/StoreRealtimeBridge";

interface KitchenOrdersClientProps {
  initialOrders: KitchenOrderDTO[];
  catalogProducts: ProductDTO[];
  initialTab?: "KDS" | "ONLINE";
  userRole?: string;
}

export function KitchenOrdersClient({
  initialOrders,
  catalogProducts,
  initialTab = "KDS",
  userRole,
}: KitchenOrdersClientProps) {
  const isChef = userRole === "CHEF";
  const isWaiter = userRole === "WAITER";
  const canSettleOrCreateOnline = !isChef && !isWaiter;
  const [orders, setOrders] = useState<KitchenOrderDTO[]>(initialOrders);
  const [tab, setTab] = useState<"KDS" | "ONLINE">(initialTab);
  const [channelFilter, setChannelFilter] = useState("ALL");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Create Online/Takeaway order modal
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [newChannel, setNewChannel] = useState<"SWIGGY" | "ZOMATO" | "WHATSAPP" | "DIRECT">("SWIGGY");
  const [newType, setNewType] = useState<"DELIVERY" | "TAKEAWAY" | "ONLINE">("DELIVERY");
  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [address, setAddress] = useState("");
  const [selectedProdId, setSelectedProdId] = useState(catalogProducts[0]?.id ?? "");
  const [qty, setQty] = useState("1");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/pos/kots");
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setOrders(initialOrders);
  }, [initialOrders]);

  useEffect(() => {
    void refresh();
    const t = setInterval(refresh, 8000);
    const unsubscribe = subscribeStoreRealtime((ev) => {
      if (!ev.type || ev.type === "order" || ev.type === "table" || ev.type === "bill" || ev.type === "sync") {
        void refresh();
      }
    });
    return () => {
      clearInterval(t);
      unsubscribe();
    };
  }, [refresh]);

  const kdsOrders = useMemo(
    () => orders.filter((o) => o.status === "PREPARING" || o.status === "READY"),
    [orders]
  );

  const onlineOrders = useMemo(
    () =>
      orders.filter((o) => {
        if (channelFilter !== "ALL" && o.channel !== channelFilter) return false;
        return o.orderType !== "DINE_IN" || o.channel !== "COUNTER";
      }),
    [orders, channelFilter]
  );

  async function updateStatus(id: string, status: KitchenOrderDTO["status"]) {
    const res = await fetch("/api/pos/kots", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      setMsg(`Order updated to ${status}`);
      await refresh();
    }
  }

  async function convertOrderToBill(order: KitchenOrderDTO) {
    const res = await fetch("/api/pos/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        docType: "TAX_INVOICE",
        orderType: order.channel !== "COUNTER" ? order.channel : order.orderType,
        kotId: order.id,
        kotNo: order.kotNo,
        tableId: order.tableId,
        tableName: order.tableName,
        customerName: order.customerName || `${order.channel} Guest`,
        customerPhone: order.customerPhone,
        paymentMode: order.channel === "SWIGGY" || order.channel === "ZOMATO" ? "UPI" : "CASH",
        items: order.items.map((i) => ({
          productId: i.productId,
          productName: i.productName,
          unit: i.unit,
          unitPrice: i.unitPrice,
          gstRate: i.gstRate,
          qty: i.qty,
        })),
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setMsg(`Converted ${order.kotNo} -> Bill ${data.invoice?.invoiceNo}!`);
      await refresh();
    } else {
      setMsg(data.error || "Conversion failed");
    }
  }

  async function handleCreateOnlineOrder(e: React.FormEvent) {
    e.preventDefault();
    const prod = catalogProducts.find((p) => p.id === selectedProdId);
    if (!prod) return;
    const res = await fetch("/api/pos/kots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderType: newType,
        channel: newChannel,
        customerName: custName.trim() || `${newChannel} Order`,
        customerPhone: custPhone.trim() || null,
        deliveryAddress: address.trim() || null,
        items: [
          {
            productId: prod.id,
            productName: prod.name,
            unit: prod.unit,
            qty: Math.max(1, Number(qty) || 1),
            unitPrice: prod.sellingPrice,
            gstRate: prod.gstRate,
          },
        ],
      }),
    });
    if (res.ok) {
      setNewOrderOpen(false);
      setCustName("");
      setCustPhone("");
      setAddress("");
      setMsg(`Added ${newChannel} order to Kitchen queue!`);
      await refresh();
    }
  }

  const shown = tab === "KDS" ? kdsOrders : onlineOrders;

  return (
    <div className="h-full overflow-y-auto bg-slate-50 p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 p-5 text-white">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-extrabold">
            {tab === "KDS" ? (
              <ChefHat className="h-5 w-5 text-amber-400" />
            ) : (
              <ShoppingBag className="h-5 w-5 text-emerald-400" />
            )}
            Kitchen Display (KDS) &amp; Online Orders Hub
          </h1>
          <p className="text-xs text-slate-300">
            Live KOT stations (Preparing → Ready → Served) + Swiggy / Zomato / WhatsApp / Delivery orders
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          {canSettleOrCreateOnline && (
            <button
              type="button"
              onClick={() => setNewOrderOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              New Online / Delivery Order
            </button>
          )}
        </div>
      </div>

      {msg && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          <span>{msg}</span>
          <button
            type="button"
            onClick={() => setMsg(null)}
            className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
            title="Dismiss"
          >
            ✕
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("KDS")}
            className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
              tab === "KDS"
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            Kitchen Display ({kdsOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("ONLINE")}
            className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
              tab === "ONLINE"
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            Online / Delivery ({onlineOrders.length})
          </button>
        </div>

        {tab === "ONLINE" && (
          <div className="flex flex-wrap gap-1.5 text-xs">
            {(["ALL", "APP", "SWIGGY", "ZOMATO", "WHATSAPP", "DIRECT"] as const).map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setChannelFilter(ch)}
                className={`rounded-lg px-3 py-1 font-bold cursor-pointer ${
                  channelFilter === ch
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-200 bg-white text-slate-600"
                }`}
              >
                {ch}
              </button>
            ))}
          </div>
        )}
      </div>

      {shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-xs text-slate-500">
          No orders in this queue right now. Fire a KOT from Tables/Billing or add an Online Order!
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((o) => {
            const isPrep = o.status === "PREPARING";
            const isReady = o.status === "READY";
            return (
              <div
                key={o.id}
                className={`flex flex-col justify-between rounded-2xl border-2 bg-white p-4 shadow-xs text-xs ${
                  isPrep
                    ? "border-amber-400"
                    : isReady
                    ? "border-emerald-500"
                    : "border-slate-200"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-black text-slate-900">
                          {o.kotNo}
                        </span>
                        <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-800">
                          {o.channel}
                        </span>
                        {o.tableName && (
                          <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {o.tableName}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {formatDateTime(o.createdAt)} ·{" "}
                        {o.station}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                        isPrep
                          ? "bg-amber-100 text-amber-900"
                          : isReady
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {o.status}
                    </span>
                  </div>

                  <div className="mt-2 font-bold text-slate-900">
                    {o.customerName || "Table Guest"}
                    {o.tableName ? ` · ${o.tableName}` : ""}
                  </div>
                  <div className="mt-2 divide-y divide-slate-100 border-y border-slate-100 py-2">
                    {o.items.map((it, idx) => (
                      <div key={idx} className="flex justify-between py-1 font-semibold">
                        <span>
                          {it.productName} × {it.qty} {it.unit}
                        </span>
                        {!isChef && <span>{formatINR(it.qty * it.unitPrice)}</span>}
                      </div>
                    ))}
                  </div>
                  {o.notes && (
                    <div className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                      Note: {o.notes}
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {isPrep && !isWaiter && (
                    <button
                      type="button"
                      onClick={() => updateStatus(o.id, "READY")}
                      className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 font-bold text-white cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Food Ready
                    </button>
                  )}
                  {(isPrep || isReady) && !o.invoiceId && canSettleOrCreateOnline && (
                    <button
                      type="button"
                      onClick={() => convertOrderToBill(o)}
                      className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-slate-900 py-2 font-bold text-white cursor-pointer"
                    >
                      <ReceiptText className="h-3.5 w-3.5" /> Bill Now
                    </button>
                  )}
                  {isPrep && canSettleOrCreateOnline && (
                    <button
                      type="button"
                      onClick={() => updateStatus(o.id, "CANCELLED")}
                      className="rounded-xl border border-rose-200 px-3 py-2 font-bold text-rose-600 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {newOrderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleCreateOnlineOrder}
            className="w-full max-w-md space-y-3 rounded-2xl bg-white p-5 shadow-2xl text-xs"
          >
            <h3 className="text-base font-extrabold text-slate-900">
              Receive Online / Delivery Order
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newChannel}
                onChange={(e) =>
                  setNewChannel(
                    e.target.value as "SWIGGY" | "ZOMATO" | "WHATSAPP" | "DIRECT"
                  )
                }
                className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
              >
                <option value="SWIGGY">Swiggy</option>
                <option value="ZOMATO">Zomato</option>
                <option value="WHATSAPP">WhatsApp Order</option>
                <option value="DIRECT">Direct Call / Web</option>
              </select>
              <select
                value={newType}
                onChange={(e) =>
                  setNewType(e.target.value as "DELIVERY" | "TAKEAWAY" | "ONLINE")
                }
                className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
              >
                <option value="DELIVERY">Home Delivery</option>
                <option value="TAKEAWAY">Takeaway</option>
                <option value="ONLINE">Online Pickup</option>
              </select>
            </div>
            <input
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
              placeholder="Customer Name"
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <input
              value={custPhone}
              onChange={(e) => setCustPhone(e.target.value)}
              placeholder="Phone Number"
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Delivery Address / Aggregator Order #"
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={selectedProdId}
                onChange={(e) => setSelectedProdId(e.target.value)}
                className="col-span-2 rounded-xl border border-slate-300 px-3 py-2"
              >
                {catalogProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatINR(p.sellingPrice)})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewOrderOpen(false)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-emerald-600 py-2.5 font-bold text-white"
              >
                Fire to Kitchen
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
