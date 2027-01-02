import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getCustomerSession, getSession } from "@/lib/auth";
import { findSeoCity, findSeoState } from "@/lib/seo-india";
import {
  isLandingAnalyticsPath,
  type AnalyticsCollectInput,
  type AnalyticsEventDTO,
  type AnalyticsEventType,
  type AnalyticsOverviewDTO,
  type AnalyticsRange,
} from "@/lib/analytics-types";

export type {
  AnalyticsCollectInput,
  AnalyticsEventDTO,
  AnalyticsEventType,
  AnalyticsOverviewDTO,
  AnalyticsRange,
};

interface GeoResult {
  city: string | null;
  region: string | null;
  country: string | null;
}

interface RawEventRow {
  id: string;
  eventType: string;
  path: string;
  pageTitle: string | null;
  searchQuery: string | null;
  searchSource: string | null;
  visitorId: string;
  userId: string | null;
  userName: string | null;
  userEmail: string | null;
  userRole: string | null;
  storeId: string | null;
  storeName: string | null;
  storeCity: string | null;
  storeState: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  pageCity: string | null;
  pageState: string | null;
  referrer: string | null;
  deviceType: string | null;
  createdAt: Date | string;
}

const geoCache = new Map<string, { at: number; value: GeoResult }>();
const GEO_TTL_MS = 24 * 60 * 60 * 1000;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 80;
const rateMap = new Map<string, { count: number; resetAt: number }>();

let tableEnsured = false;

