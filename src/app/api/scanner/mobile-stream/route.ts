import { prisma } from "@/lib/prisma";
import {
  type PaymentQrDTO,
  serializeStation,
  subscribeMobileEvents,
} from "@/lib/scanner-bus";

function extractScannerToken(request: Request): string {
  const auth = request.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  const url = new URL(request.url);
  return (
    request.headers.get("x-scanner-token")?.trim() ||
    url.searchParams.get("token")?.trim() ||
    ""
  );
}

export async function GET(request: Request) {
  const token = extractScannerToken(request);
  if (!token) {
    return new Response("Missing scanner token", { status: 401 });
  }

  const station = await prisma.scannerStation.findUnique({
    where: { secretToken: token },
    include: {
      store: {
        select: {
          id: true,
          name: true,
          upiId: true,
          upiName: true,
          showUpiQrOnScanner: true,
          isActive: true,
        },
      },
    },
  });

  if (!station || !station.store.isActive) {
    return new Response("Unauthorized", { status: 401 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;

      const sendSse = (eventName: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(
              `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`
            )
          );
        } catch {
          closed = true;
        }
      };

      // Check if an active QR payment already exists for this station
      let activePayment: PaymentQrDTO | null = null;
      if (station.store.showUpiQrOnScanner) {
        const activeRow = await prisma.upiPaymentOrder.findFirst({
          where: {
            stationId: station.id,
            status: "ACTIVE",
            expiresAt: { gt: new Date() },
          },
          orderBy: { createdAt: "desc" },
        });
        if (activeRow) {
          activePayment = {
            orderId: activeRow.orderId,
            amount: Number(activeRow.amount),
            currency: activeRow.currency,
            status: activeRow.status as PaymentQrDTO["status"],
            qrBase64: activeRow.qrBase64,
            upiUri: activeRow.upiUri,
            upiId: activeRow.upiId,
            upiName: activeRow.upiName,
            storeName: station.store.name,
            stationLabel: station.label,
            expiresAt: activeRow.expiresAt.toISOString(),
            paidAt: activeRow.paidAt ? activeRow.paidAt.toISOString() : null,
            createdAt: activeRow.createdAt.toISOString(),
          };
        }
      }

      sendSse("ready", {
        station: serializeStation(station),
        activePayment,
      });

      const unsubscribe = subscribeMobileEvents(station.id, (msg) => {
        if (msg.type === "payment_qr") {
          sendSse("payment_qr", msg.payment);
        } else if (msg.type === "payment_status") {
          sendSse("payment_status", msg);
        } else if (msg.type === "payment_clear") {
          sendSse("payment_clear", msg);
        } else if (msg.type === "station") {
          sendSse("station", msg.station);
        }
      });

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
