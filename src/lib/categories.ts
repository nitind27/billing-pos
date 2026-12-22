import type { StoreCategory } from "@prisma/client";
import type {
  BusinessCategoryDTO,
  BusinessCategoryFeatures,
  StoreDTO,
} from "@/types/pos";

export interface ResolvedCategoryFeatures {
  hasSizeColor: boolean;
  hasExpiryBatch: boolean;
  hasLooseWeight: boolean;
  hasSerialImei: boolean;
  hasKotTable: boolean;
  hasShortcodes: boolean;
  isServiceIndustry: boolean;
  enableTablesKot: boolean;
  enableKdsKitchen: boolean;
  enableOnlineOrders: boolean;
  enableRecipes: boolean;
  enableCrmLoyalty: boolean;
  enableShiftClose: boolean;
  enablePurchases: boolean;
  enableReturnExchange: boolean;
  enableCreditLedger: boolean;
  enableExpenses: boolean;
  enableVoiceBilling: boolean;
  enableBarcodeTags: boolean;
  barcodePrefix: string;
}

export interface CategoryMeta {
  key: StoreCategory;
  code: string;
  label: string;
  shortLabel: string;
  description: string;
  badgeColor: string;
  isPrimary: boolean;
  productCategories: string[];
  sizePresets: string[];
  unitPresets: string[];
  defaultHsn: string;
  defaultGstRate: number;
  features: ResolvedCategoryFeatures;
}

const SERVICE_UNITS = new Set([
  "service",
  "job",
  "hr",
  "night",
  "session",
  "visit",
  "appointment",
  "km",
]);

export function isServiceUnit(unit?: string | null): boolean {
  if (!unit) return false;
  return SERVICE_UNITS.has(unit.trim().toLowerCase());
}

export function normalizeCategoryFeatures(
  raw?: Partial<BusinessCategoryFeatures> | null,
  fallback?: Partial<BusinessCategoryFeatures> | null
): ResolvedCategoryFeatures {
  const f = raw ?? {};
  const fb = fallback ?? {};
  const kotFlag =
    f.enableTablesKot ??
    f.hasKotTable ??
    fb.enableTablesKot ??
    fb.hasKotTable ??
    false;

  return {
    hasSizeColor: Boolean(f.hasSizeColor ?? fb.hasSizeColor ?? false),
    hasExpiryBatch: Boolean(f.hasExpiryBatch ?? fb.hasExpiryBatch ?? false),
    hasLooseWeight: Boolean(f.hasLooseWeight ?? fb.hasLooseWeight ?? false),
    hasSerialImei: Boolean(f.hasSerialImei ?? fb.hasSerialImei ?? false),
    hasKotTable: Boolean(kotFlag),
    hasShortcodes: Boolean(f.hasShortcodes ?? fb.hasShortcodes ?? false),
    isServiceIndustry: Boolean(
      f.isServiceIndustry ?? fb.isServiceIndustry ?? false
    ),
    enableTablesKot: Boolean(kotFlag),
    enableKdsKitchen: Boolean(
      f.enableKdsKitchen ?? fb.enableKdsKitchen ?? kotFlag
    ),
    enableOnlineOrders: Boolean(
      f.enableOnlineOrders ?? fb.enableOnlineOrders ?? false
    ),
    enableRecipes: Boolean(f.enableRecipes ?? fb.enableRecipes ?? false),
    enableCrmLoyalty: Boolean(
      f.enableCrmLoyalty ?? fb.enableCrmLoyalty ?? true
    ),
    enableShiftClose: Boolean(
      f.enableShiftClose ?? fb.enableShiftClose ?? true
    ),
    enablePurchases: Boolean(f.enablePurchases ?? fb.enablePurchases ?? true),
    enableReturnExchange: Boolean(
      f.enableReturnExchange ?? fb.enableReturnExchange ?? true
    ),
    enableCreditLedger: Boolean(
      f.enableCreditLedger ?? fb.enableCreditLedger ?? true
    ),
    enableExpenses: Boolean(f.enableExpenses ?? fb.enableExpenses ?? true),
    enableVoiceBilling: Boolean(
      f.enableVoiceBilling ?? fb.enableVoiceBilling ?? true
    ),
    enableBarcodeTags: Boolean(
      f.enableBarcodeTags ?? fb.enableBarcodeTags ?? true
    ),
    barcodePrefix:
      String(f.barcodePrefix ?? fb.barcodePrefix ?? "890").slice(0, 6) || "890",
  };
}

