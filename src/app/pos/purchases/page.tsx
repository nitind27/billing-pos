import { ModuleDisabledCard } from "@/components/ModuleDisabledCard";
import { PurchasesClient } from "@/components/PurchasesClient";
import { resolveStoreCategoryMeta } from "@/lib/categories";
import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { serializeProduct } from "@/lib/serializers";

export default async function PosPurchasesPage() {
  const { store, businessCategories } = await requirePosContext();
  const catMeta = resolveStoreCategoryMeta(store, businessCategories);
  if (!catMeta.features.enablePurchases) {
    return (
      <ModuleDisabledCard
        moduleName="Purchases & Inward"
        categoryName={catMeta.label}
      />
    );
  }
  const [purchases, products, suppliers] = await Promise.all([
    prisma.purchase.findMany({
      where: { storeId: store.id },
      orderBy: { purchasedAt: "desc" },
      take: 60,
      include: { items: true },
    }),
    prisma.product.findMany({
      where: { storeId: store.id, isActive: true },
      orderBy: { name: "asc" },
      take: 250,
    }),
    prisma.customer.findMany({
      where: { storeId: store.id, partyType: "SUPPLIER" },
      orderBy: { name: "asc" },
      include: { _count: { select: { invoices: true, ledgerEntries: true } } },
    }),
  ]);

  return (
    <PurchasesClient
      initialPurchases={purchases.map((p) => ({
        id: p.id,
        storeId: p.storeId,
        purchaseNo: p.purchaseNo,
        supplierId: p.supplierId,
        supplierName: p.supplierName,
        supplierPhone: p.supplierPhone,
        supplierGstin: p.supplierGstin,
        subtotal: Number(p.subtotal),
        taxAmount: Number(p.taxAmount),
        grandTotal: Number(p.grandTotal),
        paidAmount: Number(p.paidAmount),
        dueAmount: Number(p.dueAmount),
        paymentMode: p.paymentMode,
        notes: p.notes,
        purchasedAt: p.purchasedAt.toISOString(),
        createdAt: p.createdAt.toISOString(),
        items: p.items.map((it) => ({
          id: it.id,
          productId: it.productId,
          productName: it.productName,
          barcode: it.barcode,
          unit: it.unit,
          qty: Number(it.qty),
          costPrice: Number(it.costPrice),
          gstRate: Number(it.gstRate),
          taxAmount: Number(it.taxAmount),
          lineTotal: Number(it.lineTotal),
        })),
      }))}
      products={products.map(serializeProduct)}
      suppliers={suppliers.map((c) => ({
        id: c.id,
        partyType: "SUPPLIER",
        name: c.name,
        phone: c.phone,
        gstin: c.gstin,
        address: c.address,
        creditLimit: Number(c.creditLimit ?? 0),
        isFixed: Boolean(c.isFixed),
        notes: c.notes,
        totalBilled: Number(c.totalBilled),
        totalPaid: Number(c.totalPaid),
        balanceDue: Number(c.balanceDue),
        updatedAt: c.updatedAt.toISOString(),
        _count: c._count,
      }))}
    />
  );
}
