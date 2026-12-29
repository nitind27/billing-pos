import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import {
  ensureAndListBusinessCategories,
  invalidateBusinessCategoryCache,
  serializeBusinessCategory,
} from "@/lib/business-categories-server";
import { DEFAULT_BUSINESS_CATEGORIES, normalizeCategoryFeatures } from "@/lib/categories";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const categories = await ensureAndListBusinessCategories();
  return NextResponse.json({ categories });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    if (body?.action === "SYNC_PRESETS") {
      invalidateBusinessCategoryCache();
      const categories = await ensureAndListBusinessCategories(true);
      return NextResponse.json({ categories });
    }
    const name = String(body?.name ?? "").trim();
    const shortLabel = String(body?.shortLabel ?? name).trim();
    const rawCode = String(body?.code ?? name)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    if (!name || !rawCode) {
      return NextResponse.json(
        { error: "Category name and code are required." },
        { status: 400 }
      );
    }

    const toArray = (v: unknown, fb: string[]) =>
      Array.isArray(v)
        ? v.map((x) => String(x).trim()).filter(Boolean)
        : typeof v === "string"
        ? v
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean)
        : fb;

    const productCategories = toArray(body?.productCategories, ["General"]);
    const sizePresets = toArray(body?.sizePresets, ["Standard"]);
    const unitPresets = toArray(body?.unitPresets, ["pcs"]);
    const defaultHsn = String(body?.defaultHsn ?? "2106").trim() || "2106";
    const defaultGstRate = Math.min(28, Math.max(0, Number(body?.defaultGstRate ?? 5) || 0));
    const preset = DEFAULT_BUSINESS_CATEGORIES.find((c) => c.code === rawCode);
    const features = normalizeCategoryFeatures(body?.features, preset?.features);

    const row = await prisma.businessCategory.upsert({
      where: { code: rawCode },
      update: {
        name,
        shortLabel: shortLabel.slice(0, 32),
        description: String(body?.description ?? "").trim() || null,
        badgeColor:
          String(body?.badgeColor ?? "").trim() ||
          "bg-emerald-50 text-emerald-700 border-emerald-200",
        productCategoriesJson: JSON.stringify(productCategories),
        sizePresetsJson: JSON.stringify(sizePresets),
        unitPresetsJson: JSON.stringify(unitPresets),
        defaultHsn,
        defaultGstRate,
        featuresJson: JSON.stringify(features),
        isActive: body?.isActive !== false,
      },
      create: {
        code: rawCode,
        name,
        shortLabel: shortLabel.slice(0, 32),
        description: String(body?.description ?? "").trim() || null,
        badgeColor:
          String(body?.badgeColor ?? "").trim() ||
          "bg-emerald-50 text-emerald-700 border-emerald-200",
        productCategoriesJson: JSON.stringify(productCategories),
        sizePresetsJson: JSON.stringify(sizePresets),
        unitPresetsJson: JSON.stringify(unitPresets),
        defaultHsn,
        defaultGstRate,
        featuresJson: JSON.stringify(features),
        isActive: true,
      },
    });

    invalidateBusinessCategoryCache();
    return NextResponse.json({ category: serializeBusinessCategory(row) });
  } catch (error) {
    console.error("Save business category error:", error);
    return NextResponse.json(
      { error: "Failed to save business category." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code")?.trim().toUpperCase();
  if (!code || ["CLOTH_RETAIL", "GROCERY", "GENERAL"].includes(code)) {
    return NextResponse.json(
      { error: "Cannot delete core default category." },
      { status: 400 }
    );
  }
  await prisma.businessCategory.deleteMany({ where: { code } });
  invalidateBusinessCategoryCache();
  return NextResponse.json({ ok: true });
}
