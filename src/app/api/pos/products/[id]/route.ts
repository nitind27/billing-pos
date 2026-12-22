import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { normalizeAndCacheImageUrl } from "@/lib/product-image-service";
import { serializeProduct } from "@/lib/serializers";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await ensureOfflineSyncTable();
    const { id } = await context.params;
    const existing = await prisma.product.findFirst({
      where: { id, storeId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    const body = await request.json();
    const normalizedImageUrl =
      body.imageUrl !== undefined
        ? await normalizeAndCacheImageUrl(body.imageUrl, existing.barcode).catch(
            () => null
          )
        : undefined;

    const updated = await prisma.product.update({
      where: { id },
      data: {
        ...(typeof body.name === "string" && body.name.trim()
          ? { name: body.name.trim() }
          : {}),
        ...(typeof body.category === "string" && body.category.trim()
          ? { category: body.category.trim() }
          : {}),
        ...(typeof body.brand === "string"
          ? { brand: body.brand.trim() || null }
          : {}),
        ...(typeof body.size === "string"
          ? { size: body.size.trim() || null }
          : {}),
        ...(typeof body.color === "string"
          ? { color: body.color.trim() || null }
          : {}),
        ...(typeof body.fabric === "string"
          ? { fabric: body.fabric.trim() || null }
          : {}),
        ...(typeof body.unit === "string" && body.unit.trim()
          ? { unit: body.unit.trim() }
          : {}),
        ...(typeof body.packSize === "string"
          ? { packSize: body.packSize.trim() || null }
          : {}),
        ...(typeof body.allowDecimalQty === "boolean"
          ? { allowDecimalQty: body.allowDecimalQty }
          : {}),
        ...(typeof body.shortcode === "string"
          ? { shortcode: body.shortcode.trim().toUpperCase() || null }
          : {}),
        ...(typeof body.isRawMaterial === "boolean"
          ? { isRawMaterial: body.isRawMaterial }
          : {}),
        ...(Array.isArray(body.modifiers)
          ? { modifiersJson: JSON.stringify(body.modifiers) }
          : {}),
        ...(typeof body.batchNo === "string"
          ? { batchNo: body.batchNo.trim() || null }
          : {}),
        ...(body.expiryDate !== undefined
          ? {
              expiryDate:
                typeof body.expiryDate === "string" && body.expiryDate.trim()
                  ? new Date(body.expiryDate)
                  : null,
            }
          : {}),
        ...(typeof body.hsnCode === "string"
          ? { hsnCode: body.hsnCode.trim() || null }
          : {}),
        ...(normalizedImageUrl !== undefined
          ? { imageUrl: normalizedImageUrl }
          : {}),
        ...(body.costPrice !== undefined
          ? { costPrice: Math.max(0, Number(body.costPrice) || 0) }
          : {}),
        ...(body.mrp !== undefined
          ? { mrp: Math.max(0, Number(body.mrp) || 0) }
          : {}),
        ...(body.sellingPrice !== undefined
          ? { sellingPrice: Math.max(0, Number(body.sellingPrice) || 0) }
          : {}),
        ...(body.gstRate !== undefined
          ? { gstRate: Math.max(0, Number(body.gstRate) || 0) }
          : {}),
        ...(body.stockQty !== undefined
          ? { stockQty: Math.max(0, Number(Number(body.stockQty).toFixed(3)) || 0) }
          : {}),
        ...(body.lowStockAt !== undefined
          ? { lowStockAt: Math.max(0, Number(Number(body.lowStockAt).toFixed(3)) || 0) }
          : {}),
        ...(typeof body.isActive === "boolean"
          ? { isActive: body.isActive }
          : {}),
      },
    });

    return NextResponse.json({ product: serializeProduct(updated) });
  } catch (error) {
    console.error("Update product error:", error);
    return NextResponse.json(
      { error: "Failed to update product." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const existing = await prisma.product.findFirst({
      where: { id, storeId },
      include: { _count: { select: { invoiceItems: true } } },
    });
    if (!existing) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    if (existing._count.invoiceItems > 0) {
      await prisma.product.update({
        where: { id },
        data: { isActive: false },
      });
    } else {
      await prisma.product.delete({ where: { id } });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete product error:", error);
    return NextResponse.json(
      { error: "Failed to delete product." },
      { status: 500 }
    );
  }
}
