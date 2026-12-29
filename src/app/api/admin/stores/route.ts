import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { StoreCategory, UserRole } from "@prisma/client";
import { getSession } from "@/lib/auth";
import {
  ensureAndListBusinessCategories,
  hydrateStoreCategoryFeatures,
  hydrateStoreCategoryFeaturesWithList,
} from "@/lib/business-categories-server";
import {
  getStarterTablesForCategory,
  resolveStoreCategoryMeta,
} from "@/lib/categories";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { normalizeAndCacheImageUrl } from "@/lib/product-image-service";
import { prisma } from "@/lib/prisma";
import { serializeStore } from "@/lib/serializers";
import { sendStoreOnboardingNotifications } from "@/lib/store-onboarding-mailer";
import { slugify } from "@/lib/format";

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await ensureOfflineSyncTable();

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [stores, invoiceAgg, monthlyGroups, businessCategories] = await Promise.all([
    prisma.store.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        plan: true,
        _count: {
          select: {
            products: true,
            invoices: true,
            users: true,
          },
        },
      },
    }),
    prisma.invoice.aggregate({
      where: { status: "PAID" },
      _sum: { grandTotal: true },
      _count: { id: true },
    }),
    prisma.invoice.groupBy({
      by: ["storeId"],
      where: {
        status: { not: "CANCELLED" },
        docType: "TAX_INVOICE",
        createdAt: { gte: monthStart },
      },
      _count: { id: true },
    }),
    ensureAndListBusinessCategories(),
  ]);

  const monthCountMap = new Map(monthlyGroups.map((g) => [g.storeId, g._count.id]));
  const enrichedStores = stores.map((s) => ({
    ...serializeStore(s),
    categoryFeatures: hydrateStoreCategoryFeaturesWithList(s, businessCategories),
    _count: {
      products: s._count.products,
      invoices: s._count.invoices,
      users: s._count.users,
      monthlyInvoices: monthCountMap.get(s.id) ?? 0,
    },
  }));

  return NextResponse.json(
    {
      stores: enrichedStores,
      stats: {
        totalStores: stores.length,
        activeStores: stores.filter((s) => s.isActive).length,
        clothStores: stores.filter((s) => s.category === "CLOTH_RETAIL").length,
        totalBills: invoiceAgg._count.id,
        totalRevenue: Number(invoiceAgg._sum.grandTotal ?? 0),
      },
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    await ensureOfflineSyncTable();
    const body = await request.json();
    const name = String(body?.name ?? "").trim();
    const ownerName = String(body?.ownerName ?? "").trim();
    const phone = String(body?.phone ?? "").trim();
    const category = (body?.category ?? "GENERAL") as StoreCategory;
    const businessCategoryCode =
      String(body?.businessCategoryCode ?? category)
        .trim()
        .toUpperCase() || null;
    const ownerEmail = String(body?.ownerEmail ?? "").trim().toLowerCase();
    const ownerPassword = String(body?.ownerPassword ?? "");
    const city = String(body?.city ?? "").trim() || null;
    const state = String(body?.state ?? "").trim() || null;
    const address = String(body?.address ?? "").trim() || null;
    const gstin = String(body?.gstin ?? "").trim().toUpperCase() || null;
    const upiId = String(body?.upiId ?? "").trim() || null;
    const invoicePrefix =
      String(body?.invoicePrefix ?? "INV")
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 6) || "INV";
    const gstEnabled = body?.gstEnabled !== false;
    const taxInclusive = body?.taxInclusive !== false;
    const rawLogoUrl = typeof body?.logoUrl === "string" ? body.logoUrl.trim() : "";

    if (!name || !ownerName || !phone || !ownerEmail || ownerPassword.length < 6) {
      return NextResponse.json(
        {
          error:
            "Store name, owner name, phone, login email, and password (min 6 chars) are required.",
        },
        { status: 400 }
      );
    }

    if (!Object.values(StoreCategory).includes(category)) {
      return NextResponse.json({ error: "Invalid category." }, { status: 400 });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: ownerEmail },
      select: {
        id: true,
        email: true,
        role: true,
        store: { select: { name: true } },
      },
    });
    if (existingUser) {
      const usedBy = existingUser.store?.name
        ? `store "${existingUser.store.name}"`
        : existingUser.role === "SUPER_ADMIN"
        ? "the Super Admin account"
        : "another account";
      return NextResponse.json(
        {
          error: `Login email "${ownerEmail}" is already used by ${usedBy}. Please enter a different email for this store.`,
        },
        { status: 409 }
      );
    }

    const baseSlug = slugify(name) || "store";
    let slug = baseSlug;
    let attempt = 0;
    while (await prisma.store.findUnique({ where: { slug }, select: { id: true } })) {
      attempt += 1;
      slug = `${baseSlug}-${Math.floor(100 + Math.random() * 900)}${attempt > 3 ? `-${attempt}` : ""}`;
    }

    const resolvedFeat = await hydrateStoreCategoryFeatures({
      category,
      businessCategoryCode,
      featureOverridesJson:
        body?.featureOverrides && typeof body.featureOverrides === "object"
          ? JSON.stringify(body.featureOverrides)
          : null,
    });

    const passwordHash = await bcrypt.hash(ownerPassword, 10);
    const planIdInput =
      typeof body?.planId === "string" && body.planId.trim()
        ? body.planId.trim()
        : null;

    const selectedPlan = planIdInput
      ? await prisma.subscriptionPlan.findUnique({ where: { id: planIdInput } })
      : await prisma.subscriptionPlan.findFirst({
          where: { isActive: true },
          orderBy: { price: "asc" },
        });

    const planExpiresAt = selectedPlan
      ? new Date(Date.now() + selectedPlan.durationDays * 24 * 60 * 60 * 1000)
      : null;

    const resolvedLogoUrl = rawLogoUrl
      ? await normalizeAndCacheImageUrl(rawLogoUrl, `logo_${slug}`).catch(() => rawLogoUrl)
      : null;

    const created = await prisma.$transaction(async (tx) => {
      const store = await tx.store.create({
        data: {
          name,
          slug,
          category,
          businessCategoryCode,
          featureOverridesJson:
            body?.featureOverrides && typeof body.featureOverrides === "object"
              ? JSON.stringify(body.featureOverrides)
              : null,
          ownerName,
          phone,
          email: ownerEmail,
          address,
          city,
          state,
          gstin,
          upiId,
          upiName: name,
          logoUrl: resolvedLogoUrl,
          invoicePrefix,
          gstEnabled,
          taxInclusive,
          planId: selectedPlan?.id ?? null,
          subscriptionStatus:
            selectedPlan && Number(selectedPlan.price) === 0 ? "TRIAL" : "ACTIVE",
          planExpiresAt,
          isActive: true,
        },
        include: {
          plan: true,
          _count: {
            select: { products: true, invoices: true, users: true },
          },
        },
      });

      await tx.storeMessagingConfig.create({
        data: { storeId: store.id },
      });

      await tx.user.create({
        data: {
          name: ownerName,
          email: ownerEmail,
          passwordHash,
          role: UserRole.STORE_OWNER,
          storeId: store.id,
          isActive: true,
        },
      });

      if (resolvedFeat.enableTablesKot) {
        const starterRows = getStarterTablesForCategory(
          businessCategoryCode || category
        ).map((t) => ({
          storeId: store.id,
          areaName: t.areaName,
          tableName: t.tableName,
          capacity: t.capacity,
        }));
        await tx.diningTable.createMany({
          data: starterRows,
          skipDuplicates: true,
        });
      }

      return store;
    });

    const catRow = businessCategoryCode
      ? await prisma.businessCategory.findUnique({
          where: { code: businessCategoryCode },
          select: { name: true },
        })
      : null;
    const categoryLabel =
      catRow?.name ||
      resolveStoreCategoryMeta({
        category: created.category,
        businessCategoryCode: created.businessCategoryCode,
      }).label;

    const reqUrl = new URL(request.url);
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL?.trim() ||
      (forwardedHost
        ? `${forwardedProto || reqUrl.protocol.replace(":", "")}://${forwardedHost}`
        : `${reqUrl.protocol}//${reqUrl.host}`);

    const notification = await sendStoreOnboardingNotifications({
      storeName: created.name,
      storeSlug: created.slug,
      ownerName: created.ownerName,
      ownerEmail,
      ownerPassword,
      phone: created.phone,
      categoryLabel,
      invoicePrefix: created.invoicePrefix,
      city: created.city,
      state: created.state,
      address: created.address,
      gstin: created.gstin,
      upiId: created.upiId,
      gstEnabled: created.gstEnabled,
      taxInclusive: created.taxInclusive,
      planName: created.plan?.name || "Starter",
      subscriptionStatus: created.subscriptionStatus,
      planExpiresAt: created.planExpiresAt,
      maxProducts: created.plan?.maxProducts,
      maxBillsPerMonth: created.plan?.maxBillsPerMonth,
      features: resolvedFeat,
      baseUrl,
    });

    return NextResponse.json(
      {
        store: {
          ...serializeStore(created),
          categoryFeatures: resolvedFeat,
        },
        notification,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create store error:", error);
    return NextResponse.json(
      { error: "Failed to create store." },
      { status: 500 }
    );
  }
}
