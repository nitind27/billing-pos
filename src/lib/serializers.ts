import type {
  Coupon,
  DiningTable,
  Invoice,
  InvoiceItem,
  KitchenOrder,
  Product,
  ReturnExchange,
  ShiftRegister,
  Store,
  StoreReminder,
  SubscriptionPlan,
} from "@prisma/client";
import type {
  BusinessCategoryFeatures,
  CouponDTO,
  DiningTableDTO,
  InvoiceDTO,
  KitchenOrderDTO,
  KitchenOrderItemDTO,
  ProductDTO,
  ReturnExchangeDTO,
  ReturnLineItemDTO,
  ShiftRegisterDTO,
  StoreDTO,
  StoreReminderDTO,
  SubscriptionPlanDTO,
} from "@/types/pos";
import { parseProductModifiersAndMeta } from "@/lib/hsn-gst";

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
    altPhone: store.altPhone ?? null,
    email: store.email,
    address: store.address,
    city: store.city,
    state: store.state,
    gstin: store.gstin,
    defaultHsn: store.defaultHsn ?? null,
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
    featureOverrides: (() => {
      try {
        if (!store.featureOverridesJson) return null;
        const parsed = JSON.parse(store.featureOverridesJson);
        return parsed && typeof parsed === "object"
          ? (parsed as Partial<BusinessCategoryFeatures>)
          : null;
      } catch {
        return null;
      }
    })(),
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
  const { modifiers, meta } = parseProductModifiersAndMeta(p.modifiersJson);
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
    shortcode: p.shortcode ?? null,
    isRawMaterial: Boolean(p.isRawMaterial),
    modifiers,
    gstType: meta.gstType ?? "INCLUSIVE",
    wholesalePrice: meta.wholesalePrice ?? null,
    minSellingPrice: meta.minSellingPrice ?? null,
    piecesPerPack: meta.piecesPerPack ?? null,
    loosePrice: meta.loosePrice ?? null,
    looseUnit: meta.looseUnit ?? null,
    looseBarcode: meta.looseBarcode ?? null,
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
    orderType: inv.orderType ?? "COUNTER",
    tableName: inv.tableName ?? null,
    kotNo: inv.kotNo ?? null,
    serviceCharge: Number(inv.serviceCharge ?? 0),
    packagingCharge: Number(inv.packagingCharge ?? 0),
    couponCode: inv.couponCode ?? null,
    loyaltyEarned: Number(inv.loyaltyEarned ?? 0),
    loyaltyRedeemed: Number(inv.loyaltyRedeemed ?? 0),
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

export function parseGuestCountFromNotes(notes?: string | null): number | undefined {
  if (!notes) return undefined;
  const m = /(\d+)\s+Guest/i.exec(notes);
  if (!m) return undefined;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export function serializeKitchenOrder(k: KitchenOrder): KitchenOrderDTO {
  let items: KitchenOrderItemDTO[] = [];
  try {
    const parsed = JSON.parse(k.itemsJson);
    if (Array.isArray(parsed)) items = parsed as KitchenOrderItemDTO[];
  } catch {
    items = [];
  }
  const guestCount = parseGuestCountFromNotes(k.notes);
  const mergedTableNames =
    k.tableName && k.tableName.includes("+")
      ? k.tableName
          .split("+")
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;
  return {
    id: k.id,
    storeId: k.storeId,
    kotNo: k.kotNo,
    tableId: k.tableId,
    tableName: k.tableName,
    orderType: (k.orderType as KitchenOrderDTO["orderType"]) || "DINE_IN",
    channel: (k.channel as KitchenOrderDTO["channel"]) || "COUNTER",
    station: k.station,
    status: (k.status as KitchenOrderDTO["status"]) || "PREPARING",
    customerName: k.customerName,
    customerPhone: k.customerPhone,
    deliveryAddress: k.deliveryAddress,
    items,
    subtotal: Number(k.subtotal),
    totalAmount: Number(k.totalAmount),
    notes: k.notes,
    guestCount,
    mergedTableNames,
    invoiceId: k.invoiceId,
    createdBy: k.createdBy,
    createdAt: k.createdAt.toISOString(),
    updatedAt: k.updatedAt.toISOString(),
  };
}

export function serializeDiningTable(
  t: DiningTable,
  activeKotOrList?: KitchenOrder | KitchenOrder[] | null
): DiningTableDTO {
  const list = Array.isArray(activeKotOrList)
    ? activeKotOrList
    : activeKotOrList
    ? [activeKotOrList]
    : [];
  const serializedList = list.map(serializeKitchenOrder);
  return {
    id: t.id,
    storeId: t.storeId,
    areaName: t.areaName,
    tableName: t.tableName,
    capacity: t.capacity,
    status:
      serializedList.length > 0
        ? ((t.status as DiningTableDTO["status"]) === "VACANT"
            ? "OCCUPIED"
            : (t.status as DiningTableDTO["status"]))
        : ((t.status as DiningTableDTO["status"]) || "VACANT"),
    currentKotId: serializedList[0]?.id ?? t.currentKotId,
    guestCount: t.guestCount,
    notes: t.notes,
    activeKot: serializedList[0] ?? null,
    activeKots: serializedList,
  };
}

export function serializeCoupon(c: Coupon): CouponDTO {
  return {
    id: c.id,
    storeId: c.storeId,
    code: c.code,
    title: c.title,
    discountType: c.discountType === "FLAT" ? "FLAT" : "PERCENT",
    discountValue: Number(c.discountValue),
    minOrderAmount: Number(c.minOrderAmount),
    maxDiscount: Number(c.maxDiscount),
    isActive: c.isActive,
    usedCount: c.usedCount,
    createdAt: c.createdAt.toISOString(),
  };
}

export function serializeShiftRegister(s: ShiftRegister): ShiftRegisterDTO {
  return {
    id: s.id,
    storeId: s.storeId,
    openedBy: s.openedBy,
    closedBy: s.closedBy,
    openingCash: Number(s.openingCash),
    expectedCash: Number(s.expectedCash),
    actualCash: s.actualCash === null ? null : Number(s.actualCash),
    variance: s.variance === null ? null : Number(s.variance),
    totalSales: Number(s.totalSales),
    totalCash: Number(s.totalCash),
    totalUpi: Number(s.totalUpi),
    totalCard: Number(s.totalCard),
    totalCredit: Number(s.totalCredit),
    totalExpenses: Number(s.totalExpenses),
    invoiceCount: s.invoiceCount,
    status: s.status === "CLOSED" ? "CLOSED" : "OPEN",
    notes: s.notes,
    openedAt: s.openedAt.toISOString(),
    closedAt: s.closedAt ? s.closedAt.toISOString() : null,
  };
}

export function serializeReminder(
  r: StoreReminder,
  storeName?: string | null
): StoreReminderDTO {
  return {
    id: r.id,
    storeId: r.storeId,
    storeName: storeName ?? null,
    title: r.title,
    message: r.message,
    type: r.type,
    dueAt: r.dueAt ? r.dueAt.toISOString() : null,
    targetPhone: r.targetPhone,
    targetName: r.targetName,
    status: r.status,
    createdBy: r.createdBy,
    createdAt: r.createdAt.toISOString(),
  };
}
