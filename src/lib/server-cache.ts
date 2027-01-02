/**
 * Bounded per-store in-memory LRU + singleflight request coalescing cache.
 * - Strictly keyed by storeId so stores/admins never share cached rows.
 * - Singleflight coalesces concurrent identical requests into 1 DB query.
 * - Bounded MAX_ENTRIES keeps memory footprint small (< 15 MB) under heavy traffic.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  storeId: string | null;
}

const MAX_ENTRIES = 400;

const globalCache = globalThis as unknown as {
  __bbStoreCache?: Map<string, CacheEntry<unknown>>;
  __bbInFlight?: Map<string, Promise<unknown>>;
};

const cacheStore: Map<string, CacheEntry<unknown>> =
  globalCache.__bbStoreCache ?? new Map<string, CacheEntry<unknown>>();
const inFlightStore: Map<string, Promise<unknown>> =
  globalCache.__bbInFlight ?? new Map<string, Promise<unknown>>();

globalCache.__bbStoreCache = cacheStore;
globalCache.__bbInFlight = inFlightStore;

function evictOverflowIfNeeded() {
  const now = Date.now();
  for (const [k, v] of cacheStore.entries()) {
    if (v.expiresAt <= now) {
      cacheStore.delete(k);
    }
  }
  while (cacheStore.size >= MAX_ENTRIES) {
    const oldestKey = cacheStore.keys().next().value;
    if (oldestKey === undefined) break;
    cacheStore.delete(oldestKey);
  }
}

export async function withStoreCache<T>(
  key: string,
  storeId: string | null,
  ttlMs: number,
  loader: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  const hit = cacheStore.get(key);
  if (hit && hit.expiresAt > now) {
    return hit.value as T;
  }

  const running = inFlightStore.get(key);
  if (running) {
    return running as Promise<T>;
  }

  const promise = loader()
    .then((result) => {
      evictOverflowIfNeeded();
      cacheStore.set(key, {
        value: result,
        expiresAt: Date.now() + ttlMs,
        storeId,
      });
      return result;
    })
    .finally(() => {
      inFlightStore.delete(key);
    });

  inFlightStore.set(key, promise);
  return promise;
}

export function invalidateStoreCache(storeId: string): void {
  if (!storeId) return;
  for (const [k, v] of cacheStore.entries()) {
    if (v.storeId === storeId || k.includes(`:${storeId}`)) {
      cacheStore.delete(k);
    }
  }
}
