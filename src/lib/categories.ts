import type { StoreCategory } from "@prisma/client";
import type { BusinessCategoryDTO, BusinessCategoryFeatures, StoreDTO } from "@/types/pos";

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
  features: BusinessCategoryFeatures;
}

export const DEFAULT_BUSINESS_CATEGORIES: CategoryMeta[] = [
  {
    key: "CLOTH_RETAIL",
    code: "CLOTH_RETAIL",
    label: "Clothing & Apparel Retail",
    shortLabel: "Clothing Retail",
    description:
      "Garment shops, boutiques, ethnic wear & fashion showrooms with size/color variants, GST slabs & hang-tag barcodes.",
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
    sizePresets: ["XS", "S", "M", "L", "XL", "XXL", "28", "30", "32", "34", "36", "Free Size"],
    unitPresets: ["pcs", "set", "pair", "mtr"],
    defaultHsn: "6205",
    defaultGstRate: 5,
    features: {
      hasSizeColor: true,
      hasExpiryBatch: false,
      hasLooseWeight: false,
      hasSerialImei: false,
      hasKotTable: false,
      barcodePrefix: "200",
    },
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
    sizePresets: ["50g", "100g", "200g", "500g", "1kg", "5kg", "250ml", "500ml", "1L", "per kg"],
    unitPresets: ["pcs", "pack", "kg", "g", "ltr", "ml", "box", "dozen"],
    defaultHsn: "2106",
    defaultGstRate: 5,
    features: {
      hasSizeColor: false,
      hasExpiryBatch: true,
      hasLooseWeight: true,
      hasSerialImei: false,
      hasKotTable: false,
      barcodePrefix: "890",
    },
  },
  {
    key: "GENERAL",
    code: "SWEET_SHOP",
    label: "Sweet Shop & Bakery (Mithai)",
    shortLabel: "Mithai & Bakery",
    description:
      "Mithai shops, namkeen & bakeries with weight/box presets, tray packs, expiry dates & festive bulk catering estimates.",
    badgeColor: "bg-orange-50 text-orange-700 border-orange-200",
    isPrimary: true,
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
    sizePresets: ["100g", "250g", "500g", "1kg", "Box 500g", "Box 1kg", "1 Piece", "Gift Tray"],
    unitPresets: ["kg", "g", "box", "pcs", "tray", "pack"],
    defaultHsn: "2106",
    defaultGstRate: 5,
    features: {
      hasSizeColor: false,
      hasExpiryBatch: true,
      hasLooseWeight: true,
      hasSerialImei: false,
      hasKotTable: false,
      barcodePrefix: "890",
    },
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
    sizePresets: ["10 Tabs", "15 Tabs", "60ml", "100ml", "200ml", "1 Strip", "1 Bottle"],
    unitPresets: ["strip", "tab", "btl", "pcs", "box", "tube"],
    defaultHsn: "3004",
    defaultGstRate: 12,
    features: {
      hasSizeColor: false,
      hasExpiryBatch: true,
      hasLooseWeight: false,
      hasSerialImei: false,
      hasKotTable: false,
      barcodePrefix: "890",
    },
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
    sizePresets: ["Standard", "64GB", "128GB", "256GB", "1 Yr Warranty", "6 Mo Warranty"],
    unitPresets: ["pcs", "box", "set", "pair"],
    defaultHsn: "8517",
    defaultGstRate: 18,
    features: {
      hasSizeColor: true,
      hasExpiryBatch: false,
      hasLooseWeight: false,
      hasSerialImei: true,
      hasKotTable: false,
      barcodePrefix: "890",
    },
  },
  {
    key: "GENERAL",
    code: "RESTAURANT_CAFE",
    label: "Restaurant, Cafe & Fast Food",
    shortLabel: "Cafe / Restaurant",
    description:
      "Quick-service restaurants, cafes & food counters with half/full plates, dine-in/parcel tags & fast 5% GST billing.",
    badgeColor: "bg-teal-50 text-teal-700 border-teal-200",
    isPrimary: false,
    productCategories: [
      "Starters & Snacks",
      "Main Course",
      "Breads & Rice",
      "Fast Food & Pizza",
      "Tea, Coffee & Shakes",
      "Desserts & Ice Cream",
      "Combos & Thali",
    ],
    sizePresets: ["Half", "Full", "Regular", "Medium", "Large", "Family Pack", "Parcel"],
    unitPresets: ["plate", "cup", "pcs", "bowl", "box", "combo"],
    defaultHsn: "9963",
    defaultGstRate: 5,
    features: {
      hasSizeColor: true,
      hasExpiryBatch: false,
      hasLooseWeight: false,
      hasSerialImei: false,
      hasKotTable: true,
      barcodePrefix: "200",
    },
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
    sizePresets: ["1L", "4L", "10L", "20L", "1/2 inch", "1 inch", "50kg", "Standard"],
    unitPresets: ["pcs", "ltr", "kg", "ft", "mtr", "box", "bag"],
    defaultHsn: "3208",
    defaultGstRate: 18,
    features: {
      hasSizeColor: true,
      hasExpiryBatch: false,
      hasLooseWeight: true,
      hasSerialImei: false,
      hasKotTable: false,
      barcodePrefix: "890",
    },
  },
  {
    key: "GENERAL",
    code: "GENERAL",
    label: "General Retail Store",
    shortLabel: "General Retail",
    description:
      "Multi-purpose retail billing counter with barcode scan, GST invoice, estimates & UPI QR payments.",
    badgeColor: "bg-slate-100 text-slate-700 border-slate-200",
    isPrimary: false,
    productCategories: ["General", "Electronics", "Stationery", "Gift Items", "Cosmetics", "Toys"],
    sizePresets: ["Standard", "Small", "Medium", "Large"],
    unitPresets: ["pcs", "pack", "box", "set", "kg", "ltr"],
    defaultHsn: "9999",
    defaultGstRate: 18,
    features: {
      hasSizeColor: true,
      hasExpiryBatch: false,
      hasLooseWeight: true,
      hasSerialImei: false,
      hasKotTable: false,
      barcodePrefix: "890",
    },
  },
];

