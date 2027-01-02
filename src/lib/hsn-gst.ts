import type { ProductModifierDTO } from "@/types/pos";

export type ProductGstType = "INCLUSIVE" | "EXCLUSIVE" | "EXEMPT";

export interface ProductPricingMeta {
  gstType?: ProductGstType;
  wholesalePrice?: number | null;
  minSellingPrice?: number | null;
  piecesPerPack?: number | null;
  loosePrice?: number | null;
  looseUnit?: string | null;
  looseBarcode?: string | null;
}

export interface HsnGstEntry {
  code: string;
  gstRate: number;
  gstType: ProductGstType;
  description: string;
}

export const HSN_GST_DIRECTORY: HsnGstEntry[] = [
  { code: "0401", gstRate: 0, gstType: "EXEMPT", description: "Fresh Milk & Cream (Unpackaged)" },
  { code: "0402", gstRate: 5, gstType: "INCLUSIVE", description: "Milk Powder / Condensed Milk" },
  { code: "0405", gstRate: 12, gstType: "INCLUSIVE", description: "Butter, Ghee & Dairy Fats" },
  { code: "0406", gstRate: 12, gstType: "INCLUSIVE", description: "Cheese & Paneer (Packaged)" },
  { code: "0409", gstRate: 5, gstType: "INCLUSIVE", description: "Natural Honey (Packaged)" },
  { code: "0713", gstRate: 5, gstType: "INCLUSIVE", description: "Pulses / Dal / Dried Legumes (Packaged)" },
  { code: "0801", gstRate: 12, gstType: "INCLUSIVE", description: "Cashews, Coconut & Nuts" },
  { code: "0802", gstRate: 12, gstType: "INCLUSIVE", description: "Almonds, Walnuts & Dry Fruits" },
  { code: "0901", gstRate: 5, gstType: "INCLUSIVE", description: "Coffee / Instant Coffee" },
  { code: "0902", gstRate: 5, gstType: "INCLUSIVE", description: "Tea Leaves & Packaged Tea" },
  { code: "0904", gstRate: 5, gstType: "INCLUSIVE", description: "Pepper, Chilli & Whole Spices" },
  { code: "0910", gstRate: 5, gstType: "INCLUSIVE", description: "Turmeric, Ginger & Masala Mix" },
  { code: "1001", gstRate: 5, gstType: "INCLUSIVE", description: "Wheat & Meslin (Packaged)" },
  { code: "1006", gstRate: 5, gstType: "INCLUSIVE", description: "Rice / Basmati (Packaged)" },
  { code: "1101", gstRate: 5, gstType: "INCLUSIVE", description: "Wheat Flour / Atta / Maida" },
  { code: "1102", gstRate: 5, gstType: "INCLUSIVE", description: "Besan, Ragi & Cereal Flours" },
  { code: "1507", gstRate: 5, gstType: "INCLUSIVE", description: "Soyabean / Cooking Oils" },
  { code: "1511", gstRate: 5, gstType: "INCLUSIVE", description: "Palm & Edible Vegetable Oil" },
  { code: "1512", gstRate: 5, gstType: "INCLUSIVE", description: "Sunflower & Safflower Oil" },
  { code: "1514", gstRate: 5, gstType: "INCLUSIVE", description: "Mustard / Rapeseed Oil" },
  { code: "1701", gstRate: 5, gstType: "INCLUSIVE", description: "Sugar / Jaggery (Packaged)" },
  { code: "1704", gstRate: 18, gstType: "INCLUSIVE", description: "Sugar Confectionery & Candies" },
  { code: "1806", gstRate: 18, gstType: "INCLUSIVE", description: "Chocolates & Cocoa Preparations" },
  { code: "1901", gstRate: 18, gstType: "INCLUSIVE", description: "Health Drinks, Malt & Baby Food" },
  { code: "1902", gstRate: 12, gstType: "INCLUSIVE", description: "Noodles, Pasta & Vermicelli" },
  { code: "1904", gstRate: 18, gstType: "INCLUSIVE", description: "Cornflakes & Puffed Breakfast Cereals" },
  { code: "1905", gstRate: 18, gstType: "INCLUSIVE", description: "Biscuits, Cakes & Bakery Products" },
  { code: "2007", gstRate: 12, gstType: "INCLUSIVE", description: "Jams, Fruit Jellies & Marmalades" },
  { code: "2009", gstRate: 12, gstType: "INCLUSIVE", description: "Fruit Juices & Vegetable Drinks" },
  { code: "2101", gstRate: 18, gstType: "INCLUSIVE", description: "Instant Coffee/Tea Extracts & Chicory" },
  { code: "2103", gstRate: 12, gstType: "INCLUSIVE", description: "Sauces, Ketchup & Condiments" },
  { code: "2106", gstRate: 18, gstType: "INCLUSIVE", description: "Packaged Food / Namkeen / Mixes" },
  { code: "2201", gstRate: 18, gstType: "INCLUSIVE", description: "Packaged Drinking / Mineral Water" },
  { code: "2202", gstRate: 28, gstType: "INCLUSIVE", description: "Aerated Soft Drinks & Energy Drinks" },
  { code: "2501", gstRate: 0, gstType: "EXEMPT", description: "Common / Iodised Salt" },
  { code: "3004", gstRate: 12, gstType: "INCLUSIVE", description: "Medicines & OTC Formulations" },
  { code: "3213", gstRate: 18, gstType: "INCLUSIVE", description: "Water Colors, Poster Paints & Hobby Colors" },
  { code: "3304", gstRate: 18, gstType: "INCLUSIVE", description: "Beauty, Skin Care & Face Creams" },
  { code: "3305", gstRate: 18, gstType: "INCLUSIVE", description: "Shampoo, Hair Oil & Hair Care" },
  { code: "3306", gstRate: 18, gstType: "INCLUSIVE", description: "Toothpaste & Oral Care" },
  { code: "3307", gstRate: 18, gstType: "INCLUSIVE", description: "Deodorants, Talc & Shaving Items" },
  { code: "3401", gstRate: 18, gstType: "INCLUSIVE", description: "Bath & Toilet Soaps" },
  { code: "3402", gstRate: 18, gstType: "INCLUSIVE", description: "Detergents & Cleaning Liquids" },
  { code: "3405", gstRate: 18, gstType: "INCLUSIVE", description: "Shoe Polish & Scouring Powders" },
  { code: "3506", gstRate: 18, gstType: "INCLUSIVE", description: "Glue Sticks, Craft Adhesives & Fevicol" },
  { code: "3808", gstRate: 18, gstType: "INCLUSIVE", description: "Mosquito Coils, Repellents & Disinfectants" },
  { code: "3919", gstRate: 18, gstType: "INCLUSIVE", description: "Adhesive Cello Tapes & Masking Rolls" },
  { code: "4016", gstRate: 18, gstType: "INCLUSIVE", description: "Rubber Erasers & Desk Pads" },
  { code: "4202", gstRate: 18, gstType: "INCLUSIVE", description: "School Bags, Pencil Pouches & Carry Cases" },
  { code: "4802", gstRate: 12, gstType: "INCLUSIVE", description: "A4 Copier Paper, Loose Sheets & Reams" },
  { code: "4818", gstRate: 18, gstType: "INCLUSIVE", description: "Tissue Paper, Napkins & Sanitary Pads" },
  { code: "4820", gstRate: 12, gstType: "INCLUSIVE", description: "Notebooks, Registers, Diaries & Files" },
  { code: "4901", gstRate: 0, gstType: "EXEMPT", description: "Printed Books, Textbooks & Exam Guides" },
  { code: "4903", gstRate: 0, gstType: "EXEMPT", description: "Children's Drawing & Coloring Books" },
  { code: "6109", gstRate: 5, gstType: "INCLUSIVE", description: "T-Shirts & Knitted Apparel" },
  { code: "6205", gstRate: 5, gstType: "INCLUSIVE", description: "Shirts & Readymade Garments" },
  { code: "6402", gstRate: 12, gstType: "INCLUSIVE", description: "Footwear (Standard Slab)" },
  { code: "8213", gstRate: 18, gstType: "INCLUSIVE", description: "Craft & Office Scissors" },
  { code: "8214", gstRate: 12, gstType: "INCLUSIVE", description: "Pencil Sharpeners & Paper Cutters" },
  { code: "8305", gstRate: 18, gstType: "INCLUSIVE", description: "Staplers, Stapler Pins, Clips & Binders" },
  { code: "8470", gstRate: 18, gstType: "INCLUSIVE", description: "Calculators & Desk Machines" },
  { code: "8506", gstRate: 18, gstType: "INCLUSIVE", description: "Dry Cells & Batteries" },
  { code: "9017", gstRate: 18, gstType: "INCLUSIVE", description: "Geometry Box, Scales & Drafting Tools" },
  { code: "9603", gstRate: 18, gstType: "INCLUSIVE", description: "Toothbrushes, Brooms & Paint Brushes" },
  { code: "9608", gstRate: 18, gstType: "INCLUSIVE", description: "Ball / Gel Pens, Markers & Highlighters" },
  { code: "9609", gstRate: 12, gstType: "INCLUSIVE", description: "Pencils, Crayons, Chalk & Oil Pastels" },
  { code: "9619", gstRate: 12, gstType: "INCLUSIVE", description: "Diapers & Baby Hygiene" },
];

