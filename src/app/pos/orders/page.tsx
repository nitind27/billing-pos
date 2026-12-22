import { KitchenOrdersClient } from "@/components/KitchenOrdersClient";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { serializeKitchenOrder, serializeProduct } from "@/lib/serializers";

export default async function PosOnlineOrdersPage() {
  const { store } = await requirePosContext();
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
      initialTab="ONLINE"
    />
  );
}
