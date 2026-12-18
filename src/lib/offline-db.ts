import type {
  CustomerLedgerSummaryDTO,
  InvoiceDTO,
  ProductDTO,
  ReturnExchangeDTO,
  StoreDTO,
} from "@/types/pos";
import {
  loadOfflineQueue,
  loadOfflineSnapshot,
  loadSyncSchedule,
  type OfflineSnapshot,
  type QueuedOfflineOp,
  type SyncScheduleConfig,
} from "@/lib/offline-store";

const DB_NAME = "vastrabill_pos_offline_db";
const DB_VERSION = 1;

const STORE_PRODUCTS = "products";
const STORE_CUSTOMERS = "customers";
const STORE_INVOICES = "invoices";
const STORE_QUEUE = "sync_queue";
const STORE_META = "meta";

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PRODUCTS)) {
          const ps = db.createObjectStore(STORE_PRODUCTS, { keyPath: "key" });
          ps.createIndex("by_store", "storeId", { unique: false });
          ps.createIndex("by_barcode", ["storeId", "barcode"], { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_CUSTOMERS)) {
          const cs = db.createObjectStore(STORE_CUSTOMERS, { keyPath: "key" });
          cs.createIndex("by_store", "storeId", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_INVOICES)) {
          const is = db.createObjectStore(STORE_INVOICES, { keyPath: "key" });
          is.createIndex("by_store", "storeId", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          const qs = db.createObjectStore(STORE_QUEUE, {
            keyPath: "clientOpId",
          });
          qs.createIndex("by_store", "storeId", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function getAllByStore<T>(
  store: IDBObjectStore,
  storeId: string
): Promise<T[]> {
  return new Promise((resolve) => {
    try {
      const idx = store.index("by_store");
      const req = idx.getAll(storeId);
      req.onsuccess = () =>
        resolve(Array.isArray(req.result) ? (req.result as T[]) : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function getMeta<T>(store: IDBObjectStore, key: string): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      const req = store.get(key);
      req.onsuccess = () =>
        resolve(req.result ? ((req.result as { value: T }).value ?? null) : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function deleteByStore(store: IDBObjectStore, storeId: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const idx = store.index("by_store");
      const req = idx.openCursor(IDBKeyRange.only(storeId));
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        } else {
          resolve();
        }
      };
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbLoadSnapshot(
  storeId: string
): Promise<OfflineSnapshot | null> {
  const db = await openOfflineDb();
  if (!db) return loadOfflineSnapshot(storeId);

  try {
    const tx = db.transaction(
      [STORE_META, STORE_PRODUCTS, STORE_CUSTOMERS, STORE_INVOICES],
      "readonly"
    );
    const metaStore = tx.objectStore(STORE_META);
    const prodRows = await getAllByStore<{ data: ProductDTO }>(
      tx.objectStore(STORE_PRODUCTS),
      storeId
    );
    const custRows = await getAllByStore<{ data: CustomerLedgerSummaryDTO }>(
      tx.objectStore(STORE_CUSTOMERS),
      storeId
    );
    const invRows = await getAllByStore<{ data: InvoiceDTO }>(
      tx.objectStore(STORE_INVOICES),
      storeId
    );
    const storeProfile = await getMeta<StoreDTO>(metaStore, `store_${storeId}`);
    const returns = await getMeta<ReturnExchangeDTO[]>(
      metaStore,
      `returns_${storeId}`
    );
    const cachedAt = await getMeta<string>(metaStore, `cachedAt_${storeId}`);

    if (storeProfile) {
      return {
        store: storeProfile,
        products: prodRows.map((r) => r.data),
        customers: custRows.map((r) => r.data),
        invoices: invRows
          .map((r) => r.data)
          .sort(
            (a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          ),
        returns: Array.isArray(returns) ? returns : [],
        cachedAt: cachedAt ?? new Date().toISOString(),
      };
    }

    // One-time migration from legacy localStorage if IndexedDB empty
    const legacy = loadOfflineSnapshot(storeId);
    if (legacy) {
      await idbSaveSnapshot(storeId, legacy);
      return legacy;
    }
    return null;
  } catch {
    return loadOfflineSnapshot(storeId);
  } finally {
    db.close();
  }
}

export async function idbSaveSnapshot(
  storeId: string,
  snapshot: OfflineSnapshot
): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;

  try {
    const tx = db.transaction(
      [STORE_META, STORE_PRODUCTS, STORE_CUSTOMERS, STORE_INVOICES],
      "readwrite"
    );
    const metaStore = tx.objectStore(STORE_META);
    const prodStore = tx.objectStore(STORE_PRODUCTS);
    const custStore = tx.objectStore(STORE_CUSTOMERS);
    const invStore = tx.objectStore(STORE_INVOICES);

    await Promise.all([
      deleteByStore(prodStore, storeId),
      deleteByStore(custStore, storeId),
      deleteByStore(invStore, storeId),
    ]);

    metaStore.put({ key: `store_${storeId}`, value: snapshot.store });
    metaStore.put({
      key: `returns_${storeId}`,
      value: snapshot.returns ?? [],
    });
    metaStore.put({ key: `cachedAt_${storeId}`, value: snapshot.cachedAt });

    for (const p of snapshot.products) {
      prodStore.put({
        key: `${storeId}_${p.id}`,
        storeId,
        barcode: p.barcode.toLowerCase(),
        data: p,
      });
    }
    for (const c of snapshot.customers) {
      custStore.put({
        key: `${storeId}_${c.id}`,
        storeId,
        data: c,
      });
    }
    for (const inv of snapshot.invoices) {
      invStore.put({
        key: `${storeId}_${inv.id}`,
        storeId,
        data: inv,
      });
    }

    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore IDB write error
  } finally {
    db.close();
  }
}

export async function idbLoadQueue(
  storeId: string
): Promise<QueuedOfflineOp[]> {
  const db = await openOfflineDb();
  if (!db) return loadOfflineQueue(storeId);

  try {
    const tx = db.transaction(STORE_QUEUE, "readonly");
    const rows = await getAllByStore<{
      storeId: string;
      data: QueuedOfflineOp;
    }>(tx.objectStore(STORE_QUEUE), storeId);
    if (rows.length > 0) {
      return rows
        .map((r) => r.data)
        .sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
    }
    const legacy = loadOfflineQueue(storeId);
    if (legacy.length > 0) {
      await idbSaveQueue(storeId, legacy);
      return legacy;
    }
    return [];
  } catch {
    return loadOfflineQueue(storeId);
  } finally {
    db.close();
  }
}

export async function idbSaveQueue(
  storeId: string,
  queue: QueuedOfflineOp[]
): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;

  try {
    const tx = db.transaction(STORE_QUEUE, "readwrite");
    const qStore = tx.objectStore(STORE_QUEUE);
    await deleteByStore(qStore, storeId);
    for (const op of queue) {
      qStore.put({
        clientOpId: op.clientOpId,
        storeId,
        data: op,
      });
    }
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  } finally {
    db.close();
  }
}

export async function idbLoadSchedule(
  storeId: string
): Promise<SyncScheduleConfig> {
  const db = await openOfflineDb();
  if (!db) return loadSyncSchedule(storeId);

  try {
    const tx = db.transaction(STORE_META, "readonly");
    const cfg = await getMeta<SyncScheduleConfig>(
      tx.objectStore(STORE_META),
      `schedule_${storeId}`
    );
    if (cfg) return cfg;
    const legacy = loadSyncSchedule(storeId);
    await idbSaveSchedule(storeId, legacy);
    return legacy;
  } catch {
    return loadSyncSchedule(storeId);
  } finally {
    db.close();
  }
}

export async function idbSaveSchedule(
  storeId: string,
  cfg: SyncScheduleConfig
): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_META, "readwrite");
    tx.objectStore(STORE_META).put({ key: `schedule_${storeId}`, value: cfg });
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  } finally {
    db.close();
  }
}
