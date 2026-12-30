"use client";

import { useEffect, useState } from "react";
import { Plus, Search, ShoppingCart, Trash2 } from "lucide-react";
import type {
  CustomerLedgerSummaryDTO,
  ProductDTO,
  PurchaseDTO,
} from "@/types/pos";
import { formatDateTime, formatINR } from "@/lib/format";
import { ProductThumb } from "@/components/ProductThumb";

interface PurchasesClientProps {
  initialPurchases: PurchaseDTO[];
  products: ProductDTO[];
  suppliers: CustomerLedgerSummaryDTO[];
}

interface PurchaseLineDraft {
  product: ProductDTO;
  qty: number;
  costPrice: number;
  gstRate: number;
}

export function PurchasesClient({
  initialPurchases,
  products,
  suppliers,
}: PurchasesClientProps) {
  const [purchases, setPurchases] = useState<PurchaseDTO[]>(initialPurchases);

  useEffect(() => {
    setPurchases(initialPurchases);
  }, [initialPurchases]);
  const [supplierName, setSupplierName] = useState(suppliers[0]?.name || "");
  const [supplierPhone, setSupplierPhone] = useState(suppliers[0]?.phone || "");
  const [supplierGstin, setSupplierGstin] = useState(suppliers[0]?.gstin || "");
  const [purchaseNo, setPurchaseNo] = useState("");
  const [paymentMode, setPaymentMode] = useState("CASH");
  const [paidAmount, setPaidAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [search, setSearch] = useState("");
  const [lines, setLines] = useState<PurchaseLineDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [purchaseSearch, setPurchaseSearch] = useState("");
  const [purchaseFilter, setPurchaseFilter] = useState<"ALL" | "DUE" | "PAID">("ALL");

  const filteredPurchases = purchases.filter((p) => {
    if (purchaseFilter === "DUE" && p.dueAmount <= 0) return false;
    if (purchaseFilter === "PAID" && p.dueAmount > 0) return false;
    const q = purchaseSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      p.purchaseNo.toLowerCase().includes(q) ||
      p.supplierName.toLowerCase().includes(q)
    );
  });

  const filteredProducts = products
    .filter((p) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)
      );
    })
    .slice(0, 10);

  function addLine(p: ProductDTO) {
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.product.id === p.id);
      if (idx >= 0) {
        return prev.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l));
      }
      return [
        ...prev,
        {
          product: p,
          qty: 10,
          costPrice: p.costPrice > 0 ? p.costPrice : p.sellingPrice * 0.75,
          gstRate: p.gstRate,
        },
      ];
    });
  }

  const subtotal = lines.reduce((s, l) => s + l.qty * l.costPrice, 0);
  const taxTotal = lines.reduce(
    (s, l) => s + (l.qty * l.costPrice * l.gstRate) / 100,
    0
  );
  const grandTotal = subtotal + taxTotal;

  async function handleSavePurchase(e: React.FormEvent) {
    e.preventDefault();
    if (!supplierName.trim() || lines.length === 0) {
      setMsg({ ok: false, text: "Enter supplier name and add at least one item." });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/pos/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purchaseNo,
          supplierName,
          supplierPhone,
          supplierGstin,
          paymentMode,
          paidAmount: Number(paidAmount) || 0,
          notes,
          items: lines.map((l) => ({
            productId: l.product.id,
            productName: l.product.name,
            barcode: l.product.barcode,
            unit: l.product.unit,
            qty: l.qty,
            costPrice: l.costPrice,
            gstRate: l.gstRate,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ ok: false, text: data.error || "Failed to save purchase." });
        return;
      }
      setPurchases((prev) => [data.purchase, ...prev]);
      setLines([]);
      setPurchaseNo("");
      setNotes("");
      setMsg({
        ok: true,
        text: `Purchase ${data.purchase.purchaseNo} saved! Stock & purchase cost automatically updated.`,
      });
    } catch {
      setMsg({ ok: false, text: "Network error saving purchase." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <h1 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
          <ShoppingCart className="h-5 w-5 text-emerald-600" />
          Supplier Purchase Bills &amp; Stock Inward
        </h1>
        <p className="text-xs text-slate-500">
          Record wholesaler/distributor bills, GST input tax, and automatically add stock + update item cost prices.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Left: New Purchase Entry */}
          <form
            onSubmit={handleSavePurchase}
            className="lg:col-span-2 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="text-sm font-bold text-slate-900">New Purchase Entry</h2>
              {suppliers.length > 0 && (
                <select
                  onChange={(e) => {
                    const s = suppliers.find((x) => x.id === e.target.value);
                    if (s) {
                      setSupplierName(s.name);
                      setSupplierPhone(s.phone);
                      setSupplierGstin(s.gstin || "");
                    }
                  }}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs"
                  defaultValue=""
                >
                  <option value="">Quick Pick Saved Supplier...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.phone})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {msg && (
              <div
                className={`rounded-lg px-3 py-2 font-semibold ${
                  msg.ok
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-rose-50 text-rose-700 border border-rose-200"
                }`}
              >
                {msg.text}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <input
                required
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Supplier Name *"
                className="rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
              />
              <input
                value={supplierPhone}
                onChange={(e) => setSupplierPhone(e.target.value)}
                placeholder="Supplier Phone"
                className="rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
              />
              <input
                value={supplierGstin}
                onChange={(e) => setSupplierGstin(e.target.value.toUpperCase())}
                placeholder="Supplier GSTIN"
                className="rounded-lg border border-slate-300 px-3 py-2 uppercase outline-none focus:border-emerald-600"
              />
              <input
                value={purchaseNo}
                onChange={(e) => setPurchaseNo(e.target.value)}
                placeholder="Bill No (Auto if blank)"
                className="rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
              />
            </div>

            {/* Search Product to Add */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && filteredProducts.length > 0) {
                      e.preventDefault();
                      addLine(filteredProducts[0]);
                      setSearch("");
                    }
                  }}
                  placeholder="Scan barcode or search store item to purchase..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-emerald-600"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {filteredProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addLine(p)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-emerald-500 cursor-pointer"
                  >
                    <Plus className="h-3 w-3 text-emerald-600" />
                    {p.name} ({p.stockQty})
                  </button>
                ))}
              </div>
            </div>

            {/* Selected Purchase Items */}
            {lines.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Item</th>
                      <th className="px-3 py-2 text-center">Qty</th>
                      <th className="px-3 py-2 text-center">Cost ₹</th>
                      <th className="px-3 py-2 text-center">GST %</th>
                      <th className="px-3 py-2 text-right">Line Total</th>
                      <th className="w-8 px-2 py-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {lines.map((l, idx) => {
                      const lt =
                        l.qty * l.costPrice * (1 + l.gstRate / 100);
                      return (
                        <tr key={l.product.id}>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              <ProductThumb
                                src={l.product.imageUrl}
                                alt={l.product.name}
                                sizeClass="h-7 w-7"
                              />
                              <span className="font-bold">{l.product.name}</span>
                            </div>
                          </td>
                          <td className="px-2 py-2 text-center">
                            <input
                              type="number"
                              min={0.1}
                              step="0.1"
                              value={l.qty}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((x, i) =>
                                    i === idx
                                      ? { ...x, qty: Math.max(0.1, Number(e.target.value) || 0) }
                                      : x
                                  )
                                )
                              }
                              className="w-16 rounded border border-slate-300 px-1.5 py-1 text-center font-bold"
                            />
                          </td>
                          <td className="px-2 py-2 text-center">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={l.costPrice}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((x, i) =>
                                    i === idx
                                      ? { ...x, costPrice: Math.max(0, Number(e.target.value) || 0) }
                                      : x
                                  )
                                )
                              }
                              className="w-20 rounded border border-slate-300 px-1.5 py-1 text-center font-bold"
                            />
                          </td>
                          <td className="px-2 py-2 text-center">
                            <select
                              value={l.gstRate}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((x, i) =>
                                    i === idx ? { ...x, gstRate: Number(e.target.value) } : x
                                  )
                                )
                              }
                              className="rounded border border-slate-300 bg-white px-1.5 py-1 text-xs"
                            >
                              {[0, 5, 12, 18, 28].map((r) => (
                                <option key={r} value={r}>
                                  {r}%
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2 text-right font-bold tabular-nums">
                            {formatINR(lt)}
                          </td>
                          <td className="px-2 py-2">
                            <button
                              type="button"
                              onClick={() =>
                                setLines((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-rose-500 hover:text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
              <div className="flex items-center gap-2">
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
                >
                  <option value="CASH">Paid Cash</option>
                  <option value="UPI">Paid UPI / Bank</option>
                  <option value="CREDIT">Supplier Credit</option>
                </select>
                {paymentMode === "CREDIT" && (
                  <input
                    type="number"
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    placeholder="Paid ₹"
                    className="w-24 rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  />
                )}
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="text-[10px] text-slate-500">
                    Input GST: {formatINR(taxTotal)}
                  </div>
                  <div className="text-base font-black text-slate-900 tabular-nums">
                    Total: {formatINR(grandTotal)}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={saving || lines.length === 0}
                  className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? "Saving..." : "Save Purchase & Add Stock"}
                </button>
              </div>
            </div>
          </form>

          {/* Right: Recent Purchases */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="space-y-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>
                  Purchase Bills ({filteredPurchases.length} of {purchases.length})
                </span>
                <div className="flex gap-1 text-[10px]">
                  {(
                    [
                      { key: "ALL", label: "All" },
                      { key: "DUE", label: "Due" },
                      { key: "PAID", label: "Paid ✓" },
                    ] as const
                  ).map((pf) => (
                    <button
                      key={pf.key}
                      type="button"
                      onClick={() => setPurchaseFilter(pf.key)}
                      className={`rounded px-2 py-0.5 font-bold cursor-pointer ${
                        purchaseFilter === pf.key
                          ? "bg-slate-900 text-white"
                          : "border border-slate-200 bg-white text-slate-600"
                      }`}
                    >
                      {pf.label}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={purchaseSearch}
                onChange={(e) => setPurchaseSearch(e.target.value)}
                placeholder="Filter by Bill No or Supplier..."
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] outline-none focus:border-emerald-600"
              />
            </div>
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {filteredPurchases.map((p) => (
                <div key={p.id} className="p-3.5 text-xs hover:bg-slate-50">
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    <span>
                      {p.purchaseNo} · {p.supplierName}
                    </span>
                    <span className="tabular-nums">{formatINR(p.grandTotal)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      {p.items.length} items · {p.paymentMode}
                      {p.dueAmount > 0 ? ` · Due ${formatINR(p.dueAmount)}` : ""}
                    </span>
                    <span>{formatDateTime(p.purchasedAt)}</span>
                  </div>
                </div>
              ))}
              {filteredPurchases.length === 0 && (
                <div className="py-12 text-center text-xs text-slate-400">
                  No purchase bills match filter.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
