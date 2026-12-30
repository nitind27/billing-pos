"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  CheckCircle2,
  ChefHat,
  Plus,
  ReceiptText,
  RefreshCw,
  Trash2,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import type { DiningTableDTO, KitchenOrderDTO, ProductDTO } from "@/types/pos";
import { formatINR } from "@/lib/format";
import { subscribeStoreRealtime } from "@/components/StoreRealtimeBridge";

interface TablesKotClientProps {
  initialTables: DiningTableDTO[];
  catalogProducts: ProductDTO[];
  userRole?: string;
}

export function TablesKotClient({
  initialTables,
  catalogProducts,
  userRole,
}: TablesKotClientProps) {
  const isWaiter = userRole === "WAITER";
  const canSettle = userRole !== "WAITER" && userRole !== "CHEF";
  const [tables, setTables] = useState<DiningTableDTO[]>(initialTables);
  const [tableBills, setTableBills] = useState<
    Array<{
      id: string;
      invoiceNo: string;
      customerName: string;
      customerPhone?: string | null;
      tableName?: string | null;
      kotNo?: string | null;
      grandTotal: number;
      paymentMode: string;
      createdAt: string;
      itemSummary?: string;
    }>
  >([]);
  const [viewMode, setViewMode] = useState<"FLOOR" | "CUSTOMERS">("FLOOR");
  const [tableFilter, setTableFilter] = useState("ALL");
  const [areaFilter, setAreaFilter] = useState("ALL");
  const [customerSearch, setCustomerSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [paidCounterBills, setPaidCounterBills] = useState<
    Array<{
      invoiceNo: string;
      customerName: string;
      tableName: string;
      paymentMode: string;
      total: number;
    }>
  >([]);

  // New Table modal
  const [addTableOpen, setAddTableOpen] = useState(false);
  const [newTableName, setNewTableName] = useState("");
  const [newAreaName, setNewAreaName] = useState("Main Hall");
  const [newCapacity, setNewCapacity] = useState("4");

  // Transfer modal
  const [transferFrom, setTransferFrom] = useState<DiningTableDTO | null>(null);
  const [transferToId, setTransferToId] = useState("");

  // Active Table KOT Punch / Settle drawer (supports multiple seats / parties per table)
  const [selectedTable, setSelectedTable] = useState<DiningTableDTO | null>(null);
  const [selectedKotId, setSelectedKotId] = useState<string | "NEW_SEAT">("NEW_SEAT");
  const [bookingStep, setBookingStep] = useState<1 | 2>(1);
  const [seatLabel, setSeatLabel] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [kotDraft, setKotDraft] = useState<Array<{ product: ProductDTO; qty: number }>>([]);
  const [station, setStation] = useState("MAIN_KITCHEN");
  const [guestCount, setGuestCount] = useState("2");
  const [kotNotes, setKotNotes] = useState("");
  const [menuCategory, setMenuCategory] = useState("ALL");
  const [searchQ, setSearchQ] = useState("");
  const [thaliSabjis, setThaliSabjis] = useState<string[]>([]);
  const [customSabjiInput, setCustomSabjiInput] = useState("");
  const [editingTable, setEditingTable] = useState<DiningTableDTO | null>(null);
  const [settlePayMode, setSettlePayMode] = useState<"CASH" | "UPI" | "CARD">("CASH");
  const [mergedTableIds, setMergedTableIds] = useState<string[]>([]);
  const [settlingKotId, setSettlingKotId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function tableKots(t: DiningTableDTO) {
    if (t.activeKots && t.activeKots.length > 0) return t.activeKots;
    return t.activeKot ? [t.activeKot] : [];
  }

  function usedSeatsOnTable(t: DiningTableDTO): number {
    return tableKots(t).reduce((s, k) => s + (k.guestCount || 1), 0);
  }

  function openTableModal(t: DiningTableDTO) {
    const kots = tableKots(t);
    setSelectedTable(t);
    setSelectedKotId(kots.length > 0 ? kots[0].id : "NEW_SEAT");
    setBookingStep(kots.length > 0 ? 2 : 1);
    setSeatLabel("");
    setCustomerPhone("");
    setGuestCount("2");
    setMergedTableIds([]);
    setKotDraft([]);
    setKotNotes("");
    setThaliSabjis([]);
    setMenuCategory("ALL");
  }

  const activeSeatKot = useMemo(() => {
    if (!selectedTable || selectedKotId === "NEW_SEAT") return null;
    return tableKots(selectedTable).find((k) => k.id === selectedKotId) ?? null;
  }, [selectedTable, selectedKotId]);

  const draftSubtotal = useMemo(
    () =>
      kotDraft.reduce((sum, d) => sum + d.qty * d.product.sellingPrice, 0),
    [kotDraft]
  );

  const refreshTables = useCallback(async () => {
    setLoading(true);
    try {
      const [res, kRes] = await Promise.all([
        fetch("/api/pos/tables", { cache: "no-store" }),
        fetch("/api/pos/kots", { cache: "no-store" }),
      ]);
      if (res.ok) {
        const data = await res.json();
        const rawTables: DiningTableDTO[] = data.tables ?? [];
        const kData = kRes.ok ? await kRes.json().catch(() => ({})) : {};
        const openKots: KitchenOrderDTO[] = Array.isArray(kData.orders)
          ? (kData.orders as KitchenOrderDTO[]).filter(
              (k) => k.status !== "CANCELLED" && !k.invoiceId
            )
          : [];
        const nextTables = rawTables.map((t) => {
          const map = new Map<string, KitchenOrderDTO>();
          for (const k of tableKots(t)) {
            if (k.status !== "CANCELLED" && !k.invoiceId) map.set(k.id, k);
          }
          const tLower = t.tableName.trim().toLowerCase();
          for (const k of openKots) {
            if (
              k.tableId === t.id ||
              (k.tableName && k.tableName.trim().toLowerCase() === tLower) ||
              k.id === t.currentKotId
            ) {
              map.set(k.id, k);
            }
          }
          const merged = Array.from(map.values()).sort((a, b) =>
            a.createdAt.localeCompare(b.createdAt)
          );
          return {
            ...t,
            status: merged.length > 0 ? ("OCCUPIED" as const) : ("VACANT" as const),
            currentKotId: merged[0]?.id ?? null,
            activeKot: merged[0] ?? null,
            activeKots: merged,
          };
        });
        setTables(nextTables);
        if (Array.isArray(data.tableBills)) {
          setTableBills(data.tableBills);
        }
        setSelectedTable((prev) =>
          prev ? nextTables.find((t) => t.id === prev.id) ?? null : null
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setInterval(refreshTables, 8000);
    const unsubscribe = subscribeStoreRealtime((ev) => {
      if (!ev.type || ev.type === "order" || ev.type === "table" || ev.type === "bill" || ev.type === "sync") {
        void refreshTables();
      }
    });
    return () => {
      clearInterval(t);
      unsubscribe();
    };
  }, [refreshTables]);

  const areas = useMemo(
    () => ["ALL", ...new Set(tables.map((t) => t.areaName))],
    [tables]
  );

  const filteredTables = useMemo(() => {
    const list =
      areaFilter === "ALL"
        ? tables
        : tables.filter((t) => t.areaName === areaFilter);
    return [...list].sort((a, b) =>
      a.tableName.localeCompare(b.tableName, undefined, {
        numeric: true,
        sensitivity: "base",
      })
    );
  }, [tables, areaFilter]);

  const menuCategories = useMemo(
    () => [
      "ALL",
      ...Array.from(
        new Set(
          catalogProducts
            .filter((p) => !p.isRawMaterial && p.category.trim())
            .map((p) => p.category.trim())
        )
      ),
    ],
    [catalogProducts]
  );

  const filteredMenu = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return catalogProducts
      .filter((p) => !p.isRawMaterial)
      .filter((p) => menuCategory === "ALL" || p.category.trim() === menuCategory)
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.shortcode ?? "").toLowerCase().includes(q) ||
          (p.packSize ?? "").toLowerCase().includes(q)
      );
  }, [catalogProducts, searchQ, menuCategory]);

  const sabjiSuggestions = useMemo(() => {
    const fromMenu = catalogProducts
      .filter(
        (p) =>
          !p.isRawMaterial &&
          p.unit.toLowerCase() !== "thali" &&
          (p.category.toLowerCase().includes("sabzi") ||
            p.category.toLowerCase().includes("sabji") ||
            p.category.toLowerCase().includes("dal"))
      )
      .map((p) => p.name);
    return Array.from(
      new Set([
        ...fromMenu,
        "Paneer Butter Masala",
        "Mix Veg",
        "Dal Fry",
        "Aloo Matar",
        "Chole",
        "No Onion / Jain",
        "Extra Butter",
      ])
    ).slice(0, 14);
  }, [catalogProducts]);

  const hasThaliSelected = useMemo(
    () =>
      kotDraft.some(
        (d) =>
          d.product.unit.toLowerCase() === "thali" ||
          d.product.name.toLowerCase().includes("thali") ||
          d.product.category.toLowerCase().includes("thali")
      ),
    [kotDraft]
  );

  async function handleSaveTable(e: React.FormEvent) {
    e.preventDefault();
    if (!newTableName.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/pos/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingTable
            ? {
                action: "UPDATE_TABLE",
                tableId: editingTable.id,
                tableName: newTableName.trim(),
                areaName: newAreaName.trim() || "Main Hall",
                capacity: Number(newCapacity) || 4,
              }
            : {
                tableName: newTableName.trim(),
                areaName: newAreaName.trim() || "Main Hall",
                capacity: Number(newCapacity) || 4,
              }
        ),
      });
      if (res.ok) {
        setAddTableOpen(false);
        setEditingTable(null);
        setNewTableName("");
        setFeedback(editingTable ? "Table updated." : "Table added to floor plan.");
        await refreshTables();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteTable(table: DiningTableDTO) {
    setBusy(true);
    try {
      const res = await fetch(`/api/pos/tables?id=${encodeURIComponent(table.id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setAddTableOpen(false);
        setEditingTable(null);
        setFeedback(`Table ${table.tableName} deleted.`);
        await refreshTables();
      } else {
        setFeedback(data.error || "Cannot delete table with active order.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteOrder(kot: KitchenOrderDTO) {
    setBusy(true);
    try {
      const res = await fetch(`/api/pos/kots?id=${encodeURIComponent(kot.id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setFeedback(`Order ${kot.kotNo} (${kot.customerName}) deleted.`);
        setSelectedKotId("NEW_SEAT");
        await refreshTables();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleFireKot() {
    if (!selectedTable || kotDraft.length === 0) return;
    setBusy(true);
    try {
      const existingKot = activeSeatKot;
      const itemsPayload = kotDraft.map((d) => ({
        productId: d.product.id,
        productName: d.product.name,
        unit: d.product.unit,
        qty: d.qty,
        unitPrice: d.product.sellingPrice,
        gstRate: d.product.gstRate,
        station,
      }));
      const seatTag = seatLabel.trim();
      const customerNameForSeat = seatTag
        ? seatTag
        : `${selectedTable.tableName} · Seat ${String.fromCharCode(65 + Math.min(25, tableKots(selectedTable).length))}`;

      const res = existingKot
        ? await fetch("/api/pos/kots", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: existingKot.id,
              appendItems: itemsPayload,
            }),
          })
        : await fetch("/api/pos/kots", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              tableId: selectedTable.id,
              tableName: selectedTable.tableName,
              mergedTableIds,
              orderType: "DINE_IN",
              channel: "COUNTER",
              station,
              customerName: customerNameForSeat,
              customerPhone: customerPhone.trim() || null,
              guestCount: Math.max(1, Number(guestCount) || 2),
              notes: kotNotes.trim() || null,
              items: itemsPayload,
            }),
          });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setKotDraft([]);
        setKotNotes("");
        setMergedTableIds([]);
        if (data?.order?.id) {
          setSelectedKotId(data.order.id);
        }
        setFeedback(
          `KOT sent to ${station} for ${customerNameForSeat}!`
        );
        await refreshTables();
      } else {
        setFeedback(data.error || "Could not fire KOT.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function settleSpecificKot(
    table: DiningTableDTO,
    kot: KitchenOrderDTO,
    mode: "CASH" | "UPI" | "CARD"
  ) {
    setSettlingKotId(kot.id);
    try {
      const res = await fetch("/api/pos/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          docType: "TAX_INVOICE",
          orderType: "DINE_IN",
          tableId: table.id,
          tableName: table.tableName,
          kotId: kot.id,
          kotNo: kot.kotNo,
          customerName: kot.customerName || `Table ${table.tableName}`,
          customerPhone: kot.customerPhone,
          paymentMode: mode,
          cashPaid: mode === "CASH" ? kot.totalAmount : 0,
          upiPaid: mode === "UPI" ? kot.totalAmount : 0,
          cardPaid: mode === "CARD" ? kot.totalAmount : 0,
          items: kot.items.map((it) => ({
            productId: it.productId,
            productName: it.productName,
            unit: it.unit,
            unitPrice: it.unitPrice,
            gstRate: it.gstRate,
            qty: it.qty,
            discountPct: 0,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || "Failed to settle table bill.");
      } else {
        setFeedback(null);
      }
    } finally {
      setSettlingKotId(null);
    }
  }

  async function handleSettleTableBill() {
    if (!selectedTable || !activeSeatKot) return;
    await settleSpecificKot(selectedTable, activeSeatKot, settlePayMode);
  }

  async function handleTransfer() {
    if (!transferFrom || !transferToId) return;
    setBusy(true);
    try {
      const res = await fetch("/api/pos/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "TRANSFER_TABLE",
          fromTableId: transferFrom.id,
          toTableId: transferToId,
        }),
      });
      if (res.ok) {
        setTransferFrom(null);
        setTransferToId("");
        setFeedback("Table order transferred cleanly.");
        await refreshTables();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto bg-slate-50 p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 p-5 text-white">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-extrabold">
            <UtensilsCrossed className="h-5 w-5 text-emerald-400" />
            {isWaiter ? "Waiter Order Desk · Select Table & Book Order" : "Tables, Booking & Counter Payment Done"}
          </h1>
          <p className="text-xs text-slate-300">
            {isWaiter
              ? "Table select karein, Customer ka naam aur guests likhein, Fixed Thali/Dishes add kar ke kitchen bhejein"
              : "Customer name search se turant pending bill nikalein · Cash / UPI / Card se Final Bill Done karein"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              void refreshTables();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold hover:bg-slate-700 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          {!isWaiter && (
            <button
              type="button"
              onClick={() => setAddTableOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Table
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
            title="Dismiss"
          >
            ✕
          </button>
        </div>
      )}

      {canSettle && (() => {
        const seenKotIds = new Set<string>();
        const pendingOrders: Array<{ table: DiningTableDTO; kot: KitchenOrderDTO }> = [];
        for (const t of tables) {
          for (const k of tableKots(t)) {
            if (!seenKotIds.has(k.id)) {
              seenKotIds.add(k.id);
              pendingOrders.push({ table: t, kot: k });
            }
          }
        }
        const q = customerSearch.trim().toLowerCase();
        const filteredPending = pendingOrders.filter(({ table, kot }) => {
          if (!q) return true;
          return (
            (kot.customerName || "").toLowerCase().includes(q) ||
            (kot.customerPhone || "").toLowerCase().includes(q) ||
            table.tableName.toLowerCase().includes(q) ||
            kot.kotNo.toLowerCase().includes(q)
          );
        });
        if (pendingOrders.length === 0 && paidCounterBills.length === 0) return null;
        return (
          <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  Counter Settlement Queue ({pendingOrders.length} Unpaid)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Customer counter par apna naam bole to search kar ke Cash / UPI / Card se turant Payment Done karein
                </p>
              </div>
              <input
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Search customer name or table (e.g. Rahul, T1)..."
                className="w-full sm:w-72 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold outline-none focus:border-emerald-500"
              />
            </div>

            {filteredPending.length > 0 && (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                {filteredPending.map(({ table, kot }) => (
                  <div
                    key={kot.id}
                    className="rounded-xl border border-amber-300 bg-amber-50/70 p-3 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-black text-slate-900 text-sm">
                            {kot.customerName || `Table ${table.tableName}`}
                          </div>
                          <div className="text-[10.5px] font-bold text-slate-600">
                            {kot.tableName || table.tableName} ({table.areaName}) · {kot.guestCount || table.guestCount || 1} Guests · {kot.kotNo}
                          </div>
                        </div>
                        <span className="font-black text-emerald-700 text-sm tabular-nums">
                          {formatINR(kot.totalAmount)}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-600 line-clamp-2">
                        {kot.items.map((it) => `${it.qty}× ${it.productName}`).join(", ")}
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {(["CASH", "UPI", "CARD"] as const).map((pm) => (
                        <button
                          key={pm}
                          type="button"
                          disabled={settlingKotId === kot.id}
                          onClick={() => settleSpecificKot(table, kot, pm)}
                          className={`rounded-lg py-1.5 text-[11px] font-extrabold text-white cursor-pointer disabled:opacity-50 ${
                            pm === "UPI"
                              ? "bg-indigo-600 hover:bg-indigo-700"
                              : pm === "CASH"
                              ? "bg-emerald-600 hover:bg-emerald-700"
                              : "bg-slate-800 hover:bg-slate-900"
                          }`}
                        >
                          {pm} Done
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {paidCounterBills.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                <span className="text-[10.5px] font-extrabold uppercase text-emerald-700">
                  Payment Done:
                </span>
                {paidCounterBills.map((b) => (
                  <span
                    key={b.invoiceNo}
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {b.customerName} ({b.tableName}) · {b.paymentMode} · {formatINR(b.total)} · {b.invoiceNo}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* View Mode Switch + Area Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode("FLOOR")}
            className={`rounded-xl px-4 py-1.5 text-xs font-extrabold cursor-pointer ${
              viewMode === "FLOOR"
                ? "bg-emerald-600 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            Floor Tables ({tables.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode("CUSTOMERS")}
            className={`rounded-xl px-4 py-1.5 text-xs font-extrabold cursor-pointer ${
              viewMode === "CUSTOMERS"
                ? "bg-indigo-600 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            All Customers &amp; Table Bills ({tables.reduce((s, t) => s + tableKots(t).length, 0) + tableBills.length})
          </button>
        </div>

        {viewMode === "FLOOR" ? (
          <div className="flex flex-wrap items-center gap-2">
            {areas.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setAreaFilter(a)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  areaFilter === a
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                {a === "ALL" ? `All Areas (${tables.length})` : a}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            {["ALL", ...tables.map((t) => t.tableName)].map((tn) => (
              <button
                key={tn}
                type="button"
                onClick={() => setTableFilter(tn)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                  tableFilter === tn
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-700"
                }`}
              >
                {tn === "ALL" ? "All Tables" : tn}
              </button>
            ))}
          </div>
        )}
      </div>

      {viewMode === "CUSTOMERS" ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black text-slate-900">
                Table-Wise Customers (Unpaid Running + Paid Bills)
              </h3>
              <input
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Search customer name, mobile, table (T1), or bill #..."
                className="w-full sm:w-80 rounded-xl border border-slate-300 px-3 py-2 font-semibold outline-none focus:border-emerald-500"
              />
            </div>

            {(() => {
              const q = customerSearch.trim().toLowerCase();
              const unpaidRows = tables
                .filter((t) => tableFilter === "ALL" || t.tableName === tableFilter)
                .flatMap((t) => tableKots(t).map((k) => ({ table: t, kot: k })))
                .filter(
                  ({ table, kot }) =>
                    !q ||
                    (kot.customerName || "").toLowerCase().includes(q) ||
                    (kot.customerPhone || "").toLowerCase().includes(q) ||
                    table.tableName.toLowerCase().includes(q) ||
                    kot.kotNo.toLowerCase().includes(q)
                );
              const paidRows = tableBills.filter((b) => {
                if (
                  tableFilter !== "ALL" &&
                  (b.tableName || "").trim().toLowerCase() !== tableFilter.trim().toLowerCase()
                ) {
                  return false;
                }
                if (!q) return true;
                return (
                  b.customerName.toLowerCase().includes(q) ||
                  (b.customerPhone || "").toLowerCase().includes(q) ||
                  (b.tableName || "").toLowerCase().includes(q) ||
                  b.invoiceNo.toLowerCase().includes(q)
                );
              });

              return (
                <div className="space-y-4">
                  <div>
                    <div className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-amber-700">
                      Running / Unpaid Customers on Tables ({unpaidRows.length})
                    </div>
                    {unpaidRows.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-slate-400">
                        No unpaid table customers right now.
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-slate-200 bg-slate-50 text-[10.5px] uppercase text-slate-500">
                            <tr>
                              <th className="px-3 py-2">Table</th>
                              <th className="px-3 py-2">Customer</th>
                              <th className="px-3 py-2">KOT / Status</th>
                              <th className="px-3 py-2">Items</th>
                              <th className="px-3 py-2 text-right">Amount</th>
                              <th className="px-3 py-2 text-right">Manage / Pay Done</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {unpaidRows.map(({ table, kot }) => (
                              <tr key={kot.id} className="hover:bg-amber-50/40">
                                <td className="px-3 py-2.5 font-black text-slate-900">{table.tableName}</td>
                                <td className="px-3 py-2.5">
                                  <div className="font-bold text-slate-900">{kot.customerName}</div>
                                  {kot.customerPhone && (
                                    <div className="text-[10.5px] text-slate-500">{kot.customerPhone}</div>
                                  )}
                                </td>
                                <td className="px-3 py-2.5">
                                  <span className="font-semibold">{kot.kotNo}</span>{" "}
                                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                                    {kot.status}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5 max-w-[240px] truncate text-slate-600">
                                  {kot.items.map((it) => `${it.qty}× ${it.productName}`).join(", ")}
                                </td>
                                <td className="px-3 py-2.5 text-right font-black text-emerald-700 tabular-nums">
                                  {formatINR(kot.totalAmount)}
                                </td>
                                <td className="px-3 py-2.5 text-right">
                                  <div className="inline-flex flex-wrap justify-end gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        openTableModal(table);
                                        setSelectedKotId(kot.id);
                                      }}
                                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[10.5px] font-bold hover:bg-slate-100 cursor-pointer"
                                    >
                                      Add / Edit
                                    </button>
                                    {canSettle &&
                                      (["CASH", "UPI", "CARD"] as const).map((pm) => (
                                        <button
                                          key={pm}
                                          type="button"
                                          disabled={busy}
                                          onClick={() => void settleSpecificKot(table, kot, pm)}
                                          className={`rounded-lg px-2 py-1 text-[10.5px] font-extrabold text-white cursor-pointer ${
                                            pm === "UPI"
                                              ? "bg-indigo-600"
                                              : pm === "CASH"
                                              ? "bg-emerald-600"
                                              : "bg-slate-800"
                                          }`}
                                        >
                                          {pm} Done
                                        </button>
                                      ))}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                      Paid Bills by Table &amp; Customer ({paidRows.length})
                    </div>
                    {paidRows.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-slate-400">
                        No paid table bills matching filter.
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-slate-200 bg-slate-50 text-[10.5px] uppercase text-slate-500">
                            <tr>
                              <th className="px-3 py-2">Table</th>
                              <th className="px-3 py-2">Customer</th>
                              <th className="px-3 py-2">Bill #</th>
                              <th className="px-3 py-2">Items</th>
                              <th className="px-3 py-2">Paid Via</th>
                              <th className="px-3 py-2 text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {paidRows.map((b) => (
                              <tr key={b.id} className="hover:bg-emerald-50/40">
                                <td className="px-3 py-2 font-black text-emerald-800">
                                  {b.tableName || "Counter"}
                                </td>
                                <td className="px-3 py-2">
                                  <div className="font-bold text-slate-900">{b.customerName}</div>
                                  {b.customerPhone && (
                                    <div className="text-[10.5px] text-slate-500">{b.customerPhone}</div>
                                  )}
                                </td>
                                <td className="px-3 py-2 font-mono font-bold text-slate-700">
                                  {b.invoiceNo}
                                </td>
                                <td className="px-3 py-2 max-w-[260px] truncate text-slate-600">
                                  {b.itemSummary || "—"}
                                </td>
                                <td className="px-3 py-2">
                                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                                    ✓ {b.paymentMode}
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-right font-black text-slate-900 tabular-nums">
                                  {formatINR(b.grandTotal)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      ) : (
      /* Tables Floor Grid */
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
        {filteredTables.map((t) => {
          const kots = tableKots(t);
          const occupied = t.status !== "VACANT" && kots.length > 0;
          const combinedTotal = kots.reduce((s, k) => s + k.totalAmount, 0);
          return (
            <div
              key={t.id}
              onClick={() => openTableModal(t)}
              className={`group relative flex flex-col justify-between rounded-2xl border-2 p-4 transition cursor-pointer ${
                occupied
                  ? "border-amber-400 bg-amber-50/70 shadow-sm hover:border-amber-500"
                  : "border-emerald-200 bg-white hover:border-emerald-500 hover:shadow-md"
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {t.areaName}
                  </span>
                  <h3 className="text-xl font-black text-slate-900">{t.tableName}</h3>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                    occupied
                      ? "bg-amber-200 text-amber-900"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {occupied
                    ? kots.length > 1
                      ? `${kots.length} SEATS`
                      : "RUNNING"
                    : "VACANT"}
                </span>
                {canSettle && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingTable(t);
                      setNewTableName(t.tableName);
                      setNewAreaName(t.areaName);
                      setNewCapacity(String(t.capacity));
                      setAddTableOpen(true);
                    }}
                    title="Edit or Delete Table"
                    className="ml-1 rounded-lg border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Edit
                  </button>
                )}
              </div>

              {occupied ? (
                <div className="mt-3 space-y-1 border-t border-amber-200/80 pt-2.5 text-xs">
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    <span>
                      {kots.length > 1
                        ? `${kots.length} Parties (${usedSeatsOnTable(t)}/${t.capacity} Seats)`
                        : `${kots[0].kotNo} · ${kots[0].guestCount || t.guestCount || 1} Guests`}
                    </span>
                    <span className="text-emerald-700">
                      {formatINR(combinedTotal)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">
                    {kots.map((k) => k.customerName || k.kotNo).join(" · ")}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setTransferFrom(t);
                    }}
                    className="mt-1 inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2 py-1 text-[10px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    <ArrowLeftRight className="h-3 w-3" />
                    Transfer
                  </button>
                </div>
              ) : (
                <div className="mt-4 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" /> {t.capacity} Seats
                  </span>
                  <span className="font-bold text-emerald-700">+ Punch KOT</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
      )}

      {/* Add / Edit Table Modal */}
      {addTableOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleSaveTable}
            className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-5 shadow-2xl text-xs"
          >
            <h3 className="text-base font-extrabold text-slate-900">
              {editingTable ? `Manage Table ${editingTable.tableName}` : "Add Dining Table / Area"}
            </h3>
            <input
              required
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              placeholder="Table Name (e.g. T7, Rooftop-1)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 outline-none"
            />
            <input
              value={newAreaName}
              onChange={(e) => setNewAreaName(e.target.value)}
              placeholder="Area (e.g. Main Hall, AC Lounge, Rooftop)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 outline-none"
            />
            <input
              type="number"
              value={newCapacity}
              onChange={(e) => setNewCapacity(e.target.value)}
              placeholder="Seat Capacity"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 outline-none"
            />
            <div className="flex gap-2 pt-2">
              {editingTable && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDeleteTable(editingTable)}
                  className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                >
                  Delete Table
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setAddTableOpen(false);
                  setEditingTable(null);
                }}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 rounded-xl bg-emerald-600 py-2.5 font-bold text-white cursor-pointer"
              >
                {editingTable ? "Update" : "Save Table"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Transfer Modal */}
      {transferFrom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-5 shadow-2xl text-xs">
            <h3 className="text-base font-extrabold text-slate-900">
              Transfer Table {transferFrom.tableName}
            </h3>
            <select
              value={transferToId}
              onChange={(e) => setTransferToId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5"
            >
              <option value="">Select Vacant Target Table</option>
              {tables
                .filter((t) => t.status === "VACANT" && t.id !== transferFrom.id)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.areaName} — {t.tableName}
                  </option>
                ))}
            </select>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTransferFrom(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleTransfer}
                disabled={busy || !transferToId}
                className="flex-1 rounded-xl bg-amber-600 py-2.5 font-bold text-white"
              >
                Transfer Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table KOT Punch & Settle Modal */}
      {selectedTable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-slate-900 px-5 py-4 text-white">
              <div>
                <h3 className="text-base font-extrabold">
                  Table {selectedTable.tableName} ({selectedTable.areaName})
                </h3>
                <p className="text-xs text-slate-300">
                  {tableKots(selectedTable).length > 0
                    ? `${tableKots(selectedTable).length} Active Seat / Party Order(s) · Same table multi-guest supported`
                    : "Vacant Table — Punch New KOT"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTable(null)}
                className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold"
              >
                Close
              </button>
            </div>

            {/* Multi-Seat Switcher Strip */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-xs">
              {tableKots(selectedTable).map((kot, idx) => (
                <button
                  key={kot.id}
                  type="button"
                  onClick={() => {
                    setSelectedKotId(kot.id);
                    setKotDraft([]);
                  }}
                  className={`rounded-lg border px-2.5 py-1.5 font-bold cursor-pointer ${
                    selectedKotId === kot.id
                      ? "border-amber-500 bg-amber-500 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-amber-300"
                  }`}
                >
                  {kot.customerName || `Seat ${idx + 1}`} · {formatINR(kot.totalAmount)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setSelectedKotId("NEW_SEAT");
                  setBookingStep(1);
                  setSeatLabel("");
                  setCustomerPhone("");
                  setKotDraft([]);
                }}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-extrabold cursor-pointer ${
                  selectedKotId === "NEW_SEAT"
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                {tableKots(selectedTable).length > 0
                  ? `Share ${selectedTable.tableName} (New Guest)`
                  : `New Order on ${selectedTable.tableName}`}
              </button>
            </div>

            {selectedKotId === "NEW_SEAT" && bookingStep === 1 ? (
              <div className="flex-1 overflow-y-auto p-6">
                <div className="mx-auto max-w-lg rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 space-y-4 text-xs">
                  <div>
                    <h4 className="text-base font-black text-slate-900">
                      Step 1 of 2 · Guest Info &amp; Kitne Log (Guests)
                    </h4>
                    <p className="text-[11px] text-slate-600">
                      {tableKots(selectedTable).length > 0
                        ? `Table ${selectedTable.tableName} par pehle se guests baithe hain — usi table par naye group ka alag bill banega.`
                        : `Pehle customer ka naam, contact number (optional) aur kitne log hain select karein.`}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block font-bold text-slate-700">Customer Name *</label>
                      <input
                        value={seatLabel}
                        onChange={(e) => setSeatLabel(e.target.value)}
                        placeholder="e.g. Rahul, Family A"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-semibold outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-bold text-slate-700">Contact No. (Optional)</label>
                      <input
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="10-digit mobile..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1.5 block font-bold text-slate-700">Kitne Log (Guests)</label>
                    <div className="flex flex-wrap items-center gap-2">
                      {["1", "2", "3", "4", "6", "8"].map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setGuestCount(g)}
                          className={`rounded-xl px-3.5 py-2 font-extrabold cursor-pointer ${
                            guestCount === g
                              ? "bg-slate-900 text-white"
                              : "border border-slate-300 bg-white text-slate-700"
                          }`}
                        >
                          {g} Log
                        </button>
                      ))}
                      <input
                        type="number"
                        min={1}
                        value={guestCount}
                        onChange={(e) => setGuestCount(e.target.value)}
                        className="w-20 rounded-xl border border-slate-300 bg-white px-3 py-2 text-center font-bold"
                      />
                    </div>
                  </div>
                  {(() => {
                    const vacantMergeCandidates = tables.filter(
                      (t) =>
                        t.id !== selectedTable.id &&
                        t.status === "VACANT" &&
                        tableKots(t).length === 0
                    );
                    const alreadySeated = usedSeatsOnTable(selectedTable);
                    const extraCap = mergedTableIds.reduce((sum, id) => {
                      const mt = tables.find((x) => x.id === id);
                      return sum + (mt?.capacity ?? 0);
                    }, 0);
                    const effectiveCap = selectedTable.capacity + extraCap;
                    const remainingSeats = Math.max(0, effectiveCap - alreadySeated);
                    const reqGuests = Math.max(1, Number(guestCount) || 0);
                    const overLimit = reqGuests > remainingSeats;
                    const combinedLabel = [
                      selectedTable.tableName,
                      ...mergedTableIds
                        .map((id) => tables.find((x) => x.id === id)?.tableName)
                        .filter(Boolean),
                    ].join(" + ");

                    return (
                      <>
                        {vacantMergeCandidates.length > 0 && alreadySeated === 0 && (
                          <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="font-extrabold text-slate-800">
                                Merge Extra Table (Badi Family ke liye)
                              </span>
                              <span className="text-[11px] font-bold text-emerald-700">
                                {combinedLabel} ({effectiveCap} seats)
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {vacantMergeCandidates.map((vt) => {
                                const picked = mergedTableIds.includes(vt.id);
                                return (
                                  <button
                                    key={vt.id}
                                    type="button"
                                    onClick={() =>
                                      setMergedTableIds((prev) =>
                                        picked
                                          ? prev.filter((id) => id !== vt.id)
                                          : [...prev, vt.id]
                                      )
                                    }
                                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                                      picked
                                        ? "border-emerald-600 bg-emerald-600 text-white"
                                        : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                                    }`}
                                  >
                                    {picked ? "✓ " : "+ "}
                                    {vt.tableName} ({vt.capacity} seats)
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        {overLimit && (
                          <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-[11.5px] font-extrabold text-rose-700">
                            Seat limit exceeded: {combinedLabel} me sirf {remainingSeats} seat available hai (Capacity: {effectiveCap}, Seated: {alreadySeated}).
                            {vacantMergeCandidates.length > 0 && alreadySeated === 0
                              ? " Upar se aur table merge karein ya guests kam karein."
                              : ""}
                          </div>
                        )}
                        <button
                          type="button"
                          disabled={overLimit}
                          onClick={() => setBookingStep(2)}
                          className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          Step 2: Pick Menu &amp; Fixed Thali Items →
                        </button>
                      </>
                    );
                  })()}
                </div>
              </div>
            ) : (
            <div className="grid flex-1 grid-cols-1 overflow-y-auto md:grid-cols-2">
              {/* Left: Category-Wise Menu / All Items Picker */}
              <div className="border-r border-slate-200 p-4 space-y-2.5">
                {selectedKotId === "NEW_SEAT" && (
                  <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-xs">
                    <span className="font-bold text-emerald-900">
                      Guest: {seatLabel.trim() || "Walk-in"}
                      {customerPhone.trim() ? ` · 📞 ${customerPhone.trim()}` : ""} · {guestCount} Log
                    </span>
                    <button
                      type="button"
                      onClick={() => setBookingStep(1)}
                      className="font-extrabold text-emerald-700 underline cursor-pointer"
                    >
                      Edit Info
                    </button>
                  </div>
                )}
                <input
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="Search dish, sabji, roti, Fixed Thali..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {menuCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setMenuCategory(cat)}
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        menuCategory === cat
                          ? "bg-slate-900 text-white"
                          : "border border-slate-200 bg-white text-slate-600"
                      }`}
                    >
                      {cat === "ALL" ? `All (${catalogProducts.length})` : cat}
                    </button>
                  ))}
                </div>
                <div className="grid max-h-[46vh] grid-cols-2 gap-2 overflow-y-auto">
                  {filteredMenu.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setKotDraft((prev) => {
                          const i = prev.findIndex((x) => x.product.id === p.id);
                          if (i >= 0) {
                            const next = [...prev];
                            next[i] = { ...next[i], qty: next[i].qty + 1 };
                            return next;
                          }
                          return [...prev, { product: p, qty: 1 }];
                        })
                      }
                      className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-2 text-left hover:border-emerald-500 hover:bg-emerald-50/40 cursor-pointer"
                    >
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          className="h-11 w-11 shrink-0 rounded-lg border border-slate-100 object-cover bg-white"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-100 bg-slate-50 text-slate-400">
                          <UtensilsCrossed className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-xs font-bold text-slate-900">
                            {p.name}
                          </span>
                          {p.shortcode && (
                            <span className="shrink-0 rounded bg-slate-100 px-1.5 text-[10px] font-mono font-bold">
                              {p.shortcode}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-400 truncate">
                          {p.category}{p.packSize ? ` · ${p.packSize}` : ""}
                        </div>
                        <div className="mt-1 text-[11px] font-extrabold text-emerald-700">
                          {formatINR(p.sellingPrice)} / {p.unit}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Right: Current Running Seat KOT + Draft Items + Settle */}
              <div className="flex flex-col justify-between p-4 space-y-4 bg-slate-50/50 text-xs">
                <div className="space-y-3">
                  {activeSeatKot && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1.5">
                      <div className="flex items-center justify-between font-bold text-amber-900">
                        <span>
                          {activeSeatKot.customerName || "Running KOT"} ({activeSeatKot.kotNo})
                          {activeSeatKot.customerPhone ? ` · 📞 ${activeSeatKot.customerPhone}` : ""}
                        </span>
                        <span>{formatINR(activeSeatKot.totalAmount)}</span>
                      </div>
                      {activeSeatKot.items.map((it, idx) => (
                        <div key={idx} className="flex justify-between text-[11px] text-slate-700">
                          <span>
                            {it.productName} × {it.qty}
                          </span>
                          <span>{formatINR(it.qty * it.unitPrice)}</span>
                        </div>
                      ))}
                      {canSettle && (
                        <div className="pt-1 flex justify-end">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteOrder(activeSeatKot)}
                            className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[10.5px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            Cancel / Delete Order
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <div className="mb-1.5 flex items-center justify-between font-bold text-slate-800">
                      <span>
                        {activeSeatKot ? "Add More Items to Seat" : "New Seat / Order Items"}
                      </span>
                      <select
                        value={station}
                        onChange={(e) => setStation(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px]"
                      >
                        <option value="MAIN_KITCHEN">Main Kitchen</option>
                        <option value="TANDOOR">Tandoor</option>
                        <option value="BAR">Beverage / Bar</option>
                        <option value="BAKERY">Bakery / Counter</option>
                      </select>
                    </div>
                    {kotDraft.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-300 py-4 text-center text-slate-400">
                        Click menu items or Fixed Thalis on the left
                      </p>
                    ) : (
                      <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-2.5">
                        {kotDraft.map((d) => (
                          <div key={d.product.id} className="flex items-center justify-between">
                            <span className="font-semibold">
                              {d.product.name} × {d.qty}
                            </span>
                            <div className="flex items-center gap-2">
                              <span>{formatINR(d.qty * d.product.sellingPrice)}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setKotDraft((p) =>
                                    p.filter((x) => x.product.id !== d.product.id)
                                  )
                                }
                                className="text-rose-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                        <div className="flex justify-between border-t border-slate-100 pt-1.5 font-extrabold text-emerald-700">
                          <span>Auto Draft Total</span>
                          <span>{formatINR(draftSubtotal)}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {!activeSeatKot && hasThaliSelected && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 space-y-2">
                      <div className="font-extrabold text-amber-900 text-[11px]">
                        Thali Sabji / Choice Picker (Jitni Sabji chahiye click karein):
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {sabjiSuggestions.map((s) => {
                          const picked = thaliSabjis.includes(s);
                          return (
                            <button
                              key={s}
                              type="button"
                              onClick={() => {
                                const next = picked
                                  ? thaliSabjis.filter((x) => x !== s)
                                  : [...thaliSabjis, s];
                                setThaliSabjis(next);
                                setKotNotes(next.length ? `Thali: ${next.join(" + ")}` : "");
                              }}
                              className={`rounded-lg px-2 py-1 text-[10.5px] font-bold cursor-pointer ${
                                picked
                                  ? "bg-amber-600 text-white"
                                  : "border border-amber-200 bg-white text-slate-700"
                              }`}
                            >
                              {picked ? "✓ " : "+ "}
                              {s}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          value={customSabjiInput}
                          onChange={(e) => setCustomSabjiInput(e.target.value)}
                          placeholder="Custom sabji likhein (e.g. Bhindi)"
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const t = customSabjiInput.trim();
                            if (!t) return;
                            const next = [...thaliSabjis, t];
                            setThaliSabjis(next);
                            setKotNotes(`Thali: ${next.join(" + ")}`);
                            setCustomSabjiInput("");
                          }}
                          className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  )}

                  {!activeSeatKot && (
                    <input
                      value={kotNotes}
                      onChange={(e) => setKotNotes(e.target.value)}
                      placeholder="Kitchen note / Sabji preference..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                    />
                  )}
                </div>

                <div className="space-y-2 border-t border-slate-200 pt-3">
                  <button
                    type="button"
                    disabled={busy || kotDraft.length === 0}
                    onClick={handleFireKot}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 font-extrabold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    <ChefHat className="h-4 w-4" />
                    {activeSeatKot ? "Add Items & Update Kitchen KOT" : "Book Order & Send to Kitchen"}
                  </button>

                  {activeSeatKot && canSettle && (
                    <div className="flex items-center gap-2">
                      <select
                        value={settlePayMode}
                        onChange={(e) =>
                          setSettlePayMode(e.target.value as "CASH" | "UPI" | "CARD")
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-bold"
                      >
                        <option value="CASH">Cash</option>
                        <option value="UPI">UPI</option>
                        <option value="CARD">Card</option>
                      </select>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleSettleTableBill}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        <ReceiptText className="h-4 w-4" />
                        Payment Done &amp; Final Bill ({formatINR(activeSeatKot.totalAmount)})
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
