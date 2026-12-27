import type { InvoiceDTO, StoreDTO } from "@/types/pos";
import { formatDateTime } from "@/lib/format";

export type ThermalWidthMode = "THERMAL_58" | "THERMAL_80";

interface SerialPortLike {
  open: (opts: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  writable?: WritableStream<Uint8Array> | null;
  readable?: ReadableStream<Uint8Array> | null;
  getInfo?: () => { usbVendorId?: number; usbProductId?: number };
}

interface SerialNavigatorLike {
  serial?: {
    getPorts: () => Promise<SerialPortLike[]>;
    requestPort: () => Promise<SerialPortLike>;
  };
}

interface BleCharacteristicLike {
  properties?: {
    write?: boolean;
    writeWithoutResponse?: boolean;
  };
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValue?: (value: BufferSource) => Promise<void>;
}

interface BleServiceLike {
  getCharacteristics: () => Promise<BleCharacteristicLike[]>;
}

interface BleGattServerLike {
  connected: boolean;
  connect: () => Promise<BleGattServerLike>;
  getPrimaryServices?: () => Promise<BleServiceLike[]>;
  getPrimaryService?: (uuid: string) => Promise<BleServiceLike>;
}

interface BleDeviceLike {
  id: string;
  name?: string;
  gatt?: BleGattServerLike;
}

interface BleNavigatorLike {
  bluetooth?: {
    requestDevice: (opts: {
      acceptAllDevices?: boolean;
      filters?: Array<{ namePrefix?: string; services?: string[] }>;
      optionalServices?: string[];
    }) => Promise<BleDeviceLike>;
    getDevices?: () => Promise<BleDeviceLike[]>;
  };
}

const STORAGE_AUTO_CONNECT = "vb_thermal_autoconnect";
const STORAGE_BAUD = "vb_thermal_baud";
const STORAGE_PRINTER_LABEL = "vb_thermal_label";

const THERMAL_BLE_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb", // Common 58/80mm POS BLE
  "0000ff00-0000-1000-8000-00805f9b34fb", // PeriPage / Cat / Mini thermal
  "0000ae30-0000-1000-8000-00805f9b34fb", // MPT / GOOJPRT / ZJ BLE
  "49535343-fe7d-4ae5-8fa9-9fafd205e455", // ISSC transparent UART
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2", // Star / Generic POS BLE
  "0000ffe0-0000-1000-8000-00805f9b34fb", // HM-10 / JDY serial BLE
];

let activeBleDevice: BleDeviceLike | null = null;
let activeBleChar: BleCharacteristicLike | null = null;

function cleanAscii(text: string): string {
  return text
    .replace(/₹/g, "Rs.")
    .replace(/[•·]/g, "-")
    .replace(/[—–]/g, "-")
    .replace(/[^\x20-\x7E\n]/g, " ")
    .trim();
}

function padTwoCol(left: string, right: string, width: number): string {
  const l = cleanAscii(left);
  const r = cleanAscii(right);
  if (l.length + r.length + 1 <= width) {
    return `${l}${" ".repeat(width - l.length - r.length)}${r}`;
  }
  const maxLeft = Math.max(8, width - r.length - 1);
  return `${l.slice(0, maxLeft)} ${r}`;
}

