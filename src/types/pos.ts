import type {
  DiscountType,
  InvoiceStatus,
  LedgerType,
  MessageChannel,
  MessageStatus,
  PaymentMode,
  PaymentStatus,
  PlanInterval,
  StockMoveType,
  StoreCategory,
  SubscriptionStatus,
  UserRole as PrismaUserRole,
} from "@prisma/client";

export type UserRole = PrismaUserRole | "WAITER" | "CHEF";

export interface SubscriptionPlanDTO {
  id: string;
  name: string;
  code: string;
  description: string | null;
  price: number;
  interval: PlanInterval;
  durationDays: number;
  maxProducts: number;
  maxBillsPerMonth: number;
  allowWhatsapp: boolean;
  allowSms: boolean;
  allowCreditLedger: boolean;
  allowBarcodeTags: boolean;
  isActive: boolean;
  _count?: { stores: number };
}

export interface StoreDTO {
  id: string;
  name: string;
  slug: string;
  category: StoreCategory;
  ownerName: string;
  phone: string;
  altPhone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  gstin: string | null;
  defaultHsn: string | null;
  upiId: string | null;
  upiName: string | null;
  showUpiQrOnScanner: boolean;
  invoicePrefix: string;
  nextInvoiceNo: number;
  gstEnabled: boolean;
  taxInclusive: boolean;
  footerNote: string | null;
  logoUrl: string | null;
  tagline: string | null;
  signatureText: string | null;
  businessCategoryCode: string | null;
  featureOverrides?: Partial<BusinessCategoryFeatures> | null;
  categoryFeatures?: BusinessCategoryFeatures;
  isActive: boolean;
  planId: string | null;
  subscriptionStatus: SubscriptionStatus;
  planExpiresAt: string | null;
  plan?: SubscriptionPlanDTO | null;
  createdAt: string;
  _count?: {
    products: number;
    invoices: number;
    users: number;
    monthlyInvoices?: number;
  };
}

export interface StoreMessagingConfigDTO {
  whatsappEnabled: boolean;
  whatsappProvider: string;
  whatsappPhoneId: string;
  whatsappToken: string;
  whatsappWebhookUrl: string;
  whatsappTemplate: string;
  smsEnabled: boolean;
  smsProvider: string;
  smsApiKey: string;
  smsSenderId: string;
  smsTemplateId: string;
  smsWebhookUrl: string;
  autoSendInvoiceWhatsapp: boolean;
  autoSendInvoiceSms: boolean;
}

export interface MessageLogDTO {
  id: string;
  channel: MessageChannel;
  provider: string;
  recipientPhone: string;
  recipientName: string | null;
  purpose: string;
  referenceNo: string | null;
  body: string;
  status: MessageStatus;
  errorMessage: string | null;
  createdAt: string;
}

export interface ProductDTO {
  id: string;
  storeId: string;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  brand: string | null;
  size: string | null;
  color: string | null;
  fabric: string | null;
  unit: string;
  packSize: string | null;
  allowDecimalQty: boolean;
  batchNo: string | null;
  expiryDate: string | null;
  hsnCode: string | null;
  imageUrl: string | null;
  shortcode?: string | null;
  isRawMaterial?: boolean;
  modifiers?: ProductModifierDTO[];
  costPrice: number;
  mrp: number;
  sellingPrice: number;
  gstRate: number;
  gstType?: "INCLUSIVE" | "EXCLUSIVE" | "EXEMPT";
  wholesalePrice?: number | null;
  minSellingPrice?: number | null;
  piecesPerPack?: number | null;
  loosePrice?: number | null;
  looseUnit?: string | null;
  looseBarcode?: string | null;
  stockQty: number;
  lowStockAt: number;
  isActive: boolean;
}

export interface InvoiceItemDTO {
  id: string;
  productId: string | null;
  productName: string;
  barcode: string | null;
  size: string | null;
  color: string | null;
  unit: string;
  packSize: string | null;
  hsnCode: string | null;
  qty: number;
  costPrice: number;
  mrp: number;
  unitPrice: number;
  discountPct: number;
  gstRate: number;
  taxAmount: number;
  lineTotal: number;
}

