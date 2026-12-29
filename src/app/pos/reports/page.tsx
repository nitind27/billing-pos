import { ReportsGstClient } from "@/components/ReportsGstClient";
import { requirePosContext } from "@/lib/pos-context";
import { buildStoreReportsPayload } from "@/lib/reports-service";

export default async function PosReportsPage() {
  const { store } = await requirePosContext();
  const initialData = await buildStoreReportsPayload(store.id, { preset: "month" });

  return <ReportsGstClient initialData={initialData} />;
}
