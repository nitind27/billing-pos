import type { BusinessCategory } from "@prisma/client";
import {
  DEFAULT_BUSINESS_CATEGORIES,
  normalizeCategoryFeatures,
} from "@/lib/categories";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import type { BusinessCategoryDTO, BusinessCategoryFeatures } from "@/types/pos";

let cachedCategories: BusinessCategoryDTO[] | null = null;
let cachedCategoriesAt = 0;
const CATEGORY_CACHE_TTL_MS = 60_000;

export function invalidateBusinessCategoryCache() {
  cachedCategories = null;
  cachedCategoriesAt = 0;
}

function parseJsonArray(raw: string, fallback: string[]): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((v) => String(v).trim()).filter(Boolean)
      : fallback;
  } catch {
    return fallback;
  }
}

function parseFeatures(
  raw: string,
  categoryCode?: string
): BusinessCategoryFeatures {
  const preset = DEFAULT_BUSINESS_CATEGORIES.find(
    (c) => c.code === categoryCode
  );
  const isHospitality =
    categoryCode === "RESTAURANT_CAFE" || categoryCode === "HOTEL_RESORT";
  const forceNoClothingMatrix =
    isHospitality || categoryCode === "STATIONERY";
  try {
    const parsed = JSON.parse(raw) as Partial<BusinessCategoryFeatures>;
    const normalized = normalizeCategoryFeatures(parsed, preset?.features);
    return forceNoClothingMatrix
      ? { ...normalized, hasSizeColor: false }
      : normalized;
  } catch {
    const normalized = normalizeCategoryFeatures(undefined, preset?.features);
    return forceNoClothingMatrix
      ? { ...normalized, hasSizeColor: false }
      : normalized;
  }
}

export function serializeBusinessCategory(
  row: BusinessCategory
): BusinessCategoryDTO {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    shortLabel: row.shortLabel,
    description: row.description,
    badgeColor: row.badgeColor,
    productCategories: parseJsonArray(row.productCategoriesJson, ["General"]),
    sizePresets: parseJsonArray(row.sizePresetsJson, ["Standard"]),
    unitPresets: parseJsonArray(row.unitPresetsJson, ["pcs"]),
    defaultHsn: row.defaultHsn,
    defaultGstRate: Number(row.defaultGstRate),
    features: parseFeatures(row.featuresJson, row.code),
    isActive: row.isActive,
  };
}

export async function ensureAndListBusinessCategories(
  forceSyncPresets = false
): Promise<BusinessCategoryDTO[]> {
  if (
    !forceSyncPresets &&
    cachedCategories &&
    Date.now() - cachedCategoriesAt < CATEGORY_CACHE_TTL_MS
  ) {
    return cachedCategories;
  }

  await ensureOfflineSyncTable();

  try {
    let rows = await prisma.businessCategory.findMany({
      orderBy: [{ createdAt: "asc" }],
    });
    const existingCodes = new Set(rows.map((r) => r.code));
    const missing = DEFAULT_BUSINESS_CATEGORIES.filter(
      (cat) => !existingCodes.has(cat.code)
    );

    if (missing.length > 0 || (forceSyncPresets && rows.length === 0)) {
      await prisma.businessCategory
        .createMany({
          data: missing.map((cat) => ({
            code: cat.code,
            name: cat.label,
            shortLabel: cat.shortLabel,
            description: cat.description,
            badgeColor: cat.badgeColor,
            productCategoriesJson: JSON.stringify(cat.productCategories),
            sizePresetsJson: JSON.stringify(cat.sizePresets),
            unitPresetsJson: JSON.stringify(cat.unitPresets),
            defaultHsn: cat.defaultHsn,
            defaultGstRate: cat.defaultGstRate,
            featuresJson: JSON.stringify(cat.features),
            isActive: true,
          })),
          skipDuplicates: true,
        })
        .catch(() => {});
      rows = await prisma.businessCategory.findMany({
        orderBy: [{ createdAt: "asc" }],
      });
    }

    if (rows.length > 0) {
      const serialized = rows.map(serializeBusinessCategory);
      cachedCategories = serialized;
      cachedCategoriesAt = Date.now();
      return serialized;
    }
  } catch {
    // Fall back to static defaults
  }

  return DEFAULT_BUSINESS_CATEGORIES.map((c) => ({
    id: c.code,
    code: c.code,
    name: c.label,
    shortLabel: c.shortLabel,
    description: c.description,
    badgeColor: c.badgeColor,
    productCategories: c.productCategories,
    sizePresets: c.sizePresets,
    unitPresets: c.unitPresets,
    defaultHsn: c.defaultHsn,
    defaultGstRate: c.defaultGstRate,
    features: c.features,
    isActive: true,
  }));
}

