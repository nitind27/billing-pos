import { randomBytes } from "crypto";
import { networkInterfaces } from "os";
import type { ScannerStation } from "@prisma/client";
import type { BarcodeSuggestion } from "@/lib/barcode-lookup-service";
import type { ProductDTO, StockMovementDTO } from "@/types/pos";

export type ScannerScreenMode = "BILLING" | "STOCK" | "OTHER";

export type ScannerScanMode =
  | "AUTO"
  | "BILLING"
  | "STOCK_INWARD"
  | "STOCK_REDUCE"
  | "STOCK_LOOKUP";

export type ScannerScanAction =
  | "BILL_ADD"
  | "BILL_NOT_FOUND"
  | "STOCK_ADDED"
  | "STOCK_REDUCED"
  | "STOCK_NEW_ITEM"
  | "STOCK_FOUND";

export interface ScannerEventPayload {
  product?: ProductDTO;
  qty?: number;
  qtyDelta?: number;
  movement?: StockMovementDTO;
  barcode?: string;
  source?: string;
  suggestion?: BarcodeSuggestion | null;
  initialStockQty?: number;
  message?: string;
}

export interface ScannerScanEventDTO {
  seq: number;
  stationId: string;
  barcode: string;
  mode: string;
  qty: number;
  action: ScannerScanAction;
  productId: string | null;
  productName: string | null;
  payload: ScannerEventPayload;
  createdAt: string;
}

export interface ScannerStationDTO {
  id: string;
  storeId: string;
  code: string;
  secretToken: string;
  label: string;
  activeScreen: ScannerScreenMode;
  deviceName: string | null;
  lastPhoneSeenAt: string | null;
  lastWebSeenAt: string | null;
  phoneConnected: boolean;
}

export type PaymentOrderStatus = "ACTIVE" | "PAID" | "EXPIRED" | "CANCELLED";

export interface PaymentQrDTO {
  orderId: string;
  amount: number;
  currency: string;
  status: PaymentOrderStatus;
  qrBase64: string | null;
  upiUri: string;
  upiId: string;
  upiName: string;
  storeName: string;
  stationLabel: string;
  expiresAt: string;
  paidAt: string | null;
  createdAt: string;
}

export type ScannerStreamMessage =
  | { type: "scan"; event: ScannerScanEventDTO }
  | { type: "station"; station: ScannerStationDTO }
  | { type: "payment_qr"; payment: PaymentQrDTO }
  | {
      type: "payment_status";
      orderId: string;
      status: PaymentOrderStatus;
      paidAt?: string | null;
    }
  | { type: "payment_clear"; orderId?: string };

type Listener = (msg: ScannerStreamMessage) => void;

const globalBus = globalThis as unknown as {
  __billinScannerListeners?: Map<string, Set<Listener>>;
  __billinMobileListeners?: Map<string, Set<Listener>>;
};

function getListenerMap(): Map<string, Set<Listener>> {
  if (!globalBus.__billinScannerListeners) {
    globalBus.__billinScannerListeners = new Map();
  }
  return globalBus.__billinScannerListeners;
}

function getMobileListenerMap(): Map<string, Set<Listener>> {
  if (!globalBus.__billinMobileListeners) {
    globalBus.__billinMobileListeners = new Map();
  }
  return globalBus.__billinMobileListeners;
}

export function subscribeStationEvents(
  stationId: string,
  listener: Listener
): () => void {
  const map = getListenerMap();
  let set = map.get(stationId);
  if (!set) {
    set = new Set();
    map.set(stationId, set);
  }
  set.add(listener);

  return () => {
    const current = map.get(stationId);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      map.delete(stationId);
    }
  };
}

export function subscribeMobileEvents(
  stationId: string,
  listener: Listener
): () => void {
  const map = getMobileListenerMap();
  let set = map.get(stationId);
  if (!set) {
    set = new Set();
    map.set(stationId, set);
  }
  set.add(listener);

  return () => {
    const current = map.get(stationId);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      map.delete(stationId);
    }
  };
}

export function publishStationEvent(
  stationId: string,
  msg: ScannerStreamMessage
): void {
  const set = getListenerMap().get(stationId);
  if (!set) return;
  for (const listener of set) {
    try {
      listener(msg);
    } catch {
      // Ignore closed stream listener errors
    }
  }
}

export function publishMobileEvent(
  stationId: string,
  msg: ScannerStreamMessage
): void {
  const set = getMobileListenerMap().get(stationId);
  if (!set) return;
  for (const listener of set) {
    try {
      listener(msg);
    } catch {
      // Ignore closed mobile stream listener errors
    }
  }
}

export function publishPaymentEvent(
  stationId: string | null | undefined,
  msg: ScannerStreamMessage
): void {
  if (!stationId) return;
  publishStationEvent(stationId, msg);
  publishMobileEvent(stationId, msg);
}

const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function generatePairingCode(length = 6): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

export function generateSecretToken(): string {
  return randomBytes(24).toString("hex");
}

export function serializeStation(station: ScannerStation): ScannerStationDTO {
  const lastPhoneMs = station.lastPhoneSeenAt?.getTime() ?? 0;
  const phoneConnected =
    Boolean(station.deviceName || lastPhoneMs > 0) &&
    Date.now() - lastPhoneMs < 5 * 60 * 1000;

  return {
    id: station.id,
    storeId: station.storeId,
    code: station.code,
    secretToken: station.secretToken,
    label: station.label,
    activeScreen:
      station.activeScreen === "STOCK" || station.activeScreen === "OTHER"
        ? station.activeScreen
        : "BILLING",
    deviceName: station.deviceName,
    lastPhoneSeenAt: station.lastPhoneSeenAt
      ? station.lastPhoneSeenAt.toISOString()
      : null,
    lastWebSeenAt: station.lastWebSeenAt
      ? station.lastWebSeenAt.toISOString()
      : null,
    phoneConnected,
  };
}

/**
 * Returns candidate reachable origin URLs for mobile phones on the same Wi-Fi/LAN
 * when the browser itself was opened via localhost/127.0.0.1.
 */
export function getReachableOrigins(request: Request): string[] {
  const reqUrl = new URL(request.url);
  const hostHeader = request.headers.get("host") || reqUrl.host;
  const proto =
    request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ||
    reqUrl.protocol.replace(":", "") ||
    "http";

  const portPart = hostHeader.includes(":")
    ? hostHeader.split(":")[1]
    : reqUrl.port;
  const hostname = hostHeader.split(":")[0].toLowerCase();

  const origins: string[] = [];

  if (
    hostname !== "localhost" &&
    hostname !== "127.0.0.1" &&
    hostname !== "::1"
  ) {
    origins.push(`${proto}://${hostHeader}`);
  }

  const nets = networkInterfaces();
  const lanIps: string[] = [];
  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const net of entries) {
      if (net.family === "IPv4" && !net.internal) {
        lanIps.push(net.address);
      }
    }
  }

  // Prefer typical Wi-Fi/LAN subnets (192.168.x.x, 10.x.x.x) first
  lanIps.sort((a, b) => {
    const score = (ip: string) =>
      ip.startsWith("192.168.") ? 0 : ip.startsWith("10.") ? 1 : 2;
    return score(a) - score(b);
  });

  for (const ip of lanIps) {
    const origin = portPart ? `${proto}://${ip}:${portPart}` : `${proto}://${ip}`;
    if (!origins.includes(origin)) {
      origins.push(origin);
    }
  }

  if (origins.length === 0) {
    origins.push(`${proto}://${hostHeader}`);
  }

  return origins;
}
