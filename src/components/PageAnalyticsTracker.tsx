"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { isLandingAnalyticsPath } from "@/lib/analytics-types";

const VISITOR_KEY = "bb_vid";
const CUSTOMER_TOKEN_KEY = "billbadshah_customer_token";
const SEARCH_DEBOUNCE_MS = 900;
const SEARCH_MIN_LEN = 2;

function getVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) return existing;
    const next =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID().replaceAll("-", "")
        : `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(VISITOR_KEY, next);
    return next;
  } catch {
    return `v${Date.now().toString(36)}fallback`;
  }
}

function customerAuthHeader(): HeadersInit | undefined {
  try {
    const token = localStorage.getItem(CUSTOMER_TOKEN_KEY);
    if (token) return { Authorization: `Bearer ${token}` };
  } catch {
    // Ignore storage access issues
  }
  return undefined;
}

function sendEvent(payload: Record<string, string | undefined>) {
  const body = JSON.stringify({
    ...payload,
    visitorId: getVisitorId(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...(customerAuthHeader() ?? {}),
  };
  void fetch("/api/analytics/collect", {
    method: "POST",
    headers,
    body,
    credentials: "include",
    keepalive: true,
  }).catch(() => undefined);
}

function isSearchField(el: EventTarget | null): el is HTMLInputElement {
  if (!(el instanceof HTMLInputElement)) return false;
  const type = (el.type || "text").toLowerCase();
  if (
    type === "password" ||
    type === "hidden" ||
    type === "file" ||
    type === "checkbox" ||
    type === "radio" ||
    type === "email" ||
    type === "number" ||
    type === "date"
  ) {
    return false;
  }
  if (type === "search") return true;
  const hay = `${el.name} ${el.id} ${el.placeholder} ${el.getAttribute("aria-label") ?? ""} ${el.getAttribute("data-analytics-search") ?? ""}`.toLowerCase();
  return /search|filter|query|find|lookup|scan|khoj|dhundo/.test(hay);
}

function searchSourceFor(el: HTMLInputElement): string {
  return (
    el.getAttribute("data-analytics-search") ||
    el.getAttribute("aria-label") ||
    el.placeholder ||
    el.name ||
    el.id ||
    "Search box"
  ).slice(0, 120);
}

export function PageAnalyticsTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastPageKey = useRef("");
  const lastSearchKey = useRef("");
  const searchTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!pathname || !isLandingAnalyticsPath(pathname)) return;
    const query = searchParams?.toString() ?? "";
    const path = query ? `${pathname}?${query}` : pathname;
    const pageKey = path;
    if (lastPageKey.current === pageKey) return;
    lastPageKey.current = pageKey;

    sendEvent({
      eventType: "PAGE_VIEW",
      path,
      pageTitle: document.title,
      referrer: document.referrer || undefined,
    });

    const urlQuery =
      searchParams?.get("q") ||
      searchParams?.get("query") ||
      searchParams?.get("search") ||
      searchParams?.get("s") ||
      searchParams?.get("keyword");
    if (urlQuery && urlQuery.trim().length >= SEARCH_MIN_LEN) {
      const searchKey = `${path}::${urlQuery.trim().toLowerCase()}`;
      if (lastSearchKey.current !== searchKey) {
        lastSearchKey.current = searchKey;
        sendEvent({
          eventType: "SEARCH",
          path,
          pageTitle: document.title,
          searchQuery: urlQuery.trim(),
          searchSource: "URL search",
          referrer: document.referrer || undefined,
        });
      }
    }
  }, [pathname, searchParams]);

  useEffect(() => {
    const emitSearch = (query: string, source: string) => {
      const trimmed = query.trim();
      if (trimmed.length < SEARCH_MIN_LEN) return;
      if (!isLandingAnalyticsPath(window.location.pathname)) return;
      const path = `${window.location.pathname}${window.location.search}`;
      const searchKey = `${path}::${trimmed.toLowerCase()}`;
      if (lastSearchKey.current === searchKey) return;
      lastSearchKey.current = searchKey;
      sendEvent({
        eventType: "SEARCH",
        path,
        pageTitle: document.title,
        searchQuery: trimmed,
        searchSource: source,
        referrer: document.referrer || undefined,
      });
    };

    const onInput = (event: Event) => {
      if (!isLandingAnalyticsPath(window.location.pathname)) return;
      if (!isSearchField(event.target)) return;
      const el = event.target;
      if (searchTimer.current) window.clearTimeout(searchTimer.current);
      searchTimer.current = window.setTimeout(() => {
        emitSearch(el.value, searchSourceFor(el));
      }, SEARCH_DEBOUNCE_MS);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter") return;
      if (!isSearchField(event.target)) return;
      emitSearch(event.target.value, searchSourceFor(event.target));
    };

    const onSubmit = (event: Event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      const field = Array.from(form.elements).find((el) => isSearchField(el));
      if (field && isSearchField(field)) {
        emitSearch(field.value, searchSourceFor(field));
      }
    };

    document.addEventListener("input", onInput, true);
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("submit", onSubmit, true);
    return () => {
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("submit", onSubmit, true);
      if (searchTimer.current) window.clearTimeout(searchTimer.current);
    };
  }, []);

  return null;
}