export const DEFAULT_BUSINESS_CATEGORIES: CategoryMeta[] = [
  {
    key: "CLOTH_RETAIL",
    code: "CLOTH_RETAIL",
    label: "Clothing & Apparel Retail",
    shortLabel: "Clothing Retail",
    description:
      "Garment shops, boutiques, ethnic wear & fashion showrooms with size/color variants, GST slabs, exchange & hang-tag barcodes.",
    badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
    isPrimary: true,
    productCategories: [
      "Shirts",
      "T-Shirts",
      "Jeans",
      "Trousers",
      "Kurtas",
      "Sarees",
      "Kids Wear",
      "Winter Wear",
      "Accessories",
    ],
    sizePresets: [
      "XS",
      "S",
      "M",
      "L",
      "XL",
      "XXL",
      "28",
      "30",
      "32",
      "34",
      "36",
      "Free Size",
    ],
    unitPresets: ["pcs", "set", "pair", "mtr"],
    defaultHsn: "6205",
    defaultGstRate: 5,
    features: normalizeCategoryFeatures({
      hasSizeColor: true,
      hasExpiryBatch: false,
      hasLooseWeight: false,
      hasSerialImei: false,
      hasKotTable: false,
      hasShortcodes: false,
      isServiceIndustry: false,
      enableTablesKot: false,
      enableKdsKitchen: false,
      enableOnlineOrders: false,
      enableRecipes: false,
      enableCrmLoyalty: true,
      enableShiftClose: true,
      enablePurchases: true,
      enableReturnExchange: true,
      enableCreditLedger: false,
      enableExpenses: false,
      enableVoiceBilling: true,
      enableBarcodeTags: true,
      barcodePrefix: "200",
    }),
  },
  {
    key: "GROCERY",
    code: "GROCERY",
    label: "Grocery & Kirana Supermarket",
    shortLabel: "Grocery / Kirana",
    description:
      "Supermarkets & kirana stores with packaged FMCG barcode scan, loose weight billing, expiry & MRP savings.",
    badgeColor: "bg-amber-50 text-amber-800 border-amber-200",
    isPrimary: true,
    productCategories: [
      "Staples & Grains",
      "Dairy & Bakery",
      "Cooking Oil & Ghee",
      "Snacks & Noodles",
      "Beverages",
      "Personal Care",
      "Household",
      "Spices & Masala",
    ],
    sizePresets: [
      "50g",
      "100g",
      "200g",
      "500g",
      "1kg",
      "5kg",
      "250ml",
      "500ml",
      "1L",
      "per kg",
    ],
    unitPresets: ["pcs", "pack", "kg", "g", "ltr", "ml", "box", "dozen"],
    defaultHsn: "2106",
    defaultGstRate: 5,
    features: normalizeCategoryFeatures({
      hasSizeColor: false,
      hasExpiryBatch: true,
      hasLooseWeight: true,
      hasSerialImei: false,
      hasKotTable: false,
      hasShortcodes: false,
      isServiceIndustry: false,
      enableTablesKot: false,
      enableKdsKitchen: false,
      enableOnlineOrders: false,
      enableRecipes: false,
      enableCrmLoyalty: false,
      enableShiftClose: true,
      enablePurchases: true,
      enableReturnExchange: true,
      enableCreditLedger: true,
      enableExpenses: true,
      enableVoiceBilling: true,
      enableBarcodeTags: true,
      barcodePrefix: "890",
    }),
  },
  {
    key: "GENERAL",
    code: "RESTAURANT_CAFE",
    label: "Restaurant, Cafe & Cloud Kitchen",
    shortLabel: "Cafe / Restaurant",
    description:
      "Petpooja-style dining tables, KDS kitchen stations, Swiggy/Zomato/WhatsApp orders, recipes & raw material auto-deduction.",
    badgeColor: "bg-orange-50 text-orange-700 border-orange-200",
    isPrimary: true,
    productCategories: [
      "Starters & Snacks",
      "Main Course",
      "Breads & Rice",
      "Fast Food & Pizza",
      "Tea, Coffee & Shakes",
      "Desserts & Ice Cream",
      "Combos & Thali",
      "Raw Ingredients",
    ],
    sizePresets: [
      "Half",
      "Full",
      "Regular",
      "Medium",
      "Large",
      "Family Pack",
      "Parcel",
    ],
    unitPresets: ["plate", "cup", "pcs", "bowl", "box", "combo", "kg", "ltr"],
    defaultHsn: "9963",
    defaultGstRate: 5,
    features: normalizeCategoryFeatures({
      hasSizeColor: true,
      hasExpiryBatch: false,
      hasLooseWeight: false,
      hasSerialImei: false,
      hasKotTable: true,
      hasShortcodes: true,
      isServiceIndustry: false,
      enableTablesKot: true,
      enableKdsKitchen: true,
      enableOnlineOrders: true,
      enableRecipes: true,
      enableCrmLoyalty: false,
      enableShiftClose: true,
      enablePurchases: false,
      enableReturnExchange: false,
      enableCreditLedger: false,
      enableExpenses: false,
      enableVoiceBilling: true,
      enableBarcodeTags: false,
      barcodePrefix: "200",
    }),
  },
  {
    key: "GENERAL",
    code: "HOTEL_RESORT",
    label: "Hotel, Lodge & Hospitality",
    shortLabel: "Hotel & Rooms",
    description:
      "Hotels, resorts & guest houses with room/table KOT billing, kitchen KDS, room service/online bookings, pantry BOM & corporate GST.",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200",
    isPrimary: true,
    productCategories: [
      "Room Stay & Tariff",
      "Room Service Food",
      "Restaurant & Dining",
      "Banquet & Hall",
      "Laundry & Housekeeping",
      "Spa & Amenities",
      "Travel & Cab Desk",
      "Pantry Raw Material",
    ],
    sizePresets: [
      "Standard AC",
      "Deluxe",
      "Suite",
      "Half Plate",
      "Full Plate",
      "Full Day",
    ],
    unitPresets: ["night", "service", "plate", "hr", "pcs", "kg"],
    defaultHsn: "9963",
    defaultGstRate: 12,
    features: normalizeCategoryFeatures({
      hasSizeColor: true,
      hasExpiryBatch: false,
      hasLooseWeight: false,
      hasSerialImei: false,
      hasKotTable: true,
      hasShortcodes: true,
      isServiceIndustry: true,
      enableTablesKot: true,
      enableKdsKitchen: true,
      enableOnlineOrders: true,
      enableRecipes: true,
      enableCrmLoyalty: false,
      enableShiftClose: true,
      enablePurchases: false,
      enableReturnExchange: false,
      enableCreditLedger: false,
      enableExpenses: false,
      enableVoiceBilling: true,
      enableBarcodeTags: false,
      barcodePrefix: "200",
    }),
  },
  {
    key: "GENERAL",
    code: "SWEET_SHOP",
    label: "Sweet Shop & Bakery (Mithai)",
    shortLabel: "Mithai & Bakery",
    description:
      "Mithai shops, namkeen & bakeries with weight/box presets, tray packs, expiry dates, recipes & party orders.",
    badgeColor: "bg-amber-50 text-amber-800 border-amber-200",
    isPrimary: false,
    productCategories: [
      "Desi Ghee Sweets",
      "Dry Fruit Mithai",
      "Bengali Sweets",
      "Namkeen & Farsan",
      "Cakes & Pastries",
      "Cookies & Biscuits",
      "Gift Hampers",
      "Beverages & Lassi",
    ],
    sizePresets: [
      "100g",
      "250g",
      "500g",
      "1kg",
      "Box 500g",
      "Box 1kg",
      "1 Piece",
      "Gift Tray",
    ],
    unitPresets: ["kg", "g", "box", "pcs", "tray", "pack"],
    defaultHsn: "2106",
    defaultGstRate: 5,
    features: normalizeCategoryFeatures({
      hasSizeColor: false,
      hasExpiryBatch: true,
      hasLooseWeight: true,
      hasSerialImei: false,
      hasKotTable: false,
      hasShortcodes: true,
      isServiceIndustry: false,
      enableTablesKot: false,
      enableKdsKitchen: false,
      enableOnlineOrders: true,
      enableRecipes: true,
      enableCrmLoyalty: false,
      enableShiftClose: true,
      enablePurchases: false,
      enableReturnExchange: false,
      enableCreditLedger: false,
      enableExpenses: false,
      enableVoiceBilling: true,
      enableBarcodeTags: true,
      barcodePrefix: "890",
    }),
  },
  {
    key: "GENERAL",
    code: "MEDICAL_PHARMA",
    label: "Pharmacy & Medical Store",
    shortLabel: "Medical Store",
    description:
      "Chemist & medical shops with batch number, expiry alerts, strips/bottles/syrup units & HSN tax billing.",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200",
    isPrimary: false,
    productCategories: [
      "Tablets & Capsules",
      "Syrups & Drops",
      "Injections & IV",
      "Ointments & Creams",
      "Baby Care & Nutrition",
      "Surgical & First Aid",
      "Ayurvedic & OTC",
    ],
    sizePresets: [
      "10 Tabs",
      "15 Tabs",
      "60ml",
      "100ml",
      "200ml",
      "1 Strip",
      "1 Bottle",
    ],
    unitPresets: ["strip", "tab", "btl", "pcs", "box", "tube"],
    defaultHsn: "3004",
    defaultGstRate: 12,
    features: normalizeCategoryFeatures({
      hasSizeColor: false,
      hasExpiryBatch: true,
      hasLooseWeight: false,
      hasSerialImei: false,
      hasKotTable: false,
      hasShortcodes: false,
      isServiceIndustry: false,
      enableTablesKot: false,
      enableKdsKitchen: false,
      enableOnlineOrders: false,
      enableRecipes: false,
      enableCrmLoyalty: false,
      enableShiftClose: true,
      enablePurchases: true,
      enableReturnExchange: true,
      enableCreditLedger: false,
      enableExpenses: false,
      enableVoiceBilling: true,
      enableBarcodeTags: true,
      barcodePrefix: "890",
    }),
  },
  {
    key: "GENERAL",
    code: "ELECTRONICS",
    label: "Electronics & Mobile Showroom",
    shortLabel: "Electronics",
    description:
      "Mobile, appliance & accessory stores with serial/IMEI tracking, 18%/28% GST slabs & warranty invoice printing.",
    badgeColor: "bg-indigo-50 text-indigo-700 border-indigo-200",
    isPrimary: false,
    productCategories: [
      "Smartphones",
      "Chargers & Cables",
      "Earphones & Audio",
      "Home Appliances",
      "Computer & Peripherals",
      "Batteries & Inverters",
      "Mobile Covers & Glass",
    ],
    sizePresets: [
      "Standard",
      "64GB",
      "128GB",
      "256GB",
      "1 Yr Warranty",
      "6 Mo Warranty",
    ],
    unitPresets: ["pcs", "box", "set", "pair"],
    defaultHsn: "8517",
    defaultGstRate: 18,
    features: normalizeCategoryFeatures({
      hasSizeColor: true,
      hasExpiryBatch: false,
      hasLooseWeight: false,
      hasSerialImei: true,
      hasKotTable: false,
      hasShortcodes: false,
      isServiceIndustry: false,
      enableTablesKot: false,
      enableKdsKitchen: false,
      enableOnlineOrders: false,
      enableRecipes: false,
      enableCrmLoyalty: true,
      enableShiftClose: true,
      enablePurchases: true,
      enableReturnExchange: true,
      enableCreditLedger: true,
      enableExpenses: true,
      enableVoiceBilling: true,
      enableBarcodeTags: true,
      barcodePrefix: "890",
    }),
  },
  {
    key: "GENERAL",
    code: "SALON_SPA",
    label: "Salon, Spa & Beauty Studio",
    shortLabel: "Salon & Spa",
    description:
      "Salons, parlours & wellness studios with chair/station queue, appointments, service items, consumables BOM & loyalty points.",
    badgeColor: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200",
    isPrimary: false,
    productCategories: [
      "Haircut & Styling",
      "Beard & Shave",
      "Facial & Cleanup",
      "Massage & Spa",
      "Bridal & Makeup",
      "Manicure & Pedicure",
      "Retail Cosmetics",
      "Salon Consumables",
    ],
    sizePresets: ["Basic", "Premium", "Bridal", "30 Min", "60 Min", "90 Min"],
    unitPresets: ["service", "session", "hr", "pcs", "pack"],
    defaultHsn: "9997",
    defaultGstRate: 18,
    features: normalizeCategoryFeatures({
      hasSizeColor: false,
      hasExpiryBatch: true,
      hasLooseWeight: false,
      hasSerialImei: false,
      hasKotTable: true,
      hasShortcodes: true,
      isServiceIndustry: true,
      enableTablesKot: true,
      enableKdsKitchen: true,
      enableOnlineOrders: true,
      enableRecipes: true,
      enableCrmLoyalty: true,
      enableShiftClose: true,
      enablePurchases: false,
      enableReturnExchange: false,
      enableCreditLedger: false,
      enableExpenses: false,
      enableVoiceBilling: true,
      enableBarcodeTags: false,
      barcodePrefix: "200",
    }),
  },
  {
    key: "GENERAL",
    code: "REPAIR_SERVICE",
    label: "Repair, Garage & Service Center",
    shortLabel: "Repair & Service",
    description:
      "Mobile, laptop, AC & auto workshops with service bays, job-card queue, spare parts consumption, serial/IMEI & estimates.",
    badgeColor: "bg-cyan-50 text-cyan-800 border-cyan-200",
    isPrimary: false,
    productCategories: [
      "Inspection & Diagnosis",
      "Labor & Service",
      "Spare Parts",
      "AMC & Warranty",
      "Batteries & Tyres",
      "Accessories",
    ],
    sizePresets: ["Standard Job", "Express", "Full Service", "6 Mo Warranty"],
    unitPresets: ["job", "service", "hr", "pcs", "set", "ltr"],
    defaultHsn: "9987",
    defaultGstRate: 18,
    features: normalizeCategoryFeatures({
      hasSizeColor: false,
      hasExpiryBatch: false,
      hasLooseWeight: false,
      hasSerialImei: true,
      hasKotTable: true,
      hasShortcodes: true,
      isServiceIndustry: true,
      enableTablesKot: true,
      enableKdsKitchen: true,
      enableOnlineOrders: true,
      enableRecipes: true,
      enableCrmLoyalty: false,
      enableShiftClose: true,
      enablePurchases: true,
      enableReturnExchange: true,
      enableCreditLedger: false,
      enableExpenses: false,
      enableVoiceBilling: true,
      enableBarcodeTags: true,
      barcodePrefix: "200",
    }),
  },
  {
    key: "GENERAL",
    code: "HARDWARE_PAINT",
    label: "Hardware, Paint & Sanitary",
    shortLabel: "Hardware & Paint",
    description:
      "Building material, electrical, plumbing & paint dealers with litre/kg/ft units, loose weight & contractor estimates.",
    badgeColor: "bg-sky-50 text-sky-700 border-sky-200",
    isPrimary: false,
    productCategories: [
      "Paints & Primers",
      "Pipes & Fittings",
      "Electricals & Wires",
      "Fasteners & Tools",
      "Sanitaryware",
      "Tiles & Adhesives",
    ],
    sizePresets: [
      "1L",
      "4L",
      "10L",
      "20L",
      "1/2 inch",
      "1 inch",
      "50kg",
      "Standard",
    ],
    unitPresets: ["pcs", "ltr", "kg", "ft", "mtr", "box", "bag"],
    defaultHsn: "3208",
    defaultGstRate: 18,
    features: normalizeCategoryFeatures({
      hasSizeColor: true,
      hasExpiryBatch: false,
      hasLooseWeight: true,
      hasSerialImei: false,
      hasKotTable: false,
      hasShortcodes: false,
      isServiceIndustry: false,
      enableTablesKot: false,
      enableKdsKitchen: false,
      enableOnlineOrders: false,
      enableRecipes: false,
      enableCrmLoyalty: true,
      enableShiftClose: true,
      enablePurchases: true,
      enableReturnExchange: true,
      enableCreditLedger: true,
      enableExpenses: true,
      enableVoiceBilling: true,
      enableBarcodeTags: true,
      barcodePrefix: "890",
    }),
  },
  {
    key: "GENERAL",
    code: "GENERAL",
    label: "General Retail & Multi-Service Store",
    shortLabel: "General Retail",
    description:
      "Multi-purpose retail counter with barcode scan, GST invoice, estimates & UPI QR payments. Enable any module from Super Admin.",
    badgeColor: "bg-slate-100 text-slate-700 border-slate-200",
    isPrimary: false,
    productCategories: [
      "General",
      "Electronics",
      "Stationery",
      "Gift Items",
      "Cosmetics",
      "Services",
    ],
    sizePresets: ["Standard", "Small", "Medium", "Large"],
    unitPresets: ["pcs", "pack", "box", "set", "kg", "ltr", "service"],
    defaultHsn: "9999",
    defaultGstRate: 18,
    features: normalizeCategoryFeatures({
      hasSizeColor: true,
      hasExpiryBatch: false,
      hasLooseWeight: true,
      hasSerialImei: false,
      hasKotTable: false,
      hasShortcodes: false,
      isServiceIndustry: false,
      enableTablesKot: false,
      enableKdsKitchen: false,
      enableOnlineOrders: false,
      enableRecipes: false,
      enableCrmLoyalty: true,
      enableShiftClose: true,
      enablePurchases: true,
      enableReturnExchange: true,
      enableCreditLedger: true,
      enableExpenses: true,
      enableVoiceBilling: true,
      enableBarcodeTags: true,
      barcodePrefix: "890",
    }),
  },
];

