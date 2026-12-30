import { LiveOrdersListClient } from "@/components/LiveOrdersListClient";
import { ModuleDisabledCard } from "@/components/ModuleDisabledCard";
import { resolveStoreCategoryMeta } from "@/lib/categories";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { serializeKitchenOrder, serializeProduct } from "@/lib/serializers";

export default async function PosOnlineOrdersPage() {
  const { session, store, businessCategories } = await requirePosContext();
  const catMeta = resolveStoreCategoryMeta(store, businessCategories);
  const f = catMeta.features;
  if (!f.enableOnlineOrders && !f.enableTablesKot && !f.enableKdsKitchen) {
    return (
      <ModuleDisabledCard
        moduleName="Live Orders & Bookings"
        categoryName={catMeta.label}
      />
    );
  }
  await ensureOfflineSyncTable();

  const [orders, rawTables, products] = await Promise.all([
    prisma.kitchenOrder.findMany({
      where: { storeId: store.id },
      orderBy: { createdAt: "desc" },
      take: 150,
    }),
    prisma.diningTable.findMany({
      where: { storeId: store.id },
      orderBy: [{ areaName: "asc" }, { tableName: "asc" }],
    }),
    prisma.product.findMany({
      where: { storeId: store.id, isActive: true, isRawMaterial: false },
      orderBy: { name: "asc" },
      take: 250,
    }),
  ]);

  const tables = rawTables.map((t) => ({
    id: t.id,
    storeId: t.storeId,
    tableName: t.tableName,
    areaName: t.areaName,
    capacity: t.capacity,
    guestCount: t.guestCount,
    status: t.status as "VACANT" | "OCCUPIED" | "PRINTED",
    currentKotId: t.currentKotId,
    notes: t.notes ?? null,
    activeKot: null,
    activeKots: [],
  }));

  return (
    <LiveOrdersListClient
      initialOrders={orders.map(serializeKitchenOrder)}
      initialTables={tables}
      catalogProducts={products.map(serializeProduct)}
      userRole={session.role}
    />
  );
}