export function buildEscPosReceiptBytes(
  invoice: InvoiceDTO,
  store: StoreDTO | null,
  widthMode: ThermalWidthMode = "THERMAL_58"
): Uint8Array {
  const cols = widthMode === "THERMAL_58" ? 32 : 48;
  const sep = "-".repeat(cols);
  const activeSt = invoice.store ?? store;
  const storeName = cleanAscii(activeSt?.name || "BillBadshah Store").toUpperCase();

  const out: string[] = [
    "\x1B\x40", // ESC @ Init
    "\x1B\x61\x01", // Center
    "\x1B\x45\x01", // Bold ON
    `${storeName}\n`,
    "\x1B\x45\x00", // Bold OFF
  ];

  if (invoice.docType === "ESTIMATE") {
    out.push("** ESTIMATE / QUOTATION **\n");
  }
  if (activeSt?.address) {
    out.push(`${cleanAscii(activeSt.address)}\n`);
  }
  if (activeSt?.phone) {
    out.push(`Ph: ${cleanAscii(activeSt.phone)}\n`);
  }
  if (activeSt?.gstin) {
    out.push(`GSTIN: ${cleanAscii(activeSt.gstin)}\n`);
  }

  out.push("\x1B\x61\x00"); // Left align
  out.push(`${sep}\n`);
  out.push(padTwoCol(`Bill: ${invoice.invoiceNo}`, invoice.paymentMode, cols) + "\n");
  out.push(`${cleanAscii(formatDateTime(invoice.createdAt))}\n`);
  out.push(
    `Cust: ${cleanAscii(invoice.customerName)}${
      invoice.customerPhone ? ` (${cleanAscii(invoice.customerPhone)})` : ""
    }\n`
  );
  if (invoice.tableName) {
    out.push(`Table: ${cleanAscii(invoice.tableName)}\n`);
  }
  out.push(`${sep}\n`);

  for (const it of invoice.items) {
    out.push(`${cleanAscii(it.productName).slice(0, cols)}\n`);
    const leftDetail = ` ${it.qty} ${cleanAscii(it.unit || "pcs")} x Rs.${it.unitPrice.toFixed(2)}`;
    const rightAmt = `Rs.${it.lineTotal.toFixed(2)}`;
    out.push(padTwoCol(leftDetail, rightAmt, cols) + "\n");
  }

  out.push(`${sep}\n`);
  out.push(padTwoCol("Subtotal", `Rs.${invoice.subtotal.toFixed(2)}`, cols) + "\n");
  if (invoice.discountAmount > 0) {
    out.push(padTwoCol("Discount", `-Rs.${invoice.discountAmount.toFixed(2)}`, cols) + "\n");
  }
  if (invoice.taxAmount > 0) {
    const cgst = (invoice.taxAmount / 2).toFixed(2);
    out.push(padTwoCol("CGST + SGST", `Rs.${cgst} + Rs.${cgst}`, cols) + "\n");
  }

  out.push("\x1B\x45\x01"); // Bold
  out.push(padTwoCol("GRAND TOTAL", `Rs.${invoice.grandTotal.toFixed(2)}`, cols) + "\n");
  out.push("\x1B\x45\x00");

  if (invoice.dueAmount > 0 || invoice.paymentMode === "CREDIT") {
    out.push(padTwoCol("Paid Now", `Rs.${invoice.paidAmount.toFixed(2)}`, cols) + "\n");
    out.push(padTwoCol("Balance Due", `Rs.${invoice.dueAmount.toFixed(2)}`, cols) + "\n");
  }

  out.push(`${sep}\n`);
  out.push("\x1B\x61\x01"); // Center
  if (activeSt?.upiId) {
    out.push(`UPI: ${cleanAscii(activeSt.upiId)}\n`);
  }
  out.push(`${cleanAscii(activeSt?.footerNote || "Thank You! Visit Again")}\n`);
  out.push("\n\n\n");
  out.push("\x1D\x56\x42\x00"); // Partial cut if supported

  return new TextEncoder().encode(out.join(""));
}

export function isAutoPrintPrinterEnabled(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(STORAGE_AUTO_CONNECT) === "1";
}

export function setAutoPrintPrinterEnabled(enabled: boolean) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_AUTO_CONNECT, enabled ? "1" : "0");
}

export function getSavedBaudRate(): number {
  if (typeof window === "undefined") return 9600;
  const parsed = Number(window.localStorage.getItem(STORAGE_BAUD));
  return [9600, 19200, 38400, 115200].includes(parsed) ? parsed : 9600;
}

export function setSavedBaudRate(baud: number) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_BAUD, String(baud));
}

export function getSavedPrinterLabel(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(STORAGE_PRINTER_LABEL);
}

export function isWebSerialSupported(): boolean {
  if (typeof navigator === "undefined") return false;
  return Boolean((navigator as unknown as SerialNavigatorLike).serial);
}

export function isWebBluetoothSupported(): boolean {
  if (typeof navigator === "undefined") return false;
  return Boolean((navigator as unknown as BleNavigatorLike).bluetooth);
}

export async function getAuthorizedSerialPrinters(): Promise<SerialPortLike[]> {
  if (!isWebSerialSupported()) return [];
  const nav = navigator as unknown as SerialNavigatorLike;
  try {
    return (await nav.serial!.getPorts()) || [];
  } catch {
    return [];
  }
}

export function hasActiveBlePrinter(): { connected: boolean; name: string | null } {
  if (activeBleDevice?.gatt?.connected && activeBleChar) {
    return { connected: true, name: activeBleDevice.name || "Bluetooth Printer" };
  }
  return { connected: false, name: null };
}

async function openSerialPortWithFallback(port: SerialPortLike, preferredBaud: number) {
  const candidates = Array.from(new Set([preferredBaud, 9600, 115200, 38400]));
  let lastErr: unknown;
  for (const baud of candidates) {
    try {
      await port.open({ baudRate: baud });
      setSavedBaudRate(baud);
      return;
    } catch (e) {
      // If port was already open in same tab, writable will already exist
      if (port.writable) return;
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Could not open printer serial port");
}

async function writeSerialPort(port: SerialPortLike, bytes: Uint8Array) {
  await openSerialPortWithFallback(port, getSavedBaudRate());
  const writer = port.writable?.getWriter();
  if (!writer) throw new Error("Printer serial port is not writable.");
  try {
    // Write in 512-byte chunks so small printer UART buffers never drop bytes
    for (let i = 0; i < bytes.length; i += 512) {
      await writer.write(bytes.slice(i, i + 512));
    }
  } finally {
    writer.releaseLock();
    try {
      await port.close();
    } catch {
      // Ignore close errors if adapter disconnects
    }
  }
}

export async function pairSerialPrinter(): Promise<{ ok: boolean; label: string; error?: string }> {
  if (!isWebSerialSupported()) {
    return {
      ok: false,
      label: "",
      error: "Web Serial requires Chrome / Edge on desktop.",
    };
  }
  const nav = navigator as unknown as SerialNavigatorLike;
  try {
    const port = await nav.serial!.requestPort();
    await openSerialPortWithFallback(port, getSavedBaudRate());
    try {
      await port.close();
    } catch {
      // ignore
    }
    const info = port.getInfo?.();
    const label = info?.usbVendorId
      ? `USB Printer (${info.usbVendorId.toString(16)}:${(info.usbProductId || 0).toString(16)})`
      : "Paired USB / BT Serial Printer";
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_PRINTER_LABEL, label);
    }
    setAutoPrintPrinterEnabled(true);
    return { ok: true, label };
  } catch (err) {
    return {
      ok: false,
      label: "",
      error: err instanceof Error ? err.message : "Printer pairing cancelled.",
    };
  }
}

