export type StoreStreamEventType = "order" | "bill" | "table" | "product" | "sync";

export interface StoreStreamEvent {
  id: string;
  storeId: string;
  type: StoreStreamEventType;
  action: string;
  title?: string;
  summary?: string;
  kitchenTitle?: string;
  kitchenSummary?: string;
  actorUserId?: string;
  actorName?: string;
  actorRole?: string;
  targetRoles?: string[];
  suppressToast?: boolean;
  entityId?: string;
  ts: number;
}

type StoreListener = (ev: StoreStreamEvent) => void;

const globalStoreBus = globalThis as unknown as {
  __billinStoreListeners?: Map<string, Set<StoreListener>>;
  __billinRecentEntities?: Map<string, number>;
};

function getStoreListenerMap(): Map<string, Set<StoreListener>> {
  if (!globalStoreBus.__billinStoreListeners) {
    globalStoreBus.__billinStoreListeners = new Map();
  }
  return globalStoreBus.__billinStoreListeners;
}

function getRecentEntityMap(): Map<string, number> {
  if (!globalStoreBus.__billinRecentEntities) {
    globalStoreBus.__billinRecentEntities = new Map();
  }
  return globalStoreBus.__billinRecentEntities;
}

export function wasRecentlyPublishedEntity(storeId: string, entityId?: string | null): boolean {
  if (!entityId) return false;
  const key = `${storeId}:${entityId}`;
  const ts = getRecentEntityMap().get(key);
  if (!ts) return false;
  if (Date.now() - ts < 5000) return true;
  getRecentEntityMap().delete(key);
  return false;
}

export function subscribeStoreEvents(
  storeId: string,
  listener: StoreListener
): () => void {
  const map = getStoreListenerMap();
  let set = map.get(storeId);
  if (!set) {
    set = new Set();
    map.set(storeId, set);
  }
  set.add(listener);

  return () => {
    const current = map.get(storeId);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      map.delete(storeId);
    }
  };
}

export function publishStoreEvent(
  event: Omit<StoreStreamEvent, "id" | "ts"> & { id?: string; ts?: number }
): void {
  const now = event.ts ?? Date.now();
  if (event.entityId) {
    const recent = getRecentEntityMap();
    recent.set(`${event.storeId}:${event.entityId}`, now);
    if (recent.size > 400) {
      const oldest = recent.keys().next().value;
      if (oldest) recent.delete(oldest);
    }
  }
  const set = getStoreListenerMap().get(event.storeId);
  if (!set || set.size === 0) return;
  const full: StoreStreamEvent = {
    id:
      event.id ??
      `${now}-${Math.random().toString(36).slice(2, 8)}`,
    ts: now,
    storeId: event.storeId,
    type: event.type,
    action: event.action,
    title: event.title,
    summary: event.summary,
    kitchenTitle: event.kitchenTitle,
    kitchenSummary: event.kitchenSummary,
    actorUserId: event.actorUserId,
    actorName: event.actorName,
    actorRole: event.actorRole,
    targetRoles: event.targetRoles,
    suppressToast: event.suppressToast,
    entityId: event.entityId,
  };
  for (const listener of set) {
    try {
      listener(full);
    } catch {
      // Ignore closed stream listener errors
    }
  }
}
