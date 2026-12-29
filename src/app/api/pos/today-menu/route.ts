import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { invalidateBusinessCategoryCache } from "@/lib/business-categories-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { serializeProduct } from "@/lib/serializers";

interface TodayMenuConfig {
  todayMenuIds: string[];
  todayMenuMode: "SELECTED" | "ALL";
  todayMenuNote: string;
  todayMenuUpdatedAt: string | null;
}

function parseTodayMenuConfig(rawJson: string | null): {
  overrides: Record<string, unknown>;
  config: TodayMenuConfig;
} {
  let overrides: Record<string, unknown> = {};
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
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
  const mode =
    overrides.todayMenuMode === "ALL" || (ids.length === 0 && overrides.todayMenuMode !== "SELECTED")
      ? "ALL"
      : "SELECTED";
  const note =
    typeof overrides.todayMenuNote === "string" ? overrides.todayMenuNote : "";
  const updatedAt =
    typeof overrides.todayMenuUpdatedAt === "string"
      ? overrides.todayMenuUpdatedAt
      : null;

  return {
    overrides,
    config: {
      todayMenuIds: ids,
      todayMenuMode: mode,
      todayMenuNote: note,
      todayMenuUpdatedAt: updatedAt,
    },
  };
}

export async function GET(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  const [store, products] = await Promise.all([
    prisma.store.findUnique({
      where: { id: storeId },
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
      where: { storeId, isActive: true, isRawMaterial: false },
      orderBy: [{ category: "asc" }, { name: "asc" }],
      take: 300,
    }),
  ]);

  if (!store) {
    return NextResponse.json({ error: "Store not found." }, { status: 404 });
  }

  const { config } = parseTodayMenuConfig(store.featureOverridesJson);
  const url = new URL(request.url);
  const baseOrigin =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    `${url.protocol}//${url.host}`;
  const slugKey = store.slug || store.id;
  const fixedMenuUrl = `${baseOrigin.replace(/\/+$/, "")}/menu/${slugKey}`;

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
      },
      fixedMenuUrl,
      ...config,
      products: products.map(serializeProduct),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  try {
    const body = await request.json();
    const store = await prisma.store.findUnique({
      where: { id: storeId },
      select: { id: true, featureOverridesJson: true, slug: true },
    });
    if (!store) {
      return NextResponse.json({ error: "Store not found." }, { status: 404 });
    }

    const { overrides } = parseTodayMenuConfig(store.featureOverridesJson);
    const todayMenuIds = Array.isArray(body?.todayMenuIds)
      ? Array.from(
          new Set(
            body.todayMenuIds.map((x: unknown) => String(x).trim()).filter(Boolean)
          )
        )
      : [];
    const todayMenuMode =
      body?.todayMenuMode === "ALL" ? "ALL" : "SELECTED";
    const todayMenuNote = String(body?.todayMenuNote ?? "").trim().slice(0, 220);
    const todayMenuUpdatedAt = new Date().toISOString();

    await prisma.store.update({
      where: { id: storeId },
      data: {
        featureOverridesJson: JSON.stringify({
          ...overrides,
          todayMenuIds,
          todayMenuMode,
          todayMenuNote,
          todayMenuUpdatedAt,
        }),
      },
    });
    invalidateBusinessCategoryCache();

    return NextResponse.json({
      ok: true,
      todayMenuIds,
      todayMenuMode,
      todayMenuNote,
      todayMenuUpdatedAt,
    });
  } catch (err) {
    console.error("Save today menu error:", err);
    return NextResponse.json(
      { error: "Failed to save Today's Menu." },
      { status: 500 }
    );
  }
}
