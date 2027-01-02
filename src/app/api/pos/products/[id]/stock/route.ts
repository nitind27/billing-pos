import { NextResponse } from "next/server";
import type { StockMoveType } from "@prisma/client";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeProduct } from "@/lib/serializers";
import { invalidateStoreCache } from "@/lib/server-cache";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const movements = await prisma.stockMovement.findMany({
    where: { storeId, productId: id },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  return NextResponse.json({
    movements: movements.map((m) => ({
      id: m.id,
      productId: m.productId,
      type: m.type,
      qtyDelta: Number(m.qtyDelta),
      balanceAfter: Number(m.balanceAfter),
      reference: m.reference,
      note: m.note,
      createdAt: m.createdAt.toISOString(),
    })),
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const rawDelta = Number(body?.qtyDelta ?? 0);
    const type: StockMoveType = ["INWARD", "ADJUSTMENT", "RETURN"].includes(
      body?.type
    )
      ? body.type
      : "ADJUSTMENT";
    const reference = String(body?.reference ?? "").trim() || null;
    const note = String(body?.note ?? "").trim() || null;

    if (!Number.isFinite(rawDelta) || rawDelta === 0) {
      return NextResponse.json(
        { error: "Quantity change cannot be zero." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id, storeId },
      });
      if (!product) {
        throw new Error("NOT_FOUND");
      }

      const currentQty = Number(product.stockQty);
      const nextQty = Math.max(0, Number((currentQty + rawDelta).toFixed(3)));
      const appliedDelta = Number((nextQty - currentQty).toFixed(3));

      const updated = await tx.product.update({
        where: { id },
        data: { stockQty: nextQty },
      });

      const movement = await tx.stockMovement.create({
        data: {
          storeId,
          productId: id,
          type,
          qtyDelta: appliedDelta,
          balanceAfter: nextQty,
          reference:
            reference ||
            (type === "INWARD" ? "Stock Purchase / Inward" : "Manual Adjustment"),
          note,
        },
      });

      return { updated, movement };
    });

    invalidateStoreCache(storeId);

    return NextResponse.json({
      product: serializeProduct(result.updated),
      movement: {
        id: result.movement.id,
        productId: result.movement.productId,
        type: result.movement.type,
        qtyDelta: Number(result.movement.qtyDelta),
        balanceAfter: Number(result.movement.balanceAfter),
        reference: result.movement.reference,
        note: result.movement.note,
        createdAt: result.movement.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error("Stock movement error:", error);
    return NextResponse.json(
      { error: "Failed to update stock." },
      { status: 500 }
    );
  }
}
