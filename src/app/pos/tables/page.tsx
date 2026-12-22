import { ModuleDisabledCard } from "@/components/ModuleDisabledCard";
import { TablesKotClient } from "@/components/TablesKotClient";
import { resolveStoreCategoryMeta } from "@/lib/categories";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { serializeDiningTable, serializeProduct } from "@/lib/serializers";

export default async function PosTablesPage() {
  const { store, businessCategories } = await requirePosContext();
  const catMeta = resolveStoreCategoryMeta(store, businessCategories);
  if (!catMeta.features.enableTablesKot) {
    return (
      <ModuleDisabledCard
        moduleName="Tables / Room / Bay KOT"
        categoryName={catMeta.label}
      />
    );
  }
  await ensureOfflineSyncTable();

  let tables = await prisma.diningTable.findMany({
    where: { storeId: store.id },
    orderBy: [{ areaName: "asc" }, { tableName: "asc" }],
  });

  if (tables.length === 0) {
    await prisma.diningTable.createMany({
      data: [
        { storeId: store.id, areaName: "Main Hall", tableName: "T1", capacity: 4 },
        { storeId: store.id, areaName: "Main Hall", tableName: "T2", capacity: 4 },
        { storeId: store.id, areaName: "Main Hall", tableName: "T3", capacity: 2 },
        { storeId: store.id, areaName: "Main Hall", tableName: "T4", capacity: 6 },
        { storeId: store.id, areaName: "AC Lounge", tableName: "A1", capacity: 4 },
        { storeId: store.id, areaName: "AC Lounge", tableName: "A2", capacity: 6 },
      ],
      skipDuplicates: true,
    });
    tables = await prisma.diningTable.findMany({
      where: { storeId: store.id },
      orderBy: [{ areaName: "asc" }, { tableName: "asc" }],
    });
  }

  const kotIds = tables
    .map((t) => t.currentKotId)
    .filter((id): id is string => Boolean(id));

  const [activeKots, products] = await Promise.all([
    kotIds.length > 0
      ? prisma.kitchenOrder.findMany({
          where: { id: { in: kotIds }, storeId: store.id },
        })
      : Promise.resolve([]),
    prisma.product.findMany({
      where: { storeId: store.id, isActive: true, isRawMaterial: false },
      orderBy: { name: "asc" },
      take: 250,
    }),
  ]);

  const kotMap = new Map(activeKots.map((k) => [k.id, k]));

  return (
    <TablesKotClient
      initialTables={tables.map((t) =>
        serializeDiningTable(t, t.currentKotId ? kotMap.get(t.currentKotId) : null)
      )}
      catalogProducts={products.map(serializeProduct)}
    />
  );
}
