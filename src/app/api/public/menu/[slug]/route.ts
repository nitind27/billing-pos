import { NextResponse } from "next/server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  await ensureOfflineSyncTable();
  const { slug } = await context.params;
  const cleanSlug = decodeURIComponent(slug ?? "").trim();
  if (!cleanSlug) {
    return NextResponse.json({ error: "Menu not found." }, { status: 404 });
  }

  const store = await prisma.store.findFirst({
    where: {
      isActive: true,
      OR: [{ slug: cleanSlug }, { id: cleanSlug }],
    },
    select: {
      id: true,
      name: true,
      slug: true,
      logoUrl: true,
      tagline: true,
      phone: true,
      address: true,
      city: true,
      state: true,
      featureOverridesJson: true,
    },
  });

  if (!store) {
    return NextResponse.json({ error: "Restaurant / Cafe not found." }, { status: 404 });
  }

  let overrides: Record<string, unknown> = {};
  if (store.featureOverridesJson) {
    try {
      const parsed = JSON.parse(store.featureOverridesJson);
      if (parsed && typeof parsed === "object") {
        overrides = parsed as Record<string, unknown>;
      }
    } catch {
      overrides = {};
    }
  }

  const todayIds = Array.isArray(overrides.todayMenuIds)
    ? overrides.todayMenuIds.map((x) => String(x)).filter(Boolean)
    : [];
  const mode =
    overrides.todayMenuMode === "SELECTED" ? "SELECTED" : "ALL";
  const todayMenuNote =
    typeof overrides.todayMenuNote === "string" ? overrides.todayMenuNote : "";
  const updatedAt =
    typeof overrides.todayMenuUpdatedAt === "string"
      ? overrides.todayMenuUpdatedAt
      : null;

  const allProducts = await prisma.product.findMany({
    where: {
      storeId: store.id,
      isActive: true,
      isRawMaterial: false,
    },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    take: 300,
  });

  const visibleProducts =
    mode === "SELECTED"
      ? allProducts.filter((p) => todayIds.includes(p.id))
      : allProducts;

  return NextResponse.json(
    {
      store: {
        id: store.id,
        name: store.name,
        slug: store.slug,
        logoUrl: store.logoUrl,
        tagline: store.tagline,
        phone: store.phone,
        address: store.address,
        city: store.city,
        state: store.state,
      },
      todayMenuMode: mode,
      todayMenuNote,
      updatedAt,
      items: visibleProducts.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        unit: p.unit,
        packSize: p.packSize,
        brand: p.brand,
        imageUrl: p.imageUrl,
        sellingPrice: Number(p.sellingPrice),
        mrp: Number(p.mrp),
        gstRate: Number(p.gstRate),
        isAvailable: Number(p.stockQty) > 0 || p.unit === "thali" || p.unit === "plate" || p.unit === "pcs",
      })),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
