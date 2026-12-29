"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  MapPin,
  Phone,
  RefreshCw,
  Search,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { formatINR } from "@/lib/format";

interface PublicMenuItem {
  id: string;
  name: string;
  category: string;
  unit: string;
  packSize: string | null;
  brand: string | null;
  imageUrl: string | null;
  sellingPrice: number;
  mrp: number;
  gstRate: number;
  isAvailable: boolean;
}

interface PublicMenuPayload {
  store: {
    id: string;
    name: string;
    slug: string;
    logoUrl: string | null;
    tagline: string | null;
    phone: string;
    address: string | null;
    city: string | null;
    state: string | null;
  };
  todayMenuMode: "SELECTED" | "ALL";
  todayMenuNote: string;
  updatedAt: string | null;
  items: PublicMenuItem[];
}

export function PublicMenuClient({ slug }: { slug: string }) {
  const [data, setData] = useState<PublicMenuPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [catFilter, setCatFilter] = useState("ALL");
  const [searchQ, setSearchQ] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/public/menu/${encodeURIComponent(slug)}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Menu unavailable.");
        return;
      }
      setData(json as PublicMenuPayload);
    } catch {
      setError("Failed to load menu. Check internet and retry.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  const categories = useMemo(() => {
    if (!data) return ["ALL"];
    return [
      "ALL",
      ...Array.from(
        new Set(data.items.map((i) => i.category.trim()).filter(Boolean))
      ),
    ];
  }, [data]);

  const visibleItems = useMemo(() => {
    if (!data) return [];
    const q = searchQ.trim().toLowerCase();
    return data.items.filter((i) => {
      if (catFilter !== "ALL" && i.category.trim() !== catFilter) return false;
      if (!q) return true;
      return (
        i.name.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q) ||
        (i.packSize ?? "").toLowerCase().includes(q)
      );
    });
  }, [data, catFilter, searchQ]);

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, PublicMenuItem[]>();
    for (const item of visibleItems) {
      const cat = item.category.trim() || "Specials";
      const arr = map.get(cat) ?? [];
      arr.push(item);
      map.set(cat, arr);
    }
    return Array.from(map.entries());
  }, [visibleItems]);

  if (loading && !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 text-white p-6">
        <UtensilsCrossed className="h-9 w-9 animate-pulse text-emerald-400" />
        <p className="mt-3 text-sm font-bold text-slate-300">
          Loading Today&apos;s Fresh Menu...
        </p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <UtensilsCrossed className="h-10 w-10 text-rose-500" />
        <h1 className="mt-3 text-lg font-black text-slate-900">Menu Unavailable</h1>
        <p className="mt-1 text-xs text-slate-500">{error || "Store not found."}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  const todayLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      {/* Restaurant Hero Banner */}
      <header className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 px-4 pt-6 pb-5 text-white shadow-md">
        <div className="mx-auto max-w-3xl space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {data.store.logoUrl ? (
                <img
                  src={data.store.logoUrl}
                  alt={data.store.name}
                  className="h-12 w-12 rounded-2xl border border-white/20 bg-white object-contain p-1"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
                  <UtensilsCrossed className="h-6 w-6" />
                </div>
              )}
              <div>
                <div className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Today&apos;s Menu · {todayLabel}
                </div>
                <h1 className="mt-1 text-xl font-black tracking-tight">
                  {data.store.name}
                </h1>
                {data.store.tagline && (
                  <p className="text-xs text-slate-300">{data.store.tagline}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] font-bold hover:bg-white/20 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
            {(data.store.address || data.store.city) && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                {[data.store.address, data.store.city].filter(Boolean).join(", ")}
              </span>
            )}
            {data.store.phone && (
              <a
                href={`tel:${data.store.phone}`}
                className="inline-flex items-center gap-1 font-bold text-emerald-300 hover:underline"
              >
                <Phone className="h-3.5 w-3.5" />
                {data.store.phone}
              </a>
            )}
          </div>

          {data.todayMenuNote && (
            <div className="flex items-start gap-2 rounded-2xl border border-amber-400/40 bg-amber-400/15 px-3.5 py-2.5 text-xs font-bold text-amber-100">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <span>{data.todayMenuNote}</span>
            </div>
          )}
        </div>
      </header>

      {/* Search & Category Filter */}
      <div className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur px-4 py-3 shadow-2xs">
        <div className="mx-auto max-w-3xl space-y-2.5">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Search dish, Fixed Thali, sabji, tea, snacks..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs font-semibold outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCatFilter(c)}
                className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] font-extrabold transition cursor-pointer ${
                  catFilter === c
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                {c === "ALL" ? `All Dishes (${data.items.length})` : c}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Menu Cards */}
      <main className="mx-auto max-w-3xl px-4 pt-4 space-y-5">
        {groupedByCategory.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
            No dishes found in Today&apos;s Menu right now.
          </div>
        ) : (
          groupedByCategory.map(([cat, items]) => (
            <section key={cat} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black uppercase tracking-wide text-slate-900">
                  {cat}
                </h2>
                <span className="text-[11px] font-bold text-slate-400">
                  {items.length} items
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {items.map((item) => {
                  const isNonVeg =
                    (item.brand ?? "").toLowerCase().includes("non");
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-block h-2.5 w-2.5 shrink-0 rounded-sm border ${
                              isNonVeg
                                ? "border-rose-600 bg-rose-500"
                                : "border-emerald-600 bg-emerald-500"
                            }`}
                          />
                          <h3 className="truncate text-sm font-extrabold text-slate-900">
                            {item.name}
                          </h3>
                        </div>
                        {item.packSize && (
                          <p className="text-[11px] font-medium text-slate-600 line-clamp-2">
                            {item.packSize}
                          </p>
                        )}
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-emerald-700 tabular-nums">
                            {formatINR(item.sellingPrice)}
                          </span>
                          <span className="text-[10.5px] font-semibold text-slate-400">
                            / {item.unit}
                          </span>
                          {item.mrp > item.sellingPrice && (
                            <span className="text-[10.5px] text-slate-400 line-through">
                              {formatINR(item.mrp)}
                            </span>
                          )}
                        </div>
                      </div>
                      {item.imageUrl && (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="h-16 w-16 shrink-0 rounded-xl border border-slate-100 object-cover"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}

        <footer className="pt-4 text-center text-[11px] text-slate-400">
          Live Digital Menu powered by BillBadshah POS · Updates automatically every day
        </footer>
      </main>
    </div>
  );
}
