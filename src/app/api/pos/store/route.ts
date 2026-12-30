import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession, isManagerOrOwner } from "@/lib/auth";
import { ensureAndListBusinessCategories, hydrateStoreCategoryFeatures } from "@/lib/business-categories-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { normalizeAndCacheImageUrl } from "@/lib/product-image-service";
import { serializeStore } from "@/lib/serializers";

export async function GET() {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureOfflineSyncTable();
  const [store, businessCategories] = await Promise.all([
    prisma.store.findUnique({
      where: { id: storeId },
      include: { plan: true },
    }),
    ensureAndListBusinessCategories(),
  ]);
  if (!store) {
    return NextResponse.json({ error: "Store not found." }, { status: 404 });
  }
  const categoryFeatures = await hydrateStoreCategoryFeatures(store);
  return NextResponse.json({
    store: {
      ...serializeStore(store),
      categoryFeatures,
    },
    businessCategories,
  });
}

export async function PATCH(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isManagerOrOwner(session.role)) {
    return NextResponse.json(
      { error: "Only store owner or manager can update store settings." },
      { status: 403 }
    );
  }

  try {
    await ensureOfflineSyncTable();
    const body = await request.json();
    const normalizedLogo =
      body.logoUrl !== undefined
        ? await normalizeAndCacheImageUrl(body.logoUrl, `logo_${storeId}`).catch(
            () => null
          )
        : undefined;

    let mergedOverridesJson: string | undefined;
    if (body.aggregatorSettings && typeof body.aggregatorSettings === "object") {
      const current = await prisma.store.findUnique({
        where: { id: storeId },
        select: { featureOverridesJson: true },
      });
      let existingObj: Record<string, unknown> = {};
      try {
        if (current?.featureOverridesJson) {
          const parsed = JSON.parse(current.featureOverridesJson);
          if (parsed && typeof parsed === "object") existingObj = parsed as Record<string, unknown>;
        }
      } catch {}
      const agg = body.aggregatorSettings as Record<string, unknown>;
      const merged: Record<string, unknown> = {
        ...existingObj,
        ...(typeof agg.swiggyOutletId === "string"
          ? { swiggyOutletId: agg.swiggyOutletId.trim() }
          : {}),
        ...(typeof agg.zomatoOutletId === "string"
          ? { zomatoOutletId: agg.zomatoOutletId.trim() }
          : {}),
        ...(typeof agg.swiggyConnected === "boolean"
          ? { swiggyConnected: agg.swiggyConnected }
          : {}),
        ...(typeof agg.zomatoConnected === "boolean"
          ? { zomatoConnected: agg.zomatoConnected }
          : {}),
        ...(typeof agg.aggregatorAutoKot === "boolean"
          ? { aggregatorAutoKot: agg.aggregatorAutoKot }
          : {}),
        ...(typeof agg.aggregatorPayMode === "string"
          ? { aggregatorPayMode: agg.aggregatorPayMode.trim() || "UPI" }
          : {}),
      };
      mergedOverridesJson = JSON.stringify(merged);
    }

    const updated = await prisma.store.update({
      where: { id: storeId },
      data: {
        ...(typeof body.name === "string" && body.name.trim()
          ? { name: body.name.trim() }
          : {}),
        ...(typeof body.phone === "string" && body.phone.trim()
          ? { phone: body.phone.trim() }
          : {}),
        ...(typeof body.altPhone === "string"
          ? { altPhone: body.altPhone.trim() || null }
          : {}),
        ...(typeof body.address === "string"
          ? { address: body.address.trim() || null }
          : {}),
        ...(typeof body.city === "string"
          ? { city: body.city.trim() || null }
          : {}),
        ...(typeof body.state === "string"
          ? { state: body.state.trim() || null }
          : {}),
        ...(typeof body.gstin === "string"
          ? { gstin: body.gstin.trim().toUpperCase() || null }
          : {}),
        ...(typeof body.defaultHsn === "string"
          ? { defaultHsn: body.defaultHsn.trim().toUpperCase().slice(0, 16) || null }
          : {}),
        ...(typeof body.upiId === "string"
          ? { upiId: body.upiId.trim() || null }
          : {}),
        ...(typeof body.upiName === "string"
          ? { upiName: body.upiName.trim() || null }
          : {}),
        ...(typeof body.footerNote === "string"
          ? { footerNote: body.footerNote.trim() || null }
          : {}),
        ...(typeof body.tagline === "string"
          ? { tagline: body.tagline.trim() || null }
          : {}),
        ...(typeof body.signatureText === "string"
          ? { signatureText: body.signatureText.trim() || null }
          : {}),
        ...(typeof body.invoicePrefix === "string" && body.invoicePrefix.trim()
          ? { invoicePrefix: body.invoicePrefix.trim().toUpperCase().slice(0, 8) }
          : {}),
        ...(typeof body.businessCategoryCode === "string"
          ? { businessCategoryCode: body.businessCategoryCode.trim().toUpperCase() || null }
          : {}),
        ...(normalizedLogo !== undefined ? { logoUrl: normalizedLogo } : {}),
        ...(typeof body.gstEnabled === "boolean"
          ? { gstEnabled: body.gstEnabled }
          : {}),
        ...(typeof body.taxInclusive === "boolean"
          ? { taxInclusive: body.taxInclusive }
          : {}),
        ...(typeof body.showUpiQrOnScanner === "boolean"
          ? { showUpiQrOnScanner: body.showUpiQrOnScanner }
          : {}),
        ...(mergedOverridesJson !== undefined
          ? { featureOverridesJson: mergedOverridesJson }
          : {}),
      },
      include: { plan: true },
    });

    const categoryFeatures = await hydrateStoreCategoryFeatures(updated);
    return NextResponse.json({
      store: {
        ...serializeStore(updated),
        categoryFeatures,
      },
    });
  } catch (error) {
    console.error("Store settings update error:", error);
    return NextResponse.json(
      { error: "Failed to update store settings." },
      { status: 500 }
    );
  }
}
