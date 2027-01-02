"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock3,
  Eye,
  Globe2,
  MapPin,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { formatDateTime } from "@/lib/format";
import type {
  AnalyticsEventDTO,
  AnalyticsOverviewDTO,
  AnalyticsRange,
} from "@/lib/analytics-types";

type InnerTab = "OVERVIEW" | "WHO" | "SEARCHES" | "LOCATIONS" | "LIVE";

const RANGE_OPTIONS: Array<{ id: AnalyticsRange; label: string }> = [
  { id: "today", label: "Today" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "90d", label: "90 days" },
];

const KIND_BADGE: Record<AnalyticsEventDTO["actorKind"], string> = {
  STAFF: "border-emerald-200 bg-emerald-50 text-emerald-800",
  CUSTOMER: "border-sky-200 bg-sky-50 text-sky-800",
  GUEST: "border-slate-200 bg-slate-100 text-slate-700",
};

function matchesQuery(haystack: string, query: string): boolean {
  if (!query) return true;
  return haystack.toLowerCase().includes(query);
}

export function AdminAnalysisPanel() {
  const [range, setRange] = useState<AnalyticsRange>("7d");
  const [innerTab, setInnerTab] = useState<InnerTab>("OVERVIEW");
  const [data, setData] = useState<AnalyticsOverviewDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<
    | { mode: "bulk"; scope: "all" | "range" }
    | { mode: "row"; event: AnalyticsEventDTO }
    | null
  >(null);

  const load = useCallback(async (nextRange: AnalyticsRange) => {
    try {
      const res = await fetch(`/api/admin/analytics?range=${nextRange}`, {
        cache: "no-store",
      });
      const json = (await res.json().catch(() => ({}))) as
        | AnalyticsOverviewDTO
        | { error?: string };
      if (!res.ok || !("totals" in json)) {
        throw new Error(
          "error" in json && json.error
            ? json.error
            : "Could not load page analysis."
        );
      }
      setData(json);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load page analysis.");
    } finally {
      setLoading(false);
    }
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      const payload =
        deleteTarget.mode === "row"
          ? { id: deleteTarget.event.id }
          : { scope: deleteTarget.scope, range };
      const res = await fetch("/api/admin/analytics", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        deletedCount?: number;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not delete Page Analysis data.");
      }
      const deletedCount = Number(json.deletedCount ?? 0);
      setDeleteTarget(null);
      setNotice(
        deleteTarget.mode === "row"
          ? "Removed 1 Page Analysis entry."
          : `Deleted ${deletedCount} Page Analysis record${deletedCount === 1 ? "" : "s"}. Stores, bills, and other modules were not touched.`
      );
      await load(range);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete Page Analysis data."
      );
    } finally {
      setDeleting(false);
    }
  }, [deleteTarget, load, range]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/analytics?range=${range}`, { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as
          | AnalyticsOverviewDTO
          | { error?: string };
        if (cancelled) return;
        if (!res.ok || !("totals" in json)) {
          throw new Error(
            "error" in json && json.error
              ? json.error
              : "Could not load page analysis."
          );
        }
        setData(json);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Could not load page analysis."
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [range]);

  const q = filter.trim().toLowerCase();

  const filteredWho = useMemo(() => {
    if (!data) return [];
    return data.whoOpened.filter((row) =>
      matchesQuery(
        [
          row.actorLabel,
          row.userEmail,
          row.userRole,
          row.storeName,
          row.locationLabel,
          row.lastPath,
          ...row.pages.map((p) => p.path),
        ]
          .filter(Boolean)
          .join(" "),
        q
      )
    );
  }, [data, q]);

  const filteredSearches = useMemo(() => {
    if (!data) return [];
    return data.searchLog.filter((row) =>
      matchesQuery(
        [
          row.searchQuery,
          row.actorLabel,
          row.userEmail,
          row.storeName,
          row.locationLabel,
          row.path,
          row.searchSource,
        ]
          .filter(Boolean)
          .join(" "),
        q
      )
    );
  }, [data, q]);

  const filteredLocations = useMemo(() => {
    if (!data) return [];
    return data.locations.filter((row) =>
      matchesQuery(
        [row.locationLabel, row.city, row.region, row.country]
          .filter(Boolean)
          .join(" "),
        q
      )
    );
  }, [data, q]);

  const filteredLive = useMemo(() => {
    if (!data) return [];
    return data.recent.filter((row) =>
      matchesQuery(
        [
          row.actorLabel,
          row.path,
          row.searchQuery,
          row.locationLabel,
          row.storeName,
          row.pageTitle,
        ]
          .filter(Boolean)
          .join(" "),
        q
      )
    );
  }, [data, q]);

  const maxHourly = Math.max(
    1,
    ...(data?.hourly.map((h) => h.pageViews + h.searches) ?? [1])
  );

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-emerald-600" />
              <h2 className="text-base font-extrabold text-slate-900">
                Landing Page Analysis
              </h2>
            </div>
            <p className="mt-1 max-w-2xl text-xs text-slate-500">
              Counts public landing page visits, searches, and visitor locations
              only (after-login POS, Admin, and User Panel traffic is excluded).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setLoading(true);
                  setRange(opt.id);
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  range === opt.id
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {opt.label}
              </button>
            ))}
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setError(null);
                  setNotice(null);
                  void load(range);
                }}
                disabled={loading || deleting}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
              >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget({ mode: "bulk", scope: "all" })}
              disabled={loading || deleting}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Analysis Data
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
          {[
            {
              label: "Page opens",
              value: data?.totals.pageViews ?? 0,
              icon: Eye,
            },
            {
              label: "Unique visitors",
              value: data?.totals.uniqueVisitors ?? 0,
              icon: Users,
            },
            {
              label: "Logged-in users",
              value: data?.totals.uniqueUsers ?? 0,
              icon: Activity,
            },
            {
              label: "Searches",
              value: data?.totals.searches ?? 0,
              icon: Search,
            },
            {
              label: "People who searched",
              value: data?.totals.uniqueSearchers ?? 0,
              icon: Search,
            },
            {
              label: "Locations",
              value: data?.totals.locations ?? 0,
              icon: MapPin,
            },
            {
              label: "Active stores",
              value: data?.totals.storesActive ?? 0,
              icon: Globe2,
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                  <span>{card.label}</span>
                  <Icon className="h-3.5 w-3.5 text-emerald-600" />
                </div>
                <div className="mt-2 text-xl font-extrabold tabular-nums text-slate-900">
                  {card.value}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {(
            [
              ["OVERVIEW", "Overview"],
              ["WHO", "Who opened pages"],
              ["SEARCHES", "Who searched"],
              ["LOCATIONS", "Search locations"],
              ["LIVE", "Live activity"],
            ] as Array<[InnerTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setInnerTab(id)}
              className={`shrink-0 rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer ${
                innerTab === id
                  ? "bg-emerald-600 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by person, page, search, city..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-800 outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="rounded-lg p-1 text-rose-700 hover:bg-rose-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading page analysis...
        </div>
      ) : !data ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No analysis data yet. Open a page or run a search to start tracking.
        </div>
      ) : innerTab === "OVERVIEW" ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900">Most opened pages</h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Pages with the highest open count in this range
            </p>
            <div className="mt-4 space-y-2">
              {data.topPages.length === 0 ? (
                <Empty text="No page opens recorded yet." />
              ) : (
                data.topPages
                  .filter((row) =>
                    matchesQuery(`${row.path} ${row.pageTitle ?? ""}`, q)
                  )
                  .map((row) => (
                    <div
                      key={row.path}
                      className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-slate-900">
                          {row.pageTitle || row.path}
                        </div>
                        <div className="truncate text-[11px] text-slate-500">
                          {row.path}
                        </div>
                        <div className="mt-1 text-[10px] text-slate-400">
                          Last opened {formatDateTime(row.lastOpenedAt)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-extrabold tabular-nums text-slate-900">
                          {row.views}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {row.uniqueVisitors} visitors
                        </div>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900">Top searches</h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              What people searched, and the location that searched it most
            </p>
            <div className="mt-4 space-y-2">
              {data.topSearches.length === 0 ? (
                <Empty text="No searches recorded yet." />
              ) : (
                data.topSearches
                  .filter((row) =>
                    matchesQuery(`${row.query} ${row.topLocation}`, q)
                  )
                  .map((row) => (
                    <div
                      key={row.query}
                      className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-slate-900">
                          “{row.query}”
                        </div>
                        <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                          <MapPin className="h-3 w-3" />
                          {row.topLocation}
                        </div>
                        <div className="mt-1 text-[10px] text-slate-400">
                          Last searched {formatDateTime(row.lastSearchedAt)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-extrabold tabular-nums text-slate-900">
                          {row.count}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {row.uniqueSearchers} people
                        </div>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-2">
            <h3 className="text-sm font-bold text-slate-900">Activity by hour</h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Page opens and searches across the selected range
            </p>
            <div className="mt-4 grid grid-cols-12 gap-1">
              {data.hourly.map((row) => {
                const total = row.pageViews + row.searches;
                const height = Math.max(8, Math.round((total / maxHourly) * 72));
                return (
                  <div key={row.hour} className="flex flex-col items-center gap-1">
                    <div
                      title={`${row.hour}: ${row.pageViews} opens, ${row.searches} searches`}
                      className="w-full rounded-t bg-emerald-500/80"
                      style={{ height }}
                    />
                    <span className="hidden text-[9px] text-slate-400 sm:block">
                      {row.hour.slice(0, 2)}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : innerTab === "WHO" ? (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-100 px-5 py-4">
            <h3 className="text-sm font-bold text-slate-900">Who opened which pages</h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Logged-in staff, customers, and guest visitors with the pages they opened
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Person</th>
                  <th className="px-4 py-3 font-semibold">Store</th>
                  <th className="px-4 py-3 font-semibold">Location</th>
                  <th className="px-4 py-3 font-semibold">Pages opened</th>
                  <th className="px-4 py-3 font-semibold">Opens</th>
                  <th className="px-4 py-3 font-semibold">Searches</th>
                  <th className="px-4 py-3 font-semibold">Last seen</th>
                </tr>
              </thead>
              <tbody>
                {filteredWho.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No page-open records match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredWho.map((row) => (
                    <tr key={row.actorKey} className="border-t border-slate-100 align-top">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{row.actorLabel}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.userEmail || "No login"}
                        </div>
                        <span
                          className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${KIND_BADGE[row.actorKind]}`}
                        >
                          {row.actorKind}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {row.storeName || "Website / no store"}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{row.locationLabel}</td>
                      <td className="px-4 py-3">
                        <div className="space-y-1">
                          {row.pages.map((page) => (
                            <div key={page.path} className="text-slate-700">
                              <span className="font-semibold">{page.path}</span>
                              <span className="ml-1 text-slate-400">×{page.views}</span>
                            </div>
                          ))}
                          {row.pages.length === 0 && (
                            <span className="text-slate-400">No page open in range</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-bold tabular-nums">{row.pageViews}</td>
                      <td className="px-4 py-3 font-bold tabular-nums">{row.searches}</td>
                      <td className="px-4 py-3 text-slate-600">
                        <div>{formatDateTime(row.lastSeenAt)}</div>
                        <div className="text-[11px] text-slate-400">{row.lastPath}</div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : innerTab === "SEARCHES" ? (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-100 px-5 py-4">
            <h3 className="text-sm font-bold text-slate-900">Who searched what</h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Every captured search with person, store, page, and location
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Search</th>
                  <th className="px-4 py-3 font-semibold">Who</th>
                  <th className="px-4 py-3 font-semibold">Store</th>
                  <th className="px-4 py-3 font-semibold">Location</th>
                  <th className="px-4 py-3 font-semibold">Page</th>
                  <th className="px-4 py-3 font-semibold">When</th>
                </tr>
              </thead>
              <tbody>
                {filteredSearches.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No searches match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredSearches.map((row) => (
                    <tr key={row.id} className="border-t border-slate-100 align-top">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">
                          “{row.searchQuery}”
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.searchSource || "Search box"}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">{row.actorLabel}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.userEmail || row.actorKind}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {row.storeName || "Website / no store"}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{row.locationLabel}</td>
                      <td className="px-4 py-3 text-slate-700">{row.path}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {formatDateTime(row.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : innerTab === "LOCATIONS" ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-sm font-bold text-slate-900">Locations</h3>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Visitor city, SEO city page, and store city combined
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Location</th>
                    <th className="px-4 py-3 font-semibold">Opens</th>
                    <th className="px-4 py-3 font-semibold">Searches</th>
                    <th className="px-4 py-3 font-semibold">Visitors</th>
                    <th className="px-4 py-3 font-semibold">Last seen</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLocations.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        No location records match this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredLocations.map((row) => (
                      <tr key={row.locationLabel} className="border-t border-slate-100">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{row.locationLabel}</div>
                          <div className="text-[11px] text-slate-500">
                            {[row.city, row.region, row.country]
                              .filter(Boolean)
                              .join(" · ") || "Location pending"}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-bold tabular-nums">{row.pageViews}</td>
                        <td className="px-4 py-3 font-bold tabular-nums">{row.searches}</td>
                        <td className="px-4 py-3 tabular-nums">{row.uniqueVisitors}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {formatDateTime(row.lastSeenAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-sm font-bold text-slate-900">
                Which search happened at which location
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Search term grouped by the location it came from
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Location</th>
                    <th className="px-4 py-3 font-semibold">Search</th>
                    <th className="px-4 py-3 font-semibold">Times</th>
                    <th className="px-4 py-3 font-semibold">Who searched</th>
                    <th className="px-4 py-3 font-semibold">Last</th>
                  </tr>
                </thead>
                <tbody>
                  {data.locationSearches.filter((row) =>
                    matchesQuery(
                      `${row.locationLabel} ${row.query} ${row.searchers.join(" ")}`,
                      q
                    )
                  ).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        No location-wise searches recorded yet.
                      </td>
                    </tr>
                  ) : (
                    data.locationSearches
                      .filter((row) =>
                        matchesQuery(
                          `${row.locationLabel} ${row.query} ${row.searchers.join(" ")}`,
                          q
                        )
                      )
                      .map((row) => (
                        <tr
                          key={`${row.locationLabel}-${row.query}`}
                          className="border-t border-slate-100 align-top"
                        >
                          <td className="px-4 py-3 font-semibold text-slate-800">
                            {row.locationLabel}
                          </td>
                          <td className="px-4 py-3 font-bold text-slate-900">
                            “{row.query}”
                          </td>
                          <td className="px-4 py-3 font-bold tabular-nums">{row.count}</td>
                          <td className="px-4 py-3 text-slate-600">
                            {row.searchers.join(", ")}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {formatDateTime(row.lastSearchedAt)}
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-100 px-5 py-4">
            <h3 className="text-sm font-bold text-slate-900">Live activity</h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Latest page opens and searches, newest first
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {filteredLive.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-slate-500">
                No live activity matches this filter.
              </div>
            ) : (
              filteredLive.map((row) => (
                <div
                  key={row.id}
                  className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          row.eventType === "SEARCH"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-emerald-100 text-emerald-900"
                        }`}
                      >
                        {row.eventType === "SEARCH" ? "SEARCH" : "PAGE OPEN"}
                      </span>
                      <span className="text-xs font-bold text-slate-900">
                        {row.actorLabel}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${KIND_BADGE[row.actorKind]}`}
                      >
                        {row.actorKind}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-700">
                      {row.eventType === "SEARCH"
                        ? `Searched “${row.searchQuery}” on ${row.path}`
                        : `Opened ${row.pageTitle || row.path}`}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {row.locationLabel}
                      </span>
                      <span>{row.storeName || "Website / no store"}</span>
                      <span>{row.deviceType || "Unknown device"}</span>
                      {row.referrer ? <span>From {row.referrer}</span> : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock3 className="h-3 w-3" />
                      {formatDateTime(row.createdAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ mode: "row", event: row })}
                      title="Delete this Page Analysis entry"
                      className="rounded-lg border border-slate-200 p-1 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {data?.generatedAt && (
        <p className="text-[11px] text-slate-400">
          Updated {formatDateTime(data.generatedAt)}. Tracking starts from the
          moment this analysis system is live.
        </p>
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
          onClick={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {deleteTarget.mode === "row"
                      ? "Delete Page Analysis Entry"
                      : "Delete Page Analysis Data"}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Only Page Analysis logs will be removed.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {deleteTarget.mode === "row" ? (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <div className="font-bold text-slate-900">
                  {deleteTarget.event.eventType === "SEARCH"
                    ? `Search: “${deleteTarget.event.searchQuery}”`
                    : `Page Open: ${deleteTarget.event.path}`}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {deleteTarget.event.actorLabel} ·{" "}
                  {deleteTarget.event.locationLabel} ·{" "}
                  {formatDateTime(deleteTarget.event.createdAt)}
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-2">
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  <input
                    type="radio"
                    name="delete-analysis-scope"
                    checked={deleteTarget.scope === "all"}
                    onChange={() =>
                      setDeleteTarget({ mode: "bulk", scope: "all" })
                    }
                    className="mt-0.5 accent-rose-600"
                  />
                  <div>
                    <div className="font-bold text-slate-900">
                      Delete all Page Analysis history
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Clears every stored Page Analysis visit & search row from
                      database.
                    </div>
                  </div>
                </label>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  <input
                    type="radio"
                    name="delete-analysis-scope"
                    checked={deleteTarget.scope === "range"}
                    onChange={() =>
                      setDeleteTarget({ mode: "bulk", scope: "range" })
                    }
                    className="mt-0.5 accent-rose-600"
                  />
                  <div>
                    <div className="font-bold text-slate-900">
                      Delete selected range only (
                      {RANGE_OPTIONS.find((o) => o.id === range)?.label ?? range})
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Removes only Page Analysis records inside the active date
                      filter.
                    </div>
                  </div>
                </label>
              </div>
            )}

            <p className="mt-3 text-[11px] text-slate-500">
              Stores, invoices, products, inquiries, users, and other database
              tables remain completely untouched.
            </p>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void confirmDelete()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deleting ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-500">
      {text}
    </div>
  );
}
