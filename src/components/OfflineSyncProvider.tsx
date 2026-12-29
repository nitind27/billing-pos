"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  CheckCircle2,
  Clock,
  CloudOff,
  Download,
  RefreshCw,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import type {
  CustomerLedgerSummaryDTO,
  InvoiceDTO,
  ProductDTO,
  ReturnExchangeDTO,
  StoreDTO,
} from "@/types/pos";
import {
  idbLoadQueue,
  idbLoadSchedule,
  idbLoadSnapshot,
  idbSaveQueue,
  idbSaveSchedule,
  idbSaveSnapshot,
} from "@/lib/offline-db";
import {
  generateClientOpId,
  loadOfflineQueue,
  loadOfflineSnapshot,
  loadSyncSchedule,
  saveOfflineQueue,
  saveOfflineSnapshot,
  saveSyncSchedule,
  type OfflineOpType,
  type OfflineSnapshot,
  type QueuedOfflineOp,
  type SyncScheduleConfig,
} from "@/lib/offline-store";
import { formatDateTime } from "@/lib/format";

interface OfflineSyncContextValue {
  online: boolean;
  queue: QueuedOfflineOp[];
  snapshot: OfflineSnapshot | null;
  schedule: SyncScheduleConfig;
  syncing: boolean;
  openSyncModal: () => void;
  enqueueOp: (params: {
    type: OfflineOpType;
    label: string;
    payload: Record<string, unknown>;
    clientOpId?: string;
  }) => QueuedOfflineOp;
  updateCachedProducts: (updater: (prev: ProductDTO[]) => ProductDTO[]) => void;
  updateCachedInvoices: (updater: (prev: InvoiceDTO[]) => InvoiceDTO[]) => void;
  prependCachedInvoice: (invoice: InvoiceDTO) => void;
  prependCachedReturn: (ret: ReturnExchangeDTO) => void;
  updateCachedCustomers: (
    updater: (prev: CustomerLedgerSummaryDTO[]) => CustomerLedgerSummaryDTO[]
  ) => void;
  syncNow: (opts?: { isAuto?: boolean }) => Promise<{ ok: boolean; synced: number }>;
  refreshSnapshot: () => Promise<boolean>;
  updateSchedule: (partial: Partial<SyncScheduleConfig>) => void;
  removeQueuedOp: (clientOpId: string) => void;
}

const OfflineSyncContext = createContext<OfflineSyncContextValue | null>(null);