export function hydrateStoreCategoryFeaturesWithList(
  store: {
    category: "CLOTH_RETAIL" | "GROCERY" | "GENERAL";
    businessCategoryCode: string | null;
    featureOverridesJson?: string | null;
    plan?: {
      allowCreditLedger?: boolean;
      allowBarcodeTags?: boolean;
    } | null;
  },
  categories: BusinessCategoryDTO[],
  userId?: string | null
): BusinessCategoryFeatures {
  const code = store.businessCategoryCode?.trim() || store.category;
  const matched =
    categories.find((c) => c.code === code) ??
    categories.find((c) => c.code === store.category);
  const preset = DEFAULT_BUSINESS_CATEGORIES.find((c) => c.code === code);
  const base = normalizeCategoryFeatures(matched?.features, preset?.features);
  const disableClothMatrix = code === "STATIONERY" || code === "RESTAURANT_CAFE" || code === "HOTEL_RESORT";

  const planConstrained = {
    ...base,
    ...(disableClothMatrix ? { hasSizeColor: false } : {}),
    ...(store.plan?.allowCreditLedger === false ? { enableCreditLedger: false } : {}),
    ...(store.plan?.allowBarcodeTags === false ? { enableBarcodeTags: false } : {}),
  };

  if (store.featureOverridesJson) {
    try {
      const overrides = JSON.parse(store.featureOverridesJson) as Record<
        string,
        unknown
      >;
      if (overrides && typeof overrides === "object") {
        const cleanUserId = userId?.trim() || "";
        const catByUser =
          overrides.customCategoriesByUser &&
          typeof overrides.customCategoriesByUser === "object"
            ? (overrides.customCategoriesByUser as Record<string, unknown>)
            : null;
        const unitByUser =
          overrides.customUnitsByUser &&
          typeof overrides.customUnitsByUser === "object"
            ? (overrides.customUnitsByUser as Record<string, unknown>)
            : null;

        const scopedOverrides: Partial<BusinessCategoryFeatures> = {
          ...(overrides as Partial<BusinessCategoryFeatures>),
          customCategories:
            cleanUserId && catByUser && Array.isArray(catByUser[cleanUserId])
              ? (catByUser[cleanUserId] as string[])
              : [],
          customUnits:
            cleanUserId && unitByUser && Array.isArray(unitByUser[cleanUserId])
              ? (unitByUser[cleanUserId] as string[])
              : [],
        };
        return normalizeCategoryFeatures(scopedOverrides, planConstrained);
      }
    } catch {
      // Ignore malformed overrides JSON
    }
  }

  return planConstrained;
}

export async function hydrateStoreCategoryFeatures(
  store: {
    category: "CLOTH_RETAIL" | "GROCERY" | "GENERAL";
    businessCategoryCode: string | null;
    featureOverridesJson?: string | null;
    plan?: {
      allowCreditLedger?: boolean;
      allowBarcodeTags?: boolean;
    } | null;
  },
  userId?: string | null
): Promise<BusinessCategoryFeatures> {
  const categories = await ensureAndListBusinessCategories();
  return hydrateStoreCategoryFeaturesWithList(store, categories, userId);
}

export async function checkStoreModulePermission(
  storeId: string,
  check: (features: BusinessCategoryFeatures) => boolean
): Promise<{ allowed: boolean; features: BusinessCategoryFeatures | null }> {
  const store = await prisma.store.findUnique({
    where: { id: storeId },
    include: { plan: true },
  });
  if (!store) return { allowed: false, features: null };
  const features = await hydrateStoreCategoryFeatures(store);
  return { allowed: Boolean(check(features)), features };
}
