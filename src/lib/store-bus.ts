export type StoreStreamEventType = "order" | "bill" | "table" | "product" | "sync";

export interface StoreStreamEvent {
  id: string;
  storeId: string;
  type: StoreStreamEventType;
  action: string;
  title?: string;
  summary?: string;
  entityId?: string;
  ts: number;
}

type StoreListener = (ev: StoreStreamEvent) => void;

const globalStoreBus = globalThis as unknown as {
  __billinStoreListeners?: Map<string, Set<StoreListener>>;
};

function getStoreListenerMap(): Map<string, Set<StoreListener>> {
  if (!globalStoreBus.__billinStoreListeners) {
    globalStoreBus.__billinStoreListeners = new Map();
  }
  return globalStoreBus.__billinStoreListeners;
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
  const set = getStoreListenerMap().get(event.storeId);
  if (!set || set.size === 0) return;
  const full: StoreStreamEvent = {
    id:
      event.id ??
      `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ts: event.ts ?? Date.now(),
    storeId: event.storeId,
    type: event.type,
    action: event.action,
    title: event.title,
    summary: event.summary,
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
