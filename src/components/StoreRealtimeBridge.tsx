"use client";

import { useEffect, useState } from "react";
import { BellRing, Radio, X } from "lucide-react";

export interface StoreRealtimePayload {
  id?: string;
  storeId?: string;
  type?: "order" | "bill" | "table" | "product" | "sync";
  action?: string;
  title?: string;
  summary?: string;
  kitchenTitle?: string;
  kitchenSummary?: string;
  actorUserId?: string;
  actorRole?: string;
  targetRoles?: string[];
  suppressToast?: boolean;
  entityId?: string;
  ts?: number;
}

export const STORE_REALTIME_EVENT = "bb:store-event";

export function subscribeStoreRealtime(
  onEvent: (payload: StoreRealtimePayload) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<StoreRealtimePayload>;
    onEvent(custom.detail ?? {});
  };
  window.addEventListener(STORE_REALTIME_EVENT, handler);
  return () => window.removeEventListener(STORE_REALTIME_EVENT, handler);
}

export function StoreRealtimeBridge({
  storeId,
  userId,
  userRole,
}: {
  storeId: string;
  userId: string;
  userRole: string;
}) {
  const [connected, setConnected] = useState(false);
  const [toast, setToast] = useState<StoreRealtimePayload | null>(null);

  useEffect(() => {
    if (!storeId || typeof EventSource === "undefined") return;
    let disposed = false;
    let toastTimer: ReturnType<typeof setTimeout> | null = null;
    const myRole = String(userRole || "").toUpperCase();
    const es = new EventSource(`/api/pos/realtime/stream?storeId=${encodeURIComponent(storeId)}`);

    es.addEventListener("ready", () => {
      if (!disposed) setConnected(true);
    });

    es.addEventListener("update", (ev) => {
      if (disposed) return;
      let payload: StoreRealtimePayload = { storeId, type: "sync", action: "UPDATED" };
      try {
        payload = JSON.parse((ev as MessageEvent).data) as StoreRealtimePayload;
      } catch {
        // Fallback generic sync trigger
      }
      window.dispatchEvent(
        new CustomEvent<StoreRealtimePayload>(STORE_REALTIME_EVENT, { detail: payload })
      );

      const isSelf = Boolean(payload.actorUserId && payload.actorUserId === userId);
      const roleAllowed =
        !Array.isArray(payload.targetRoles) ||
        payload.targetRoles.includes(myRole);

      if (
        !payload.suppressToast &&
        !isSelf &&
        roleAllowed &&
        payload.type === "order" &&
        (payload.title || payload.kitchenTitle)
      ) {
        const displayPayload: StoreRealtimePayload =
          myRole === "CHEF"
            ? {
                ...payload,
                title: payload.kitchenTitle || payload.title,
                summary: payload.kitchenSummary || undefined,
              }
            : payload;
        setToast(displayPayload);
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
          if (!disposed) setToast(null);
        }, 4500);
      }
    });

    es.onerror = () => {
      if (!disposed) setConnected(false);
    };

    return () => {
      disposed = true;
      if (toastTimer) clearTimeout(toastTimer);
      es.close();
      setConnected(false);
    };
  }, [storeId, userId, userRole]);

  return (
    <>
      <span
        title={connected ? "Live Socket Connected (Instant Sync)" : "Connecting live socket..."}
        className={`hidden sm:inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold ${
          connected
            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
            : "border-slate-700 bg-slate-800 text-slate-400"
        }`}
      >
        <Radio className={`h-3 w-3 ${connected ? "animate-pulse text-emerald-400" : ""}`} />
        <span>{connected ? "Live" : "Syncing"}</span>
      </span>

      {toast && (
        <div className="no-print fixed right-4 top-16 z-50 flex max-w-xs items-start gap-2.5 rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 text-slate-900 shadow-lg ring-1 ring-emerald-500/20">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
            <BellRing className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-extrabold text-slate-900">
              {toast.title}
            </div>
            {toast.summary && (
              <div className="truncate text-[11px] font-medium text-slate-600">
                {toast.summary}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            title="Dismiss"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
