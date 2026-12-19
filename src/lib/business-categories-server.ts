import type { BusinessCategory } from "@prisma/client";
import { DEFAULT_BUSINESS_CATEGORIES } from "@/lib/categories";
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

function parseFeatures(raw: string): BusinessCategoryFeatures {
  try {
    const parsed = JSON.parse(raw) as Partial<BusinessCategoryFeatures>;
    return {
      hasSizeColor: Boolean(parsed.hasSizeColor),
      hasExpiryBatch: Boolean(parsed.hasExpiryBatch),
      hasLooseWeight: Boolean(parsed.hasLooseWeight),
      hasSerialImei: Boolean(parsed.hasSerialImei),
      hasKotTable: Boolean(parsed.hasKotTable),
      barcodePrefix: String(parsed.barcodePrefix || "890").slice(0, 6),
    };
  } catch {
    return {
      hasSizeColor: false,
      hasExpiryBatch: false,
      hasLooseWeight: true,
      hasSerialImei: false,
      hasKotTable: false,
      barcodePrefix: "890",
    };
  }
}

export function serializeBusinessCategory(row: BusinessCategory): BusinessCategoryDTO {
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
    features: parseFeatures(row.featuresJson),
    isActive: row.isActive,
  };
}

export async function ensureAndListBusinessCategories(): Promise<BusinessCategoryDTO[]> {
  await ensureOfflineSyncTable();

  if (!seededOnce) {
    try {
      const existingCount = await prisma.businessCategory.count();
      if (existingCount === 0) {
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