export async function ensureAnalyticsTable(): Promise<void> {
  if (tableEnsured) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`pageanalyticsevent\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`eventType\` VARCHAR(32) NOT NULL,
        \`path\` VARCHAR(500) NOT NULL,
        \`pageTitle\` VARCHAR(255) NULL,
        \`searchQuery\` VARCHAR(255) NULL,
        \`searchSource\` VARCHAR(120) NULL,
        \`visitorId\` VARCHAR(191) NOT NULL,
        \`userId\` VARCHAR(191) NULL,
        \`userName\` VARCHAR(191) NULL,
        \`userEmail\` VARCHAR(191) NULL,
        \`userRole\` VARCHAR(64) NULL,
        \`storeId\` VARCHAR(191) NULL,
        \`storeName\` VARCHAR(191) NULL,
        \`storeCity\` VARCHAR(191) NULL,
        \`storeState\` VARCHAR(191) NULL,
        \`ipAddress\` VARCHAR(64) NULL,
        \`city\` VARCHAR(191) NULL,
        \`region\` VARCHAR(191) NULL,
        \`country\` VARCHAR(64) NULL,
        \`pageCity\` VARCHAR(191) NULL,
        \`pageState\` VARCHAR(191) NULL,
        \`referrer\` TEXT NULL,
        \`userAgent\` TEXT NULL,
        \`deviceType\` VARCHAR(32) NULL,
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        INDEX \`pageanalyticsevent_createdAt_idx\`(\`createdAt\`),
        INDEX \`pageanalyticsevent_eventType_createdAt_idx\`(\`eventType\`, \`createdAt\`),
        INDEX \`pageanalyticsevent_path_createdAt_idx\`(\`path\`, \`createdAt\`),
        INDEX \`pageanalyticsevent_city_createdAt_idx\`(\`city\`, \`createdAt\`),
        INDEX \`pageanalyticsevent_visitorId_createdAt_idx\`(\`visitorId\`, \`createdAt\`),
        INDEX \`pageanalyticsevent_userId_createdAt_idx\`(\`userId\`, \`createdAt\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    tableEnsured = true;
  } catch (err) {
    console.warn("ensureAnalyticsTable warning:", err);
  }
}

function clip(value: unknown, max: number): string | null {
  const text = String(value ?? "").trim();
  if (!text) return null;
  return text.slice(0, max);
}

function isPrivateIp(ip: string): boolean {
  return (
    ip === "127.0.0.1" ||
    ip === "::1" ||
    ip === "localhost" ||
    ip.startsWith("10.") ||
    ip.startsWith("192.168.") ||
    ip.startsWith("169.254.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)
  );
}

export function getRequestIp(request: Request): string | null {
  const headers = request.headers;
  const candidates = [
    headers.get("cf-connecting-ip"),
    headers.get("x-real-ip"),
    headers.get("x-forwarded-for")?.split(",")[0],
    headers.get("x-client-ip"),
  ];
  for (const raw of candidates) {
    const ip = String(raw ?? "").trim();
    if (ip) return ip.replace(/^::ffff:/, "");
  }
  return null;
}

function headerGeo(request: Request): GeoResult {
  const headers = request.headers;
  const decode = (value: string | null) => {
    if (!value) return null;
    try {
      return decodeURIComponent(value).trim() || null;
    } catch {
      return value.trim() || null;
    }
  };
  return {
    city:
      decode(headers.get("cf-ipcity")) ||
      decode(headers.get("x-vercel-ip-city")) ||
      decode(headers.get("x-appengine-city")),
    region:
      decode(headers.get("cf-region")) ||
      decode(headers.get("x-vercel-ip-country-region")) ||
      decode(headers.get("x-appengine-region")),
    country:
      decode(headers.get("cf-ipcountry")) ||
      decode(headers.get("x-vercel-ip-country")) ||
      decode(headers.get("x-appengine-country")),
  };
}

async function lookupIpGeo(ip: string): Promise<GeoResult> {
  const cached = geoCache.get(ip);
  if (cached && Date.now() - cached.at < GEO_TTL_MS) return cached.value;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1400);
  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: controller.signal,
      cache: "no-store",
    });
    const data = (await res.json().catch(() => null)) as
      | {
          success?: boolean;
          city?: string;
          region?: string;
          country?: string;
        }
      | null;
    const value: GeoResult = {
      city: data?.success === false ? null : clip(data?.city, 80),
      region: data?.success === false ? null : clip(data?.region, 80),
      country: data?.success === false ? null : clip(data?.country, 80),
    };
    geoCache.set(ip, { at: Date.now(), value });
    return value;
  } catch {
    const fallback = { city: null, region: null, country: null };
    geoCache.set(ip, { at: Date.now(), value: fallback });
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveGeo(request: Request, ip: string | null): Promise<GeoResult> {
  const fromHeaders = headerGeo(request);
  if (fromHeaders.city || fromHeaders.region || fromHeaders.country) {
    return fromHeaders;
  }
  if (!ip) {
    return { city: "Unknown", region: null, country: null };
  }
  if (isPrivateIp(ip)) {
    return { city: "Local network", region: null, country: "India" };
  }
  const looked = await lookupIpGeo(ip);
  return {
    city: looked.city || "Unknown",
    region: looked.region,
    country: looked.country,
  };
}

export function resolvePageLocation(path: string): {
  pageCity: string | null;
  pageState: string | null;
} {
  const clean = path.split("?")[0] || "/";
  const parts = clean.split("/").filter(Boolean);
  if (parts[0] !== "billing-software") {
    return { pageCity: null, pageState: null };
  }
  let pageCity: string | null = null;
  let pageState: string | null = null;
  for (const part of parts.slice(1)) {
    const city = findSeoCity(part);
    if (city) pageCity = city.name;
    const state = findSeoState(part);
    if (state) pageState = state.name;
  }
  return { pageCity, pageState };
}

function deviceTypeFromUa(ua: string | null): string {
  const value = (ua || "").toLowerCase();
  if (!value) return "Unknown";
  if (/bot|crawler|spider|slurp|bingpreview/.test(value)) return "Bot";
  if (/ipad|tablet|playbook|silk/.test(value)) return "Tablet";
  if (/mobi|iphone|android/.test(value)) return "Mobile";
  return "Desktop";
}

function isBotUa(ua: string | null): boolean {
  return /bot|crawler|spider|slurp|bingpreview/i.test(ua || "");
}

function allowRate(key: string): boolean {
  const now = Date.now();
  const current = rateMap.get(key);
  if (!current || current.resetAt < now) {
    rateMap.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (current.count >= RATE_MAX) return false;
  current.count += 1;
  return true;
}

function locationLabel(row: {
  city: string | null;
  region: string | null;
  country: string | null;
  pageCity: string | null;
  pageState: string | null;
  storeCity: string | null;
  storeState: string | null;
}): string {
  const visitor = [row.city, row.region].filter(Boolean).join(", ");
  const page = [row.pageCity, row.pageState].filter(Boolean).join(", ");
  const store = [row.storeCity, row.storeState].filter(Boolean).join(", ");
  const parts: string[] = [];
  if (page) parts.push(`${page} page`);
  if (store) parts.push(`${store} store`);
  const visitorUseful =
    visitor &&
    visitor !== "Local network" &&
    visitor.toLowerCase() !== page.toLowerCase() &&
    visitor.toLowerCase() !== store.toLowerCase();
  if (visitorUseful) parts.push(`visitor ${visitor}`);
  else if (!page && !store && visitor) parts.push(visitor);
  return parts.join(" · ") || row.country || "Unknown location";
}

function actorKind(role: string | null): "STAFF" | "CUSTOMER" | "GUEST" {
  if (!role) return "GUEST";
  if (role === "CUSTOMER") return "CUSTOMER";
  return "STAFF";
}

function actorLabel(row: {
  userName: string | null;
  userEmail: string | null;
  userRole: string | null;
  visitorId: string;
}): string {
  if (row.userName) {
    return row.userRole && row.userRole !== "CUSTOMER"
      ? `${row.userName} (${row.userRole.replaceAll("_", " ")})`
      : row.userName;
  }
  if (row.userEmail) return row.userEmail;
  return `Guest ${row.visitorId.slice(-6).toUpperCase()}`;
}

function toIso(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function mapEvent(row: RawEventRow): AnalyticsEventDTO {
  const eventType: AnalyticsEventType =
    row.eventType === "SEARCH" ? "SEARCH" : "PAGE_VIEW";
  return {
    id: row.id,
    eventType,
    path: row.path,
    pageTitle: row.pageTitle,
    searchQuery: row.searchQuery,
    searchSource: row.searchSource,
    visitorId: row.visitorId,
    userId: row.userId,
    userName: row.userName,
    userEmail: row.userEmail,
    userRole: row.userRole,
    storeId: row.storeId,
    storeName: row.storeName,
    storeCity: row.storeCity,
    storeState: row.storeState,
    city: row.city,
    region: row.region,
    country: row.country,
    pageCity: row.pageCity,
    pageState: row.pageState,
    referrer: row.referrer,
    deviceType: row.deviceType,
    createdAt: toIso(row.createdAt),
    actorLabel: actorLabel(row),
    actorKind: actorKind(row.userRole),
    locationLabel: locationLabel(row),
  };
}

export async function collectAnalyticsEvent(
  request: Request,
  input: AnalyticsCollectInput
): Promise<{ ok: boolean; skipped?: string }> {
  await ensureAnalyticsTable();

  const eventType: AnalyticsEventType =
    String(input.eventType ?? "").toUpperCase() === "SEARCH"
      ? "SEARCH"
      : "PAGE_VIEW";
  const path = clip(input.path, 500);
  const visitorId = clip(input.visitorId, 80);
  if (!path || !visitorId || !/^[a-zA-Z0-9_-]{8,80}$/.test(visitorId)) {
    return { ok: false, skipped: "invalid" };
  }
  if (!isLandingAnalyticsPath(path)) {
    return { ok: true, skipped: "non-landing" };
  }

  const ua = clip(request.headers.get("user-agent"), 500);
  if (isBotUa(ua)) return { ok: true, skipped: "bot" };
  if (!allowRate(visitorId)) return { ok: true, skipped: "rate" };

  const searchQuery =
    eventType === "SEARCH" ? clip(input.searchQuery, 180) : null;
  if (eventType === "SEARCH" && (!searchQuery || searchQuery.length < 2)) {
    return { ok: false, skipped: "empty-search" };
  }

  const session = await getSession();
  const customer = session ? null : await getCustomerSession();
  const storeId = session?.storeId ?? null;
  let storeName: string | null = null;
  let storeCity: string | null = null;
  let storeState: string | null = null;
  if (storeId) {
    const store = await prisma.store.findUnique({
      where: { id: storeId },
      select: { name: true, city: true, state: true },
    });
    storeName = store?.name ?? null;
    storeCity = store?.city ?? null;
    storeState = store?.state ?? null;
  }

  const ip = getRequestIp(request);
  const geo = await resolveGeo(request, ip);
  const pageLoc = resolvePageLocation(path);

  await prisma.pageAnalyticsEvent.create({
    data: {
      id: randomUUID(),
      eventType,
      path,
      pageTitle: clip(input.pageTitle, 255),
      searchQuery,
      searchSource: eventType === "SEARCH" ? clip(input.searchSource, 120) : null,
      visitorId,
      userId: session?.userId ?? customer?.customerId ?? null,
      userName: session?.name ?? customer?.name ?? null,
      userEmail: session?.email ?? customer?.email ?? customer?.phone ?? null,
      userRole: session?.role ?? (customer ? "CUSTOMER" : null),
      storeId,
      storeName,
      storeCity,
      storeState,
      ipAddress: ip,
      city: geo.city,
      region: geo.region,
      country: geo.country,
      pageCity: pageLoc.pageCity,
      pageState: pageLoc.pageState,
      referrer: clip(input.referrer, 1000),
      userAgent: ua,
      deviceType: deviceTypeFromUa(ua),
    },
  });

  return { ok: true };
}

function rangeStart(range: AnalyticsRange): Date {
  const start = new Date();
  if (range === "today") {
    start.setHours(0, 0, 0, 0);
    return start;
  }
  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  start.setTime(start.getTime() - days * 24 * 60 * 60 * 1000);
  return start;
}

export function parseAnalyticsRange(raw: string | null): AnalyticsRange {
  if (raw === "today" || raw === "7d" || raw === "30d" || raw === "90d") {
    return raw;
  }
  return "7d";
}

export async function loadAnalyticsOverview(
  range: AnalyticsRange
): Promise<AnalyticsOverviewDTO> {
  await ensureAnalyticsTable();
  const since = rangeStart(range);
  const rows = (await prisma.pageAnalyticsEvent.findMany({
    where: {
      createdAt: { gte: since },
      OR: [
        { path: "/" },
        { path: { startsWith: "/?" } },
        { path: "/billing-software" },
        { path: { startsWith: "/billing-software/" } },
        { path: { startsWith: "/billing-software?" } },
        { path: "/inquiry" },
        { path: { startsWith: "/inquiry/" } },
        { path: { startsWith: "/inquiry?" } },
        { path: "/privacy" },
        { path: "/privacy-policy" },
        { path: "/terms" },
        { path: "/terms-and-conditions" },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 8000,
  })) as RawEventRow[];

  const events = rows.filter((r) => isLandingAnalyticsPath(r.path)).map(mapEvent);
  const pageViews = events.filter((e) => e.eventType === "PAGE_VIEW");
  const searches = events.filter((e) => e.eventType === "SEARCH");

  const uniqueVisitors = new Set(events.map((e) => e.visitorId)).size;
  const uniqueUsers = new Set(
    events.filter((e) => e.userId).map((e) => e.userId as string)
  ).size;
  const uniqueSearchers = new Set(searches.map((e) => e.userId || e.visitorId))
    .size;
  const locations = new Set(
    events.map((e) => e.locationLabel).filter((label) => label !== "Unknown location")
  ).size;
  const storesActive = new Set(
    events.map((e) => e.storeId).filter((id): id is string => Boolean(id))
  ).size;

  const pageMap = new Map<
    string,
    {
      path: string;
      pageTitle: string | null;
      views: number;
      visitors: Set<string>;
      lastOpenedAt: string;
    }
  >();
  for (const event of pageViews) {
    const current = pageMap.get(event.path) ?? {
      path: event.path,
      pageTitle: event.pageTitle,
      views: 0,
      visitors: new Set<string>(),
      lastOpenedAt: event.createdAt,
    };
    current.views += 1;
    current.visitors.add(event.visitorId);
    if (!current.pageTitle && event.pageTitle) current.pageTitle = event.pageTitle;
    if (event.createdAt > current.lastOpenedAt) current.lastOpenedAt = event.createdAt;
    pageMap.set(event.path, current);
  }

  const actorMap = new Map<
    string,
    {
      actorKey: string;
      actorLabel: string;
      actorKind: "STAFF" | "CUSTOMER" | "GUEST";
      userEmail: string | null;
      userRole: string | null;
      storeName: string | null;
      locationLabel: string;
      pageViews: number;
      searches: number;
      lastPath: string;
      lastSeenAt: string;
      pages: Map<string, number>;
    }
  >();
  for (const event of events) {
    const actorKey = event.userId || `guest:${event.visitorId}`;
    const current = actorMap.get(actorKey) ?? {
      actorKey,
      actorLabel: event.actorLabel,
      actorKind: event.actorKind,
      userEmail: event.userEmail,
      userRole: event.userRole,
      storeName: event.storeName,
      locationLabel: event.locationLabel,
      pageViews: 0,
      searches: 0,
      lastPath: event.path,
      lastSeenAt: event.createdAt,
      pages: new Map<string, number>(),
    };
    if (event.eventType === "PAGE_VIEW") {
      current.pageViews += 1;
      current.pages.set(event.path, (current.pages.get(event.path) ?? 0) + 1);
    } else {
      current.searches += 1;
    }
    if (event.createdAt >= current.lastSeenAt) {
      current.lastSeenAt = event.createdAt;
      current.lastPath = event.path;
      current.locationLabel = event.locationLabel;
      current.actorLabel = event.actorLabel;
      current.storeName = event.storeName;
    }
    actorMap.set(actorKey, current);
  }

  const searchMap = new Map<
    string,
    {
      query: string;
      count: number;
      searchers: Set<string>;
      lastSearchedAt: string;
      locations: Map<string, number>;
    }
  >();
  const locationSearchMap = new Map<
    string,
    {
      locationLabel: string;
      query: string;
      count: number;
      lastSearchedAt: string;
      searchers: Set<string>;
    }
  >();
  for (const event of searches) {
    const query = (event.searchQuery || "").trim();
    if (!query) continue;
    const key = query.toLowerCase();
    const current = searchMap.get(key) ?? {
      query,
      count: 0,
      searchers: new Set<string>(),
      lastSearchedAt: event.createdAt,
      locations: new Map<string, number>(),
    };
    current.count += 1;
    current.searchers.add(event.actorLabel);
    current.locations.set(
      event.locationLabel,
      (current.locations.get(event.locationLabel) ?? 0) + 1
    );
    if (event.createdAt > current.lastSearchedAt) {
      current.lastSearchedAt = event.createdAt;
    }
    searchMap.set(key, current);

    const locKey = `${event.locationLabel}::${key}`;
    const locCurrent = locationSearchMap.get(locKey) ?? {
      locationLabel: event.locationLabel,
      query,
      count: 0,
      lastSearchedAt: event.createdAt,
      searchers: new Set<string>(),
    };
    locCurrent.count += 1;
    locCurrent.searchers.add(event.actorLabel);
    if (event.createdAt > locCurrent.lastSearchedAt) {
      locCurrent.lastSearchedAt = event.createdAt;
    }
    locationSearchMap.set(locKey, locCurrent);
  }

  const locationMap = new Map<
    string,
    {
      locationLabel: string;
      city: string | null;
      region: string | null;
      country: string | null;
      pageViews: number;
      searches: number;
      visitors: Set<string>;
      lastSeenAt: string;
    }
  >();
  for (const event of events) {
    const current = locationMap.get(event.locationLabel) ?? {
      locationLabel: event.locationLabel,
      city:
        event.pageCity ||
        event.storeCity ||
        (event.city && event.city !== "Local network" ? event.city : null) ||
        event.city,
      region: event.pageState || event.storeState || event.region,
      country: event.country,
      pageViews: 0,
      searches: 0,
      visitors: new Set<string>(),
      lastSeenAt: event.createdAt,
    };
    if (event.eventType === "PAGE_VIEW") current.pageViews += 1;
    else current.searches += 1;
    current.visitors.add(event.visitorId);
    if (event.createdAt > current.lastSeenAt) current.lastSeenAt = event.createdAt;
    locationMap.set(event.locationLabel, current);
  }

  const hourlyMap = new Map<string, { pageViews: number; searches: number }>();
  for (const event of events) {
    const date = new Date(event.createdAt);
    const hour = `${String(date.getHours()).padStart(2, "0")}:00`;
    const current = hourlyMap.get(hour) ?? { pageViews: 0, searches: 0 };
    if (event.eventType === "PAGE_VIEW") current.pageViews += 1;
    else current.searches += 1;
    hourlyMap.set(hour, current);
  }

  return {
    range,
    generatedAt: new Date().toISOString(),
    totals: {
      pageViews: pageViews.length,
      uniqueVisitors,
      uniqueUsers,
      searches: searches.length,
      uniqueSearchers,
      locations,
      storesActive,
    },
    topPages: [...pageMap.values()]
      .sort((a, b) => b.views - a.views)
      .slice(0, 25)
      .map((row) => ({
        path: row.path,
        pageTitle: row.pageTitle,
        views: row.views,
        uniqueVisitors: row.visitors.size,
        lastOpenedAt: row.lastOpenedAt,
      })),
    whoOpened: [...actorMap.values()]
      .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))
      .slice(0, 80)
      .map((row) => ({
        actorKey: row.actorKey,
        actorLabel: row.actorLabel,
        actorKind: row.actorKind,
        userEmail: row.userEmail,
        userRole: row.userRole,
        storeName: row.storeName,
        locationLabel: row.locationLabel,
        pageViews: row.pageViews,
        searches: row.searches,
        lastPath: row.lastPath,
        lastSeenAt: row.lastSeenAt,
        pages: [...row.pages.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([path, views]) => ({ path, views })),
      })),
    topSearches: [...searchMap.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 40)
      .map((row) => {
        const topLocation =
          [...row.locations.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ??
          "Unknown location";
        return {
          query: row.query,
          count: row.count,
          uniqueSearchers: row.searchers.size,
          lastSearchedAt: row.lastSearchedAt,
          topLocation,
        };
      }),
    searchLog: searches.slice(0, 120),
    locations: [...locationMap.values()]
      .sort((a, b) => b.pageViews + b.searches - (a.pageViews + a.searches))
      .slice(0, 50)
      .map((row) => ({
        locationLabel: row.locationLabel,
        city: row.city,
        region: row.region,
        country: row.country,
        pageViews: row.pageViews,
        searches: row.searches,
        uniqueVisitors: row.visitors.size,
        lastSeenAt: row.lastSeenAt,
      })),
    locationSearches: [...locationSearchMap.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 80)
      .map((row) => ({
        locationLabel: row.locationLabel,
        query: row.query,
        count: row.count,
        lastSearchedAt: row.lastSearchedAt,
        searchers: [...row.searchers].slice(0, 6),
      })),
    recent: events.slice(0, 150),
    hourly: Array.from({ length: 24 }, (_, hour) => {
      const key = `${String(hour).padStart(2, "0")}:00`;
      const current = hourlyMap.get(key) ?? { pageViews: 0, searches: 0 };
      return { hour: key, ...current };
    }),
  };
}

/**
 * Deletes only Page Analysis records (`pageanalyticsevent`) without touching
 * any stores, invoices, products, users, or inquiries.
 */
export async function deleteAnalyticsEvents(opts: {
  id?: string | null;
  scope?: "all" | "range";
  range?: AnalyticsRange;
}): Promise<{ deletedCount: number }> {
  await ensureAnalyticsTable();
  const id = clip(opts.id, 191);
  if (id) {
    const res = await prisma.pageAnalyticsEvent.deleteMany({
      where: { id },
    });
    return { deletedCount: res.count };
  }
  if (opts.scope === "range" && opts.range) {
    const since = rangeStart(opts.range);
    const res = await prisma.pageAnalyticsEvent.deleteMany({
      where: { createdAt: { gte: since } },
    });
    return { deletedCount: res.count };
  }
  const res = await prisma.pageAnalyticsEvent.deleteMany({});
  return { deletedCount: res.count };
}