export interface InvoiceDTO {
  id: string;
  storeId: string;
  invoiceNo: string;
  customerName: string;
  customerPhone: string | null;
  customerGstin: string | null;
  docType: "TAX_INVOICE" | "ESTIMATE";
  orderType?: string;
  tableName?: string | null;
  kotNo?: string | null;
  serviceCharge?: number;
  packagingCharge?: number;
  couponCode?: string | null;
  loyaltyEarned?: number;
  loyaltyRedeemed?: number;
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  taxAmount: number;
  roundOff: number;
  grandTotal: number;
  paymentMode: PaymentMode;
  paymentStatus: PaymentStatus;
  paidAmount: number;
  dueAmount: number;
  cashPaid: number;
  upiPaid: number;
  cardPaid: number;
  status: InvoiceStatus;
  notes: string | null;
  createdAt: string;
  items: InvoiceItemDTO[];
  cashier?: { name: string } | null;
  store?: StoreDTO;
}

export interface CustomerLedgerSummaryDTO {
  id: string;
  partyType: "CUSTOMER" | "SUPPLIER";
  name: string;
  phone: string;
  gstin: string | null;
  address: string | null;
  creditLimit: number;
  isFixed: boolean;
  loyaltyPoints?: number;
  walletBalance?: number;
  visitCount?: number;
  notes: string | null;
  totalBilled: number;
  totalPaid: number;
  balanceDue: number;
  updatedAt: string;
  _count?: {
    invoices: number;
    ledgerEntries: number;
  };
}

export interface BusinessCategoryFeatures {
  hasSizeColor: boolean;
  hasExpiryBatch: boolean;
  hasLooseWeight: boolean;
  hasSerialImei: boolean;
  hasKotTable: boolean;
  hasShortcodes?: boolean;
  isServiceIndustry?: boolean;
  enableTablesKot?: boolean;
  enableKdsKitchen?: boolean;
  enableOnlineOrders?: boolean;
  enableRecipes?: boolean;
  enableCrmLoyalty?: boolean;
  enableShiftClose?: boolean;
  enablePurchases?: boolean;
  enableReturnExchange?: boolean;
  enableCreditLedger?: boolean;
  enableExpenses?: boolean;
  enableVoiceBilling?: boolean;
  enableBarcodeTags?: boolean;
  allowWebAccess?: boolean;
  allowMobileAccess?: boolean;
  allowDesktopAccess?: boolean;
  barcodePrefix: string;
  customUnits?: string[];
  customCategories?: string[];
}

export interface BusinessCategoryDTO {
  id: string;
  code: string;
  name: string;
  shortLabel: string;
  description: string | null;
  badgeColor: string;
  productCategories: string[];
  sizePresets: string[];
  unitPresets: string[];
  defaultHsn: string;
  defaultGstRate: number;
  features: BusinessCategoryFeatures;
  isActive: boolean;
}

export interface ExpenseDTO {
  id: string;
  storeId: string;
  category: string;
  title: string;
  amount: number;
  paymentMode: string;
  note: string | null;
  recordedBy: string | null;
  spentAt: string;
  createdAt: string;
}

export interface PurchaseItemDTO {
  id: string;
  productId: string | null;
  productName: string;
  barcode: string | null;
  unit: string;
  qty: number;
  costPrice: number;
  gstRate: number;
  taxAmount: number;
  lineTotal: number;
}

export interface PurchaseDTO {
  id: string;
  storeId: string;
  purchaseNo: string;
  supplierId: string | null;
  supplierName: string;
  supplierPhone: string | null;
  supplierGstin: string | null;
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  paidAmount: number;
  dueAmount: number;
  paymentMode: string;
  notes: string | null;
  items: PurchaseItemDTO[];
  purchasedAt: string;
  createdAt: string;
}

export interface LedgerEntryDTO {
  id: string;
  customerId: string;
  invoiceId: string | null;
  invoiceNo?: string | null;
  type: LedgerType;
  amount: number;
  paymentMode: PaymentMode;
  balanceAfter: number;
  note: string | null;
  createdAt: string;
}

export interface StockMovementDTO {
  id: string;
  productId: string;
  type: StockMoveType;
  qtyDelta: number;
  balanceAfter: number;
  reference: string | null;
  note: string | null;
  createdAt: string;
}

