import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/auth";
import {
  ensureAndListBusinessCategories,
  hydrateStoreCategoryFeatures,
} from "@/lib/business-categories-server";
import { resolveStoreCategoryMeta } from "@/lib/categories";
import { phoneSuffixMatch } from "@/lib/customer-account-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim().toLowerCase() ?? "";
  const categoryFilter = searchParams.get("category")?.trim().toUpperCase() ?? "ALL";
  const suffix = phoneSuffixMatch(session.phone);

  const [stores, categories, myProfiles, myInvoiceGroups] = await Promise.all([
    prisma.store.findMany({
      where: {
        isActive: true,
        subscriptionStatus: { in: ["ACTIVE", "TRIAL"] },
      },
      include: {
        plan: { select: { name: true, allowCreditLedger: true, allowBarcodeTags: true } },
        _count: { select: { products: { where: { isActive: true, isRawMaterial: false } } } },
      },
      orderBy: [{ createdAt: "desc" }],
    }),
    ensureAndListBusinessCategories(),
    suffix
      ? prisma.customer.findMany({
          where: { partyType: "CUSTOMER", phone: { endsWith: suffix } },
          select: {
            storeId: true,
            loyaltyPoints: true,
            visitCount: true,
            balanceDue: true,
            totalBilled: true,
          },
        })
      : Promise.resolve([]),
    suffix
      ? prisma.invoice.groupBy({
          by: ["storeId"],
          where: {
            status: { not: "CANCELLED" },
            customerPhone: { endsWith: suffix },
          },
          _count: { id: true },
        })
      : Promise.resolve([]),
  ]);

  const profileMap = new Map(myProfiles.map((p) => [p.storeId, p]));
  const invCountMap = new Map(myInvoiceGroups.map((g) => [g.storeId, g._count.id]));

  const payload = (
    await Promise.all(
      stores.map(async (s) => {
        const catMeta = resolveStoreCategoryMeta(
          {
            ...s,
            categoryFeatures: await hydrateStoreCategoryFeatures(s),
          },
          categories
        );
        const prof = profileMap.get(s.id);
        return {
          id: s.id,
          name: s.name,
          slug: s.slug,
          category: s.category,
          businessCategoryCode: catMeta.code,
          categoryLabel: catMeta.shortLabel,
          city: s.city,
          state: s.state,
          address: s.address,
          phone: s.phone,
          logoUrl: s.logoUrl,
          tagline: s.tagline,
          upiId: s.upiId,
          upiName: s.upiName,
          gstEnabled: s.gstEnabled,
          taxInclusive: s.taxInclusive,
          productCount: s._count.products,
          categoryFeatures: catMeta.features,
          myLoyaltyPoints: prof?.loyaltyPoints ?? 0,
          myVisitCount: prof?.visitCount ?? 0,
          myBalanceDue: Number(prof?.balanceDue ?? 0),
          myBillsCount: invCountMap.get(s.id) ?? 0,
        };
      })
    )
  ).filter((s) => {
    if (
      categoryFilter !== "ALL" &&
      s.businessCategoryCode !== categoryFilter &&
      s.category !== categoryFilter
    ) {
      return false;
    }
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.categoryLabel.toLowerCase().includes(q) ||
      (s.city ?? "").toLowerCase().includes(q) ||
      (s.tagline ?? "").toLowerCase().includes(q)
    );
  });

  return NextResponse.json({
    stores: payload,
    categories: categories.map((c) => ({
      code: c.code,
      name: c.name,
      shortLabel: c.shortLabel,
    })),
  });
}