export const STORE_CATEGORIES: Record<StoreCategory, CategoryMeta> = {
  CLOTH_RETAIL: DEFAULT_BUSINESS_CATEGORIES[0],
  GROCERY: DEFAULT_BUSINESS_CATEGORIES[1],
  GENERAL:
    DEFAULT_BUSINESS_CATEGORIES.find((c) => c.code === "GENERAL") ??
    DEFAULT_BUSINESS_CATEGORIES[DEFAULT_BUSINESS_CATEGORIES.length - 1],
};

export function resolveStoreCategoryMeta(
  store: Pick<StoreDTO, "category" | "businessCategoryCode"> & {
    categoryFeatures?: BusinessCategoryFeatures;
    featureOverrides?: Partial<BusinessCategoryFeatures> | null;
  },
  dynamicList?: BusinessCategoryDTO[]
): CategoryMeta {
  const code = store.businessCategoryCode?.trim();
  const presetFallback =
    (code && DEFAULT_BUSINESS_CATEGORIES.find((c) => c.code === code)) ||
    STORE_CATEGORIES[store.category] ||
    STORE_CATEGORIES.GENERAL;

  const mergeOverrides = (base: ResolvedCategoryFeatures): ResolvedCategoryFeatures => {
    if (store.categoryFeatures) {
      return normalizeCategoryFeatures(store.categoryFeatures, base);
    }
    if (store.featureOverrides) {
      return normalizeCategoryFeatures(store.featureOverrides, base);
    }
    return base;
  };

  if (code && dynamicList && dynamicList.length > 0) {
    const dyn = dynamicList.find((c) => c.code === code);
    if (dyn) {
      const catFeatures = normalizeCategoryFeatures(
        dyn.features,
        presetFallback.features
      );
      return {
        key: store.category,
        code: dyn.code,
        label: dyn.name,
        shortLabel: dyn.shortLabel,
        description: dyn.description ?? "",
        badgeColor: dyn.badgeColor,
        isPrimary: true,
        productCategories:
          dyn.productCategories.length > 0
            ? dyn.productCategories
            : ["General"],
        sizePresets:
          dyn.sizePresets.length > 0 ? dyn.sizePresets : ["Standard"],
        unitPresets: dyn.unitPresets.length > 0 ? dyn.unitPresets : ["pcs"],
        defaultHsn: dyn.defaultHsn || "2106",
        defaultGstRate: dyn.defaultGstRate,
        features: mergeOverrides(catFeatures),
      };
    }
  }

  return {
    ...presetFallback,
    features: mergeOverrides(presetFallback.features),
  };
}

