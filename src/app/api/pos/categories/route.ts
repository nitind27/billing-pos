import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import {
  hydrateStoreCategoryFeatures,
  invalidateBusinessCategoryCache,
} from "@/lib/business-categories-server";
import { normalizeCustomCategories } from "@/lib/categories";
import { prisma } from "@/lib/prisma";

function cleanCategoryName(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 32);
}

async function readStoreOverrideObject(featureOverridesJson: string | null) {
  if (!featureOverridesJson) return {} as Record<string, unknown>;
  try {
    const parsed = JSON.parse(featureOverridesJson);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export async function GET() {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const store = await prisma.store.findUnique({
    where: { id: storeId },
    include: { plan: true },
  });
  if (!store) {
    return NextResponse.json({ error: "Store not found." }, { status: 404 });
  }
  const features = await hydrateStoreCategoryFeatures(store, session.userId);
  return NextResponse.json(
    { customCategories: features.customCategories ?? [] },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const category = cleanCategoryName(body?.category);
    if (!category) {
      return NextResponse.json(
        { error: "Enter a valid category name (e.g. Dry Fruits, Dairy, Masala)." },
        { status: 400 }
      );
    }

    const store = await prisma.store.findUnique({
      where: { id: storeId },
      select: { id: true, featureOverridesJson: true },
    });
    if (!store) {
      return NextResponse.json({ error: "Store not found." }, { status: 404 });
    }

    const overrides = await readStoreOverrideObject(store.featureOverridesJson);
    const byUser =
      overrides.customCategoriesByUser &&
      typeof overrides.customCategoriesByUser === "object"
        ? { ...(overrides.customCategoriesByUser as Record<string, unknown>) }
        : {};
    const existing = normalizeCustomCategories(byUser[session.userId]);
    const already = existing.some(
      (c) => c.toLowerCase() === category.toLowerCase()
    );
    const nextCategories = already ? existing : [...existing, category];

    const nextOverrides: Record<string, unknown> = {
      ...overrides,
      customCategoriesByUser: {
        ...byUser,
        [session.userId]: nextCategories,
      },
    };
    delete nextOverrides.customCategories;

    await prisma.store.update({
      where: { id: storeId },
      data: {
        featureOverridesJson: JSON.stringify(nextOverrides),
      },
    });
    invalidateBusinessCategoryCache();

    return NextResponse.json({ category, customCategories: nextCategories });
  } catch (error) {
    console.error("Add store custom category error:", error);
    return NextResponse.json(
      { error: "Failed to save custom product category." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const category = cleanCategoryName(searchParams.get("category"));
    if (!category) {
      return NextResponse.json(
        { error: "Category name is required." },
        { status: 400 }
      );
    }

    const store = await prisma.store.findUnique({
      where: { id: storeId },
      select: { id: true, featureOverridesJson: true },
    });
    if (!store) {
      return NextResponse.json({ error: "Store not found." }, { status: 404 });
    }

    const overrides = await readStoreOverrideObject(store.featureOverridesJson);
    const byUser =
      overrides.customCategoriesByUser &&
      typeof overrides.customCategoriesByUser === "object"
        ? { ...(overrides.customCategoriesByUser as Record<string, unknown>) }
        : {};
    const nextCategories = normalizeCustomCategories(byUser[session.userId]).filter(
      (c) => c.toLowerCase() !== category.toLowerCase()
    );

    const nextOverrides: Record<string, unknown> = {
      ...overrides,
      customCategoriesByUser: {
        ...byUser,
        [session.userId]: nextCategories,
      },
    };
    delete nextOverrides.customCategories;

    await prisma.store.update({
      where: { id: storeId },
      data: {
        featureOverridesJson: JSON.stringify(nextOverrides),
      },
    });
    invalidateBusinessCategoryCache();

    return NextResponse.json({ customCategories: nextCategories });
  } catch (error) {
    console.error("Delete store custom category error:", error);
    return NextResponse.json(
      { error: "Failed to remove custom category." },
      { status: 500 }
    );
  }
}
