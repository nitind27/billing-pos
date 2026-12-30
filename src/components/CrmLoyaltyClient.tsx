"use client";

import { useEffect, useState } from "react";
import { Award, MessageSquare, Plus, Tag, Trash2 } from "lucide-react";
import type { CouponDTO } from "@/types/pos";
import { formatINR } from "@/lib/format";
import { ConfirmModal } from "@/components/ConfirmModal";

interface CrmCustomer {
  id: string;
  name: string;
  phone: string;
  totalBilled: number;
  loyaltyPoints: number;
  visitCount: number;
}

interface CrmLoyaltyClientProps {
  storeName: string;
  initialCustomers: CrmCustomer[];
  initialCoupons: CouponDTO[];
}

export function CrmLoyaltyClient({
  storeName,
  initialCustomers,
  initialCoupons,
}: CrmLoyaltyClientProps) {
  const [customers, setCustomers] = useState(initialCustomers);
  const [coupons, setCoupons] = useState(initialCoupons);

  useEffect(() => {
    setCustomers(initialCustomers);
    setCoupons(initialCoupons);
  }, [initialCustomers, initialCoupons]);
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [discountType, setDiscountType] = useState<"PERCENT" | "FLAT">("PERCENT");
  const [discountValue, setDiscountValue] = useState("10");
  const [minOrder, setMinOrder] = useState("299");
  const [campaignText, setCampaignText] = useState(
    `Special Offer from ${storeName}! Use code WELCOME10 for 10% OFF on your next visit.`
  );
  const [msg, setMsg] = useState<string | null>(null);
  const [deleteCouponTarget, setDeleteCouponTarget] = useState<CouponDTO | null>(null);
  const [deletingCoupon, setDeletingCoupon] = useState(false);

  async function refresh() {
    const res = await fetch("/api/pos/crm");
    if (res.ok) {
      const data = await res.json();
      setCustomers(data.customers ?? []);
      setCoupons(data.coupons ?? []);
    }
  }

  async function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    const res = await fetch("/api/pos/crm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_COUPON",
        code: code.trim().toUpperCase(),
        title: title.trim() || code.trim().toUpperCase(),
        discountType,
        discountValue: Number(discountValue) || 10,
        minOrderAmount: Number(minOrder) || 0,
      }),
    });
    if (res.ok) {
      setCode("");
      setTitle("");
      setMsg("Coupon saved and ready for POS billing!");
      await refresh();
    }
  }

  async function toggleCoupon(id: string) {
    await fetch("/api/pos/crm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "TOGGLE_COUPON", id }),
    });
    await refresh();
  }

  function deleteCoupon(c: CouponDTO) {
    setDeleteCouponTarget(c);
  }

  async function confirmDeleteCoupon() {
    if (!deleteCouponTarget) return;
    setDeletingCoupon(true);
    try {
      await fetch("/api/pos/crm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "DELETE_COUPON", id: deleteCouponTarget.id }),
      });
      setDeleteCouponTarget(null);
      await refresh();
    } finally {
      setDeletingCoupon(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto bg-slate-50 p-4 sm:p-6 space-y-5">
      <div className="rounded-2xl bg-slate-900 p-5 text-white">
        <h1 className="flex items-center gap-2 text-lg font-extrabold">
          <Award className="h-5 w-5 text-amber-400" />
          CRM, Loyalty Points, Coupons &amp; WhatsApp Marketing
        </h1>
        <p className="text-xs text-slate-300">
          Customers earn 1 Loyalty Point per ₹100 billed (redeemable ₹1/pt) · Promo coupons · 1-click WhatsApp offer campaigns
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Coupons Builder */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 text-xs">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <Tag className="h-4 w-4 text-emerald-600" /> Promo Coupons
          </h2>
          <form onSubmit={handleCreateCoupon} className="grid grid-cols-2 gap-2">
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Code (e.g. WELCOME10)"
              className="rounded-xl border border-slate-300 px-3 py-2 uppercase font-bold"
            />
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Offer Title"
              className="rounded-xl border border-slate-300 px-3 py-2"
            />
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as "PERCENT" | "FLAT")}
              className="rounded-xl border border-slate-300 px-3 py-2"
            >
              <option value="PERCENT">% Off</option>
              <option value="FLAT">Flat ₹ Off</option>
            </select>
            <input
              type="number"
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              placeholder="Value"
              className="rounded-xl border border-slate-300 px-3 py-2"
            />
            <input
              type="number"
              value={minOrder}
              onChange={(e) => setMinOrder(e.target.value)}
              placeholder="Min Bill ₹"
              className="rounded-xl border border-slate-300 px-3 py-2"
            />
            <button
              type="submit"
              className="flex items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 font-extrabold text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" /> Save Coupon
            </button>
          </form>

          <div className="divide-y divide-slate-100">
            {coupons.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono font-bold text-indigo-700">
                    {c.code}
                  </span>{" "}
                  <span className="font-semibold text-slate-800">{c.title}</span>
                  <div className="text-[11px] text-slate-500">
                    {c.discountType === "PERCENT"
                      ? `${c.discountValue}% OFF`
                      : `${formatINR(c.discountValue)} OFF`}{" "}
                    · Min {formatINR(c.minOrderAmount)} · Used {c.usedCount}×
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleCoupon(c.id)}
                    className={`rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                      c.isActive
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {c.isActive ? "Active" : "Paused"}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCoupon(c)}
                    className="text-rose-500 cursor-pointer"
                    title="Delete Coupon"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Loyalty Leaderboard & Campaign */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 text-xs">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <MessageSquare className="h-4 w-4 text-emerald-600" /> Customer Loyalty &amp; WhatsApp Offer
          </h2>
          <textarea
            rows={2}
            value={campaignText}
            onChange={(e) => setCampaignText(e.target.value)}
            className="w-full rounded-xl border border-slate-300 p-2.5 outline-none"
          />
          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {customers.map((c) => {
              const cleanPhone = c.phone.replace(/\D/g, "");
              const waUrl = `https://wa.me/${cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone}?text=${encodeURIComponent(
                `Hi ${c.name}, ${campaignText} (Your Loyalty Balance: ${c.loyaltyPoints} pts)`
              )}`;
              return (
                <div key={c.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="font-bold text-slate-900">{c.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {c.phone} · {c.visitCount} visits · Spent {formatINR(c.totalBilled)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-extrabold text-amber-900">
                      {c.loyaltyPoints} pts
                    </span>
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white hover:bg-emerald-700"
                    >
                      WhatsApp
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteCouponTarget)}
        title="Delete Promo Coupon?"
        message={
          deleteCouponTarget
            ? `Delete coupon "${deleteCouponTarget.code}" (${deleteCouponTarget.title})?`
            : ""
        }
        confirmLabel="Delete Coupon"
        busy={deletingCoupon}
        onCancel={() => {
          if (!deletingCoupon) setDeleteCouponTarget(null);
        }}
        onConfirm={confirmDeleteCoupon}
      />
    </div>
  );
}