export function getVerticalTerminology(catMeta: CategoryMeta) {
  const code = catMeta.code;
  const isHospitality =
    code === "HOTEL_RESORT" || code === "RESTAURANT_CAFE";
  const isServiceJob =
    catMeta.features.isServiceIndustry && !isHospitality;
  const showStockAlerts =
    catMeta.features.hasExpiryBatch ||
    (!catMeta.features.isServiceIndustry && !isHospitality);

  return {
    posBillNavLabel:
      code === "RESTAURANT_CAFE"
        ? "New Order"
        : code === "HOTEL_RESORT"
        ? "Room / Bill"
        : isServiceJob
        ? "New Job Bill"
        : "POS Bill",
    catalogNavLabel:
      code === "RESTAURANT_CAFE"
        ? "Menu Items"
        : code === "HOTEL_RESORT"
        ? "Rooms & Menu"
        : code === "SALON_SPA"
        ? "Services"
        : code === "REPAIR_SERVICE"
        ? "Parts & Jobs"
        : code === "MEDICAL_PHARMA"
        ? "Medicines"
        : code === "SWEET_SHOP"
        ? "Mithai & Menu"
        : code === "CLOTH_RETAIL"
        ? "Garments"
        : code === "GROCERY"
        ? "Grocery"
        : "Catalog",
    billsNavLabel:
      code === "RESTAURANT_CAFE"
        ? "Order Bills"
        : code === "HOTEL_RESORT"
        ? "Room Folios"
        : isServiceJob
        ? "Job Bills"
        : "Bills",
    showStockAlerts,
    tablesNavLabel: isServiceJob
      ? code === "SALON_SPA"
        ? "Chairs / Stations"
        : "Service Bays"
      : code === "HOTEL_RESORT"
      ? "Rooms & Tables"
      : "Tables",
    tablesStageTitle: isServiceJob
      ? "Stations / Bays & Job Tickets"
      : code === "HOTEL_RESORT"
      ? "Rooms, Tables & KOT"
      : "Tables & Floor Plan",
    tablesStageDesc: isServiceJob
      ? "Assign chairs/bays, track active service tickets & 1-click settle"
      : "Dine-in areas / rooms, running KOTs, transfer & 1-click settle",
    kdsNavLabel: isServiceJob ? "Job Queue" : "Kitchen (KDS)",
    kdsStageTitle: isServiceJob ? "Service Job Queue" : "Kitchen Display (KDS)",
    kdsStageDesc: isServiceJob
      ? "Technician / stylist queue: In Progress, Ready & Completed"
      : "Station-wise KOT queue: Preparing, Ready & Served",
    ordersNavLabel: isServiceJob ? "Bookings" : "Online Orders",
    ordersStageTitle: isServiceJob
      ? "Appointments & WhatsApp Jobs"
      : "Swiggy / Zomato / Online",
    ordersStageDesc: isServiceJob
      ? "Book WhatsApp / walk-in appointments -> 1-click invoice"
      : "Omnichannel order intake -> 1-click tax bill",
    recipesNavLabel: isServiceJob ? "Parts / BOM" : "Recipes",
    recipesStageTitle: isServiceJob
      ? "Spare Parts & Consumables BOM"
      : "Recipes & Raw Material",
    recipesStageDesc: isServiceJob
      ? "Auto-deduct consumables & spare parts on service bill"
      : "Food cost %, BOM & auto raw stock deduction",
    kotActionLabel: isServiceJob ? "Job Ticket" : "KOT",
    dineInModeLabel:
      code === "HOTEL_RESORT"
        ? "Room / Dine-In"
        : isServiceJob
        ? "Bay / Chair"
        : "Dine-In",
  };
}