export const STORE_CATEGORIES: Record<StoreCategory, CategoryMeta> = {
  CLOTH_RETAIL: DEFAULT_BUSINESS_CATEGORIES[0],
  GROCERY: DEFAULT_BUSINESS_CATEGORIES[1],
  GENERAL: DEFAULT_BUSINESS_CATEGORIES[7],
};

export function resolveStoreCategoryMeta(
  store: Pick<StoreDTO, "category" | "businessCategoryCode">,
  dynamicList?: BusinessCategoryDTO[]
): CategoryMeta {
  const code = store.businessCategoryCode?.trim();
  if (code && dynamicList && dynamicList.length > 0) {
    const dyn = dynamicList.find((c) => c.code === code);
    if (dyn) {
      return {
        key: store.category,
        code: dyn.code,
        label: dyn.name,
        shortLabel: dyn.shortLabel,
        description: dyn.description ?? "",
        badgeColor: dyn.badgeColor,
        isPrimary: true,
        productCategories: dyn.productCategories.length > 0 ? dyn.productCategories : ["General"],
        sizePresets: dyn.sizePresets.length > 0 ? dyn.sizePresets : ["Standard"],
        unitPresets: dyn.unitPresets.length > 0 ? dyn.unitPresets : ["pcs"],
        defaultHsn: dyn.defaultHsn || "2106",
        defaultGstRate: dyn.defaultGstRate,
        features: dyn.features,
      };
    }
  }

  if (code) {
    const preset = DEFAULT_BUSINESS_CATEGORIES.find((c) => c.code === code);
    if (preset) return preset;
  }

  return STORE_CATEGORIES[store.category] ?? DEFAULT_BUSINESS_CATEGORIES[7];
}
