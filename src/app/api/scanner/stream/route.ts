import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  type ScannerEventPayload,
  type ScannerScanAction,
  type ScannerScanEventDTO,
  serializeStation,
  subscribeStationEvents,
} from "@/lib/scanner-bus";

function serializeDbEvent(row: {
  seq: number;
  stationId: string;
  barcode: string;
  mode: string;
  qty: unknown;
  action: string;
  productId: string | null;
  productName: string | null;
  payloadJson: string;
  createdAt: Date;
}): ScannerScanEventDTO {
  let payload: ScannerEventPayload = {};
  try {
    payload = JSON.parse(row.payloadJson) as ScannerEventPayload;
  } catch {
    payload = {};
  }
  return {
    seq: row.seq,
    stationId: row.stationId,
    barcode: row.barcode,
    mode: row.mode,
    qty: Number(row.qty),
    action: row.action as ScannerScanAction,
    productId: row.productId,
    productName: row.productName,
    payload,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function GET(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const stationId = searchParams.get("stationId")?.trim() || "";
  const afterSeqParam = Number(searchParams.get("afterSeq") ?? 0);

  if (!stationId) {
    return new Response("stationId required", { status: 400 });
  }

  const station = await prisma.scannerStation.findFirst({
    where: { id: stationId, storeId },
  });

  if (!station) {
    return new Response("Station not found", { status: 404 });
  }

  // Start from current latest seq unless client passed an explicit afterSeq
  let lastSeq = Number.isFinite(afterSeqParam) && afterSeqParam > 0 ? afterSeqParam : 0;
  if (lastSeq === 0) {
    const latest = await prisma.scannerScanEvent.findFirst({
      where: { stationId: station.id },
      orderBy: { seq: "desc" },
      select: { seq: true },
    });
    lastSeq = latest?.seq ?? 0;
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const seenSeqs = new Set<number>();

      const sendSse = (eventName: string, data: unknown) => {
        if (closed) return;
        try {
          const chunk = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };

      const sendScanIfNew = (ev: ScannerScanEventDTO) => {
        if (seenSeqs.has(ev.seq) || ev.seq <= lastSeq) return;
        seenSeqs.add(ev.seq);
        if (seenSeqs.size > 200) {
          const oldest = seenSeqs.values().next().value;
          if (typeof oldest === "number") seenSeqs.delete(oldest);
        }
        lastSeq = Math.max(lastSeq, ev.seq);
        sendSse("scan", ev);
      };

      // Initial snapshot
      sendSse("ready", {
        station: serializeStation(station),
        lastSeq,
      });

      // Catch up any missed events since afterSeq
      if (afterSeqParam > 0) {
        const missed = await prisma.scannerScanEvent.findMany({
          where: { stationId: station.id, seq: { gt: afterSeqParam } },
          orderBy: { seq: "asc" },
          take: 25,
        });
        for (const row of missed) {
          sendScanIfNew(serializeDbEvent(row));
        }
      }

      // Instant in-memory bus subscription
      const unsubscribe = subscribeStationEvents(station.id, (msg) => {
        if (msg.type === "scan") {
          sendScanIfNew(msg.event);
        } else if (msg.type === "station") {
          sendSse("station", msg.station);
        } else if (msg.type === "payment_qr") {
          sendSse("payment_qr", msg.payment);
        } else if (msg.type === "payment_status") {
          sendSse("payment_status", msg);
        } else if (msg.type === "payment_clear") {
          sendSse("payment_clear", msg);
        }
      });

      // Periodic DB poll fallback (handles multi-worker or server edge cases) + keepalive
      const pollTimer = setInterval(async () => {
        if (closed) return;
        try {
          const rows = await prisma.scannerScanEvent.findMany({
            where: { stationId: station.id, seq: { gt: lastSeq } },
            orderBy: { seq: "asc" },
            take: 20,
          });
          for (const row of rows) {
            sendScanIfNew(serializeDbEvent(row));
          }
        } catch {
          // Ignore transient poll errors
        }
      }, 2000);

      const pingTimer = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          closed = true;
        }
      }, 15000);

      request.signal.addEventListener("abort", () => {
        closed = true;
        unsubscribe();
        clearInterval(pollTimer);
        clearInterval(pingTimer);
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
