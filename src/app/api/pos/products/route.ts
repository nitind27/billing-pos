import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { generateBarcodeValue } from "@/lib/format";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { invalidateStoreCache } from "@/lib/server-cache";
import { normalizeAndCacheImageUrl } from "@/lib/product-image-service";
import {
  lookupGstFromHsn,
  parseProductModifiersAndMeta,
  serializeProductModifiersAndMeta,
} from "@/lib/hsn-gst";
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
            { hsnCode: { contains: q } },
            { brand: { contains: q } },
            { size: { contains: q } },
            { color: { contains: q } },
            { modifiersJson: { contains: q } },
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
    const parsedMeta = parseProductModifiersAndMeta(
      typeof body?.modifiersJson === "string" ? body.modifiersJson : null
    );
    const modifiersArr = Array.isArray(body?.modifiers)
      ? body.modifiers
      : parsedMeta.modifiers;
    const hsnAuto = hsnCode ? lookupGstFromHsn(hsnCode) : null;
    const rawGstRate =
      body?.gstRate !== undefined && body?.gstRate !== "" && body?.gstRate !== null
        ? Number(body.gstRate)
        : hsnAuto
        ? hsnAuto.gstRate
        : 5;
    const gstRate = Math.max(0, Number.isFinite(rawGstRate) ? rawGstRate : 5);
    const costPrice = Math.max(0, Number(body?.costPrice ?? 0) || 0);
    const sellingPrice = Math.max(0, Number(body?.sellingPrice ?? 0) || 0);
    const mrp = Math.max(sellingPrice, Number(body?.mrp ?? sellingPrice) || 0);
    const stockQty = Math.max(0, Number(Number(body?.stockQty ?? 0).toFixed(3)) || 0);
    const lowStockAt = Math.max(0, Number(Number(body?.lowStockAt ?? 5).toFixed(3)) || 5);

    const rawGstType =
      body?.gstType ?? parsedMeta.meta.gstType ?? (gstRate === 0 ? "EXEMPT" : "INCLUSIVE");
    const gstType =
      rawGstType === "EXCLUSIVE" || rawGstType === "EXEMPT" || rawGstType === "INCLUSIVE"
        ? rawGstType
        : "INCLUSIVE";
    const wholesalePrice =
      body?.wholesalePrice !== undefined && body?.wholesalePrice !== null && body?.wholesalePrice !== ""
        ? Math.max(0, Number(body.wholesalePrice) || 0)
        : parsedMeta.meta.wholesalePrice ?? null;
    const minSellingPrice =
      body?.minSellingPrice !== undefined && body?.minSellingPrice !== null && body?.minSellingPrice !== ""
        ? Math.max(0, Number(body.minSellingPrice) || 0)
        : parsedMeta.meta.minSellingPrice ?? null;
    const rawPiecesPerPack =
      body?.piecesPerPack !== undefined && body?.piecesPerPack !== null && body?.piecesPerPack !== ""
        ? Number(body.piecesPerPack)
        : parsedMeta.meta.piecesPerPack ?? null;
    const piecesPerPack =
      rawPiecesPerPack && Number.isFinite(rawPiecesPerPack) && rawPiecesPerPack > 1
        ? Math.round(rawPiecesPerPack)
        : null;
    const loosePrice =
      body?.loosePrice !== undefined && body?.loosePrice !== null && body?.loosePrice !== ""
        ? Math.max(0, Number(body.loosePrice) || 0)
        : piecesPerPack && sellingPrice > 0
        ? Number((sellingPrice / piecesPerPack).toFixed(2))
        : parsedMeta.meta.loosePrice ?? null;
    const looseUnit =
      typeof body?.looseUnit === "string" && body.looseUnit.trim()
        ? body.looseUnit.trim()
        : parsedMeta.meta.looseUnit ?? (piecesPerPack ? "pcs" : null);
    const looseBarcode =
      typeof body?.looseBarcode === "string" && body.looseBarcode.trim()
        ? body.looseBarcode.trim()
        : parsedMeta.meta.looseBarcode ?? null;

    if (sellingPrice < 0) {
      return NextResponse.json(
        { error: "Selling price cannot be negative." },
        { status: 400 }
      );
    }
    if (minSellingPrice !== null && minSellingPrice > sellingPrice) {
      return NextResponse.json(
        {
          error: `Minimum selling price (Rs.${minSellingPrice}) cannot be higher than Selling Price (Rs.${sellingPrice}).`,
        },
        { status: 400 }
      );
    }

    const modifiersJson = serializeProductModifiersAndMeta(modifiersArr, {
      gstType,
      wholesalePrice,
      minSellingPrice,
      piecesPerPack,
      loosePrice,
      looseUnit,
      looseBarcode,
    });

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

    const allowDuplicateName = Boolean(body?.allowDuplicateName);
    const [existingCodeMatches, existingNameMatches] = await Promise.all([
      prisma.product.findMany({
        where: {
          storeId,
          isActive: true,
          OR: [
            { barcode },
            { sku },
            ...(looseBarcode ? [{ barcode: looseBarcode }] : []),
          ],
        },
        take: 6,
      }),
      !allowDuplicateName
        ? prisma.product.findMany({
            where: {
              storeId,
              isActive: true,
              name: { equals: name },
            },
            take: 6,
          })
        : Promise.resolve([]),
    ]);
    if (existingCodeMatches.length > 0) {
      return NextResponse.json(
        {
          error: "A product with this Barcode or SKU already exists.",
          existingProducts: existingCodeMatches.map(serializeProduct),
        },
        { status: 409 }
      );
    }
    if (existingNameMatches.length > 0 && !allowDuplicateName) {
      return NextResponse.json(
        {
          error: `"${name}" already exists in your store. Select an existing item below to edit/add stock, or confirm to add as a separate item.`,
          duplicateName: true,
          existingProducts: existingNameMatches.map(serializeProduct),
        },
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

    invalidateStoreCache(storeId);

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
