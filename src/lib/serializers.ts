import type {
  Invoice,
  InvoiceItem,
  Product,
  ReturnExchange,
  Store,
  SubscriptionPlan,
} from "@prisma/client";
import type {
  InvoiceDTO,
  ProductDTO,
  ReturnExchangeDTO,
  ReturnLineItemDTO,
  StoreDTO,
  SubscriptionPlanDTO,
} from "@/types/pos";

export function serializePlan(
  plan: SubscriptionPlan & { _count?: { stores: number } }
): SubscriptionPlanDTO {
  return {
    id: plan.id,
    name: plan.name,
    code: plan.code,
    description: plan.description,
    price: Number(plan.price),
    interval: plan.interval,
    durationDays: plan.durationDays,
    maxProducts: plan.maxProducts,
    maxBillsPerMonth: plan.maxBillsPerMonth,
    allowWhatsapp: plan.allowWhatsapp,
    allowSms: plan.allowSms,
    allowCreditLedger: plan.allowCreditLedger,
    allowBarcodeTags: plan.allowBarcodeTags,
    isActive: plan.isActive,
    _count: plan._count,
  };
}

export function serializeStore(
  store: Store & {
    plan?: SubscriptionPlan | null;
    _count?: { products: number; invoices: number; users: number };
  }
): StoreDTO {
  return {
    id: store.id,
    name: store.name,
    slug: store.slug,
    category: store.category,
    ownerName: store.ownerName,
    phone: store.phone,
    email: store.email,
    address: store.address,
    city: store.city,
    state: store.state,
    gstin: store.gstin,
    upiId: store.upiId,
    upiName: store.upiName,
    showUpiQrOnScanner: Boolean(store.showUpiQrOnScanner),
    invoicePrefix: store.invoicePrefix,
    nextInvoiceNo: store.nextInvoiceNo,
    gstEnabled: store.gstEnabled,
    taxInclusive: store.taxInclusive,
    footerNote: store.footerNote,
    logoUrl: store.logoUrl ?? null,
    tagline: store.tagline ?? null,
    signatureText: store.signatureText ?? null,
    businessCategoryCode: store.businessCategoryCode ?? null,
    isActive: store.isActive,
    planId: store.planId,
    subscriptionStatus: store.subscriptionStatus,
    planExpiresAt: store.planExpiresAt ? store.planExpiresAt.toISOString() : null,
    plan: store.plan ? serializePlan(store.plan) : null,
    createdAt: store.createdAt.toISOString(),
    _count: store._count,
  };
}

export function serializeProduct(p: Product): ProductDTO {
  return {
    id: p.id,
    storeId: p.storeId,
    name: p.name,
    sku: p.sku,
    barcode: p.barcode,
    category: p.category,
    brand: p.brand,
    size: p.size,
    color: p.color,
    fabric: p.fabric,
    unit: p.unit,
    packSize: p.packSize,
    allowDecimalQty: p.allowDecimalQty,
    batchNo: p.batchNo,
    expiryDate: p.expiryDate ? p.expiryDate.toISOString() : null,
    hsnCode: p.hsnCode,
    imageUrl: p.imageUrl ?? null,
    costPrice: Number(p.costPrice),
    mrp: Number(p.mrp),
    sellingPrice: Number(p.sellingPrice),
    gstRate: Number(p.gstRate),
    stockQty: Number(p.stockQty),
    lowStockAt: Number(p.lowStockAt),
    isActive: p.isActive,
  };
}

export function serializeInvoice(
  inv: Invoice & {
    items: InvoiceItem[];
    cashier?: { name: string } | null;
    store?: Store | null;
  }
): InvoiceDTO {
  return {
    id: inv.id,
    storeId: inv.storeId,
    invoiceNo: inv.invoiceNo,
    customerName: inv.customerName,
    customerPhone: inv.customerPhone,
    customerGstin: inv.customerGstin ?? null,
    docType: inv.docType === "ESTIMATE" ? "ESTIMATE" : "TAX_INVOICE",
    subtotal: Number(inv.subtotal),
    discountType: inv.discountType,
    discountValue: Number(inv.discountValue),
    discountAmount: Number(inv.discountAmount),
    taxAmount: Number(inv.taxAmount),
    roundOff: Number(inv.roundOff),
    grandTotal: Number(inv.grandTotal),
    paymentMode: inv.paymentMode,
    paymentStatus: inv.paymentStatus,
    paidAmount: Number(inv.paidAmount),
    dueAmount: Number(inv.dueAmount),
    cashPaid: Number(inv.cashPaid),
    upiPaid: Number(inv.upiPaid),
    cardPaid: Number(inv.cardPaid),
    status: inv.status,
    notes: inv.notes,
    createdAt: inv.createdAt.toISOString(),
    items: inv.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      barcode: item.barcode,
      size: item.size,
      color: item.color,
      unit: item.unit,
      packSize: item.packSize,
      hsnCode: item.hsnCode,
      qty: Number(item.qty),
      costPrice: Number(item.costPrice ?? 0),
      mrp: Number(item.mrp),
      unitPrice: Number(item.unitPrice),
      discountPct: Number(item.discountPct),
      gstRate: Number(item.gstRate),
      taxAmount: Number(item.taxAmount),
      lineTotal: Number(item.lineTotal),
    })),
    cashier: inv.cashier ?? null,
    store: inv.store ? serializeStore(inv.store) : undefined,
  };
}

export function serializeReturnExchange(row: ReturnExchange): ReturnExchangeDTO {
  const parseLines = (raw: string): ReturnLineItemDTO[] => {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as ReturnLineItemDTO[]) : [];
    } catch {
      return [];
    }
  };
  return {
    id: row.id,
    storeId: row.storeId,
    returnNo: row.returnNo,
    type: row.type === "EXCHANGE" ? "EXCHANGE" : "RETURN",
    originalInvoiceId: row.originalInvoiceId,
    originalInvoiceNo: row.originalInvoiceNo,
    customerId: row.customerId,
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    returnedItems: parseLines(row.returnedItemsJson),
    exchangedItems: parseLines(row.exchangedItemsJson),
    returnTotal: Number(row.returnTotal),
    exchangeTotal: Number(row.exchangeTotal),
    netAmount: Number(row.netAmount),
    settlementMode: row.settlementMode,
    reason: row.reason,
    cashierName: row.cashierName,
    createdAt: row.createdAt.toISOString(),
  };
}
