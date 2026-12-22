import { computeStoreAlerts } from "@/lib/alerts-service";
import { computeDaysRemaining } from "@/lib/format";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { serializeReminder } from "@/lib/serializers";
import { RemindersClient } from "@/components/RemindersClient";

export default async function PosRemindersPage() {
  const { store } = await requirePosContext();
  await ensureOfflineSyncTable();

  const [reminders, dueCustomers, alerts] = await Promise.all([
    prisma.storeReminder.findMany({
      where: {
        OR: [{ storeId: store.id }, { storeId: null }],
        status: { not: "DISMISSED" },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 80,
    }),
    prisma.customer.findMany({
      where: { storeId: store.id, partyType: "CUSTOMER", balanceDue: { gt: 0 } },
      orderBy: { balanceDue: "desc" },
      take: 25,
      select: {
        id: true,
        name: true,
        phone: true,
        balanceDue: true,
        updatedAt: true,
      },
    }),
    computeStoreAlerts(store.id),
  ]);

  const daysLeft = computeDaysRemaining(store.planExpiresAt);

  return (
    <RemindersClient
      storeName={store.name}
      initialReminders={reminders.map((r) => serializeReminder(r, store.name))}
      subscriptionAlert={{
        planName: store.plan?.name ?? "Standard",
        status: store.subscriptionStatus,
        expiresAt: store.planExpiresAt,
        daysLeft,
      }}
      dueCustomers={dueCustomers.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        balanceDue: Number(c.balanceDue),
        updatedAt: c.updatedAt.toISOString(),
      }))}
      stockCounts={alerts.counts}
    />
  );
}
