"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Check,
  Copy,
  Laptop,
  RefreshCw,
  Smartphone,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import type { StoreDTO } from "@/types/pos";
import type {
  PaymentQrDTO,
  ScannerScanEventDTO,
  ScannerScreenMode,
  ScannerStationDTO,
} from "@/lib/scanner-bus";
import { QrCodeImage } from "@/components/QrCodeImage";

type ScanHandler = (event: ScannerScanEventDTO) => void;
type PaymentListener = (
  msg:
    | { type: "payment_qr"; payment: PaymentQrDTO }
    | {
        type: "payment_status";
        orderId: string;
        status: PaymentQrDTO["status"];
        paidAt?: string | null;
      }
    | { type: "payment_clear"; orderId?: string }
) => void;

interface ScannerSyncContextValue {
  station: ScannerStationDTO | null;
  streamConnected: boolean;
  recentScans: ScannerScanEventDTO[];
  openPairModal: () => void;
  registerScreenHandler: (
    screen: ScannerScreenMode,
    handler: ScanHandler
  ) => () => void;
}

const ScannerSyncContext = createContext<ScannerSyncContextValue | null>(null);
const ScannerRegisterContext = createContext<
  ((screen: ScannerScreenMode, handler: ScanHandler) => () => void) | null
>(null);
const PaymentSubscribeContext = createContext<
  ((listener: PaymentListener) => () => void) | null
>(null);

export function useScannerSync() {
  return useContext(ScannerSyncContext);
}

export function useScannerPaymentEvents(listener: PaymentListener) {
  const subscribe = useContext(PaymentSubscribeContext);
  const listenerRef = useRef<PaymentListener>(listener);
  useEffect(() => {
    listenerRef.current = listener;
  }, [listener]);

  useEffect(() => {
    if (!subscribe) return;
    return subscribe((msg) => listenerRef.current(msg));
  }, [subscribe]);
}

/**
 * Registers the active POS screen ("BILLING" or "STOCK") and subscribes to
 * real-time scan events from the paired Flutter mobile scanner without reloads.
 */
export function useScannerScreen(
  screen: ScannerScreenMode,
  handler: ScanHandler
) {
  const register = useContext(ScannerRegisterContext);
  const handlerRef = useRef<ScanHandler>(handler);
  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!register) return;
    return register(screen, (ev) => handlerRef.current(ev));
  }, [register, screen]);
}

function getStorageKey(storeId: string) {
  return `vb_scanner_station_${storeId}`;
}

