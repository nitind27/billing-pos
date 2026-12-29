import { ModuleDisabledCard } from "@/components/ModuleDisabledCard";
import { TablesKotClient } from "@/components/TablesKotClient";
import {
  getStarterTablesForCategory,
  resolveStoreCategoryMeta,
} from "@/lib/categories";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { serializeDiningTable, serializeProduct } from "@/lib/serializers";

export default async function PosTablesPage() {
  const { session, store, businessCategories } = await requirePosContext();
  if (session.role === "CHEF") {
    const { redirect } = await import("next/navigation");
    redirect("/pos/kitchen");
  }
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
      data: getStarterTablesForCategory(catMeta.code).map((t) => ({
        storeId: store.id,
        areaName: t.areaName,
        tableName: t.tableName,
        capacity: t.capacity,
      })),
      skipDuplicates: true,
    });
    tables = await prisma.diningTable.findMany({
      where: { storeId: store.id },
      orderBy: [{ areaName: "asc" }, { tableName: "asc" }],
    });
  }

  const [openTableKots, products] = await Promise.all([
    prisma.kitchenOrder.findMany({
      where: {
        storeId: store.id,
        invoiceId: null,
        status: { in: ["PREPARING", "READY", "SERVED"] },
      },
      orderBy: [{ createdAt: "asc" }],
    }),
    prisma.product.findMany({
      where: { storeId: store.id, isActive: true, isRawMaterial: false },
      orderBy: { name: "asc" },
      take: 250,
    }),
  ]);

  return (
    <TablesKotClient
      initialTables={tables.map((t) => {
        const tLower = t.tableName.trim().toLowerCase();
        const grouped = openTableKots.filter(
          (k) =>
            k.tableId === t.id ||
            k.id === t.currentKotId ||
            (k.tableName && k.tableName.trim().toLowerCase() === tLower)
        );
        return serializeDiningTable(t, grouped);
      })}
      catalogProducts={products.map(serializeProduct)}
      userRole={session.role}
    />
  );
}
