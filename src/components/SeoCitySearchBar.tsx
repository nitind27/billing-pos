"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, MapPin, Search } from "lucide-react";

interface DirectoryHit {
  slug: string;
  name: string;
  url: string;
  meta: string;
  badge: string;
}

interface DirectoryApiResponse {
  categories: { slug: string; name: string; shortName: string }[];
  states: { slug: string; name: string; type: string }[];
  cities: { slug: string; name: string; state: string; tier: string }[];
}

export function SeoCitySearchBar({
  placeholder = "Search your city, state, or business type (e.g. Surat, Patna, Kirana, Salon, Restaurant, GST)...",
}: {
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<DirectoryHit[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/seo/directory?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const data = (await res.json()) as DirectoryApiResponse;
        const hits: DirectoryHit[] = [
          ...data.categories.slice(0, 4).map((c) => ({
            slug: c.slug,
            name: c.name,
            url: `/billing-software/${c.slug}`,
            meta: "Billing Category / Service POS",
            badge: "Industry",
          })),
          ...data.states.slice(0, 4).map((s) => ({
            slug: s.slug,
            name: `Billing Software in ${s.name}`,
            url: `/billing-software/${s.slug}`,
            meta: `${s.type} Coverage`,
            badge: s.type,
          })),
          ...data.cities.slice(0, 8).map((c) => ({
            slug: c.slug,
            name: `POS & Billing Software in ${c.name}`,
            url: `/billing-software/${c.slug}`,
            meta: `${c.state} · ${c.tier}`,
            badge: "City",
          })),
        ];
        setResults(hits.slice(0, 10));
      } catch {
        // Ignore aborted requests
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return (
    <div className="relative w-full max-w-2xl">
      <div className="flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-900/90 px-4 py-3 shadow-lg focus-within:border-emerald-400">
        <Search className="h-4 w-4 shrink-0 text-emerald-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          aria-label="Search Indian cities, states, and billing software categories"
          className="w-full bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none"
        />
        {loading && (
          <span className="shrink-0 text-[11px] font-semibold text-emerald-300">
            Searching...
          </span>
        )}
      </div>

      {results.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-40 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 text-slate-900 shadow-2xl">
          {results.map((item) => (
            <Link
              key={`${item.badge}-${item.slug}`}
              href={item.url}
              className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-emerald-50"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                {item.badge === "Industry" ? (
                  <Building2 className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <MapPin className="h-4 w-4 shrink-0 text-indigo-600" />
                )}
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-slate-900">
                    {item.name}
                  </div>
                  <div className="truncate text-[11px] text-slate-500">
                    {item.meta}
                  </div>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                {item.badge}
                <ArrowRight className="h-3 w-3" />
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