export interface ReturnLineItemDTO {
  productId: string | null;
  productName: string;
  barcode: string | null;
  unit: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

export interface ReturnExchangeDTO {
  id: string;
  storeId: string;
  returnNo: string;
  type: "RETURN" | "EXCHANGE";
  originalInvoiceId: string | null;
  originalInvoiceNo: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string | null;
  returnedItems: ReturnLineItemDTO[];
  exchangedItems: ReturnLineItemDTO[];
  returnTotal: number;
  exchangeTotal: number;
  netAmount: number;
  settlementMode: string;
  reason: string | null;
  cashierName: string | null;
  createdAt: string;
}

export interface AuthUserDTO {
  userId: string;
  email: string;
  name: string;
  phone?: string | null;
  role: UserRole;
  storeId: string | null;
}

export interface StaffScannerDTO {
  id: string;
  code: string;
  secretToken: string;
  label: string;
  activeScreen: string;
  deviceName: string | null;
  lastPhoneSeenAt: string | null;
  phoneConnected: boolean;
}

export interface StaffMemberDTO {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  storeId: string | null;
  createdAt: string;
  updatedAt: string;
  scannerStation: StaffScannerDTO | null;
}

export interface ProductModifierDTO {
  name: string;
  price: number;
}

export interface DiningTableDTO {
  id: string;
  storeId: string;
  areaName: string;
  tableName: string;
  capacity: number;
  status: "VACANT" | "OCCUPIED" | "PRINTED";
  currentKotId: string | null;
  guestCount: number;
  notes: string | null;
  activeKot?: KitchenOrderDTO | null;
  activeKots?: KitchenOrderDTO[];
}

export interface KitchenOrderItemDTO {
  productId?: string | null;
  productName: string;
  unit: string;
  qty: number;
  unitPrice: number;
  gstRate: number;
  station?: string;
  modifiers?: string[];
  note?: string;
}

export interface KitchenOrderDTO {
  id: string;
  storeId: string;
  kotNo: string;
  tableId: string | null;
  tableName: string | null;
  orderType: "DINE_IN" | "TAKEAWAY" | "DELIVERY" | "ONLINE";
  channel: "COUNTER" | "SWIGGY" | "ZOMATO" | "WHATSAPP" | "DIRECT";
  station: string;
  status: "PREPARING" | "READY" | "SERVED" | "CANCELLED";
  customerName: string;
  customerPhone: string | null;
  deliveryAddress: string | null;
  items: KitchenOrderItemDTO[];
  subtotal: number;
  totalAmount: number;
  notes: string | null;
  guestCount?: number;
  mergedTableNames?: string[];
  invoiceId: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecipeIngredientDTO {
  id: string;
  storeId: string;
  finishedProductId: string;
  rawProductId: string;
  rawQtyPerUnit: number;
  unit: string;
  finishedProductName?: string;
  rawProductName?: string;
  rawStockQty?: number;
  rawCostPrice?: number;
}

export interface CouponDTO {
  id: string;
  storeId: string;
  code: string;
  title: string;
  discountType: "PERCENT" | "FLAT";
  discountValue: number;
  minOrderAmount: number;
  maxDiscount: number;
  isActive: boolean;
  usedCount: number;
  createdAt: string;
}

export interface ShiftRegisterDTO {
  id: string;
  storeId: string;
  openedBy: string;
  closedBy: string | null;
  openingCash: number;
  expectedCash: number;
  actualCash: number | null;
  variance: number | null;
  totalSales: number;
  totalCash: number;
  totalUpi: number;
  totalCard: number;
  totalCredit: number;
  totalExpenses: number;
  invoiceCount: number;
  status: "OPEN" | "CLOSED";
  notes: string | null;
  openedAt: string;
  closedAt: string | null;
}

export interface StoreReminderDTO {
  id: string;
  storeId: string | null;
  storeName?: string | null;
  title: string;
  message: string;
  type: "RENEWAL" | "PAYMENT_DUE" | "STOCK_EXPIRY" | "ANNOUNCEMENT" | "GENERAL" | string;
  dueAt: string | null;
  targetPhone: string | null;
  targetName: string | null;
  status: "PENDING" | "SENT" | "DONE" | "DISMISSED" | string;
  createdBy: string;
  createdAt: string;
}
