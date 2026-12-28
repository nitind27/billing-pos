"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, MapPin, Search, X } from "lucide-react";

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

const POPULAR_SHORTCUTS = [
  { label: "Kirana & Grocery", href: "/billing-software/grocery-kirana-pos-software" },
  { label: "Restaurant & KOT", href: "/billing-software/restaurant-cafe-pos-software" },
  { label: "Medical & Pharmacy", href: "/billing-software/medical-pharmacy-billing-software" },
  { label: "Garment & Apparel", href: "/billing-software/clothing-garment-pos-software" },
  { label: "Mumbai", href: "/billing-software/mumbai" },
  { label: "Delhi", href: "/billing-software/delhi" },
  { label: "Surat", href: "/billing-software/surat" },
  { label: "Bengaluru", href: "/billing-software/bengaluru" },
];

export function SeoCitySearchBar({
  placeholder = "Search your city, state, or business type (e.g. Surat, Patna, Kirana, Salon, Restaurant, GST)...",
  centered = false,
}: {
  placeholder?: string;
  centered?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<DirectoryHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handlePointerDown(e: MouseEvent) {
      if (!containerRef.current?.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setDropdownOpen(false);
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setDropdownOpen(false);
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
        setDropdownOpen(true);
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

  const trimmedQuery = query.trim();
  const showPanel =
    dropdownOpen && trimmedQuery.length >= 2 && (results.length > 0 || !loading);

  return (
    <div
      ref={containerRef}
      className={`relative z-50 w-full max-w-3xl ${centered ? "mx-auto" : ""}`}
    >
      <div className="flex items-center gap-2.5 rounded-2xl border border-white/15 bg-slate-900/95 px-4 py-3 shadow-xl ring-1 ring-white/5 transition focus-within:border-emerald-400 focus-within:ring-2 focus-within:ring-emerald-400/40">
        <Search className="h-4 w-4 shrink-0 text-emerald-400" />
        <input
          type="text"
          value={query}
          onFocus={() => {
            if (trimmedQuery.length >= 2) setDropdownOpen(true);
          }}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          aria-label="Search Indian cities, states, and billing software categories"
          aria-expanded={showPanel}
          autoComplete="off"
          className="w-full bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none"
        />
        {loading && (
          <span className="shrink-0 text-[11px] font-semibold text-emerald-300">
            Searching...
          </span>
        )}
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setResults([]);
              setDropdownOpen(false);
            }}
            aria-label="Clear search"
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div
        className={`mt-2.5 flex flex-wrap items-center gap-1.5 ${
          centered ? "justify-center" : ""
        }`}
      >
        <span className="text-[11px] font-semibold text-slate-400">Popular:</span>
        {POPULAR_SHORTCUTS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200 transition hover:border-emerald-400/50 hover:bg-emerald-500/15 hover:text-emerald-200"
          >
            {item.label}
          </Link>
        ))}
      </div>

      {showPanel && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-[54px] z-[70] max-h-80 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 text-slate-900 shadow-[0_24px_60px_-12px_rgba(2,6,23,0.45)] ring-1 ring-slate-900/5"
        >
          {results.length > 0 ? (
            <>
              <div className="flex items-center justify-between px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                <span>Matching Solutions ({results.length})</span>
                <span>Press Esc to close</span>
              </div>
              {results.map((item) => (
                <Link
                  key={`${item.badge}-${item.slug}`}
                  href={item.url}
                  onClick={() => setDropdownOpen(false)}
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
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
                    {item.badge}
                    <ArrowRight className="h-3 w-3" />
                  </span>
                </Link>
              ))}
            </>
          ) : (
            <div className="px-4 py-4 text-center text-xs text-slate-500">
              No matching city, state, or category found for &ldquo;{trimmedQuery}&rdquo;.{" "}
              <Link
                href="/billing-software"
                className="font-bold text-emerald-700 hover:underline"
              >
                Browse All Directory →
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
