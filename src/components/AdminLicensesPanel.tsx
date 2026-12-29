"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { SoftwareLicenseDTO } from "@/lib/license-server";
import type { StoreDTO } from "@/types/pos";
import { formatDate } from "@/lib/format";
import { ConfirmModal } from "@/components/ConfirmModal";

export function AdminLicensesPanel({ stores }: { stores: StoreDTO[] }) {
  const [licenses, setLicenses] = useState<SoftwareLicenseDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteLicId, setDeleteLicId] = useState<string | null>(null);
  const [deletingLic, setDeletingLic] = useState(false);

  const [storeId, setStoreId] = useState("");
  const [storeName, setStoreName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [durationDays, setDurationDays] = useState("365");
  const [maxMachines, setMaxMachines] = useState("1");
  const [notes, setNotes] = useState("");

  async function loadLicenses() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/licenses", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setLicenses(d.licenses ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadLicenses();
  }, []);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const res = await fetch("/api/admin/licenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: storeId || undefined,
          storeName: storeName.trim(),
          customerPhone: customerPhone.trim() || undefined,
          durationDays: Number(durationDays) || 365,
          maxMachines: Number(maxMachines) || 1,
          notes: notes.trim() || undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Failed to generate key.");
        return;
      }
      setLicenses((prev) => [d.license, ...prev]);
      setStoreId("");
      setStoreName("");
      setCustomerPhone("");
      setNotes("");
    } catch {
      setError("Network error while generating activation key.");
    } finally {
      setCreating(false);
    }
  }

  function copyKey(lic: SoftwareLicenseDTO, withMessage = false) {
    const text = withMessage
      ? `BillBadshah POS Desktop — 1-Year Software Activation Key\nStore: ${lic.storeName}\nActivation Key: ${lic.licenseKey}\nValid Until: ${formatDate(lic.expiresAt)} (${lic.durationDays} days)\nMax PCs: ${lic.maxMachines}\nSupport: +91 87359 95467`
      : lic.licenseKey;
    navigator.clipboard?.writeText(text);
    setCopiedId(`${lic.id}-${withMessage ? "msg" : "key"}`);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <KeyRound className="h-5 w-5 text-emerald-600" />
              Desktop Software 1-Year Activation Key Generator
            </h2>
            <p className="text-xs text-slate-500">
              Generate tamper-proof 1-year activation keys for the BillBadshah Desktop Software (.exe setup). Works both 100% offline &amp; online!
            </p>
          </div>
          <button
            type="button"
            onClick={loadLicenses}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleGenerate} className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-6">
          <div className="sm:col-span-2">
            <label className="mb-1 block font-semibold text-slate-700">
              Link Existing Store (Optional)
            </label>
            <select
              value={storeId}
              onChange={(e) => {
                const sid = e.target.value;
                setStoreId(sid);
                const found = stores.find((s) => s.id === sid);
                if (found) {
                  setStoreName(found.name);
                  setCustomerPhone(found.phone);
                }
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 outline-none"
            >
              <option value="">-- Standalone / New Client --</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.ownerName})
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block font-semibold text-slate-700">
              Client / Store Name *
            </label>
            <input
              required
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="e.g. Patel Supermart"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Validity Duration
            </label>
            <select
              value={durationDays}
              onChange={(e) => setDurationDays(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 outline-none"
            >
              <option value="365">1 Year (365 Days)</option>
              <option value="730">2 Years (730 Days)</option>
              <option value="180">6 Months (180 Days)</option>
              <option value="30">1 Month (30 Days)</option>
              <option value="7">7 Days Trial</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Max Counters (PCs)
            </label>
            <select
              value={maxMachines}
              onChange={(e) => setMaxMachines(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 outline-none"
            >
              <option value="1">1 PC</option>
              <option value="2">2 PCs</option>
              <option value="3">3 PCs</option>
              <option value="5">5 PCs</option>
              <option value="10">10 PCs</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block font-semibold text-slate-700">
              Client Mobile (Optional)
            </label>
            <input
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block font-semibold text-slate-700">
              Notes (Optional)
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Paid ₹2,999 yearly / City..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none"
            />
          </div>

          <div className="flex items-end sm:col-span-2">
            <button
              type="submit"
              disabled={creating}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {creating ? "Generating..." : "Generate 1-Year Activation Key"}
            </button>
          </div>
        </form>
      </div>

      {/* License Keys Table */}
      <div className="space-y-3">
        {licenses.map((lic) => {
          const isExpired = new Date(lic.expiresAt).getTime() < Date.now();
          return (
            <div
              key={lic.id}
              className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold text-slate-900">
                    {lic.storeName}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      lic.status === "REVOKED"
                        ? "bg-rose-100 text-rose-700"
                        : isExpired
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {lic.status === "REVOKED" ? (
                      <ShieldAlert className="h-3 w-3" />
                    ) : (
                      <ShieldCheck className="h-3 w-3" />
                    )}
                    {lic.status === "REVOKED"
                      ? "REVOKED"
                      : isExpired
                      ? "EXPIRED"
                      : `ACTIVE · ${lic.durationDays}d`}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Expires: {formatDate(lic.expiresAt)} &middot; Machines:{" "}
                    {lic.activatedMachines.length}/{lic.maxMachines}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded-lg border border-slate-200 bg-slate-950 px-3 py-1.5 font-mono text-xs font-bold tracking-wide text-emerald-300 select-all">
                    {lic.licenseKey}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyKey(lic, false)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {copiedId === `${lic.id}-key` ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedId === `${lic.id}-key` ? "Copied!" : "Copy Key"}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyKey(lic, true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    {copiedId === `${lic.id}-msg` ? "Copied Message ✓" : "Copy WhatsApp Msg"}
                  </button>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch("/api/admin/licenses", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ id: lic.id, extendDays: 365 }),
                    });
                    if (res.ok) {
                      const d = await res.json();
                      setLicenses((prev) =>
                        prev.map((x) => (x.id === lic.id ? d.license : x))
                      );
                    }
                  }}
                  className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 font-bold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
                >
                  +1 Year Renew
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const nextStatus = lic.status === "ACTIVE" ? "REVOKED" : "ACTIVE";
                    const res = await fetch("/api/admin/licenses", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ id: lic.id, status: nextStatus }),
                    });
                    if (res.ok) {
                      const d = await res.json();
                      setLicenses((prev) =>
                        prev.map((x) => (x.id === lic.id ? d.license : x))
                      );
                    }
                  }}
                  className={`rounded-lg border px-2.5 py-1.5 font-bold cursor-pointer ${
                    lic.status === "ACTIVE"
                      ? "border-amber-200 bg-amber-50 text-amber-800"
                      : "border-emerald-200 bg-emerald-50 text-emerald-800"
                  }`}
                >
                  {lic.status === "ACTIVE" ? "Revoke" : "Activate"}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteLicId(lic.id)}
                  className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                  title="Delete Activation Key"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}

        {!loading && licenses.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
            No activation keys generated yet. Generate a 1-Year key above for any client!
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteLicId)}
        title="Delete Activation Key?"
        message="Delete this desktop activation key record permanently? Bound devices using this key will lose offline validation on next sync."
        confirmLabel="Delete Key"
        busy={deletingLic}
        onCancel={() => {
          if (!deletingLic) setDeleteLicId(null);
        }}
        onConfirm={async () => {
          if (!deleteLicId) return;
          setDeletingLic(true);
          try {
            const res = await fetch(`/api/admin/licenses?id=${encodeURIComponent(deleteLicId)}`, {
              method: "DELETE",
            });
            if (res.ok) {
              setLicenses((prev) => prev.filter((x) => x.id !== deleteLicId));
            }
            setDeleteLicId(null);
          } finally {
            setDeletingLic(false);
          }
        }}
      />
    </div>
  );
}
