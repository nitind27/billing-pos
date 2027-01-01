"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Printer,
  QrCode,
  Search,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import type { ProductDTO } from "@/types/pos";
import { formatINR } from "@/lib/format";

interface TodayMenuManagerClientProps {
  store: {
    id: string;
    name: string;
    slug: string;
    logoUrl: string | null;
    tagline: string | null;
    phone: string;
    address: string | null;
    city: string | null;
  };
  fixedMenuUrl: string;
  initialTodayMenuIds: string[];
  initialTodayMenuMode: "SELECTED" | "ALL";
  initialTodayMenuNote: string;
  initialUpdatedAt: string | null;
  products: ProductDTO[];
}

export function TodayMenuManagerClient({
  store,
  fixedMenuUrl,
  initialTodayMenuIds,
  initialTodayMenuMode,
  initialTodayMenuNote,
  initialUpdatedAt,
  products,
}: TodayMenuManagerClientProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(initialTodayMenuIds);
  const [mode, setMode] = useState<"SELECTED" | "ALL">(initialTodayMenuMode);
  const [note, setNote] = useState(initialTodayMenuNote);
  const [updatedAt, setUpdatedAt] = useState(initialUpdatedAt);
  const [catFilter, setCatFilter] = useState("ALL");
  const [searchQ, setSearchQ] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const liveUrl = useMemo(() => {
    if (typeof window !== "undefined" && fixedMenuUrl.includes("localhost")) {
      return `${window.location.origin}/menu/${store.slug || store.id}`;
    }
    return fixedMenuUrl;
  }, [fixedMenuUrl, store.id, store.slug]);

  useEffect(() => {
    void QRCode.toDataURL(liveUrl, {
      width: 520,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [liveUrl]);

  const categories = useMemo(
    () => [
      "ALL",
      ...Array.from(
        new Set(products.map((p) => p.category.trim()).filter(Boolean))
      ),
    ],
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return products.filter((p) => {
      if (catFilter !== "ALL" && p.category.trim() !== catFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.packSize ?? "").toLowerCase().includes(q)
      );
    });
  }, [products, catFilter, searchQ]);

  async function handleSave(nextIds = selectedIds, nextMode = mode, nextNote = note) {
    setSaving(true);
    setToast(null);
    try {
      const res = await fetch("/api/pos/today-menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          todayMenuIds: nextIds,
          todayMenuMode: nextMode,
          todayMenuNote: nextNote,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setUpdatedAt(data.todayMenuUpdatedAt || new Date().toISOString());
        setToast("✓ Today's Menu saved! Same Fixed QR scan karne par naya menu live dikhega.");
      } else {
        setToast(data.error || "Failed to save Today's Menu.");
      }
    } finally {
      setSaving(false);
    }
  }

  function toggleItem(id: string) {
    setMode("SELECTED");
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function handleDownloadQr() {
    if (!qrDataUrl) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `${store.slug || "restaurant"}-fixed-menu-qr.png`;
    a.click();
  }

  function handleCopyLink() {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(liveUrl);
      setToast("Fixed Menu URL copied!");
    }
  }

  const activeCount = mode === "ALL" ? products.length : selectedIds.length;

  return (
    <div className="h-full overflow-y-auto bg-slate-50 p-4 sm:p-6 space-y-5">
      {/* Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 p-5 text-white">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-extrabold">
            <QrCode className="h-5 w-5 text-emerald-400" />
            Today&apos;s Menu &amp; Fixed Permanent QR Code
          </h1>
          <p className="text-xs text-slate-300">
            Ek baar Fixed QR print karein · Daily yahan se aaj ka menu ON/OFF karein · Customer scan karte hi aaj ka menu dekhega
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={liveUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Customer View
          </a>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" />
            {saving ? "Saving..." : `Save Today's Menu (${activeCount})`}
          </button>
        </div>
      </div>

      {toast && (
        <div className="no-print rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          {toast}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Fixed Printable QR Card */}
        <div className="lg:col-span-4 space-y-3">
          <div className="rounded-2xl border-2 border-slate-900 bg-white p-6 text-center shadow-sm print:border print:shadow-none">
            <div className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-800">
              <Sparkles className="h-3 w-3" />
              Scan For Today&apos;s Menu
            </div>
            <h2 className="mt-2 text-lg font-black text-slate-900">{store.name}</h2>
            {store.tagline && (
              <p className="text-[11px] text-slate-500">{store.tagline}</p>
            )}
            <div className="my-4 flex justify-center">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Fixed Today Menu QR"
                  className="h-52 w-52 rounded-2xl border border-slate-200 p-2 bg-white"
                />
              ) : (
                <div className="flex h-52 w-52 items-center justify-center rounded-2xl border border-dashed border-slate-300 text-xs text-slate-400">
                  Generating Fixed QR...
                </div>
              )}
            </div>
            <div className="rounded-xl bg-slate-100 px-3 py-2 text-[10.5px] font-mono font-bold text-slate-700 break-all">
              {liveUrl}
            </div>
            <p className="mt-2 text-[11px] font-semibold text-slate-500">
              Yeh QR hamesha FIX rahega — roz menu change hone par dobara QR print karne ki zarurat nahi hai.
            </p>
            <div className="no-print mt-4 grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                Print QR
              </button>
              <button
                type="button"
                onClick={handleDownloadQr}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white py-2.5 font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Download PNG
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 py-2 font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Public Menu Link
              </button>
            </div>
          </div>
        </div>

        {/* Daily Menu Selector */}
        <div className="no-print lg:col-span-8 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Select Today&apos;s Available Dishes &amp; Fixed Thalis
              </h3>
              <p className="text-[11px] text-slate-500">
                {updatedAt
                  ? `Last updated: ${new Date(updatedAt).toLocaleString("en-IN")}`
                  : "Pick dishes for today and click Save Today's Menu"}
              </p>
            </div>
            <div className="flex rounded-xl border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMode("SELECTED")}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-extrabold cursor-pointer ${
                  mode === "SELECTED" ? "bg-slate-900 text-white" : "text-slate-600"
                }`}
              >
                Selected Today ({selectedIds.length})
              </button>
              <button
                type="button"
                onClick={() => setMode("ALL")}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-extrabold cursor-pointer ${
                  mode === "ALL" ? "bg-slate-900 text-white" : "text-slate-600"
                }`}
              >
                All Active ({products.length})
              </button>
            </div>
          </div>

          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Today's Special / Announcement (e.g. Aaj Special: Gujarati Thali ₹160 · Unlimited Dal & Roti!)"
            className="w-full rounded-xl border border-amber-300 bg-amber-50/60 px-3 py-2.5 text-xs font-semibold outline-none focus:border-amber-500"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative min-w-[140px] flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search dish or Fixed Thali..."
                className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setMode("SELECTED");
                  setSelectedIds(products.map((p) => p.id));
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold hover:bg-slate-50 cursor-pointer"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("SELECTED");
                  setSelectedIds(
                    products
                      .filter(
                        (p) =>
                          p.unit.toLowerCase() === "thali" ||
                          p.name.toLowerCase().includes("thali") ||
                          p.category.toLowerCase().includes("thali")
                      )
                      .map((p) => p.id)
                  );
                }}
                className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 font-bold text-amber-900 cursor-pointer"
              >
                Only Thalis
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("SELECTED");
                  setSelectedIds([]);
                }}
                className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 font-bold text-rose-700 cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCatFilter(c)}
                className={`shrink-0 rounded-lg px-3 py-1 text-[11px] font-bold cursor-pointer ${
                  catFilter === c
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-600"
                }`}
              >
                {c === "ALL" ? `All (${products.length})` : c}
              </button>
            ))}
          </div>

          <div className="grid max-h-[54vh] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
            {filteredProducts.map((p) => {
              const checked = mode === "ALL" || selectedIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggleItem(p.id)}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition cursor-pointer ${
                    checked
                      ? "border-emerald-500 bg-emerald-50/70"
                      : "border-slate-200 bg-white opacity-70 hover:opacity-100"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 font-extrabold text-slate-900">
                      <UtensilsCrossed className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span className="truncate">{p.name}</span>
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-slate-500 truncate">
                      {p.category} · {formatINR(p.sellingPrice)} / {p.unit}
                      {p.packSize ? ` · ${p.packSize}` : ""}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-black ${
                      checked
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {checked ? "ON TODAY" : "OFF"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
