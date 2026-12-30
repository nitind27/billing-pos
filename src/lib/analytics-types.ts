export type AnalyticsEventType = "PAGE_VIEW" | "SEARCH";
export type AnalyticsRange = "today" | "7d" | "30d" | "90d";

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
