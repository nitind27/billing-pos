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
import type { DiningTableDTO, ProductDTO } from "@/types/pos";
import { formatINR } from "@/lib/format";

interface TablesKotClientProps {
  initialTables: DiningTableDTO[];
  catalogProducts: ProductDTO[];
}

export function TablesKotClient({
  initialTables,
  catalogProducts,
}: TablesKotClientProps) {
  const [tables, setTables] = useState<DiningTableDTO[]>(initialTables);
  const [areaFilter, setAreaFilter] = useState("ALL");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // New Table modal
  const [addTableOpen, setAddTableOpen] = useState(false);
  const [newTableName, setNewTableName] = useState("");
  const [newAreaName, setNewAreaName] = useState("Main Hall");
  const [newCapacity, setNewCapacity] = useState("4");

  // Transfer modal
  const [transferFrom, setTransferFrom] = useState<DiningTableDTO | null>(null);
  const [transferToId, setTransferToId] = useState("");

  // Active Table KOT Punch / Settle drawer
  const [selectedTable, setSelectedTable] = useState<DiningTableDTO | null>(null);
  const [kotDraft, setKotDraft] = useState<Array<{ product: ProductDTO; qty: number }>>([]);
  const [station, setStation] = useState("MAIN_KITCHEN");
  const [guestCount, setGuestCount] = useState("2");
  const [kotNotes, setKotNotes] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [settlePayMode, setSettlePayMode] = useState<"CASH" | "UPI" | "CARD">("CASH");
  const [busy, setBusy] = useState(false);

  const refreshTables = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/pos/tables");
      if (res.ok) {
        const data = await res.json();
        setTables(data.tables ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setInterval(refreshTables, 15000);
    return () => clearInterval(t);
  }, [refreshTables]);

  const areas = useMemo(
    () => ["ALL", ...new Set(tables.map((t) => t.areaName))],
    [tables]
  );

  const filteredTables = useMemo(
    () =>
      areaFilter === "ALL"
        ? tables
        : tables.filter((t) => t.areaName === areaFilter),
    [tables, areaFilter]
  );

  const filteredMenu = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    const list = catalogProducts.filter((p) => !p.isRawMaterial);
    if (!q) return list.slice(0, 24);
    return list
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.shortcode ?? "").toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q)
      )
      .slice(0, 24);
  }, [catalogProducts, searchQ]);

  async function handleAddTable(e: React.FormEvent) {
    e.preventDefault();
    if (!newTableName.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/pos/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableName: newTableName.trim(),
          areaName: newAreaName.trim() || "Main Hall",
          capacity: Number(newCapacity) || 4,
        }),
      });
      if (res.ok) {
        setAddTableOpen(false);
        setNewTableName("");
        setFeedback("Table added to floor plan.");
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
      const existingKot = selectedTable.activeKot;
      const itemsPayload = kotDraft.map((d) => ({
        productId: d.product.id,
        productName: d.product.name,
        unit: d.product.unit,
        qty: d.qty,
        unitPrice: d.product.sellingPrice,
        gstRate: d.product.gstRate,
        station,
      }));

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
              orderType: "DINE_IN",
              channel: "COUNTER",
              station,
              guestCount: Number(guestCount) || 2,
              notes: kotNotes.trim() || null,
              items: itemsPayload,
            }),
          });

      if (res.ok) {
        setKotDraft([]);
        setKotNotes("");
        setFeedback(
          `KOT sent to ${station} for Table ${selectedTable.tableName}!`
        );
        setSelectedTable(null);
        await refreshTables();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSettleTableBill() {
    if (!selectedTable?.activeKot) return;
    const kot = selectedTable.activeKot;
    setBusy(true);
    try {
      const res = await fetch("/api/pos/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          docType: "TAX_INVOICE",
          orderType: "DINE_IN",
          tableId: selectedTable.id,
          tableName: selectedTable.tableName,
          kotId: kot.id,
          kotNo: kot.kotNo,
          customerName: kot.customerName || `Table ${selectedTable.tableName}`,
          customerPhone: kot.customerPhone,
          paymentMode: settlePayMode,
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
      if (res.ok) {
        setFeedback(
          `Settled Table ${selectedTable.tableName} -> Invoice ${data.invoice?.invoiceNo}!`
        );
        setSelectedTable(null);
        await refreshTables();
      } else {
        setFeedback(data.error || "Failed to settle table bill.");
      }
    } finally {
      setBusy(false);
    }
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
            Floor Plan, Tables &amp; Running KOT
          </h1>
          <p className="text-xs text-slate-300">
            Petpooja-style dining areas · Fire KOT to kitchen · Transfer tables · 1-click Settle Bill
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refreshTables}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold hover:bg-slate-700 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setAddTableOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Table
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          {feedback}
        </div>
      )}

      {/* Area Tabs */}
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

      {/* Tables Floor Grid */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
        {filteredTables.map((t) => {
          const occupied = t.status !== "VACANT" && t.activeKot;
          return (
            <div
              key={t.id}
              onClick={() => {
                setSelectedTable(t);
                setKotDraft([]);
              }}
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
                  {occupied ? "RUNNING" : "VACANT"}
                </span>
              </div>

              {occupied && t.activeKot ? (
                <div className="mt-3 space-y-1 border-t border-amber-200/80 pt-2.5 text-xs">
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    <span>{t.activeKot.kotNo}</span>
                    <span className="text-emerald-700">
                      {formatINR(t.activeKot.totalAmount)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {t.activeKot.items.length} item(s) · {t.activeKot.status}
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

      {/* Add Table Modal */}
      {addTableOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleAddTable}
            className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-5 shadow-2xl text-xs"
          >
            <h3 className="text-base font-extrabold text-slate-900">
              Add Dining Table / Area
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
              <button
                type="button"
                onClick={() => setAddTableOpen(false)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 rounded-xl bg-emerald-600 py-2.5 font-bold text-white"
              >
                Save Table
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
                  {selectedTable.activeKot
                    ? `Active ${selectedTable.activeKot.kotNo} · ${selectedTable.activeKot.status}`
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

            <div className="grid flex-1 grid-cols-1 overflow-y-auto md:grid-cols-2">
              {/* Left: Menu / Item Picker */}
              <div className="border-r border-slate-200 p-4 space-y-3">
                <input
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="Search menu item or shortcode..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
                />
                <div className="grid max-h-[52vh] grid-cols-2 gap-2 overflow-y-auto">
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
                      className="rounded-xl border border-slate-200 p-2.5 text-left hover:border-emerald-500 hover:bg-emerald-50/40 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-bold text-slate-900">
                          {p.name}
                        </span>
                        {p.shortcode && (
                          <span className="rounded bg-slate-100 px-1.5 text-[10px] font-mono font-bold">
                            {p.shortcode}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[11px] font-extrabold text-emerald-700">
                        {formatINR(p.sellingPrice)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Right: Current Running KOT + Draft Items + Settle */}
              <div className="flex flex-col justify-between p-4 space-y-4 bg-slate-50/50 text-xs">
                <div className="space-y-3">
                  {selectedTable.activeKot && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1.5">
                      <div className="flex items-center justify-between font-bold text-amber-900">
                        <span>Running KOT ({selectedTable.activeKot.kotNo})</span>
                        <span>{formatINR(selectedTable.activeKot.totalAmount)}</span>
                      </div>
                      {selectedTable.activeKot.items.map((it, idx) => (
                        <div key={idx} className="flex justify-between text-[11px] text-slate-700">
                          <span>
                            {it.productName} × {it.qty}
                          </span>
                          <span>{formatINR(it.qty * it.unitPrice)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div>
                    <div className="mb-1.5 flex items-center justify-between font-bold text-slate-800">
                      <span>New Items to Fire to Kitchen</span>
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
                        Click items on the left to add to KOT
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
                      </div>
                    )}
                  </div>

                  {!selectedTable.activeKot && (
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        value={guestCount}
                        onChange={(e) => setGuestCount(e.target.value)}
                        placeholder="Guests"
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2"
                      />
                      <input
                        value={kotNotes}
                        onChange={(e) => setKotNotes(e.target.value)}
                        placeholder="Kitchen note (Less spicy...)"
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2"
                      />
                    </div>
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
                    {selectedTable.activeKot ? "Add & Re-Fire KOT" : "Fire KOT to Kitchen"}
                  </button>

                  {selectedTable.activeKot && (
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
                        Settle &amp; Generate Bill
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
