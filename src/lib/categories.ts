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
  allowWebAccess: boolean;
  allowMobileAccess: boolean;
  allowDesktopAccess: boolean;
  barcodePrefix: string;
  customUnits?: string[];
  customCategories?: string[];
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
  "test",
  "report",
  "month",
  "pass",
]);

export function isServiceUnit(unit?: string | null): boolean {
  if (!unit) return false;
  return SERVICE_UNITS.has(unit.trim().toLowerCase());
}

const WEIGHT_MEASURE_UNITS = new Set([
  "kg",
  "g",
  "gm",
  "gram",
  "grams",
  "ltr",
  "l",
  "liter",
  "litre",
  "ml",
  "ft",
  "mtr",
  "meter",
  "quintal",
  "ton",
]);

const DISCRETE_COUNT_UNITS = new Set([
  "pcs",
  "pc",
  "piece",
  "pieces",
  "box",
  "boxes",
  "pack",
  "packs",
  "packet",
  "packets",
  "bottle",
  "bottles",
  "pouch",
  "pouches",
  "can",
  "cans",
  "jar",
  "jars",
  "tin",
  "carton",
  "cartons",
  "dozen",
  "tray",
  "trays",
  "pair",
  "pairs",
  "set",
  "sets",
  "roll",
  "rolls",
  "bar",
  "bars",
  "unit",
  "units",
  "tab",
  "strip",
  "sachet",
  "cup",
  "plate",
  "bowl",
  "serving",
  "glass",
  "ream",
  "reams",
  "sheet",
  "sheets",
  "page",
  "pages",
  "book",
  "books",
  "pad",
  "pads",
  "bundle",
  "kit",
]);

export function isWeightUnit(unit?: string | null): boolean {
  if (!unit) return false;
  return WEIGHT_MEASURE_UNITS.has(unit.trim().toLowerCase());
}

export function isProductWeightSold(
  unit?: string | null,
  allowDecimalQty?: boolean | null
): boolean {
  if (isWeightUnit(unit)) return true;
  if (unit && DISCRETE_COUNT_UNITS.has(unit.trim().toLowerCase())) {
    return false;
  }
  return Boolean(allowDecimalQty);
}