export function ScannerSyncProvider({
  store,
  children,
}: {
  store: StoreDTO;
  children: React.ReactNode;
}) {
  const [station, setStation] = useState<ScannerStationDTO | null>(null);
  const [suggestedOrigins, setSuggestedOrigins] = useState<string[]>([]);
  const [selectedOrigin, setSelectedOrigin] = useState<string>("");
  const [streamConnected, setStreamConnected] = useState(false);
  const [pairModalOpen, setPairModalOpen] = useState(false);
  const [recentScans, setRecentScans] = useState<ScannerScanEventDTO[]>([]);

  const [labelDraft, setLabelDraft] = useState("");
  const [savingLabel, setSavingLabel] = useState(false);
  const [rotatingCode, setRotatingCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const lastSeqRef = useRef<number>(0);
  const seenSeqsRef = useRef<Set<number>>(new Set());
  const handlersRef = useRef<Map<ScannerScreenMode, Set<ScanHandler>>>(
    new Map()
  );
  const paymentListenersRef = useRef<Set<PaymentListener>>(new Set());
  const pendingBillEventsRef = useRef<ScannerScanEventDTO[]>([]);
  const activeScreenRef = useRef<ScannerScreenMode>("OTHER");
  const stationIdRef = useRef<string | null>(null);
  const lastSyncedScreenRef = useRef<string>("");

  useEffect(() => {
    stationIdRef.current = station?.id ?? null;
  }, [station?.id]);

  const syncActiveScreenToServer = useCallback(
    async (screen: ScannerScreenMode, explicitStationId?: string) => {
      const sid = explicitStationId || stationIdRef.current;
      if (!sid) return;
      const syncKey = `${sid}:${screen}`;
      if (lastSyncedScreenRef.current === syncKey) return;
      lastSyncedScreenRef.current = syncKey;
      try {
        await fetch("/api/scanner/station", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stationId: sid, activeScreen: screen }),
        });
      } catch {
        lastSyncedScreenRef.current = "";
      }
    },
    []
  );

  // Initialize or load existing counter station for this browser & store
  useEffect(() => {
    let cancelled = false;
    async function initStation() {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      let savedId = "";
      try {
        savedId = localStorage.getItem(getStorageKey(store.id)) || "";
      } catch {
        savedId = "";
      }

      const params = new URLSearchParams();
      if (savedId) params.set("stationId", savedId);

      try {
        const res = await fetch(`/api/scanner/station?${params.toString()}`);
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (cancelled || !data.station) return;

        const loaded: ScannerStationDTO = data.station;
        setStation(loaded);
        setLabelDraft(loaded.label);

        try {
          localStorage.setItem(getStorageKey(store.id), loaded.id);
        } catch {
          // Ignore storage errors
        }

        const origins: string[] = Array.isArray(data.suggestedOrigins)
          ? data.suggestedOrigins
          : [];
        setSuggestedOrigins(origins);
        const browserOrigin =
          typeof window !== "undefined" ? window.location.origin : "";
        const isLocal =
          typeof window !== "undefined" &&
          (window.location.hostname === "localhost" ||
            window.location.hostname === "127.0.0.1");
        setSelectedOrigin(
          isLocal && origins.length > 0 ? origins[0] : browserOrigin || origins[0] || ""
        );

        if (activeScreenRef.current !== "OTHER") {
          syncActiveScreenToServer(activeScreenRef.current, loaded.id);
        }
      } catch {
        // Offline or unreachable server — skip scanner pairing silently
      }
    }

    initStation();
    return () => {
      cancelled = true;
    };
  }, [store.id, syncActiveScreenToServer]);

  const dispatchScanEvent = useCallback((ev: ScannerScanEventDTO) => {
    if (seenSeqsRef.current.has(ev.seq)) return;
    seenSeqsRef.current.add(ev.seq);
    if (seenSeqsRef.current.size > 300) {
      const oldest = seenSeqsRef.current.values().next().value;
      if (typeof oldest === "number") seenSeqsRef.current.delete(oldest);
    }
    lastSeqRef.current = Math.max(lastSeqRef.current, ev.seq);

    setRecentScans((prev) => [ev, ...prev].slice(0, 8));

    const isBillAction =
      ev.action === "BILL_ADD" || ev.action === "BILL_NOT_FOUND";
    const targetScreen: ScannerScreenMode = isBillAction ? "BILLING" : "STOCK";
    const targetSet = handlersRef.current.get(targetScreen);

    if (targetSet && targetSet.size > 0) {
      for (const fn of targetSet) {
        fn(ev);
      }
      return;
    }

    // If a stock update arrived while user is on Billing, still notify Billing
    // so product stock count updates in memory; if a bill add scan arrived on
    // another screen, queue it until Billing becomes active.
    if (isBillAction) {
      if (ev.action === "BILL_ADD") {
        pendingBillEventsRef.current = [
          ...pendingBillEventsRef.current,
          ev,
        ].slice(-20);
      }
    } else {
      const billingSet = handlersRef.current.get("BILLING");
      if (billingSet) {
        for (const fn of billingSet) {
          fn(ev);
        }
      }
    }
  }, []);

  // Persistent SSE connection for this counter station
  useEffect(() => {
    if (!station?.id) return;

    let closed = false;
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closed || (typeof navigator !== "undefined" && !navigator.onLine)) {
        return;
      }
      const url = `/api/scanner/stream?stationId=${encodeURIComponent(
        station.id
      )}&afterSeq=${lastSeqRef.current}`;
      es = new EventSource(url);

      es.addEventListener("ready", (msg) => {
        if (closed) return;
        setStreamConnected(true);
        try {
          const parsed = JSON.parse((msg as MessageEvent).data);
          if (parsed?.station) {
            setStation(parsed.station);
          }
          if (typeof parsed?.lastSeq === "number" && lastSeqRef.current === 0) {
            lastSeqRef.current = parsed.lastSeq;
          }
        } catch {
          // ignore
        }
      });

      es.addEventListener("station", (msg) => {
        if (closed) return;
        try {
          const nextStation = JSON.parse((msg as MessageEvent).data) as ScannerStationDTO;
          setStation(nextStation);
        } catch {
          // ignore
        }
      });

      es.addEventListener("scan", (msg) => {
        if (closed) return;
        try {
          const ev = JSON.parse((msg as MessageEvent).data) as ScannerScanEventDTO;
          dispatchScanEvent(ev);
        } catch {
          // ignore
        }
      });

      es.addEventListener("payment_qr", (msg) => {
        if (closed) return;
        try {
          const payment = JSON.parse((msg as MessageEvent).data) as PaymentQrDTO;
          for (const fn of paymentListenersRef.current) {
            fn({ type: "payment_qr", payment });
          }
        } catch {
          // ignore
        }
      });

      es.addEventListener("payment_status", (msg) => {
        if (closed) return;
        try {
          const parsed = JSON.parse((msg as MessageEvent).data);
          for (const fn of paymentListenersRef.current) {
            fn({
              type: "payment_status",
              orderId: parsed.orderId,
              status: parsed.status,
              paidAt: parsed.paidAt,
            });
          }
        } catch {
          // ignore
        }
      });

      es.addEventListener("payment_clear", (msg) => {
        if (closed) return;
        try {
          const parsed = JSON.parse((msg as MessageEvent).data);
          for (const fn of paymentListenersRef.current) {
            fn({ type: "payment_clear", orderId: parsed?.orderId });
          }
        } catch {
          // ignore
        }
      });

      es.onerror = () => {
        if (closed) return;
        setStreamConnected(false);
        es?.close();
        es = null;
        if (!reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connect();
          }, 2000);
        }
      };
    };

    connect();

    return () => {
      closed = true;
      setStreamConnected(false);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      es?.close();
    };
  }, [station?.id, dispatchScanEvent]);

  const registerScreenHandler = useCallback(
    (screen: ScannerScreenMode, handler: ScanHandler) => {
      let set = handlersRef.current.get(screen);
      if (!set) {
        set = new Set();
        handlersRef.current.set(screen, set);
      }
      set.add(handler);
      activeScreenRef.current = screen;
      syncActiveScreenToServer(screen);

      if (screen === "BILLING" && pendingBillEventsRef.current.length > 0) {
        const queued = pendingBillEventsRef.current;
        pendingBillEventsRef.current = [];
        for (const ev of queued) {
          handler(ev);
        }
      }

      return () => {
        const current = handlersRef.current.get(screen);
        if (current) {
          current.delete(handler);
          if (current.size === 0) {
            handlersRef.current.delete(screen);
          }
        }
      };
    },
    [syncActiveScreenToServer]
  );

  async function handleSaveLabel(e: React.FormEvent) {
    e.preventDefault();
    if (!station || !labelDraft.trim()) return;
    setSavingLabel(true);
    try {
      const res = await fetch("/api/scanner/station", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stationId: station.id,
          label: labelDraft.trim(),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.station) setStation(data.station);
      }
    } finally {
      setSavingLabel(false);
    }
  }

  async function handleRotateOrNew(action: "ROTATE" | "NEW") {
    setRotatingCode(true);
    try {
      const res = await fetch("/api/scanner/station", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stationId: station?.id,
          action,
          label: action === "NEW" ? undefined : labelDraft.trim() || station?.label,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.station) {
          setStation(data.station);
          setLabelDraft(data.station.label);
          lastSeqRef.current = 0;
          seenSeqsRef.current.clear();
          try {
            localStorage.setItem(getStorageKey(store.id), data.station.id);
          } catch {
            // ignore
          }
        }
      }
    } finally {
      setRotatingCode(false);
    }
  }

  const qrPayload = useMemo(() => {
    if (!station || !selectedOrigin) return "";
    return JSON.stringify({
      t: "BILLIN_SCANNER",
      u: selectedOrigin.replace(/\/+$/, ""),
      c: station.code,
      k: station.secretToken,
    });
  }, [station, selectedOrigin]);

  const subscribePaymentEvents = useCallback((listener: PaymentListener) => {
    paymentListenersRef.current.add(listener);
    return () => {
      paymentListenersRef.current.delete(listener);
    };
  }, []);

  const value = useMemo<ScannerSyncContextValue>(
    () => ({
      station,
      streamConnected,
      recentScans,
      openPairModal: () => setPairModalOpen(true),
      registerScreenHandler,
    }),
    [station, streamConnected, recentScans, registerScreenHandler]
  );

  return (
    <PaymentSubscribeContext.Provider value={subscribePaymentEvents}>
      <ScannerRegisterContext.Provider value={registerScreenHandler}>
        <ScannerSyncContext.Provider value={value}>
          {children}

      {pairModalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">
                    Flutter Mobile Scanner Pairing
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Scan from phone to add items to Billing or Stock with zero reload
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPairModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              {/* Status Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  {streamConnected ? (
                    <Wifi className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <WifiOff className="h-4 w-4 text-amber-500" />
                  )}
                  <div>
                    <div className="font-bold text-slate-900">
                      {station?.phoneConnected
                        ? `Connected: ${station.deviceName || "Mobile Scanner"}`
                        : "Waiting for Phone Scanner"}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {streamConnected
                        ? "Live SSE channel active on this counter"
                        : "Connecting live channel..."}
                    </div>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                    station?.phoneConnected
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {station?.phoneConnected ? "Paired" : "Ready to Pair"}
                </span>
              </div>

              {/* Counter Label */}
              <form onSubmit={handleSaveLabel} className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Counter / Desk Name (Isolated per browser)
                  </label>
                  <div className="relative">
                    <Laptop className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={labelDraft}
                      onChange={(e) => setLabelDraft(e.target.value)}
                      placeholder="e.g. Counter 1, Godown Stock"
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs font-semibold text-slate-900 outline-none focus:border-emerald-600"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingLabel}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {savingLabel ? "Saving..." : "Rename"}
                </button>
              </form>

              {/* QR & Pairing Code */}
              <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-[auto_1fr] sm:items-center">
                <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs">
                  {qrPayload ? (
                    <QrCodeImage
                      value={qrPayload}
                      size={148}
                      alt="Scan to pair Flutter scanner"
                    />
                  ) : (
                    <div className="h-[148px] w-[148px] animate-pulse rounded-lg bg-slate-100" />
                  )}
                  <span className="mt-1.5 text-[10px] font-semibold text-slate-500">
                    Scan in Flutter App
                  </span>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Manual Pair Code
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-mono text-lg font-extrabold tracking-[0.2em] text-emerald-800">
                        {station?.code || "------"}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (!station?.code) return;
                          navigator.clipboard?.writeText(station.code);
                          setCopiedCode(true);
                          setTimeout(() => setCopiedCode(false), 1500);
                        }}
                        className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100 cursor-pointer"
                        title="Copy pairing code"
                      >
                        {copiedCode ? (
                          <Check className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Server URL (For Phone on same Wi-Fi / Domain)
                    </label>
                    <input
                      type="text"
                      value={selectedOrigin}
                      onChange={(e) => setSelectedOrigin(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-900 outline-none focus:border-emerald-600"
                    />
                    {suggestedOrigins.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {suggestedOrigins.map((orig) => (
                          <button
                            key={orig}
                            type="button"
                            onClick={() => setSelectedOrigin(orig)}
                            className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold cursor-pointer ${
                              selectedOrigin === orig
                                ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            {orig}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={rotatingCode}
                  onClick={() => handleRotateOrNew("ROTATE")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${rotatingCode ? "animate-spin" : ""}`}
                  />
                  New Code / Unpair Old Phone
                </button>
                <button
                  type="button"
                  disabled={rotatingCode}
                  onClick={() => handleRotateOrNew("NEW")}
                  className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                >
                  Create Fresh Counter ID
                </button>
              </div>

              {/* Recent Live Scans */}
              {recentScans.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Recent Live Phone Scans
                  </div>
                  <div className="max-h-32 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2">
                    {recentScans.map((ev) => (
                      <div
                        key={ev.seq}
                        className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px]"
                      >
                        <div className="min-w-0 truncate font-semibold text-slate-800">
                          {ev.payload.message || ev.productName || ev.barcode}
                        </div>
                        <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800">
                          {ev.action}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
        </ScannerSyncContext.Provider>
      </ScannerRegisterContext.Provider>
    </PaymentSubscribeContext.Provider>
  );
}
