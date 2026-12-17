import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { lookupBarcodeForStore } from "@/lib/barcode-lookup-service";
import { serializeProduct } from "@/lib/serializers";
import {
  publishStationEvent,
  type ScannerEventPayload,
  type ScannerScanAction,
  type ScannerScanMode,
} from "@/lib/scanner-bus";

function extractToken(request: Request, bodyToken?: unknown): string {
  const auth = request.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  const headerToken = request.headers.get("x-scanner-token")?.trim();
  if (headerToken) return headerToken;
  return typeof bodyToken === "string" ? bodyToken.trim() : "";
}

function normalizeMode(raw: unknown): ScannerScanMode {
  const val = String(raw ?? "AUTO").trim().toUpperCase();
  if (
    val === "BILLING" ||
    val === "STOCK_INWARD" ||
    val === "STOCK_REDUCE" ||
    val === "STOCK_LOOKUP"
  ) {
    return val;
  }
  return "AUTO";
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const token = extractToken(request, body?.token);
    if (!token) {
      return NextResponse.json(
        { error: "Unauthorized scanner token." },
        { status: 401 }
      );
    }

    const barcode = String(body?.barcode ?? "").trim();
    if (!barcode) {
      return NextResponse.json(
        { error: "Barcode is required." },
        { status: 400 }
      );
    }

    const rawQty = Number(body?.qty ?? 1);
    const qty =
      Number.isFinite(rawQty) && rawQty > 0
        ? Number(Math.min(10000, rawQty).toFixed(3))
        : 1;
    const requestedMode = normalizeMode(body?.mode);
    const deviceName = String(body?.deviceName ?? "").trim().slice(0, 60);

    const station = await prisma.scannerStation.findUnique({
      where: { secretToken: token },
      include: {
        store: {
          select: { id: true, name: true, category: true, isActive: true },
        },
      },
    });

    if (!station) {
      return NextResponse.json(
        { error: "Pairing expired. Scan the QR code on PC again." },
        { status: 401 }
      );
    }

    if (!station.store.isActive) {
      return NextResponse.json(
        { error: "This store account is currently paused." },
        { status: 403 }
      );
    }

    await prisma.scannerStation.update({
      where: { id: station.id },
      data: {
        lastPhoneSeenAt: new Date(),
        ...(deviceName ? { deviceName } : {}),
      },
    });

    const effectiveMode: Exclude<ScannerScanMode, "AUTO"> =
      requestedMode === "AUTO"
        ? station.activeScreen === "STOCK"
          ? "STOCK_INWARD"
          : "BILLING"
        : requestedMode;

    const lookup = await lookupBarcodeForStore(station.storeId, barcode);

    let action: ScannerScanAction;
    let productId: string | null = null;
    let productName: string | null = null;
    let payload: ScannerEventPayload;
    let message: string;
    let found = Boolean(lookup.inStore && lookup.product);

    if (effectiveMode === "BILLING") {
      if (lookup.inStore && lookup.product) {
        const available = Number(lookup.product.stockQty) || 0;
        if (available <= 0) {
          action = "BILL_NOT_FOUND";
          found = false;
          productId = lookup.product.id;
          productName = lookup.product.name;
          message = `${lookup.product.name} is out of stock (0 ${lookup.product.unit} available).`;
          payload = {
            product: lookup.product,
            barcode,
            qty,
            message,
          };
        } else if (qty > available) {
          action = "BILL_NOT_FOUND";
          found = false;
          productId = lookup.product.id;
          productName = lookup.product.name;
          message = `Only ${available} ${lookup.product.unit} in stock for ${lookup.product.name} (scanned x${qty}).`;
          payload = {
            product: lookup.product,
            barcode,
            qty,
            message,
          };
        } else {
          action = "BILL_ADD";
          productId = lookup.product.id;
          productName = lookup.product.name;
          message = `Added ${lookup.product.name} (x${qty}) to bill`;
          payload = {
            product: lookup.product,
            qty,
            barcode,
            message,
          };
        }
      } else {
        action = "BILL_NOT_FOUND";
        productName = null;
        message = `Invalid barcode (${barcode}) — Product not found in store. Please add it from Add Stock first.`;
        payload = {
          barcode,
          qty,
          message,
        };
      }
    } else if (
      effectiveMode === "STOCK_INWARD" ||
      effectiveMode === "STOCK_REDUCE"
    ) {
      if (lookup.inStore && lookup.product) {
        const isReduce = effectiveMode === "STOCK_REDUCE";
        const rawDelta = isReduce ? -qty : qty;

        const txResult = await prisma.$transaction(async (tx) => {
          const current = await tx.product.findFirst({
            where: { id: lookup.product!.id, storeId: station.storeId },
          });
          if (!current) throw new Error("PRODUCT_NOT_FOUND");

          const prevQty = Number(current.stockQty);
          const nextQty = Math.max(
            0,
            Number((prevQty + rawDelta).toFixed(3))
          );
          const appliedDelta = Number((nextQty - prevQty).toFixed(3));

          const updated = await tx.product.update({
            where: { id: current.id },
            data: { stockQty: nextQty },
          });

          const movement = await tx.stockMovement.create({
            data: {
              storeId: station.storeId,
              productId: current.id,
              type: isReduce ? "ADJUSTMENT" : "INWARD",
              qtyDelta: appliedDelta,
              balanceAfter: nextQty,
              reference: `Mobile Scanner (${station.label})`,
              note: isReduce
                ? `Reduced via phone scanner`
                : `Inward stock via phone scanner`,
            },
          });

          return { updated, movement, appliedDelta };
        });

        const updatedDto = serializeProduct(txResult.updated);
        action = isReduce ? "STOCK_REDUCED" : "STOCK_ADDED";
        productId = updatedDto.id;
        productName = updatedDto.name;
        found = true;
        const sign = txResult.appliedDelta >= 0 ? "+" : "";
        message = `${updatedDto.name}: ${sign}${txResult.appliedDelta} ${updatedDto.unit} → Stock ${updatedDto.stockQty}`;

        payload = {
          product: updatedDto,
          qtyDelta: txResult.appliedDelta,
          movement: {
            id: txResult.movement.id,
            productId: txResult.movement.productId,
            type: txResult.movement.type,
            qtyDelta: Number(txResult.movement.qtyDelta),
            balanceAfter: Number(txResult.movement.balanceAfter),
            reference: txResult.movement.reference,
            note: txResult.movement.note,
            createdAt: txResult.movement.createdAt.toISOString(),
          },
          barcode,
          message,
        };
      } else {
        action = "STOCK_NEW_ITEM";
        productName = lookup.suggestion?.name || null;
        message = lookup.suggestion
          ? `New item "${lookup.suggestion.name}" opened on PC`
          : `New barcode ${barcode} — Add Product form opened on PC`;
        payload = {
          barcode,
          source: lookup.source,
          suggestion: lookup.suggestion,
          initialStockQty: qty,
          message,
        };
      }
    } else {
      // STOCK_LOOKUP
      if (lookup.inStore && lookup.product) {
        action = "STOCK_FOUND";
        productId = lookup.product.id;
        productName = lookup.product.name;
        message = `${lookup.product.name} · Stock: ${lookup.product.stockQty} ${lookup.product.unit}`;
        payload = {
          product: lookup.product,
          barcode,
          message,
        };
      } else {
        action = "STOCK_NEW_ITEM";
        productName = lookup.suggestion?.name || null;
        message = lookup.suggestion
          ? `New item "${lookup.suggestion.name}" opened on PC`
          : `Barcode ${barcode} not in store — Add form opened on PC`;
        payload = {
          barcode,
          source: lookup.source,
          suggestion: lookup.suggestion,
          initialStockQty: qty,
          message,
        };
      }
    }

    const savedEvent = await prisma.scannerScanEvent.create({
      data: {
        stationId: station.id,
        storeId: station.storeId,
        barcode,
        mode: effectiveMode,
        qty,
        action,
        productId,
        productName,
        payloadJson: JSON.stringify(payload),
      },
    });

    publishStationEvent(station.id, {
      type: "scan",
      event: {
        seq: savedEvent.seq,
        stationId: savedEvent.stationId,
        barcode: savedEvent.barcode,
        mode: savedEvent.mode,
        qty: Number(savedEvent.qty),
        action,
        productId,
        productName,
        payload,
        createdAt: savedEvent.createdAt.toISOString(),
      },
    });

    return NextResponse.json({
      ok: true,
      seq: savedEvent.seq,
      action,
      mode: effectiveMode,
      activeScreen: station.activeScreen,
      found,
      barcode,
      qty,
      message,
      product: payload.product
        ? {
            id: payload.product.id,
            name: payload.product.name,
            sellingPrice: payload.product.sellingPrice,
            mrp: payload.product.mrp,
            stockQty: payload.product.stockQty,
            unit: payload.product.unit,
            packSize: payload.product.packSize,
            size: payload.product.size,
          }
        : null,
      suggestion: payload.suggestion ?? null,
    });
  } catch (error) {
    console.error("Mobile scan error:", error);
    return NextResponse.json(
      { error: "Failed to process mobile scan." },
      { status: 500 }
    );
  }
}
