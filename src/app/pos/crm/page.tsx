import { CrmLoyaltyClient } from "@/components/CrmLoyaltyClient";
import { ModuleDisabledCard } from "@/components/ModuleDisabledCard";
import { resolveStoreCategoryMeta } from "@/lib/categories";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { serializeCoupon } from "@/lib/serializers";

export default async function PosCrmPage() {
  const { store, businessCategories } = await requirePosContext();
  const catMeta = resolveStoreCategoryMeta(store, businessCategories);
  if (!catMeta.features.enableCrmLoyalty) {
    return (
      <ModuleDisabledCard
        moduleName="CRM Loyalty & Coupons"
        categoryName={catMeta.label}
      />
    );
  }
  await ensureOfflineSyncTable();

  const [customers, coupons] = await Promise.all([
    prisma.customer.findMany({
      where: { storeId: store.id, partyType: "CUSTOMER" },
      orderBy: [{ loyaltyPoints: "desc" }, { totalBilled: "desc" }],
      take: 100,
    }),
    prisma.coupon.findMany({
      where: { storeId: store.id },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <CrmLoyaltyClient
      storeName={store.name}
      initialCustomers={customers.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        totalBilled: Number(c.totalBilled),
        loyaltyPoints: c.loyaltyPoints,
        visitCount: c.visitCount,
      }))}
      initialCoupons={coupons.map(serializeCoupon)}
    />
  );
}
