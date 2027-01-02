export type AnalyticsEventType = "PAGE_VIEW" | "SEARCH";
export type AnalyticsRange = "today" | "7d" | "30d" | "90d";

const LANDING_EXACT_PATHS = new Set([
  "/",
  "/billing-software",
  "/inquiry",
  "/privacy",
  "/privacy-policy",
  "/terms",
  "/terms-and-conditions",
]);

export function normalizeAnalyticsPathname(
  rawPath: string | null | undefined
): string {
  const pathOnly = String(rawPath ?? "").trim().split(/[?#]/)[0] || "";
  if (!pathOnly) return "";
  if (pathOnly.length > 1 && pathOnly.endsWith("/")) {
    return pathOnly.slice(0, -1);
  }
  return pathOnly;
}

/**
 * Only public marketing/landing routes are tracked and counted in Page Analysis.
 * Post-login workspaces (/pos/*, /admin/*, /user-panel, /login, /menu/*) are excluded.
 */
export function isLandingAnalyticsPath(
  rawPath: string | null | undefined
): boolean {
  const pathname = normalizeAnalyticsPathname(rawPath);
  if (!pathname) return false;
  if (LANDING_EXACT_PATHS.has(pathname)) return true;
  if (pathname.startsWith("/billing-software/")) return true;
  return false;
}

export interface AnalyticsCollectInput {
  eventType?: string;
  path?: string;
  pageTitle?: string;
  searchQuery?: string;
  searchSource?: string;
  visitorId?: string;
  referrer?: string;
  timezone?: string;
}

export interface AnalyticsEventDTO {
  id: string;
  eventType: AnalyticsEventType;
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
  createdAt: string;
  actorLabel: string;
  actorKind: "STAFF" | "CUSTOMER" | "GUEST";
  locationLabel: string;
}

export interface AnalyticsOverviewDTO {
  range: AnalyticsRange;
  generatedAt: string;
  totals: {
    pageViews: number;
    uniqueVisitors: number;
    uniqueUsers: number;
    searches: number;
    uniqueSearchers: number;
    locations: number;
    storesActive: number;
  };
  topPages: Array<{
    path: string;
    pageTitle: string | null;
    views: number;
    uniqueVisitors: number;
    lastOpenedAt: string;
  }>;
  whoOpened: Array<{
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
    pages: Array<{ path: string; views: number }>;
  }>;
  topSearches: Array<{
    query: string;
    count: number;
    uniqueSearchers: number;
    lastSearchedAt: string;
    topLocation: string;
  }>;
  searchLog: Array<AnalyticsEventDTO>;
  locations: Array<{
    locationLabel: string;
    city: string | null;
    region: string | null;
    country: string | null;
    pageViews: number;
    searches: number;
    uniqueVisitors: number;
    lastSeenAt: string;
  }>;
  locationSearches: Array<{
    locationLabel: string;
    query: string;
    count: number;
    lastSearchedAt: string;
    searchers: string[];
  }>;
  recent: Array<AnalyticsEventDTO>;
  hourly: Array<{ hour: string; pageViews: number; searches: number }>;
}
