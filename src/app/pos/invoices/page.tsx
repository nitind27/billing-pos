import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { serializeInvoice } from "@/lib/serializers";
import { InvoicesHistoryClient } from "@/components/InvoicesHistoryClient";

export default async function PosInvoicesPage() {
  const { store } = await requirePosContext();
  const invoices = await prisma.invoice.findMany({
    where: { storeId: store.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      items: true,
      cashier: { select: { name: true } },
      store: true,
    },
  });

  return (
    <InvoicesHistoryClient
      store={store}
      initialInvoices={invoices.map(serializeInvoice)}
    />
  );
}
