import type { BusinessCategory } from "@prisma/client";
import {
  DEFAULT_BUSINESS_CATEGORIES,
  normalizeCategoryFeatures,
} from "@/lib/categories";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import type { BusinessCategoryDTO, BusinessCategoryFeatures } from "@/types/pos";

let seededOnce = false;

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
  try {
    const parsed = JSON.parse(raw) as Partial<BusinessCategoryFeatures>;
    return normalizeCategoryFeatures(parsed, preset?.features);
  } catch {
    return normalizeCategoryFeatures(undefined, preset?.features);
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
  await ensureOfflineSyncTable();

  if (!seededOnce || forceSyncPresets) {
    try {
      for (const cat of DEFAULT_BUSINESS_CATEGORIES) {
        await prisma.businessCategory
          .upsert({
            where: { code: cat.code },
            update: {},
            create: {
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
            },
          })
          .catch(() => {});
      }
      seededOnce = true;
    } catch {
      // Fallback safely if DDL/seed blocked
    }
  }

  try {
    const rows = await prisma.businessCategory.findMany({
      orderBy: [{ createdAt: "asc" }],
    });
    if (rows.length > 0) {
      return rows.map(serializeBusinessCategory);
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

export async function hydrateStoreCategoryFeatures(store: {
  category: "CLOTH_RETAIL" | "GROCERY" | "GENERAL";
  businessCategoryCode: string | null;
  featureOverridesJson?: string | null;
  plan?: {
    allowCreditLedger?: boolean;
    allowBarcodeTags?: boolean;
  } | null;
}): Promise<BusinessCategoryFeatures> {
  const categories = await ensureAndListBusinessCategories();
  const code = store.businessCategoryCode?.trim() || store.category;
  const matched =
    categories.find((c) => c.code === code) ??
    categories.find((c) => c.code === store.category);
  const preset = DEFAULT_BUSINESS_CATEGORIES.find((c) => c.code === code);
  const base = normalizeCategoryFeatures(matched?.features, preset?.features);

  const planConstrained = {
    ...base,
    ...(store.plan?.allowCreditLedger === false ? { enableCreditLedger: false } : {}),
    ...(store.plan?.allowBarcodeTags === false ? { enableBarcodeTags: false } : {}),
  };

  if (store.featureOverridesJson) {
    try {
      const overrides = JSON.parse(
        store.featureOverridesJson
      ) as Partial<BusinessCategoryFeatures>;
      if (overrides && typeof overrides === "object") {
        return normalizeCategoryFeatures(overrides, planConstrained);
      }
    } catch {
      // Ignore malformed overrides JSON
    }
  }

  return planConstrained;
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