const CHAPTER_FALLBACK_GST: Record<string, { gstRate: number; gstType: ProductGstType; description: string }> = {
  "04": { gstRate: 5, gstType: "INCLUSIVE", description: "Dairy Products" },
  "07": { gstRate: 5, gstType: "INCLUSIVE", description: "Pulses & Dried Vegetables" },
  "08": { gstRate: 12, gstType: "INCLUSIVE", description: "Nuts & Dry Fruits" },
  "09": { gstRate: 5, gstType: "INCLUSIVE", description: "Coffee, Tea & Spices" },
  "10": { gstRate: 5, gstType: "INCLUSIVE", description: "Cereals & Grains" },
  "11": { gstRate: 5, gstType: "INCLUSIVE", description: "Flours & Milling Products" },
  "15": { gstRate: 5, gstType: "INCLUSIVE", description: "Edible Oils & Fats" },
  "17": { gstRate: 5, gstType: "INCLUSIVE", description: "Sugars & Jaggery" },
  "18": { gstRate: 18, gstType: "INCLUSIVE", description: "Cocoa & Chocolates" },
  "19": { gstRate: 18, gstType: "INCLUSIVE", description: "Biscuits, Cereals & Bakery" },
  "20": { gstRate: 12, gstType: "INCLUSIVE", description: "Prepared Fruits & Juices" },
  "21": { gstRate: 18, gstType: "INCLUSIVE", description: "Miscellaneous Food Preparations" },
  "22": { gstRate: 18, gstType: "INCLUSIVE", description: "Beverages & Waters" },
  "25": { gstRate: 0, gstType: "EXEMPT", description: "Salt & Minerals" },
  "30": { gstRate: 12, gstType: "INCLUSIVE", description: "Pharmaceuticals" },
  "32": { gstRate: 18, gstType: "INCLUSIVE", description: "Paints, Art Colors & Inks" },
  "33": { gstRate: 18, gstType: "INCLUSIVE", description: "Cosmetics & Personal Care" },
  "34": { gstRate: 18, gstType: "INCLUSIVE", description: "Soaps, Detergents & Cleaners" },
  "35": { gstRate: 18, gstType: "INCLUSIVE", description: "Glues & Adhesives" },
  "38": { gstRate: 18, gstType: "INCLUSIVE", description: "Disinfectants & Chemical Products" },
  "39": { gstRate: 18, gstType: "INCLUSIVE", description: "Plastic Files, Folders & Tapes" },
  "42": { gstRate: 18, gstType: "INCLUSIVE", description: "School Bags & Pouches" },
  "48": { gstRate: 12, gstType: "INCLUSIVE", description: "Paper, Notebooks & Registers" },
  "49": { gstRate: 0, gstType: "EXEMPT", description: "Printed Books & Textbooks (Exempt)" },
  "61": { gstRate: 5, gstType: "INCLUSIVE", description: "Knitted Apparel" },
  "62": { gstRate: 5, gstType: "INCLUSIVE", description: "Woven Apparel" },
  "64": { gstRate: 12, gstType: "INCLUSIVE", description: "Footwear" },
  "71": { gstRate: 3, gstType: "INCLUSIVE", description: "Jewellery & Precious Metals" },
  "82": { gstRate: 18, gstType: "INCLUSIVE", description: "Cutters, Scissors & Sharpeners" },
  "83": { gstRate: 18, gstType: "INCLUSIVE", description: "Staplers, Pins & Desk Clips" },
  "84": { gstRate: 18, gstType: "INCLUSIVE", description: "Calculators & Office Devices" },
  "85": { gstRate: 18, gstType: "INCLUSIVE", description: "Electrical & Electronics" },
  "90": { gstRate: 18, gstType: "INCLUSIVE", description: "Geometry & Measuring Instruments" },
  "96": { gstRate: 18, gstType: "INCLUSIVE", description: "Pens, Pencils & Brushes" },
};

