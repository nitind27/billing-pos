import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import {
  hydrateStoreCategoryFeatures,
  invalidateBusinessCategoryCache,
} from "@/lib/business-categories-server";
import { normalizeCustomUnits } from "@/lib/categories";
import { prisma } from "@/lib/prisma";

function cleanUnitName(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\-_./ ]/g, "")
    .slice(0, 20);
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
    { customUnits: features.customUnits ?? [] },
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
    const unit = cleanUnitName(body?.unit);
    if (!unit) {
      return NextResponse.json(
        { error: "Enter a valid billing unit (e.g. tin, jar, bottle, crate)." },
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
      overrides.customUnitsByUser &&
      typeof overrides.customUnitsByUser === "object"
        ? { ...(overrides.customUnitsByUser as Record<string, unknown>) }
        : {};
    const existing = normalizeCustomUnits(byUser[session.userId]);
    const nextUnits = existing.includes(unit) ? existing : [...existing, unit];

    const nextOverrides: Record<string, unknown> = {
      ...overrides,
      customUnitsByUser: {
        ...byUser,
        [session.userId]: nextUnits,
      },
    };
    delete nextOverrides.customUnits;

    await prisma.store.update({
      where: { id: storeId },
      data: {
        featureOverridesJson: JSON.stringify(nextOverrides),
      },
    });
    invalidateBusinessCategoryCache();

    return NextResponse.json({ unit, customUnits: nextUnits });
  } catch (error) {
    console.error("Add store custom unit error:", error);
    return NextResponse.json(
      { error: "Failed to save custom billing unit." },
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
    const unit = cleanUnitName(searchParams.get("unit"));
    if (!unit) {
      return NextResponse.json({ error: "Unit is required." }, { status: 400 });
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
      overrides.customUnitsByUser &&
      typeof overrides.customUnitsByUser === "object"
        ? { ...(overrides.customUnitsByUser as Record<string, unknown>) }
        : {};
    const nextUnits = normalizeCustomUnits(byUser[session.userId]).filter(
      (u) => u !== unit
    );

    const nextOverrides: Record<string, unknown> = {
      ...overrides,
      customUnitsByUser: {
        ...byUser,
        [session.userId]: nextUnits,
      },
    };
    delete nextOverrides.customUnits;

    await prisma.store.update({
      where: { id: storeId },
      data: {
        featureOverridesJson: JSON.stringify(nextOverrides),
      },
    });
    invalidateBusinessCategoryCache();

    return NextResponse.json({ customUnits: nextUnits });
  } catch (error) {
    console.error("Delete store custom unit error:", error);
    return NextResponse.json(
      { error: "Failed to remove custom billing unit." },
      { status: 500 }
    );
  }
}
