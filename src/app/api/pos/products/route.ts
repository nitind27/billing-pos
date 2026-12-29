import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { generateBarcodeValue } from "@/lib/format";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { normalizeAndCacheImageUrl } from "@/lib/product-image-service";
import { serializeProduct } from "@/lib/serializers";

export async function GET(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const category = searchParams.get("category")?.trim() ?? "";
  const size = searchParams.get("size")?.trim() ?? "";
  const stockStatus = searchParams.get("stockStatus")?.trim() ?? "ALL";
  const expiryFilter = searchParams.get("expiryFilter")?.trim() ?? "ALL";
  const sort = searchParams.get("sort")?.trim() ?? "CATEGORY_ASC";
  const includeInactive = searchParams.get("includeInactive") === "true";
  const page = Math.max(1, Number(searchParams.get("page") ?? 1) || 1);
  const limit = Math.min(
    100,
    Math.max(10, Number(searchParams.get("limit") ?? 30) || 30)
  );

  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const d7End = new Date(todayStart.getTime() + 7 * 86400000 + 86399999);
  const d15End = new Date(todayStart.getTime() + 15 * 86400000 + 86399999);
  const d30End = new Date(todayStart.getTime() + 30 * 86400000 + 86399999);

  const expiryWhere: Prisma.ProductWhereInput =
    expiryFilter === "EXPIRED"
      ? { expiryDate: { lt: todayStart } }
      : expiryFilter === "7D"
      ? { expiryDate: { gte: todayStart, lte: d7End } }
      : expiryFilter === "15D"
      ? { expiryDate: { gte: todayStart, lte: d15End } }
      : expiryFilter === "30D"
      ? { expiryDate: { gte: todayStart, lte: d30End } }
      : {};

  const orderBy: Prisma.ProductOrderByWithRelationInput[] =
    sort === "NAME_ASC"
      ? [{ name: "asc" }]
      : sort === "NAME_DESC"
      ? [{ name: "desc" }]
      : sort === "STOCK_ASC"
      ? [{ stockQty: "asc" }, { name: "asc" }]
      : sort === "STOCK_DESC"
      ? [{ stockQty: "desc" }, { name: "asc" }]
      : sort === "PRICE_ASC"
      ? [{ sellingPrice: "asc" }, { name: "asc" }]
      : sort === "PRICE_DESC"
      ? [{ sellingPrice: "desc" }, { name: "asc" }]
      : sort === "NEWEST"
      ? [{ createdAt: "desc" }]
      : stockStatus === "LOW_STOCK"
      ? [{ stockQty: "asc" }, { name: "asc" }]
      : [{ category: "asc" }, { name: "asc" }];

  const baseWhere: Prisma.ProductWhereInput = {
    storeId,
    ...(includeInactive ? {} : { isActive: true }),
    ...(category && category !== "ALL" ? { category } : {}),
    ...(size && size !== "ALL" ? { size } : {}),
    ...(stockStatus === "OUT_OF_STOCK" ? { stockQty: { lte: 0 } } : {}),
    ...(stockStatus === "IN_STOCK" ? { stockQty: { gt: 0 } } : {}),
    ...expiryWhere,
    ...(q
      ? {
          OR: [
            { name: { contains: q } },
            { barcode: { contains: q } },
            { sku: { contains: q } },
            { shortcode: { contains: q } },
            { brand: { contains: q } },
            { size: { contains: q } },
            { color: { contains: q } },
          ],
        }
      : {}),
  };

  // Aggregate full store stock summary in SQL so large catalogs stay fast
  const [rawProducts, totalCount, catGroups, stockAggRows] = await Promise.all([
    stockStatus === "LOW_STOCK"
      ? prisma.product.findMany({
          where: baseWhere,
          orderBy,
          take: 500,
        })
      : prisma.product.findMany({
          where: baseWhere,
          orderBy,
          skip: (page - 1) * limit,
          take: limit,
        }),
    prisma.product.count({ where: baseWhere }),
    prisma.product.groupBy({
      by: ["category"],
      where: { storeId, isActive: true },
      _count: { id: true },
      _sum: { stockQty: true },
    }),
    prisma.$queryRaw<
      Array<{
        totalSkus: bigint | number;
        totalUnits: number | null;
        lowStockCount: bigint | number | null;
        outOfStockCount: bigint | number | null;
        stockValue: number | null;
        expiredCount: bigint | number | null;
        exp7Count: bigint | number | null;
        exp15Count: bigint | number | null;
        exp30Count: bigint | number | null;
      }>
    >`
      SELECT
        COUNT(*) AS totalSkus,
        COALESCE(SUM(stockQty), 0) AS totalUnits,
        COALESCE(SUM(CASE WHEN stockQty <= lowStockAt THEN 1 ELSE 0 END), 0) AS lowStockCount,
        COALESCE(SUM(CASE WHEN stockQty <= 0 THEN 1 ELSE 0 END), 0) AS outOfStockCount,
        COALESCE(SUM(stockQty * (CASE WHEN costPrice > 0 THEN costPrice ELSE sellingPrice END)), 0) AS stockValue,
        COALESCE(SUM(CASE WHEN expiryDate IS NOT NULL AND expiryDate < ${todayStart} THEN 1 ELSE 0 END), 0) AS expiredCount,
        COALESCE(SUM(CASE WHEN expiryDate IS NOT NULL AND expiryDate >= ${todayStart} AND expiryDate <= ${d7End} THEN 1 ELSE 0 END), 0) AS exp7Count,
        COALESCE(SUM(CASE WHEN expiryDate IS NOT NULL AND expiryDate >= ${todayStart} AND expiryDate <= ${d15End} THEN 1 ELSE 0 END), 0) AS exp15Count,
        COALESCE(SUM(CASE WHEN expiryDate IS NOT NULL AND expiryDate >= ${todayStart} AND expiryDate <= ${d30End} THEN 1 ELSE 0 END), 0) AS exp30Count
      FROM \`product\`
      WHERE storeId = ${storeId} AND isActive = 1
    `,
  ]);

  let products = rawProducts;
  let effectiveTotal = totalCount;

  if (stockStatus === "LOW_STOCK") {
    const lowFiltered = rawProducts.filter(
      (p) => Number(p.stockQty) <= Number(p.lowStockAt)
    );
    effectiveTotal = lowFiltered.length;
    products = lowFiltered.slice((page - 1) * limit, page * limit);
  }

  const agg = stockAggRows[0];
  const totalSkus = Number(agg?.totalSkus ?? 0);
  const totalUnits = Number(agg?.totalUnits ?? 0);
  const lowStockCount = Number(agg?.lowStockCount ?? 0);
  const outOfStockCount = Number(agg?.outOfStockCount ?? 0);
  const stockValue = Number(agg?.stockValue ?? 0);

  return NextResponse.json({
    products: products.map(serializeProduct),
    pagination: {
      page,
      limit,
      totalCount: effectiveTotal,
      hasMore: page * limit < effectiveTotal,
    },
    categoryCounts: catGroups.map((g) => ({
      category: g.category,
      count: g._count.id,
      units: Number(g._sum.stockQty ?? 0),
    })),
    stockSummary: {
      totalSkus,
      totalUnits: Number(totalUnits.toFixed(2)),
      lowStockCount,
      outOfStockCount,
      stockValue: Number(stockValue.toFixed(2)),
      expiredCount: Number(agg?.expiredCount ?? 0),
      exp7Count: Number(agg?.exp7Count ?? 0),
      exp15Count: Number(agg?.exp15Count ?? 0),
      exp30Count: Number(agg?.exp30Count ?? 0),
    },
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const name = String(body?.name ?? "").trim();
    if (!name) {
      return NextResponse.json(
        { error: "Product name is required." },
        { status: 400 }
      );
    }

    const category = String(body?.category ?? "General").trim() || "General";
    const brand = String(body?.brand ?? "").trim() || null;
    const size = String(body?.size ?? "").trim() || null;
    const color = String(body?.color ?? "").trim() || null;
    const fabric = String(body?.fabric ?? "").trim() || null;
    const unit = String(body?.unit ?? "pcs").trim() || "pcs";
    const packSize = String(body?.packSize ?? "").trim() || null;
    const allowDecimalQty = Boolean(body?.allowDecimalQty);
    const batchNo = String(body?.batchNo ?? "").trim() || null;
    const expiryDate =
      typeof body?.expiryDate === "string" && body.expiryDate.trim()
        ? new Date(body.expiryDate)
        : null;
    const hsnCode = String(body?.hsnCode ?? "").trim() || null;
    const shortcode = String(body?.shortcode ?? "").trim().toUpperCase() || null;
    const isRawMaterial = Boolean(body?.isRawMaterial);
    const modifiersJson = Array.isArray(body?.modifiers)
      ? JSON.stringify(body.modifiers)
      : typeof body?.modifiersJson === "string"
      ? body.modifiersJson
      : null;
    const costPrice = Math.max(0, Number(body?.costPrice ?? 0) || 0);
    const sellingPrice = Math.max(0, Number(body?.sellingPrice ?? 0) || 0);
    const mrp = Math.max(sellingPrice, Number(body?.mrp ?? sellingPrice) || 0);
    const gstRate = Math.max(0, Number(body?.gstRate ?? 5) || 0);
    const stockQty = Math.max(0, Number(Number(body?.stockQty ?? 0).toFixed(3)) || 0);
    const lowStockAt = Math.max(0, Number(Number(body?.lowStockAt ?? 5).toFixed(3)) || 5);

    if (sellingPrice <= 0) {
      return NextResponse.json(
        { error: "Selling price must be greater than 0." },
        { status: 400 }
      );
    }

    await ensureOfflineSyncTable();
    const [storeWithPlan, currentCount] = await Promise.all([
      prisma.store.findUnique({
        where: { id: storeId },
        include: { plan: true },
      }),
      prisma.product.count({ where: { storeId, isActive: true } }),
    ]);
    if (
      storeWithPlan?.plan &&
      storeWithPlan.plan.maxProducts > 0 &&
      currentCount >= storeWithPlan.plan.maxProducts
    ) {
      return NextResponse.json(
        {
          error: `Product limit reached (${currentCount}/${storeWithPlan.plan.maxProducts}) for plan "${storeWithPlan.plan.name}". Ask Super Admin to upgrade your plan.`,
        },
        { status: 403 }
      );
    }
    const barcode =
      String(body?.barcode ?? "").trim() || generateBarcodeValue("890");
    const sku =
      String(body?.sku ?? "").trim().toUpperCase() ||
      `SKU-${barcode.slice(-6)}`;

    const imageUrl =
      typeof body?.imageUrl === "string" && body.imageUrl.trim()
        ? await normalizeAndCacheImageUrl(body.imageUrl, barcode).catch(
            () => null
          )
        : null;

    const existing = await prisma.product.findFirst({
      where: {
        storeId,
        OR: [{ barcode }, { sku }],
      },
    });
    if (existing) {
      return NextResponse.json(
        { error: "A product with this Barcode or SKU already exists." },
        { status: 409 }
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          storeId,
          name,
          sku,
          barcode,
          category,
          brand,
          size,
          color,
          fabric,
          unit,
          packSize,
          allowDecimalQty,
          batchNo,
          expiryDate,
          hsnCode,
          imageUrl,
          shortcode,
          isRawMaterial,
          modifiersJson,
          costPrice,
          mrp,
          sellingPrice,
          gstRate,
          stockQty,
          lowStockAt,
          isActive: true,
        },
      });

      if (stockQty > 0) {
        await tx.stockMovement.create({
          data: {
            storeId,
            productId: product.id,
            type: "INWARD",
            qtyDelta: stockQty,
            balanceAfter: stockQty,
            reference: "Opening Stock",
            note: "Initial stock entry",
          },
        });
      }

      return product;
    });

    await prisma.masterBarcode
      .upsert({
        where: { barcode },
        update: {
          name,
          brand,
          category,
          packSize,
          unit,
          hsnCode,
          ...(imageUrl ? { imageUrl } : {}),
          gstRate,
          suggestedMrp: mrp,
        },
        create: {
          barcode,
          name,
          brand,
          category,
          packSize,
          unit,
          hsnCode,
          imageUrl,
          gstRate,
          suggestedMrp: mrp,
          source: "STORE_ADDED",
        },
      })
      .catch(() => {});

    return NextResponse.json(
      { product: serializeProduct(created) },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create product error:", error);
    return NextResponse.json(
      { error: "Failed to add product." },
      { status: 500 }
    );
  }
}
