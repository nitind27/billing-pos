import type { StoreCategory } from "@prisma/client";

export interface CategoryMeta {
  key: StoreCategory;
  label: string;
  shortLabel: string;
  description: string;
  badgeColor: string;
  isPrimary: boolean;
  productCategories: string[];
  sizePresets: string[];
  defaultHsn: string;
  defaultGstRate: number;
}

export const STORE_CATEGORIES: Record<StoreCategory, CategoryMeta> = {
  CLOTH_RETAIL: {
    key: "CLOTH_RETAIL",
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
    defaultHsn: "6205",
    defaultGstRate: 5,
  },
  GROCERY: {
    key: "GROCERY",
    label: "Grocery & Supermarket",
    shortLabel: "Grocery",
    description:
      "Supermarkets & retail grocery stores with packaged FMCG barcode scan, loose weight billing, expiry & MRP savings.",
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
    defaultHsn: "2106",
    defaultGstRate: 5,
  },
  GENERAL: {
    key: "GENERAL",
    label: "General Retail Store",
    shortLabel: "General Retail",
    description:
      "Multi-purpose retail billing counter with barcode scan, GST invoice & UPI QR payments.",
    badgeColor: "bg-slate-100 text-slate-700 border-slate-200",
    isPrimary: false,
    productCategories: ["General", "Electronics", "Stationery", "Gift Items"],
    sizePresets: ["Standard", "Small", "Medium", "Large"],
    defaultHsn: "9999",
    defaultGstRate: 18,
  },
};