export function normalizeCustomUnits(raw?: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = String(item ?? "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\-_./ ]/g, "")
      .slice(0, 20);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export function normalizeCustomCategories(raw?: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = String(item ?? "")
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 32);
    const key = clean.toLowerCase();
    if (clean && !seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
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
    allowWebAccess: Boolean(
      f.allowWebAccess ?? fb.allowWebAccess ?? true
    ),
    allowMobileAccess: Boolean(
      f.allowMobileAccess ?? fb.allowMobileAccess ?? true
    ),
    allowDesktopAccess: Boolean(
      f.allowDesktopAccess ?? fb.allowDesktopAccess ?? true
    ),
    barcodePrefix:
      String(f.barcodePrefix ?? fb.barcodePrefix ?? "890").slice(0, 6) || "890",
    customUnits: normalizeCustomUnits(f.customUnits ?? fb.customUnits),
    customCategories: normalizeCustomCategories(
      f.customCategories ?? fb.customCategories
    ),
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
    unitPresets: ["pcs", "pack", "kg", "g", "ltr", "ml", "box", "dozen", "tin", "jar"],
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
      "Roti & Chapati",
      "Dal & Rice",
      "Sabzi & Main Course",
      "Fixed Thali & Combos",
      "Starters & Snacks",
      "Tea, Coffee & Drinks",
      "Fast Food & Chinese",
      "Desserts & Sweets",
    ],
    sizePresets: [
      "Fixed Thali",
      "Half Plate",
      "Full Plate",
      "1 Piece",
      "Combo Meal",
      "Regular",
      "Single Cup",
      "Family Pack",
      "Parcel",
    ],
    unitPresets: ["pcs", "plate", "half", "full", "thali", "combo", "bowl", "cup", "glass", "box"],
    defaultHsn: "9963",
    defaultGstRate: 5,
    features: normalizeCategoryFeatures({
      hasSizeColor: false,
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
      enablePurchases: true,
      enableReturnExchange: false,
      enableCreditLedger: false,
      enableExpenses: true,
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
      hasSizeColor: false,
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
      enableCrmLoyalty: false,
      enableShiftClose: true,
      enablePurchases: true,
      enableReturnExchange: true,
      enableCreditLedger: true,
      enableExpenses: false,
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
    code: "CLINIC_LAB",
    label: "Clinic, Doctor OPD & Pathology Lab",
    shortLabel: "Clinic & Lab",
    description:
      "Clinics, dental & diagnostic labs with OPD room/token queue, sample tracking, 0% GST healthcare exempt bills & appointments.",
    badgeColor: "bg-teal-50 text-teal-800 border-teal-200",
    isPrimary: false,
    productCategories: [
      "OPD Consultation",
      "Blood & Pathology Tests",
      "X-Ray & Ultrasound",
      "Health Packages",
      "Dental & Procedures",
      "Vaccination & Care",
    ],
    sizePresets: ["Normal", "Urgent / Stat", "Fasting", "Full Package"],
    unitPresets: ["visit", "test", "session", "report", "pcs"],
    defaultHsn: "9993",
    defaultGstRate: 0,
    features: normalizeCategoryFeatures({
      hasSizeColor: false,
      hasExpiryBatch: false,
      hasLooseWeight: false,
      hasSerialImei: false,
      hasKotTable: true,
      hasShortcodes: true,
      isServiceIndustry: true,
      enableTablesKot: true,
      enableKdsKitchen: true,
      enableOnlineOrders: true,
      enableRecipes: false,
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
    code: "FITNESS_GYM",
    label: "Gym, Fitness & Yoga Studio",
    shortLabel: "Gym & Fitness",
    description:
      "Fitness centers, crossfit & yoga clubs with membership expiry reminders, personal training passes, CRM renewals & supplements.",
    badgeColor: "bg-lime-50 text-lime-800 border-lime-200",
    isPrimary: false,
    productCategories: [
      "Monthly Membership",
      "Quarterly / Annual Plan",
      "Personal Training",
      "Yoga & Zumba",
      "Protein & Supplements",
      "Locker & Merchandise",
    ],
    sizePresets: ["1 Month", "3 Months", "6 Months", "1 Year", "1 Session"],
    unitPresets: ["month", "session", "pass", "pcs", "kg"],
    defaultHsn: "9997",
    defaultGstRate: 18,
    features: normalizeCategoryFeatures({
      hasSizeColor: false,
      hasExpiryBatch: true,
      hasLooseWeight: false,
      hasSerialImei: false,
      hasKotTable: false,
      hasShortcodes: true,
      isServiceIndustry: true,
      enableTablesKot: false,
      enableKdsKitchen: false,
      enableOnlineOrders: true,
      enableRecipes: false,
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
    code: "JEWELLERY",
    label: "Jewellery, Gold, Silver & Imitation",
    shortLabel: "Jewellery",
    description:
      "Jewellery showrooms with 3% GST default, decimal gram weights, making charges, hallmark barcode tags, exchange & scheme ledger.",
    badgeColor: "bg-yellow-50 text-yellow-800 border-yellow-200",
    isPrimary: false,
    productCategories: [
      "22K Gold Jewellery",
      "18K Diamond Jewellery",
      "925 Silver Articles",
      "Imitation & Bridal",
      "Making Charges",
      "Coins & Bullion",
    ],
    sizePresets: ["18K", "22K", "24K", "925 Silver", "Bridal Set", "Free Size"],
    unitPresets: ["gm", "pcs", "set", "pair"],
    defaultHsn: "7113",
    defaultGstRate: 3,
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
      enableCrmLoyalty: false,
      enableShiftClose: true,
      enablePurchases: true,
      enableReturnExchange: true,
      enableCreditLedger: true,
      enableExpenses: false,
      enableVoiceBilling: true,
      enableBarcodeTags: true,
      barcodePrefix: "711",
    }),
  },
  {
    key: "GENERAL",
    code: "LAUNDRY_DRYCLEAN",
    label: "Laundry & Dry Cleaning Service",
    shortLabel: "Laundry & Care",
    description:
      "Dry cleaners & laundromats with garment racks/bins, wash & steam-press queue, pickup/delivery orders & tag printing.",
    badgeColor: "bg-cyan-50 text-cyan-800 border-cyan-200",
    isPrimary: false,
    productCategories: [
      "Dry Cleaning",
      "Steam Iron / Press",
      "Wash & Fold (Kg)",
      "Saree & Bridal Care",
      "Carpet & Curtain Wash",
      "Shoe & Bag Spa",
    ],
    sizePresets: ["Regular", "Express 24h", "Same Day", "Heavy Care"],
    unitPresets: ["pcs", "kg", "pair", "service", "pack"],
    defaultHsn: "9997",
    defaultGstRate: 18,
    features: normalizeCategoryFeatures({
      hasSizeColor: false,
      hasExpiryBatch: false,
      hasLooseWeight: true,
      hasSerialImei: false,
      hasKotTable: true,
      hasShortcodes: true,
      isServiceIndustry: true,
      enableTablesKot: true,
      enableKdsKitchen: true,
      enableOnlineOrders: true,
      enableRecipes: false,
      enableCrmLoyalty: false,
      enableShiftClose: true,
      enablePurchases: false,
      enableReturnExchange: false,
      enableCreditLedger: false,
      enableExpenses: false,
      enableVoiceBilling: true,
      enableBarcodeTags: true,
      barcodePrefix: "200",
    }),
  },
  {
    key: "GENERAL",
    code: "STATIONERY",
    label: "Stationery, Books & Office Supplies",
    shortLabel: "Stationery & Books",
    description:
      "Book depots & stationery stores with printed books (0% GST), notebooks, loose A4 sheets/reams, pack-to-piece pen/pencil breakup, barcode scan & school book-set billing.",
    badgeColor: "bg-sky-50 text-sky-800 border-sky-200",
    isPrimary: false,
    productCategories: [
      "Printed Books & Guides",
      "Notebooks & Registers",
      "Pens & Markers",
      "Pencils, Erasers & Geometry",
      "A4 Paper, Sheets & Chart",
      "Staplers, Clips & Desk",
      "Files, Folders & Tape",
      "Art & Craft Supplies",
      "School Bags & Exam Kits",
    ],
    sizePresets: [
      "Standard",
      "A4 (Single Line)",
      "A4 (Unruled)",
      "A5 Diary",
      "Long Book (172 Pgs)",
      "Long Book (300 Pgs)",
      "4-Line / Graph",
      "70 GSM / 500 Sheets",
      "0.5mm / 0.7mm",
      "100 Pages",
      "Paperback",
    ],
    unitPresets: ["pcs", "book", "pack", "box", "ream", "sheet", "set", "dozen", "pad", "roll"],
    defaultHsn: "4820",
    defaultGstRate: 12,
    features: normalizeCategoryFeatures({
      hasSizeColor: false,
      hasExpiryBatch: false,
      hasLooseWeight: false,
      hasSerialImei: false,
      hasKotTable: false,
      hasShortcodes: true,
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
    unitPresets: ["pcs", "pack", "box", "set", "kg", "ltr", "tin", "jar", "service"],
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

export type ClientPlatform = "WEB" | "MOBILE" | "DESKTOP";

export function normalizeClientPlatform(raw?: unknown): ClientPlatform {
  const clean = String(raw ?? "").trim().toUpperCase();
  if (clean === "MOBILE" || clean === "APP" || clean === "ANDROID" || clean === "IOS") {
    return "MOBILE";
  }
  if (clean === "DESKTOP" || clean === "PC" || clean === "TAURI" || clean === "WINDOWS") {
    return "DESKTOP";
  }
  return "WEB";
}

export function getPlatformAccessBlockReason(
  features: Partial<BusinessCategoryFeatures> | null | undefined,
  platform: ClientPlatform
): string | null {
  if (!features) return null;
  if (platform === "MOBILE" && features.allowMobileAccess === false) {
    return "Mobile App access is disabled for this store. Contact Super Admin.";
  }
  if (platform === "DESKTOP" && features.allowDesktopAccess === false) {
    return "Desktop Software access is disabled for this store. Contact Super Admin.";
  }
  if (platform === "WEB" && features.allowWebAccess === false) {
    return "Web POS access is disabled for this store. Contact Super Admin.";
  }
  return null;
}

export function getStarterTablesForCategory(code: string) {
  const c = code.trim().toUpperCase();
  if (c === "HOTEL_RESORT") {
    return [
      { areaName: "Rooms & Suites", tableName: "Room 101", capacity: 2 },
      { areaName: "Rooms & Suites", tableName: "Room 102", capacity: 2 },
      { areaName: "Rooms & Suites", tableName: "Suite 201", capacity: 4 },
      { areaName: "Restaurant", tableName: "T1", capacity: 4 },
      { areaName: "Restaurant", tableName: "T2", capacity: 4 },
    ];
  }
  if (c === "SALON_SPA") {
    return [
      { areaName: "Hair Studio", tableName: "Chair 1", capacity: 1 },
      { areaName: "Hair Studio", tableName: "Chair 2", capacity: 1 },
      { areaName: "Hair Studio", tableName: "Chair 3", capacity: 1 },
      { areaName: "Spa Cabins", tableName: "Cabin 1", capacity: 2 },
      { areaName: "Spa Cabins", tableName: "Cabin 2", capacity: 2 },
    ];
  }
  if (c === "REPAIR_SERVICE") {
    return [
      { areaName: "Service Floor", tableName: "Bay 1", capacity: 1 },
      { areaName: "Service Floor", tableName: "Bay 2", capacity: 1 },
      { areaName: "Service Floor", tableName: "Bay 3", capacity: 1 },
      { areaName: "Express Desk", tableName: "Desk 1", capacity: 1 },
    ];
  }
  if (c === "CLINIC_LAB") {
    return [
      { areaName: "OPD Wing", tableName: "OPD Room 1", capacity: 2 },
      { areaName: "OPD Wing", tableName: "OPD Room 2", capacity: 2 },
      { areaName: "Pathology", tableName: "Sample Desk", capacity: 2 },
    ];
  }
  if (c === "LAUNDRY_DRYCLEAN") {
    return [
      { areaName: "Sorting Racks", tableName: "Rack A1", capacity: 10 },
      { areaName: "Sorting Racks", tableName: "Rack A2", capacity: 10 },
      { areaName: "Finishing", tableName: "Press Desk", capacity: 10 },
    ];
  }
  return [
    { areaName: "Main Hall", tableName: "T1", capacity: 4 },
    { areaName: "Main Hall", tableName: "T2", capacity: 4 },
    { areaName: "Main Hall", tableName: "T3", capacity: 2 },
    { areaName: "Main Hall", tableName: "T4", capacity: 6 },
    { areaName: "AC Lounge", tableName: "A1", capacity: 4 },
    { areaName: "AC Lounge", tableName: "A2", capacity: 6 },
  ];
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
        : code === "CLINIC_LAB"
        ? "Patient Bill"
        : code === "FITNESS_GYM"
        ? "Member Bill"
        : code === "JEWELLERY"
        ? "Jewellery Bill"
        : code === "STATIONERY"
        ? "Stationery Bill"
        : code === "LAUNDRY_DRYCLEAN"
        ? "Laundry Bill"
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
        : code === "CLINIC_LAB"
        ? "Tests & Services"
        : code === "FITNESS_GYM"
        ? "Plans & Items"
        : code === "JEWELLERY"
        ? "Jewellery"
        : code === "STATIONERY"
        ? "Books & Stock"
        : code === "LAUNDRY_DRYCLEAN"
        ? "Laundry Menu"
        : code === "ELECTRONICS"
        ? "Devices & Stock"
        : code === "HARDWARE_PAINT"
        ? "Hardware Stock"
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
        : code === "CLINIC_LAB"
        ? "Patient Bills"
        : code === "FITNESS_GYM"
        ? "Member Bills"
        : code === "JEWELLERY"
        ? "Sales & Exchange"
        : code === "STATIONERY"
        ? "Bills & Book Sets"
        : isServiceJob
        ? "Job Bills"
        : "Bills",
    showStockAlerts,
    tablesNavLabel:
      code === "CLINIC_LAB"
        ? "OPD Rooms"
        : code === "LAUNDRY_DRYCLEAN"
        ? "Racks / Bins"
        : isServiceJob
        ? code === "SALON_SPA"
          ? "Chairs / Stations"
          : "Service Bays"
        : code === "HOTEL_RESORT"
        ? "Rooms & Tables"
        : "Tables",
    tablesStageTitle:
      code === "CLINIC_LAB"
        ? "OPD Rooms & Token Queue"
        : code === "LAUNDRY_DRYCLEAN"
        ? "Garment Racks & Tag Queue"
        : isServiceJob
        ? "Stations / Bays & Job Tickets"
        : code === "HOTEL_RESORT"
        ? "Rooms, Tables & KOT"
        : "Tables & Floor Plan",
    tablesStageDesc:
      code === "CLINIC_LAB"
        ? "Assign OPD rooms, track patient tokens & 1-click settle"
        : code === "LAUNDRY_DRYCLEAN"
        ? "Assign sorting racks, wash batches & 1-click settle"
        : isServiceJob
        ? "Assign chairs/bays, track active service tickets & 1-click settle"
        : "Dine-in areas / rooms, running KOTs, transfer & 1-click settle",
    kdsNavLabel:
      code === "CLINIC_LAB"
        ? "OPD / Lab Queue"
        : code === "LAUNDRY_DRYCLEAN"
        ? "Wash Queue"
        : isServiceJob
        ? "Job Queue"
        : "Kitchen (KDS)",
    kdsStageTitle:
      code === "CLINIC_LAB"
        ? "OPD & Lab Sample Queue"
        : code === "LAUNDRY_DRYCLEAN"
        ? "Wash & Steam Press Queue"
        : isServiceJob
        ? "Service Job Queue"
        : "Kitchen Display (KDS)",
    kdsStageDesc: isServiceJob
      ? "Technician / stylist queue: In Progress, Ready & Completed"
      : "Station-wise KOT queue: Preparing, Ready & Served",
    ordersNavLabel:
      code === "LAUNDRY_DRYCLEAN"
        ? "Pickup / Drop"
        : isServiceJob
        ? "Appointments"
        : "Online Orders",
    ordersStageTitle:
      code === "LAUNDRY_DRYCLEAN"
        ? "Pickup & Home Delivery"
        : isServiceJob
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
    kotActionLabel:
      code === "CLINIC_LAB"
        ? "Token"
        : code === "LAUNDRY_DRYCLEAN"
        ? "Tag Ticket"
        : isServiceJob
        ? "Job Ticket"
        : "KOT",
    dineInModeLabel:
      code === "HOTEL_RESORT"
        ? "Room / Dine-In"
        : code === "CLINIC_LAB"
        ? "OPD / Walk-In"
        : isServiceJob
        ? "Bay / Chair"
        : "Dine-In",
  };
}
