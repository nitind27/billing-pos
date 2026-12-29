import { KitchenOrdersClient } from "@/components/KitchenOrdersClient";
import { ModuleDisabledCard } from "@/components/ModuleDisabledCard";
import { resolveStoreCategoryMeta } from "@/lib/categories";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { serializeKitchenOrder, serializeProduct } from "@/lib/serializers";

export default async function PosKitchenPage() {
  const { session, store, businessCategories } = await requirePosContext();
  const catMeta = resolveStoreCategoryMeta(store, businessCategories);
  if (!catMeta.features.enableKdsKitchen) {
    return (
      <ModuleDisabledCard
        moduleName="Kitchen Display / Service Job Queue"
        categoryName={catMeta.label}
      />
    );
  }
  await ensureOfflineSyncTable();

  const [orders, products] = await Promise.all([
    prisma.kitchenOrder.findMany({
      where: { storeId: store.id },
      orderBy: { createdAt: "desc" },
      take: 80,
    }),
    prisma.product.findMany({
      where: { storeId: store.id, isActive: true, isRawMaterial: false },
      orderBy: { name: "asc" },
      take: 250,
    }),
  ]);

  return (
    <KitchenOrdersClient
      initialOrders={orders.map(serializeKitchenOrder)}
      catalogProducts={products.map(serializeProduct)}
      initialTab="KDS"
      userRole={session.role}
    />
  );
}
