import { NextResponse } from "next/server";
import { StoreCategory, type SubscriptionStatus } from "@prisma/client";
import { cookies } from "next/headers";
import { ACTIVE_STORE_COOKIE_NAME, getSession } from "@/lib/auth";
import { hydrateStoreCategoryFeatures } from "@/lib/business-categories-server";
import { normalizeAndCacheImageUrl } from "@/lib/product-image-service";
import { prisma } from "@/lib/prisma";
import { serializeStore } from "@/lib/serializers";
import { deleteStoreCompletely } from "@/lib/store-cleanup-server";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();

    let planExpiresAtUpdate: Date | undefined;
    if (typeof body.planId === "string" && body.planId.trim()) {
      const plan = await prisma.subscriptionPlan.findUnique({
        where: { id: body.planId.trim() },
      });
      if (plan) {
        planExpiresAtUpdate = new Date(
          Date.now() + plan.durationDays * 24 * 60 * 60 * 1000
        );
      }
    } else if (typeof body.extendDays === "number" && body.extendDays > 0) {
      const existing = await prisma.store.findUnique({ where: { id } });
      const baseTime =
        existing?.planExpiresAt && existing.planExpiresAt.getTime() > Date.now()
          ? existing.planExpiresAt.getTime()
          : Date.now();
      planExpiresAtUpdate = new Date(
        baseTime + body.extendDays * 24 * 60 * 60 * 1000
      );
    }

    const normalizedLogo =
      body.logoUrl !== undefined
        ? await normalizeAndCacheImageUrl(body.logoUrl, `logo_${id}`).catch(
            () => null
          )
        : undefined;

    let preservedUserOverrides: Record<string, unknown> = {};
    if (body.featureOverrides && typeof body.featureOverrides === "object") {
      const currentStore = await prisma.store.findUnique({
        where: { id },
        select: { featureOverridesJson: true },
      });
      if (currentStore?.featureOverridesJson) {
        try {
          const parsed = JSON.parse(currentStore.featureOverridesJson) as Record<
            string,
            unknown
          >;
          if (parsed && typeof parsed === "object") {
            if (parsed.customCategoriesByUser) {
              preservedUserOverrides.customCategoriesByUser =
                parsed.customCategoriesByUser;
            }
            if (parsed.customUnitsByUser) {
              preservedUserOverrides.customUnitsByUser = parsed.customUnitsByUser;
            }
          }
        } catch {
          // ignore malformed overrides
        }
      }
    }

    const updated = await prisma.store.update({
      where: { id },
      data: {
        ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
        ...(typeof body.name === "string" && body.name.trim()
          ? { name: body.name.trim() }
          : {}),
        ...(typeof body.phone === "string" && body.phone.trim()
          ? { phone: body.phone.trim() }
          : {}),
        ...(typeof body.upiId === "string"
          ? { upiId: body.upiId.trim() || null }
          : {}),
        ...(typeof body.gstin === "string"
          ? { gstin: body.gstin.trim().toUpperCase() || null }
          : {}),
        ...(normalizedLogo !== undefined ? { logoUrl: normalizedLogo } : {}),
        ...(typeof body.gstEnabled === "boolean"
          ? { gstEnabled: body.gstEnabled }
          : {}),
        ...(typeof body.taxInclusive === "boolean"
          ? { taxInclusive: body.taxInclusive }
          : {}),
        ...(typeof body.businessCategoryCode === "string" &&
        body.businessCategoryCode.trim()
          ? {
              businessCategoryCode: body.businessCategoryCode
                .trim()
                .toUpperCase(),
            }
          : {}),
        ...(body.featureOverrides === null
          ? { featureOverridesJson: null }
          : body.featureOverrides && typeof body.featureOverrides === "object"
          ? {
              featureOverridesJson: JSON.stringify({
                ...preservedUserOverrides,
                ...body.featureOverrides,
              }),
            }
          : {}),
        ...(typeof body.category === "string" &&
        Object.values(StoreCategory).includes(body.category as StoreCategory)
          ? { category: body.category as StoreCategory }
          : {}),
        ...(typeof body.planId === "string" && body.planId.trim()
          ? {
              planId: body.planId.trim(),
              subscriptionStatus: "ACTIVE",
            }
          : {}),
        ...(typeof body.subscriptionStatus === "string" &&
        ["TRIAL", "ACTIVE", "EXPIRED", "SUSPENDED"].includes(
          body.subscriptionStatus
        )
          ? { subscriptionStatus: body.subscriptionStatus as SubscriptionStatus }
          : {}),
        ...(planExpiresAtUpdate ? { planExpiresAt: planExpiresAtUpdate } : {}),
      },
      include: {
        plan: true,
        _count: {
          select: { products: true, invoices: true, users: true },
        },
      },
    });

    return NextResponse.json({
      store: {
        ...serializeStore(updated),
        categoryFeatures: await hydrateStoreCategoryFeatures(updated),
      },
    });
  } catch (error) {
    console.error("Update store error:", error);
    return NextResponse.json(
      { error: "Failed to update store." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const existing = await prisma.store.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Store not found." }, { status: 404 });
    }
    await deleteStoreCompletely(id);
    const cookieStore = await cookies();
    if (cookieStore.get(ACTIVE_STORE_COOKIE_NAME)?.value === id) {
      cookieStore.delete(ACTIVE_STORE_COOKIE_NAME);
    }
    return NextResponse.json({ ok: true, deletedStoreId: id });
  } catch (error) {
    console.error("Delete store error:", error);
    return NextResponse.json(
      { error: "Failed to delete store." },
      { status: 500 }
    );
  }
}
