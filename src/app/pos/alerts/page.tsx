import { SmartAlertsClient } from "@/components/SmartAlertsClient";
import { computeStoreAlerts } from "@/lib/alerts-service";
import { requirePosContext } from "@/lib/pos-context";

export default async function PosAlertsPage() {
  const { store } = await requirePosContext();
  const alerts = await computeStoreAlerts(store.id);
  return <SmartAlertsClient initialAlerts={alerts} />;
}
