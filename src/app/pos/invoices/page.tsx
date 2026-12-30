import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { serializeInvoice } from "@/lib/serializers";
import { InvoicesHistoryClient } from "@/components/InvoicesHistoryClient";

export default async function PosInvoicesPage() {
  const { store } = await requirePosContext();
  const [invoices, catalogMeta] = await Promise.all([
    prisma.invoice.findMany({
      where: { storeId: store.id },
      orderBy: { createdAt: "desc" },
      take: 250,
      include: {
        items: true,
        cashier: { select: { name: true } },
        store: true,
      },
    }),
    prisma.product.findMany({
      where: { storeId: store.id },
      select: { id: true, name: true, category: true },
      take: 500,
    }),
  ]);

  return (
    <InvoicesHistoryClient
      store={store}
      initialInvoices={invoices.map(serializeInvoice)}
      catalogMeta={catalogMeta}
    />
  );
}
