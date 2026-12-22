import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/auth";
import {
  ensureAndListBusinessCategories,
  hydrateStoreCategoryFeatures,
} from "@/lib/business-categories-server";
import { resolveStoreCategoryMeta } from "@/lib/categories";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { serializeProduct } from "@/lib/serializers";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  const { id } = await context.params;
  const store = await prisma.store.findUnique({
    where: { id },
    include: { plan: true },
  });
  if (!store || !store.isActive) {
    return NextResponse.json({ error: "Store not found or unavailable." }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const category = searchParams.get("category")?.trim() ?? "ALL";

  const [categories, products, catGroups, tables] = await Promise.all([
    ensureAndListBusinessCategories(),
    prisma.product.findMany({
      where: {
        storeId: id,
        isActive: true,
        isRawMaterial: false,
        ...(category !== "ALL" ? { category } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q } },
                { category: { contains: q } },
                { brand: { contains: q } },
              ],
            }
          : {}),
      },
      orderBy: [{ category: "asc" }, { name: "asc" }],
      take: 150,
    }),
    prisma.product.groupBy({
      by: ["category"],
      where: { storeId: id, isActive: true, isRawMaterial: false },
      _count: { id: true },
    }),
    prisma.diningTable.findMany({
      where: { storeId: id },
      orderBy: [{ areaName: "asc" }, { tableName: "asc" }],
      select: { id: true, areaName: true, tableName: true, status: true, capacity: true },
    }),
  ]);

  const catMeta = resolveStoreCategoryMeta(
    {
      ...store,
      categoryFeatures: await hydrateStoreCategoryFeatures(store),
    },
    categories
  );

  return NextResponse.json({
    store: {
      id: store.id,
      name: store.name,
      category: store.category,
      businessCategoryCode: catMeta.code,
      categoryLabel: catMeta.shortLabel,
      city: store.city,
      address: store.address,
      phone: store.phone,
      logoUrl: store.logoUrl,
      tagline: store.tagline,
      upiId: store.upiId,
      upiName: store.upiName,
      gstEnabled: store.gstEnabled,
      taxInclusive: store.taxInclusive,
      categoryFeatures: catMeta.features,
    },
    products: products.map(serializeProduct),
    categories: catGroups.map((g) => ({ name: g.category, count: g._count.id })),
    tables,
  });
}