export function lookupGstFromHsn(rawHsn: string): HsnGstEntry | null {
  const digits = rawHsn.replace(/\D/g, "");
  if (digits.length < 2) return null;

  if (digits.length >= 4) {
    const hsn4 = digits.slice(0, 4);
    const exact = HSN_GST_DIRECTORY.find((e) => e.code === hsn4 || e.code === digits);
    if (exact) return exact;
  }
  const chap2 = digits.slice(0, 2);
  const chap = CHAPTER_FALLBACK_GST[chap2];
  if (chap) {
    return {
      code: digits,
      gstRate: chap.gstRate,
      gstType: chap.gstType,
      description: chap.description,
    };
  }
  return null;
}

function toPosNumOrNull(val: unknown): number | null {
  if (val === undefined || val === null || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? Number(n.toFixed(2)) : null;
}

export function sanitizeProductPricingMeta(raw: unknown): ProductPricingMeta {
  if (!raw || typeof raw !== "object") return {};
  const obj = raw as Record<string, unknown>;
  const gstType: ProductGstType | undefined =
    obj.gstType === "EXCLUSIVE" || obj.gstType === "EXEMPT" || obj.gstType === "INCLUSIVE"
      ? obj.gstType
      : undefined;
  const wholesalePrice = toPosNumOrNull(obj.wholesalePrice);
  const minSellingPrice = toPosNumOrNull(obj.minSellingPrice);
  const rawPackCount = Number(obj.piecesPerPack);
  const piecesPerPack =
    Number.isFinite(rawPackCount) && rawPackCount > 1
      ? Math.round(rawPackCount)
      : null;
  const loosePrice = toPosNumOrNull(obj.loosePrice);
  const looseUnit =
    typeof obj.looseUnit === "string" && obj.looseUnit.trim()
      ? obj.looseUnit.trim().slice(0, 20)
      : null;
  const looseBarcode =
    typeof obj.looseBarcode === "string" && obj.looseBarcode.trim()
      ? obj.looseBarcode.trim().slice(0, 64)
      : null;
  return {
    ...(gstType ? { gstType } : {}),
    ...(wholesalePrice !== null ? { wholesalePrice } : {}),
    ...(minSellingPrice !== null ? { minSellingPrice } : {}),
    ...(piecesPerPack !== null ? { piecesPerPack } : {}),
    ...(loosePrice !== null ? { loosePrice } : {}),
    ...(looseUnit ? { looseUnit } : {}),
    ...(looseBarcode ? { looseBarcode } : {}),
  };
}

export function parseProductModifiersAndMeta(rawJson?: string | null): {
  modifiers: ProductModifierDTO[];
  meta: ProductPricingMeta;
} {
  if (!rawJson || !rawJson.trim()) {
    return { modifiers: [], meta: {} };
  }
  try {
    const parsed = JSON.parse(rawJson);
    if (Array.isArray(parsed)) {
      return { modifiers: parsed as ProductModifierDTO[], meta: {} };
    }
    if (parsed && typeof parsed === "object") {
      const obj = parsed as Record<string, unknown>;
      const modifiers = Array.isArray(obj.modifiers)
        ? (obj.modifiers as ProductModifierDTO[])
        : [];
      const meta = sanitizeProductPricingMeta(obj.meta ?? obj);
      return { modifiers, meta };
    }
  } catch {
    // Ignore malformed JSON
  }
  return { modifiers: [], meta: {} };
}

export function serializeProductModifiersAndMeta(
  modifiers: ProductModifierDTO[],
  meta: ProductPricingMeta
): string | null {
  const cleanMeta = sanitizeProductPricingMeta(meta);
  const hasMeta = Object.keys(cleanMeta).length > 0;
  if (modifiers.length === 0 && !hasMeta) return null;
  if (!hasMeta) return JSON.stringify(modifiers);
  return JSON.stringify({ modifiers, meta: cleanMeta });
}
