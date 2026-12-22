import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { checkStoreModulePermission } from "@/lib/business-categories-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enableRecipes));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "Recipes & BOM module is disabled for this store by Super Admin." },
      { status: 403 }
    );
  }

  const [recipes, products] = await Promise.all([
    prisma.recipeIngredient.findMany({
      where: { storeId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.product.findMany({
      where: { storeId, isActive: true },
      select: {
        id: true,
        name: true,
        unit: true,
        stockQty: true,
        costPrice: true,
        sellingPrice: true,
        isRawMaterial: true,
        category: true,
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const prodMap = new Map(products.map((p) => [p.id, p]));
  const enriched = recipes.map((r) => {
    const fin = prodMap.get(r.finishedProductId);
    const raw = prodMap.get(r.rawProductId);
    return {
      id: r.id,
      storeId: r.storeId,
      finishedProductId: r.finishedProductId,
      rawProductId: r.rawProductId,
      rawQtyPerUnit: Number(r.rawQtyPerUnit),
      unit: r.unit,
      finishedProductName: fin?.name ?? "Deleted Item",
      rawProductName: raw?.name ?? "Deleted Raw Material",
      rawStockQty: Number(raw?.stockQty ?? 0),
      rawCostPrice: Number(raw?.costPrice ?? 0),
    };
  });

  return NextResponse.json({
    recipes: enriched,
    products: products.map((p) => ({
      ...p,
      stockQty: Number(p.stockQty),
      costPrice: Number(p.costPrice),
      sellingPrice: Number(p.sellingPrice),
    })),
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enableRecipes));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "Recipes & BOM module is disabled for this store by Super Admin." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const finishedProductId = String(body?.finishedProductId ?? "").trim();
    const rawProductId = String(body?.rawProductId ?? "").trim();
    const rawQtyPerUnit = Math.max(0.0001, Number(body?.rawQtyPerUnit ?? 0) || 0);
    const unit = String(body?.unit ?? "kg").trim() || "kg";

    if (!finishedProductId || !rawProductId || finishedProductId === rawProductId || rawQtyPerUnit <= 0) {
      return NextResponse.json(
        { error: "Select distinct finished item, raw ingredient, and positive qty." },
        { status: 400 }
      );
    }

    const row = await prisma.recipeIngredient.upsert({
      where: {
        storeId_finishedProductId_rawProductId: {
          storeId,
          finishedProductId,
          rawProductId,
        },
      },
      update: { rawQtyPerUnit, unit },
      create: {
        storeId,
        finishedProductId,
        rawProductId,
        rawQtyPerUnit,
        unit,
      },
    });

    await prisma.product.updateMany({
      where: { id: rawProductId, storeId },
      data: { isRawMaterial: true },
    });

    return NextResponse.json({
      recipe: {
        ...row,
        rawQtyPerUnit: Number(row.rawQtyPerUnit),
      },
    });
  } catch (err) {
    console.error("Recipe save error:", err);
    return NextResponse.json({ error: "Failed to save recipe ingredient." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enableRecipes));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "Recipes & BOM module is disabled for this store by Super Admin." },
      { status: 403 }
    );
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing recipe id." }, { status: 400 });
  await prisma.recipeIngredient.deleteMany({ where: { id, storeId } });
  return NextResponse.json({ ok: true });
}
