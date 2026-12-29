import { ModuleDisabledCard } from "@/components/ModuleDisabledCard";
import { TodayMenuManagerClient } from "@/components/TodayMenuManagerClient";
import { resolveStoreCategoryMeta } from "@/lib/categories";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { serializeProduct } from "@/lib/serializers";

export default async function PosTodayMenuPage() {
  const { store, businessCategories } = await requirePosContext();
  const catMeta = resolveStoreCategoryMeta(store, businessCategories);
  const isHospitality =
    catMeta.code === "RESTAURANT_CAFE" ||
    catMeta.code === "HOTEL_RESORT" ||
    (catMeta.features.enableTablesKot && !catMeta.features.hasLooseWeight);

  if (!isHospitality) {
    return (
      <ModuleDisabledCard
        moduleName="Today's Menu & Fixed QR"
        categoryName={catMeta.label}
      />
    );
  }
  await ensureOfflineSyncTable();

  const [storeRecord, products] = await Promise.all([
    prisma.store.findUnique({
      where: { id: store.id },
      select: {
        id: true,
        name: true,
        slug: true,
        logoUrl: true,
        tagline: true,
        phone: true,
        address: true,
        city: true,
        featureOverridesJson: true,
      },
    }),
    prisma.product.findMany({
      where: { storeId: store.id, isActive: true, isRawMaterial: false },
      orderBy: [{ category: "asc" }, { name: "asc" }],
      take: 300,
    }),
  ]);

  let overrides: Record<string, unknown> = {};
  if (storeRecord?.featureOverridesJson) {
    try {
      const parsed = JSON.parse(storeRecord.featureOverridesJson);
      if (parsed && typeof parsed === "object") {
        overrides = parsed as Record<string, unknown>;
      }
    } catch {
      overrides = {};
    }
  }
  const ids = Array.isArray(overrides.todayMenuIds)
    ? overrides.todayMenuIds.map((x) => String(x)).filter(Boolean)
    : [];
  const mode = overrides.todayMenuMode === "ALL" || (ids.length === 0 && overrides.todayMenuMode !== "SELECTED") ? "ALL" : "SELECTED";
  const note = typeof overrides.todayMenuNote === "string" ? overrides.todayMenuNote : "";
  const updatedAt = typeof overrides.todayMenuUpdatedAt === "string" ? overrides.todayMenuUpdatedAt : null;

  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://billbadshah.in").replace(/\/+$/, "");
  const slugKey = storeRecord?.slug || store.id;

  return (
    <TodayMenuManagerClient
      store={{
        id: store.id,
        name: storeRecord?.name || store.name,
        slug: slugKey,
        logoUrl: storeRecord?.logoUrl ?? null,
        tagline: storeRecord?.tagline ?? null,
        phone: storeRecord?.phone ?? "",
        address: storeRecord?.address ?? null,
        city: storeRecord?.city ?? null,
      }}
      fixedMenuUrl={`${baseUrl}/menu/${slugKey}`}
      initialTodayMenuIds={ids}
      initialTodayMenuMode={mode}
      initialTodayMenuNote={note}
      initialUpdatedAt={updatedAt}
      products={products.map(serializeProduct)}
    />
  );
}