async function resolveWritableBleCharacteristic(
  device: BleDeviceLike
): Promise<BleCharacteristicLike | null> {
  if (!device.gatt) return null;
  const server = device.gatt.connected ? device.gatt : await device.gatt.connect();
  const services = server.getPrimaryServices
    ? await server.getPrimaryServices()
    : [];
  for (const svc of services) {
    const chars = await svc.getCharacteristics();
    for (const ch of chars) {
      if (ch.properties?.writeWithoutResponse || ch.properties?.write) {
        return ch;
      }
    }
  }
  for (const uuid of THERMAL_BLE_SERVICES) {
    if (!server.getPrimaryService) continue;
    try {
      const svc = await server.getPrimaryService(uuid);
      const chars = await svc.getCharacteristics();
      for (const ch of chars) {
        if (ch.properties?.writeWithoutResponse || ch.properties?.write) {
          return ch;
        }
      }
    } catch {
      // Try next UUID
    }
  }
  return null;
}

export async function pairBleThermalPrinter(): Promise<{
  ok: boolean;
  label: string;
  error?: string;
}> {
  if (!isWebBluetoothSupported()) {
    return {
      ok: false,
      label: "",
      error: "Web Bluetooth requires Chrome / Edge with Bluetooth ON.",
    };
  }
  const nav = navigator as unknown as BleNavigatorLike;
  try {
    const device = await nav.bluetooth!.requestDevice({
      acceptAllDevices: true,
      optionalServices: THERMAL_BLE_SERVICES,
    });
    const ch = await resolveWritableBleCharacteristic(device);
    if (!ch) {
      return {
        ok: false,
        label: "",
        error:
          "Connected device has no writable thermal print service. For PeriPage on Windows, install PeriPage PC Driver or use Bluetooth COM Port.",
      };
    }
    activeBleDevice = device;
    activeBleChar = ch;
    const label = device.name || "Bluetooth Thermal Printer";
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_PRINTER_LABEL, label);
    }
    setAutoPrintPrinterEnabled(true);
    return { ok: true, label };
  } catch (err) {
    return {
      ok: false,
      label: "",
      error: err instanceof Error ? err.message : "Bluetooth pairing cancelled.",
    };
  }
}

async function writeBleCharacteristic(ch: BleCharacteristicLike, bytes: Uint8Array) {
  const chunkSize = 20;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.slice(i, i + chunkSize);
    if (ch.properties?.writeWithoutResponse && ch.writeValueWithoutResponse) {
      await ch.writeValueWithoutResponse(chunk);
    } else if (ch.writeValueWithResponse) {
      await ch.writeValueWithResponse(chunk);
    } else if (ch.writeValue) {
      await ch.writeValue(chunk);
    }
    await new Promise((r) => setTimeout(r, 12));
  }
}

export async function autoPrintToPairedThermalPrinter(
  bytes: Uint8Array
): Promise<{ ok: boolean; via?: "BLE" | "SERIAL"; error?: string }> {
  // 1. Try already-connected BLE printer in this session
  if (activeBleDevice) {
    try {
      const ch = activeBleChar || (await resolveWritableBleCharacteristic(activeBleDevice));
      if (ch) {
        activeBleChar = ch;
        await writeBleCharacteristic(ch, bytes);
        return { ok: true, via: "BLE" };
      }
    } catch {
      // Fallback to saved Web Serial port
    }
  }

  // 2. Try previously paired BLE devices if browser supports getDevices()
  const bleNav = navigator as unknown as BleNavigatorLike;
  if (bleNav.bluetooth?.getDevices) {
    try {
      const devices = await bleNav.bluetooth.getDevices();
      if (devices.length > 0) {
        const ch = await resolveWritableBleCharacteristic(devices[0]);
        if (ch) {
          activeBleDevice = devices[0];
          activeBleChar = ch;
          await writeBleCharacteristic(ch, bytes);
          return { ok: true, via: "BLE" };
        }
      }
    } catch {
      // Ignore if Bluetooth device out of range
    }
  }

  // 3. Try permanently remembered Web Serial ports (USB / BT COM Port)
  const ports = await getAuthorizedSerialPrinters();
  if (ports.length > 0) {
    try {
      await writeSerialPort(ports[0], bytes);
      return { ok: true, via: "SERIAL" };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Thermal COM printer did not respond.",
      };
    }
  }

  return { ok: false, error: "No paired thermal printer found." };
}