export function useOfflineSync() {
  return useContext(OfflineSyncContext);
}

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function localDateStr(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function localTimeStr(d = new Date()): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}`;
}

export function OfflineSyncProvider({
  store,
  children,
}: {
  store: StoreDTO;
  children: React.ReactNode;
}) {
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true
  );

  const [queue, setQueue] = useState<QueuedOfflineOp[]>(() =>
    loadOfflineQueue(store.id)
  );
  const [snapshot, setSnapshot] = useState<OfflineSnapshot | null>(() =>
    loadOfflineSnapshot(store.id)
  );
  const [schedule, setSchedule] = useState<SyncScheduleConfig>(() =>
    loadSyncSchedule(store.id)
  );
  const [syncing, setSyncing] = useState(false);
  const [offlineShellReady, setOfflineShellReady] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem(`vb_pwa_offline_ready_v8_${store.id}`) === "1";
    } catch {
      return false;
    }
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const syncingRef = useRef(false);
  const queueRef = useRef(queue);
  const scheduleRef = useRef(schedule);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    scheduleRef.current = schedule;
  }, [schedule]);

  // Hydrate full non-5MB-limited IndexedDB local store on mount
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      idbLoadSnapshot(store.id),
      idbLoadQueue(store.id),
      idbLoadSchedule(store.id),
    ]).then(([snap, q, sched]) => {
      if (cancelled) return;
      if (snap) setSnapshot(snap);
      if (q.length > 0) setQueue(q);
      setSchedule(sched);
    });
    return () => {
      cancelled = true;
    };
  }, [store.id]);

  const updateSchedule = useCallback(
    (partial: Partial<SyncScheduleConfig>) => {
      setSchedule((prev) => {
        const next = { ...prev, ...partial };
        saveSyncSchedule(store.id, next);
        void idbSaveSchedule(store.id, next);
        return next;
      });
    },
    [store.id]
  );

  const refreshSnapshot = useCallback(async (): Promise<boolean> => {
    if (!navigator.onLine) return false;
    try {
      const res = await fetch("/api/pos/sync", { cache: "no-store" });
      if (!res.ok) return false;
      const data = await res.json();
      if (!data?.store) return false;
      const nextSnap: OfflineSnapshot = {
        store: data.store as StoreDTO,
        products: Array.isArray(data.products) ? data.products : [],
        customers: Array.isArray(data.customers) ? data.customers : [],
        invoices: Array.isArray(data.invoices) ? data.invoices : [],
        returns: Array.isArray(data.returns) ? data.returns : [],
        cachedAt: data.serverTime || new Date().toISOString(),
      };
      saveOfflineSnapshot(store.id, nextSnap);
      void idbSaveSnapshot(store.id, nextSnap);
      setSnapshot(nextSnap);
      return true;
    } catch {
      return false;
    }
  }, [store.id]);

  const syncNow = useCallback(
    async (opts?: { isAuto?: boolean }): Promise<{ ok: boolean; synced: number }> => {
      if (syncingRef.current) return { ok: false, synced: 0 };
      if (!navigator.onLine) {
        if (!opts?.isAuto) {
          setNotice("Internet offline hai — bills local queue me safe hain.");
        }
        return { ok: false, synced: 0 };
      }

      const currentQueue = queueRef.current;
      if (currentQueue.length === 0) {
        const refreshed = await refreshSnapshot();
        if (refreshed) {
          updateSchedule({
            lastSyncedAt: new Date().toISOString(),
            lastError: null,
          });
        }
        return { ok: refreshed, synced: 0 };
      }

      syncingRef.current = true;
      setSyncing(true);
      setNotice(null);

      try {
        const res = await fetch("/api/pos/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ operations: currentQueue }),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          const errText = errData.error || `Sync failed (${res.status})`;
          updateSchedule({ lastError: errText });
          setNotice(errText);
          return { ok: false, synced: 0 };
        }

        const data = await res.json();
        const syncedSet = new Set<string>(
          Array.isArray(data.syncedIds) ? data.syncedIds : []
        );

        const remaining = queueRef.current.filter(
          (op) => !syncedSet.has(op.clientOpId)
        );
        saveOfflineQueue(store.id, remaining);
        void idbSaveQueue(store.id, remaining);
        setQueue(remaining);

        if (data.store) {
          const nextSnap: OfflineSnapshot = {
            store: data.store as StoreDTO,
            products: Array.isArray(data.products) ? data.products : [],
            customers: Array.isArray(data.customers) ? data.customers : [],
            invoices: Array.isArray(data.invoices) ? data.invoices : [],
            cachedAt: data.serverTime || new Date().toISOString(),
          };
          saveOfflineSnapshot(store.id, nextSnap);
          void idbSaveSnapshot(store.id, nextSnap);
          setSnapshot(nextSnap);
        }

        const failedCount = Array.isArray(data.failed) ? data.failed.length : 0;
        const firstErr =
          failedCount > 0 ? String(data.failed[0]?.error || "Partial sync") : null;

        updateSchedule({
          lastSyncedAt: new Date().toISOString(),
          lastAutoRunDate: localDateStr(),
          lastError: firstErr,
        });

        setNotice(
          syncedSet.size > 0
            ? `Synced ${syncedSet.size} offline operation(s) to server!`
            : firstErr
        );
        return { ok: failedCount === 0, synced: syncedSet.size };
      } catch {
        updateSchedule({ lastError: "Network unreachable during sync." });
        return { ok: false, synced: 0 };
      } finally {
        syncingRef.current = false;
        setSyncing(false);
      }
    },
    [refreshSnapshot, store.id, updateSchedule]
  );

  const enqueueOp = useCallback(
    (params: {
      type: OfflineOpType;
      label: string;
      payload: Record<string, unknown>;
      clientOpId?: string;
    }) => {
      const op: QueuedOfflineOp = {
        clientOpId: params.clientOpId || generateClientOpId(params.type.toLowerCase()),
        type: params.type,
        label: params.label,
        createdAt: new Date().toISOString(),
        payload: params.payload,
      };
      setQueue((prev) => {
        const next = [...prev, op];
        saveOfflineQueue(store.id, next);
        void idbSaveQueue(store.id, next);
        return next;
      });
      return op;
    },
    [store.id]
  );

  const removeQueuedOp = useCallback(
    (clientOpId: string) => {
      setQueue((prev) => {
        const next = prev.filter((op) => op.clientOpId !== clientOpId);
        saveOfflineQueue(store.id, next);
        void idbSaveQueue(store.id, next);
        return next;
      });
    },
    [store.id]
  );

  const updateCachedProducts = useCallback(
    (updater: (prev: ProductDTO[]) => ProductDTO[]) => {
      setSnapshot((prev) => {
        const base: OfflineSnapshot = prev ?? {
          store,
          products: [],
          customers: [],
          invoices: [],
          cachedAt: new Date().toISOString(),
        };
        const next = {
          ...base,
          products: updater(base.products),
          cachedAt: new Date().toISOString(),
        };
        saveOfflineSnapshot(store.id, next);
        void idbSaveSnapshot(store.id, next);
        return next;
      });
    },
    [store]
  );

  const updateCachedInvoices = useCallback(
    (updater: (prev: InvoiceDTO[]) => InvoiceDTO[]) => {
      setSnapshot((prev) => {
        const base: OfflineSnapshot = prev ?? {
          store,
          products: [],
          customers: [],
          invoices: [],
          returns: [],
          cachedAt: new Date().toISOString(),
        };
        const next = {
          ...base,
          invoices: updater(base.invoices),
          cachedAt: new Date().toISOString(),
        };
        saveOfflineSnapshot(store.id, next);
        void idbSaveSnapshot(store.id, next);
        return next;
      });
    },
    [store]
  );

  const prependCachedInvoice = useCallback(
    (invoice: InvoiceDTO) => {
      setSnapshot((prev) => {
        const base: OfflineSnapshot = prev ?? {
          store,
          products: [],
          customers: [],
          invoices: [],
          returns: [],
          cachedAt: new Date().toISOString(),
        };
        const next = {
          ...base,
          invoices: [invoice, ...base.invoices].slice(0, 120),
          cachedAt: new Date().toISOString(),
        };
        saveOfflineSnapshot(store.id, next);
        void idbSaveSnapshot(store.id, next);
        return next;
      });
    },
    [store]
  );

  const prependCachedReturn = useCallback(
    (ret: ReturnExchangeDTO) => {
      setSnapshot((prev) => {
        const base: OfflineSnapshot = prev ?? {
          store,
          products: [],
          customers: [],
          invoices: [],
          returns: [],
          cachedAt: new Date().toISOString(),
        };
        const next = {
          ...base,
          returns: [ret, ...(base.returns ?? [])].slice(0, 80),
          cachedAt: new Date().toISOString(),
        };
        saveOfflineSnapshot(store.id, next);
        void idbSaveSnapshot(store.id, next);
        return next;
      });
    },
    [store]
  );

  const updateCachedCustomers = useCallback(
    (updater: (prev: CustomerLedgerSummaryDTO[]) => CustomerLedgerSummaryDTO[]) => {
      setSnapshot((prev) => {
        const base: OfflineSnapshot = prev ?? {
          store,
          products: [],
          customers: [],
          invoices: [],
          cachedAt: new Date().toISOString(),
        };
        const next = {
          ...base,
          customers: updater(base.customers),
          cachedAt: new Date().toISOString(),
        };
        saveOfflineSnapshot(store.id, next);
        void idbSaveSnapshot(store.id, next);
        return next;
      });
    },
    [store]
  );

  const precacheAllPos = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.onLine) return false;
    const routes = [
      "/pos",
      "/pos/billing",
      "/pos/tables",
      "/pos/kitchen",
      "/pos/orders",
      "/pos/recipes",
      "/pos/crm",
      "/pos/shift",
      "/pos/reminders",
      "/pos/products",
      "/pos/invoices",
      "/pos/ledger",
      "/pos/alerts",
      "/pos/expenses",
      "/pos/purchases",
      "/pos/reports",
      "/pos/profile",
      "/pos/dashboard",
      "/pos/settings",
      "/pos/staff",
    ];
    try {
      await navigator.serviceWorker?.ready;
      for (let i = 0; i < routes.length; i += 2) {
        if (!navigator.onLine) break;
        const chunk = routes.slice(i, i + 2);
        await Promise.allSettled(
          chunk.map((r) =>
            fetch(r, {
              credentials: "same-origin",
              headers: { Accept: "text/html" },
            })
          )
        );
      }
      try {
        localStorage.setItem(`vb_pwa_offline_ready_v8_${store.id}`, "1");
      } catch {
        // Ignore
      }
      setOfflineShellReady(true);
      return true;
    } catch {
      return false;
    }
  }, [store.id]);

  // Listen for SW pre-cache completion message
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const onMsg = (ev: MessageEvent) => {
      if (ev.data?.type === "PRECACHE_POS_DONE") {
        try {
          localStorage.setItem(`vb_pwa_offline_ready_v8_${store.id}`, "1");
        } catch {
          // Ignore
        }
        setOfflineShellReady(true);
      }
    };
    navigator.serviceWorker.addEventListener("message", onMsg);
    return () => navigator.serviceWorker.removeEventListener("message", onMsg);
  }, [store.id]);

  // Initial warm-up of IndexedDB & all 7 POS PWA routes on very first load
  useEffect(() => {
    if (!online) return;
    let cancelled = false;
    const t = window.setTimeout(async () => {
      const lastWarmRaw = sessionStorage.getItem("vb_last_sync_snap_ms");
      const lastWarmMs = lastWarmRaw ? Number(lastWarmRaw) : 0;
      if (!lastWarmMs || Date.now() - lastWarmMs > 45_000) {
        sessionStorage.setItem("vb_last_sync_snap_ms", String(Date.now()));
        await refreshSnapshot();
      }
      if (cancelled) return;

      const alreadyReady =
        localStorage.getItem(`vb_pwa_offline_ready_v8_${store.id}`) === "1";
      if (!alreadyReady || !sessionStorage.getItem("vb_pwa_warm_v8")) {
        sessionStorage.setItem("vb_pwa_warm_v8", "1");
        await precacheAllPos();
      }
    }, 800);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [online, refreshSnapshot, precacheAllPos, store.id]);

  // Auto-sync when internet reconnects
  useEffect(() => {
    if (!online) return;
    if (scheduleRef.current.syncOnReconnect && queueRef.current.length > 0) {
      const t = window.setTimeout(() => {
        syncNow({ isAuto: true });
      }, 1200);
      return () => window.clearTimeout(t);
    }
  }, [online, syncNow]);

  // Cron-style background scheduler (checks every 25s for INTERVAL or DAILY_TIME)
  useEffect(() => {
    const tick = () => {
      if (!navigator.onLine || syncingRef.current) return;
      const cfg = scheduleRef.current;
      if (cfg.mode === "MANUAL") return;
      if (queueRef.current.length === 0) return;

      const now = new Date();
      if (cfg.mode === "DAILY_TIME") {
        const today = localDateStr(now);
        const nowHm = localTimeStr(now);
        if (cfg.lastAutoRunDate !== today && nowHm >= cfg.dailyTime) {
          syncNow({ isAuto: true });
        }
        return;
      }

      if (cfg.mode === "INTERVAL") {
        const lastMs = cfg.lastSyncedAt
          ? new Date(cfg.lastSyncedAt).getTime()
          : 0;
        const elapsedMs = Date.now() - lastMs;
        if (elapsedMs >= cfg.intervalMinutes * 60_000) {
          syncNow({ isAuto: true });
        }
      }
    };

    const id = window.setInterval(tick, 25_000);
    return () => window.clearInterval(id);
  }, [syncNow]);

  const value = useMemo<OfflineSyncContextValue>(
    () => ({
      online,
      queue,
      snapshot,
      schedule,
      syncing,
      openSyncModal: () => setModalOpen(true),
      enqueueOp,
      updateCachedProducts,
      updateCachedInvoices,
      prependCachedInvoice,
      prependCachedReturn,
      updateCachedCustomers,
      syncNow,
      refreshSnapshot,
      updateSchedule,
      removeQueuedOp,
    }),
    [
      online,
      queue,
      snapshot,
      schedule,
      syncing,
      enqueueOp,
      updateCachedProducts,
      updateCachedInvoices,
      prependCachedInvoice,
      prependCachedReturn,
      updateCachedCustomers,
      syncNow,
      refreshSnapshot,
      updateSchedule,
      removeQueuedOp,
    ]
  );

  return (
    <OfflineSyncContext.Provider value={value}>
      {children}

      {modalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
              <div className="flex items-center gap-2.5">
                {online ? (
                  <Wifi className="h-5 w-5 text-emerald-400" />
                ) : (
                  <WifiOff className="h-5 w-5 text-amber-400" />
                )}
                <div>
                  <h3 className="text-sm font-bold">
                    Offline Mode &amp; Scheduled Cron Sync
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    {online
                      ? `Online — IndexedDB + PWA Cache ${offlineShellReady ? "Ready ✓" : "Warming..."}`
                      : "Offline — Running at full speed from IndexedDB & PWA Cache"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {/* Live KPI Bar */}
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">Pending Queue</div>
                  <div className="mt-1 text-xl font-extrabold text-slate-900">
                    {queue.length}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">Cached Items</div>
                  <div className="mt-1 text-xl font-extrabold text-emerald-700">
                    {snapshot?.products.length ?? 0}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">Last Sync</div>
                  <div className="mt-1 text-[11px] font-bold text-slate-800">
                    {schedule.lastSyncedAt
                      ? formatDateTime(schedule.lastSyncedAt)
                      : "Not synced yet"}
                  </div>
                </div>
              </div>

              {notice && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900">
                  {notice}
                </div>
              )}

              {schedule.lastError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800">
                  Last error: {schedule.lastError}
                </div>
              )}

              {/* Cron Schedule Settings */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <Clock className="h-4 w-4 text-emerald-600" />
                  Auto-Sync Cron Schedule
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  {(
                    [
                      { key: "DAILY_TIME", label: "Daily Fixed Time" },
                      { key: "INTERVAL", label: "Every N Minutes" },
                      { key: "MANUAL", label: "Manual Only" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => updateSchedule({ mode: opt.key })}
                      className={`rounded-xl border px-3 py-2 font-bold transition cursor-pointer ${
                        schedule.mode === opt.key
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {schedule.mode === "DAILY_TIME" && (
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        Daily Scheduled Sync Time (24h)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Auto-uploads all offline data daily at this time
                      </div>
                    </div>
                    <input
                      type="time"
                      value={schedule.dailyTime}
                      onChange={(e) =>
                        updateSchedule({ dailyTime: e.target.value || "22:00" })
                      }
                      className="rounded-lg border border-slate-300 px-2.5 py-1 text-sm font-bold text-slate-900"
                    />
                  </div>
                )}

                {schedule.mode === "INTERVAL" && (
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        Cron Sync Interval
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Checks and syncs automatically on this interval
                      </div>
                    </div>
                    <select
                      value={schedule.intervalMinutes}
                      onChange={(e) =>
                        updateSchedule({
                          intervalMinutes: Number(e.target.value) || 15,
                        })
                      }
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-900"
                    >
                      <option value={5}>Every 5 min</option>
                      <option value={10}>Every 10 min</option>
                      <option value={15}>Every 15 min</option>
                      <option value={30}>Every 30 min</option>
                      <option value={60}>Every 60 min</option>
                    </select>
                  </div>
                )}

                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={schedule.syncOnReconnect}
                    onChange={(e) =>
                      updateSchedule({ syncOnReconnect: e.target.checked })
                    }
                    className="h-4 w-4 accent-emerald-600"
                  />
                  Auto-sync immediately when Internet reconnects
                </label>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!online || syncing}
                  onClick={() => syncNow({ isAuto: false })}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`}
                  />
                  {syncing
                    ? "Syncing to Server..."
                    : `Sync Now (${queue.length} Pending)`}
                </button>
                <button
                  type="button"
                  disabled={!online || syncing}
                  onClick={async () => {
                    const [ok] = await Promise.all([
                      refreshSnapshot(),
                      precacheAllPos(),
                    ]);
                    setNotice(
                      ok
                        ? "Offline catalog & all 7 PWA screens cached ✓ Ready for no-internet mode!"
                        : "Could not refresh offline cache."
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  Cache All Offline
                </button>
              </div>

              {/* Pending Queue Items */}
              <div>
                <div className="mb-1.5 text-xs font-bold text-slate-700">
                  Queued Offline Transactions ({queue.length})
                </div>
                {queue.length === 0 ? (
                  <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    All local bills &amp; stock updates are synced with server.
                  </div>
                ) : (
                  <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2">
                    {queue.map((op) => (
                      <div
                        key={op.clientOpId}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-bold text-slate-800">
                            <CloudOff className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                            <span className="truncate">{op.label}</span>
                          </div>
                          <div className="text-[10.5px] text-slate-500">
                            {op.type} • {formatDateTime(op.createdAt)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeQueuedOp(op.clientOpId)}
                          title="Discard queued item"
                          className="rounded p-1 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </OfflineSyncContext.Provider>
  );
}
