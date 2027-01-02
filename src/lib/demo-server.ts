import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import type { StoreCategory } from "@prisma/client";
import { serializeProductModifiersAndMeta } from "@/lib/hsn-gst";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import type { BusinessCategoryFeatures } from "@/types/pos";

export const DEMO_STORE_ID = "demo_store_showcase";
export const DEMO_STORE_SLUG = "billbadshah-demo-showcase";
export const DEMO_USER_EMAIL = "demo@billbadshah.in";
export const DEMO_USER_PASS = "Demo@1234";

export interface DemoProductSeed {
  name: string;
  sku: string;
  barcode: string;
  category: string;
  brand?: string;
  size?: string;
  color?: string;
  unit: string;
  packSize?: string;
  allowDecimalQty?: boolean;
  batchNo?: string;
  expiryDaysAhead?: number;
  hsnCode?: string;
  shortcode?: string;
  mrp: number;
  sellingPrice: number;
  costPrice: number;
  gstRate: number;
  gstType?: "INCLUSIVE" | "EXCLUSIVE" | "EXEMPT";
  wholesalePrice?: number | null;
  minSellingPrice?: number | null;
  piecesPerPack?: number | null;
  looseUnit?: string | null;
  loosePrice?: number | null;
  looseBarcode?: string | null;
  stockQty: number;
}

export interface DemoVerticalPreset {
  code: string;
  label: string;
  storeName: string;
  tagline: string;
  storeCategory: StoreCategory;
  businessCategoryCode: string;
  overrides?: Partial<BusinessCategoryFeatures>;
  products: DemoProductSeed[];
  tables: Array<{ name: string; floor: string; seats: number }>;
}

const ALL_PANELS_OVERRIDES: Partial<BusinessCategoryFeatures> = {
  hasSizeColor: true,
  hasExpiryBatch: true,
  hasLooseWeight: true,
  hasSerialImei: true,
  hasKotTable: true,
  hasShortcodes: true,
  isServiceIndustry: false,
  enableTablesKot: true,
  enableKdsKitchen: true,
  enableOnlineOrders: true,
  enableRecipes: true,
  enableCrmLoyalty: true,
  enableShiftClose: true,
  enablePurchases: true,
  enableReturnExchange: true,
  enableCreditLedger: true,
  enableExpenses: true,
  enableVoiceBilling: true,
  enableBarcodeTags: true,
};

export const DEMO_VERTICAL_PRESETS: DemoVerticalPreset[] = [
  {
    code: "ALL_PANELS",
    label: "All Modules Unlocked",
    storeName: "BillBadshah Demo Superstore (All Panels)",
    tagline: "Complete Showcase · Grocery + Cloth + Restaurant KOT + Medical + Services",
    storeCategory: "GENERAL",
    businessCategoryCode: "GENERAL",
    overrides: ALL_PANELS_OVERRIDES,
    tables: [
      { name: "T-01", floor: "Main Hall", seats: 4 },
      { name: "T-02", floor: "Main Hall", seats: 4 },
      { name: "T-03", floor: "AC Lounge", seats: 6 },
      { name: "Bay-01", floor: "Service Floor", seats: 2 },
    ],
    products: [
      {
        name: "India Gate Basmati Rice (Loose)",
        sku: "DM-RIC-01",
        barcode: "8901010001011",
        category: "Grains & Staples",
        unit: "kg",
        packSize: "1 kg",
        allowDecimalQty: true,
        hsnCode: "1006",
        shortcode: "101",
        mrp: 130,
        sellingPrice: 115,
        costPrice: 98,
        gstRate: 5,
        stockQty: 85,
      },
      {
        name: "Raymond Cotton Formal Shirt",
        sku: "DM-CLT-02",
        barcode: "8901010001028",
        category: "Men Wear",
        brand: "Raymond",
        size: "L (40)",
        color: "Sky Blue",
        unit: "pcs",
        hsnCode: "6205",
        shortcode: "102",
        mrp: 1699,
        sellingPrice: 1299,
        costPrice: 890,
        gstRate: 12,
        stockQty: 24,
      },
      {
        name: "Paneer Tikka Masala + 2 Naan",
        sku: "DM-RES-03",
        barcode: "8901010001035",
        category: "Main Course",
        unit: "plate",
        hsnCode: "9963",
        shortcode: "103",
        mrp: 320,
        sellingPrice: 280,
        costPrice: 110,
        gstRate: 5,
        stockQty: 150,
      },
      {
        name: "Dolo 650mg Strip (15 Tabs)",
        sku: "DM-MED-04",
        barcode: "8901010001042",
        category: "Tablets",
        unit: "strip",
        batchNo: "DL-884A",
        expiryDaysAhead: 18,
        hsnCode: "3004",
        shortcode: "104",
        mrp: 34,
        sellingPrice: 32,
        costPrice: 22,
        gstRate: 12,
        stockQty: 60,
      },
      {
        name: "Redmi Note 13 5G (128GB)",
        sku: "DM-ELC-05",
        barcode: "8901010001059",
        category: "Smartphones",
        brand: "Xiaomi",
        unit: "pcs",
        hsnCode: "8517",
        shortcode: "105",
        mrp: 19999,
        sellingPrice: 16999,
        costPrice: 14800,
        gstRate: 18,
        stockQty: 9,
      },
      {
        name: "Haircut + Beard Trim Package",
        sku: "DM-SAL-06",
        barcode: "8901010001066",
        category: "Grooming",
        unit: "service",
        hsnCode: "9997",
        shortcode: "106",
        mrp: 500,
        sellingPrice: 399,
        costPrice: 80,
        gstRate: 18,
        stockQty: 999,
      },
    ],
  },
  {
    code: "GROCERY",
    label: "Grocery / Kirana",
    storeName: "Patel Supermart & Kirana (Demo)",
    tagline: "Loose Weight ₹20/250g · MRP Savings · 25-Day Expiry Alerts",
    storeCategory: "GROCERY",
    businessCategoryCode: "GROCERY",
    tables: [],
    products: [
      { name: "Refined Sugar (Loose Weight)", sku: "GR-SUG-01", barcode: "8902020001011", category: "Staples", unit: "kg", allowDecimalQty: true, hsnCode: "1701", shortcode: "11", mrp: 48, sellingPrice: 44, costPrice: 39, gstRate: 5, stockQty: 120 },
      { name: "Aashirvaad Shudh Atta 5kg", sku: "GR-ATT-02", barcode: "8902020001028", category: "Atta & Flour", unit: "bag", packSize: "5 kg", hsnCode: "1101", shortcode: "12", mrp: 295, sellingPrice: 265, costPrice: 235, gstRate: 5, stockQty: 36 },
      { name: "Amul Taaza Toned Milk 1L", sku: "GR-MLK-03", barcode: "8902020001035", category: "Dairy", unit: "pack", expiryDaysAhead: 12, hsnCode: "0401", shortcode: "13", mrp: 56, sellingPrice: 54, costPrice: 50, gstRate: 0, stockQty: 40 },
      { name: "Fortune Sunlite Oil 1L Pouch", sku: "GR-OIL-04", barcode: "8902020001042", category: "Cooking Oil", unit: "pcs", expiryDaysAhead: 180, hsnCode: "1512", shortcode: "14", mrp: 155, sellingPrice: 138, costPrice: 124, gstRate: 5, stockQty: 55 },
      { name: "Tata Tea Gold 500g", sku: "GR-TEA-05", barcode: "8902020001059", category: "Beverages", unit: "pack", hsnCode: "0902", shortcode: "15", mrp: 320, sellingPrice: 289, costPrice: 252, gstRate: 5, stockQty: 28 },
      { name: "Maggi Masala 4-Pack", sku: "GR-SNK-06", barcode: "8902020001066", category: "Snacks", unit: "pack", expiryDaysAhead: 21, hsnCode: "1902", shortcode: "16", mrp: 60, sellingPrice: 56, costPrice: 48, gstRate: 12, stockQty: 45 },
    ],
  },
  {
    code: "CLOTH_RETAIL",
    label: "Garments / Clothing",
    storeName: "Vastra Elegance Showroom (Demo)",
    tagline: "Size & Color Variants · Custom Barcode Hang-Tags · Return/Exchange",
    storeCategory: "CLOTH_RETAIL",
    businessCategoryCode: "CLOTH_RETAIL",
    tables: [],
    products: [
      { name: "Banarasi Silk Bridal Saree", sku: "CL-SAR-01", barcode: "8903030001011", category: "Sarees", brand: "KalaNiketan", size: "Free Size", color: "Crimson Red", unit: "pcs", hsnCode: "5407", mrp: 6499, sellingPrice: 4999, costPrice: 3400, gstRate: 5, stockQty: 14 },
      { name: "Levis 511 Slim Fit Denim", sku: "CL-JNS-02", barcode: "8903030001028", category: "Denims", brand: "Levi's", size: "32", color: "Indigo Blue", unit: "pcs", hsnCode: "6203", mrp: 3299, sellingPrice: 2699, costPrice: 1850, gstRate: 12, stockQty: 22 },
      { name: "Cotton Chikankari Kurti", sku: "CL-KRT-03", barcode: "8903030001035", category: "Kurtis", brand: "Aurelia", size: "M (38)", color: "Pastel Mint", unit: "pcs", hsnCode: "6204", mrp: 1499, sellingPrice: 1099, costPrice: 720, gstRate: 5, stockQty: 30 },
      { name: "Peter England Linen Shirt", sku: "CL-SHT-04", barcode: "8903030001042", category: "Men Shirts", brand: "Peter England", size: "XL (42)", color: "Ivory White", unit: "pcs", hsnCode: "6205", mrp: 2199, sellingPrice: 1799, costPrice: 1200, gstRate: 12, stockQty: 18 },
      { name: "Kids Festive Kurta Set", sku: "CL-KID-05", barcode: "8903030001059", category: "Kids Wear", size: "6-7 Yrs", color: "Marigold", unit: "set", hsnCode: "6209", mrp: 1299, sellingPrice: 999, costPrice: 640, gstRate: 5, stockQty: 20 },
    ],
  },
  {
    code: "RESTAURANT_CAFE",
    label: "Restaurant / Cafe KOT",
    storeName: "Spice Route Cafe & Kitchen (Demo)",
    tagline: "Table Floor · KDS Kitchen Display · Recipes BOM · Swiggy/Zomato",
    storeCategory: "GENERAL",
    businessCategoryCode: "RESTAURANT_CAFE",
    tables: [
      { name: "T-01", floor: "Indoor Dining", seats: 4 },
      { name: "T-02", floor: "Indoor Dining", seats: 4 },
      { name: "T-03", floor: "Garden Patio", seats: 6 },
      { name: "VIP-1", floor: "Family AC", seats: 8 },
    ],
    products: [
      { name: "Butter Chicken + Garlic Naan", sku: "RS-MN-01", barcode: "8904040001011", category: "Main Course", unit: "plate", hsnCode: "9963", shortcode: "201", mrp: 380, sellingPrice: 340, costPrice: 145, gstRate: 5, stockQty: 200 },
      { name: "Cold Coffee with Ice Cream", sku: "RS-BV-02", barcode: "8904040001028", category: "Beverages", unit: "glass", hsnCode: "9963", shortcode: "202", mrp: 160, sellingPrice: 149, costPrice: 45, gstRate: 5, stockQty: 200 },
      { name: "Peri-Peri Cheese Fries", sku: "RS-ST-03", barcode: "8904040001035", category: "Starters", unit: "plate", hsnCode: "9963", shortcode: "203", mrp: 190, sellingPrice: 179, costPrice: 55, gstRate: 5, stockQty: 200 },
      { name: "Margherita Woodfire Pizza (M)", sku: "RS-PZ-04", barcode: "8904040001042", category: "Pizza", unit: "pcs", hsnCode: "9963", shortcode: "204", mrp: 299, sellingPrice: 279, costPrice: 95, gstRate: 5, stockQty: 150 },
      { name: "Veg Hyderabadi Dum Biryani", sku: "RS-BR-05", barcode: "8904040001059", category: "Biryani", unit: "plate", hsnCode: "9963", shortcode: "205", mrp: 260, sellingPrice: 239, costPrice: 85, gstRate: 5, stockQty: 150 },
    ],
  },
  {
    code: "MEDICAL_PHARMA",
    label: "Medical / Pharmacy",
    storeName: "CarePlus Pharmacy & Chemists (Demo)",
    tagline: "Batch Numbers · 25-Day Near-Expiry Alerts · Strip/Box GST",
    storeCategory: "GROCERY",
    businessCategoryCode: "MEDICAL_PHARMA",
    tables: [],
    products: [
      { name: "Augmentin 625 Duo Tablet (10s)", sku: "MD-AB-01", barcode: "8905050001011", category: "Antibiotics", brand: "GSK", unit: "strip", batchNo: "AG625-91", expiryDaysAhead: 20, hsnCode: "3004", mrp: 223, sellingPrice: 198, costPrice: 155, gstRate: 12, stockQty: 42 },
      { name: "Pan-D Capsule PR (15s)", sku: "MD-GS-02", barcode: "8905050001028", category: "Gastro", brand: "Alkem", unit: "strip", batchNo: "PD-409", expiryDaysAhead: 14, hsnCode: "3004", mrp: 199, sellingPrice: 175, costPrice: 132, gstRate: 12, stockQty: 55 },
      { name: "Accu-Chek Active Strips (50s)", sku: "MD-DV-03", barcode: "8905050001035", category: "Diagnostics", brand: "Roche", unit: "box", batchNo: "AC-771", expiryDaysAhead: 240, hsnCode: "3822", mrp: 1099, sellingPrice: 975, costPrice: 840, gstRate: 12, stockQty: 12 },
      { name: "Benadryl Cough Syrup 150ml", sku: "MD-SY-04", barcode: "8905050001042", category: "Syrups", unit: "bottle", batchNo: "BN-202", expiryDaysAhead: 19, hsnCode: "3004", mrp: 135, sellingPrice: 125, costPrice: 94, gstRate: 12, stockQty: 30 },
    ],
  },
  {
    code: "ELECTRONICS",
    label: "Electronics / Mobile",
    storeName: "Digital Hub Mobile & Appliances (Demo)",
    tagline: "Serial / IMEI Tracking · 18% GST · Warranty Invoices",
    storeCategory: "GENERAL",
    businessCategoryCode: "ELECTRONICS",
    tables: [],
    products: [
      { name: "Samsung Galaxy A35 5G (8/128)", sku: "EL-MB-01", barcode: "8906060001011", category: "Smartphones", brand: "Samsung", unit: "pcs", hsnCode: "8517", mrp: 30999, sellingPrice: 27499, costPrice: 24500, gstRate: 18, stockQty: 8 },
      { name: "boAt Airdopes 141 ANC TWS", sku: "EL-AC-02", barcode: "8906060001028", category: "Audio", brand: "boAt", unit: "pcs", hsnCode: "8518", mrp: 4499, sellingPrice: 1399, costPrice: 980, gstRate: 18, stockQty: 25 },
      { name: "LG 43-inch 4K Smart UHD TV", sku: "EL-TV-03", barcode: "8906060001035", category: "Televisions", brand: "LG", unit: "pcs", hsnCode: "8528", mrp: 42990, sellingPrice: 31990, costPrice: 28200, gstRate: 18, stockQty: 5 },
    ],
  },
  {
    code: "SALON_SPA",
    label: "Salon & Spa",
    storeName: "GlowCraft Unisex Salon & Studio (Demo)",
    tagline: "Styling Chairs · Service Appointments · Zero Inventory Clutter",
    storeCategory: "GENERAL",
    businessCategoryCode: "SALON_SPA",
    tables: [
      { name: "Chair 1", floor: "Main Studio", seats: 1 },
      { name: "Chair 2", floor: "Main Studio", seats: 1 },
      { name: "Bridal Suite", floor: "VIP Room", seats: 2 },
    ],
    products: [
      { name: "Executive Haircut & Wash", sku: "SL-HC-01", barcode: "8907070001011", category: "Hair Care", unit: "service", hsnCode: "9997", mrp: 450, sellingPrice: 350, costPrice: 50, gstRate: 18, stockQty: 999 },
      { name: "Keratin Smooth Hair Spa", sku: "SL-SP-02", barcode: "8907070001028", category: "Treatments", unit: "session", hsnCode: "9997", mrp: 2499, sellingPrice: 1899, costPrice: 450, gstRate: 18, stockQty: 999 },
      { name: "Gold Radiance Facial", sku: "SL-FC-03", barcode: "8907070001035", category: "Skin & Facial", unit: "session", hsnCode: "9997", mrp: 1599, sellingPrice: 1299, costPrice: 320, gstRate: 18, stockQty: 999 },
    ],
  },
  {
    code: "CLINIC_LAB",
    label: "Clinic & Pathology",
    storeName: "Aarogya Clinic & Diagnostics (Demo)",
    tagline: "OPD Tokens · Lab Test Bills · Consultation GST-Exempt Receipts",
    storeCategory: "GENERAL",
    businessCategoryCode: "CLINIC_LAB",
    tables: [
      { name: "OPD-Room 1", floor: "Ground Floor", seats: 2 },
      { name: "Sample Booth A", floor: "Lab Wing", seats: 1 },
    ],
    products: [
      { name: "General Physician Consultation", sku: "CL-OP-01", barcode: "8908080001011", category: "OPD", unit: "visit", hsnCode: "9993", mrp: 500, sellingPrice: 400, costPrice: 0, gstRate: 0, stockQty: 999 },
      { name: "Complete Blood Count (CBC)", sku: "CL-LB-02", barcode: "8908080001028", category: "Blood Tests", unit: "test", hsnCode: "9993", mrp: 450, sellingPrice: 350, costPrice: 90, gstRate: 0, stockQty: 999 },
      { name: "Full Body Health Checkup Panel", sku: "CL-PK-03", barcode: "8908080001035", category: "Packages", unit: "package", hsnCode: "9993", mrp: 1999, sellingPrice: 1499, costPrice: 420, gstRate: 0, stockQty: 999 },
    ],
  },
  {
    code: "REPAIR_SERVICE",
    label: "Auto Garage / Repair",
    storeName: "TurboCare Auto & Mobile Workshop (Demo)",
    tagline: "Service Job Bays · Spare Parts + Labour Billing · Due Reminders",
    storeCategory: "GENERAL",
    businessCategoryCode: "REPAIR_SERVICE",
    tables: [
      { name: "Bay 1 (2W)", floor: "Workshop", seats: 1 },
      { name: "Bay 2 (4W)", floor: "Workshop", seats: 1 },
    ],
    products: [
      { name: "Full Periodic Bike Service", sku: "RP-SV-01", barcode: "8909090001011", category: "Service Labour", unit: "job", hsnCode: "9987", mrp: 850, sellingPrice: 699, costPrice: 150, gstRate: 18, stockQty: 999 },
      { name: "Castrol Power1 10W-40 1L", sku: "RP-OL-02", barcode: "8909090001028", category: "Consumables", brand: "Castrol", unit: "bottle", hsnCode: "2710", mrp: 520, sellingPrice: 465, costPrice: 380, gstRate: 18, stockQty: 35 },
      { name: "AC Gas Refill + Coil Clean", sku: "RP-AC-03", barcode: "8909090001035", category: "AC Repair", unit: "job", hsnCode: "9987", mrp: 1800, sellingPrice: 1450, costPrice: 350, gstRate: 18, stockQty: 999 },
    ],
  },
  {
    code: "HARDWARE_PAINT",
    label: "Hardware & Paint",
    storeName: "Shree Ganesh Hardware & Paints (Demo)",
    tagline: "18% / 28% GST · Loose Wire/Pipe Decimal Billing · Contractor Khata",
    storeCategory: "GENERAL",
    businessCategoryCode: "HARDWARE_PAINT",
    tables: [],
    products: [
      { name: "Asian Paints Apex Ultima 10L", sku: "HW-PN-01", barcode: "8901110001011", category: "Exterior Paints", brand: "Asian Paints", unit: "bucket", hsnCode: "3209", mrp: 4850, sellingPrice: 4150, costPrice: 3550, gstRate: 18, stockQty: 18 },
      { name: "Finolex Copper Wire 2.5mm", sku: "HW-EL-02", barcode: "8901110001028", category: "Electrical", brand: "Finolex", unit: "mtr", allowDecimalQty: true, hsnCode: "8544", mrp: 42, sellingPrice: 36, costPrice: 28, gstRate: 18, stockQty: 450 },
      { name: "Astral CPVC Pipe 1-inch (10ft)", sku: "HW-PL-03", barcode: "8901110001035", category: "Plumbing", brand: "Astral", unit: "pcs", hsnCode: "3917", mrp: 410, sellingPrice: 355, costPrice: 290, gstRate: 18, stockQty: 65 },
    ],
  },
  {
    code: "SWEET_SHOP",
    label: "Mithai & Bakery",
    storeName: "Brijwasi Sweets & Bakers (Demo)",
    tagline: "Loose Weight Mithai (250g/500g) · Gift Boxes · Shortcodes",
    storeCategory: "GROCERY",
    businessCategoryCode: "SWEET_SHOP",
    tables: [{ name: "T-01", floor: "Chaat Counter", seats: 4 }],
    products: [
      { name: "Desi Ghee Kaju Katli (Loose)", sku: "SW-KJ-01", barcode: "8901210001011", category: "Dry Fruit Sweets", unit: "kg", allowDecimalQty: true, expiryDaysAhead: 10, hsnCode: "2106", shortcode: "301", mrp: 1120, sellingPrice: 980, costPrice: 680, gstRate: 5, stockQty: 32 },
      { name: "Fresh Pineapple Celebration Cake 500g", sku: "SW-CK-02", barcode: "8901210001028", category: "Bakery Cakes", unit: "pcs", expiryDaysAhead: 3, hsnCode: "1905", shortcode: "302", mrp: 480, sellingPrice: 420, costPrice: 210, gstRate: 18, stockQty: 12 },
      { name: "Motichoor Ladoo (Desi Ghee)", sku: "SW-LD-03", barcode: "8901210001035", category: "Traditional", unit: "kg", allowDecimalQty: true, expiryDaysAhead: 5, hsnCode: "2106", shortcode: "303", mrp: 560, sellingPrice: 480, costPrice: 290, gstRate: 5, stockQty: 40 },
    ],
  },
  {
    code: "JEWELLERY",
    label: "Jewellery Showroom",
    storeName: "SwarnaRatna Jewellers (Demo)",
    tagline: "Gram Weight + 3% GST · Custom Hallmark Tag Invoices · Khata",
    storeCategory: "GENERAL",
    businessCategoryCode: "JEWELLERY",
    tables: [],
    products: [
      { name: "22K Hallmark Gold Chain", sku: "JW-CH-01", barcode: "8901310001011", category: "Gold 22K", unit: "gram", allowDecimalQty: true, hsnCode: "7113", mrp: 8200, sellingPrice: 7650, costPrice: 7100, gstRate: 3, stockQty: 185 },
      { name: "925 Sterling Silver Payal Pair", sku: "JW-SL-02", barcode: "8901310001028", category: "Silver 925", unit: "pair", hsnCode: "7113", mrp: 4500, sellingPrice: 3899, costPrice: 2950, gstRate: 3, stockQty: 22 },
    ],
  },
  {
    code: "STATIONERY",
    label: "Stationery & Books",
    storeName: "Vidya Book Depot & Stationery Mart (Demo)",
    tagline: "Books (0% GST) · Loose A4 Sheets & Reams · Box-to-Piece Pens & Pencils · Staplers",
    storeCategory: "GENERAL",
    businessCategoryCode: "STATIONERY",
    tables: [],
    products: [
      {
        name: "A4 Photocopier Paper Ream (500 Sheets)",
        sku: "ST-PP-01",
        barcode: "8901410001011",
        category: "A4 Paper, Sheets & Chart",
        brand: "JK Copier",
        size: "75 GSM / 500 Sheets",
        unit: "ream",
        hsnCode: "4802",
        shortcode: "401",
        mrp: 320,
        sellingPrice: 280,
        costPrice: 235,
        gstRate: 12,
        gstType: "INCLUSIVE",
        wholesalePrice: 260,
        minSellingPrice: 250,
        piecesPerPack: 500,
        looseUnit: "sheet",
        loosePrice: 1,
        looseBarcode: "8901410009014",
        stockQty: 30,
      },
      {
        name: "Loose Ruled Foolscap Pages (200 Bundle)",
        sku: "ST-PG-02",
        barcode: "8901410001028",
        category: "A4 Paper, Sheets & Chart",
        brand: "Sundaram",
        size: "Fullscape Single Line",
        unit: "pack",
        hsnCode: "4802",
        shortcode: "402",
        mrp: 160,
        sellingPrice: 130,
        costPrice: 95,
        gstRate: 12,
        gstType: "INCLUSIVE",
        piecesPerPack: 200,
        looseUnit: "page",
        loosePrice: 1,
        looseBarcode: "8901410009021",
        stockQty: 25,
      },
      {
        name: "Classmate Long Notebook (172 Pgs, Pack of 6)",
        sku: "ST-NB-03",
        barcode: "8901410001035",
        category: "Notebooks & Registers",
        brand: "Classmate",
        size: "Long Book (172 Pgs)",
        color: "Single Line",
        unit: "pack",
        hsnCode: "4820",
        shortcode: "403",
        mrp: 360,
        sellingPrice: 315,
        costPrice: 255,
        gstRate: 12,
        gstType: "INCLUSIVE",
        wholesalePrice: 295,
        piecesPerPack: 6,
        looseUnit: "book",
        loosePrice: 55,
        looseBarcode: "8901410009038",
        stockQty: 40,
      },
      {
        name: "Apsara Platinum Extra Dark Pencils (Box of 10)",
        sku: "ST-PC-04",
        barcode: "8901410001042",
        category: "Pencils, Erasers & Geometry",
        brand: "Apsara",
        size: "2B Extra Dark",
        unit: "box",
        hsnCode: "9609",
        shortcode: "404",
        mrp: 60,
        sellingPrice: 55,
        costPrice: 41,
        gstRate: 12,
        gstType: "INCLUSIVE",
        piecesPerPack: 10,
        looseUnit: "pcs",
        loosePrice: 6,
        looseBarcode: "8901410009045",
        stockQty: 50,
      },
      {
        name: "Cello Butterflow Ball Pen (Box of 10)",
        sku: "ST-PN-05",
        barcode: "8901410001059",
        category: "Pens & Markers",
        brand: "Cello",
        size: "0.7mm",
        color: "Blue Ink",
        unit: "box",
        hsnCode: "9608",
        shortcode: "405",
        mrp: 100,
        sellingPrice: 90,
        costPrice: 68,
        gstRate: 18,
        gstType: "INCLUSIVE",
        wholesalePrice: 82,
        piecesPerPack: 10,
        looseUnit: "pcs",
        loosePrice: 10,
        looseBarcode: "8901410009052",
        stockQty: 60,
      },
      {
        name: "NCERT Mathematics Class 10 Textbook",
        sku: "ST-BK-06",
        barcode: "8901410001066",
        category: "Printed Books & Guides",
        brand: "NCERT",
        size: "Paperback",
        color: "Class 10 Maths",
        unit: "book",
        hsnCode: "4901",
        shortcode: "406",
        mrp: 165,
        sellingPrice: 165,
        costPrice: 132,
        gstRate: 0,
        gstType: "EXEMPT",
        stockQty: 35,
      },
      {
        name: "Kangaro HD-10D Stapler + Pin Box",
        sku: "ST-ST-07",
        barcode: "8901410001073",
        category: "Staplers, Clips & Desk",
        brand: "Kangaro",
        size: "No.10 Mini",
        color: "Assorted",
        unit: "pcs",
        hsnCode: "8305",
        shortcode: "407",
        mrp: 115,
        sellingPrice: 98,
        costPrice: 72,
        gstRate: 18,
        gstType: "INCLUSIVE",
        stockQty: 28,
      },
      {
        name: "Kangaro No.10 Stapler Pins (20-Box Pack)",
        sku: "ST-SP-08",
        barcode: "8901410001080",
        category: "Staplers, Clips & Desk",
        brand: "Kangaro",
        size: "1000 Pins / Box",
        unit: "pack",
        hsnCode: "8305",
        shortcode: "408",
        mrp: 240,
        sellingPrice: 200,
        costPrice: 152,
        gstRate: 18,
        gstType: "INCLUSIVE",
        piecesPerPack: 20,
        looseUnit: "box",
        loosePrice: 12,
        looseBarcode: "8901410009083",
        stockQty: 18,
      },
      {
        name: "Classmate Archimedes Geometry Box",
        sku: "ST-GM-09",
        barcode: "8901410001097",
        category: "Pencils, Erasers & Geometry",
        brand: "Classmate",
        size: "Full Metal Set",
        unit: "pcs",
        hsnCode: "9017",
        shortcode: "409",
        mrp: 165,
        sellingPrice: 145,
        costPrice: 108,
        gstRate: 18,
        gstType: "INCLUSIVE",
        stockQty: 24,
      },
      {
        name: "Fevicol MR Craft Adhesive Bottle 100g",
        sku: "ST-GL-10",
        barcode: "8901410001103",
        category: "Files, Folders & Tape",
        brand: "Pidilite",
        size: "100g Squeeze Bottle",
        unit: "pcs",
        hsnCode: "3506",
        shortcode: "410",
        mrp: 55,
        sellingPrice: 50,
        costPrice: 38,
        gstRate: 18,
        gstType: "INCLUSIVE",
        stockQty: 45,
      },
      {
        name: "Transparent BOPP Cello Tape 1-Inch (65m)",
        sku: "ST-TP-11",
        barcode: "8901410001110",
        category: "Files, Folders & Tape",
        brand: "Wonder",
        size: "24mm x 65m",
        unit: "roll",
        hsnCode: "3919",
        shortcode: "411",
        mrp: 45,
        sellingPrice: 38,
        costPrice: 25,
        gstRate: 18,
        gstType: "INCLUSIVE",
        stockQty: 55,
      },
      {
        name: "Camlin Student Poster Colors (12 Shades)",
        sku: "ST-AR-12",
        barcode: "8901410001127",
        category: "Art & Craft Supplies",
        brand: "Camel",
        size: "12 x 10ml Bottles",
        unit: "set",
        hsnCode: "3213",
        shortcode: "412",
        mrp: 195,
        sellingPrice: 175,
        costPrice: 132,
        gstRate: 18,
        gstType: "INCLUSIVE",
        stockQty: 20,
      },
    ],
  },
];

export function getDemoPreset(code?: string | null): DemoVerticalPreset {
  const clean = (code || "ALL_PANELS").trim().toUpperCase();
  return (
    DEMO_VERTICAL_PRESETS.find(
      (p) => p.code === clean || p.businessCategoryCode === clean
    ) ?? DEMO_VERTICAL_PRESETS[0]
  );
}

async function seedProductsAndTablesForPreset(
  storeId: string,
  preset: DemoVerticalPreset
): Promise<void> {
  // Replace only DM-/GR-/CL-/... demo sample items cleanly while keeping invoice integrity
  await prisma.product.updateMany({
    where: { storeId },
    data: { isActive: false },
  });

  const now = Date.now();
  for (const item of preset.products) {
    const expiryDate = item.expiryDaysAhead
      ? new Date(now + item.expiryDaysAhead * 86400000)
      : null;
    const modifiersJson = serializeProductModifiersAndMeta([], {
      gstType: item.gstType ?? (item.gstRate === 0 ? "EXEMPT" : "INCLUSIVE"),
      wholesalePrice: item.wholesalePrice ?? null,
      minSellingPrice: item.minSellingPrice ?? null,
      piecesPerPack: item.piecesPerPack ?? null,
      looseUnit: item.looseUnit ?? null,
      loosePrice: item.loosePrice ?? null,
      looseBarcode: item.looseBarcode ?? null,
    });

    await prisma.product.upsert({
      where: { storeId_barcode: { storeId, barcode: item.barcode } },
      update: {
        name: item.name,
        sku: item.sku,
        category: item.category,
        brand: item.brand ?? null,
        size: item.size ?? null,
        color: item.color ?? null,
        unit: item.unit,
        packSize: item.packSize ?? null,
        allowDecimalQty: Boolean(item.allowDecimalQty),
        batchNo: item.batchNo ?? null,
        expiryDate,
        hsnCode: item.hsnCode ?? null,
        shortcode: item.shortcode ?? null,
        modifiersJson,
        mrp: item.mrp,
        sellingPrice: item.sellingPrice,
        costPrice: item.costPrice,
        gstRate: item.gstRate,
        stockQty: item.stockQty,
        isActive: true,
      },
      create: {
        storeId,
        name: item.name,
        sku: item.sku,
        barcode: item.barcode,
        category: item.category,
        brand: item.brand ?? null,
        size: item.size ?? null,
        color: item.color ?? null,
        unit: item.unit,
        packSize: item.packSize ?? null,
        allowDecimalQty: Boolean(item.allowDecimalQty),
        batchNo: item.batchNo ?? null,
        expiryDate,
        hsnCode: item.hsnCode ?? null,
        shortcode: item.shortcode ?? null,
        modifiersJson,
        mrp: item.mrp,
        sellingPrice: item.sellingPrice,
        costPrice: item.costPrice,
        gstRate: item.gstRate,
        stockQty: item.stockQty,
        lowStockAt: 5,
        isActive: true,
      },
    });
  }

  await prisma.diningTable.deleteMany({ where: { storeId } }).catch(() => {});
  for (let idx = 0; idx < preset.tables.length; idx++) {
    const t = preset.tables[idx];
    await prisma.diningTable
      .create({
        data: {
          storeId,
          tableName: t.name,
          areaName: t.floor,
          capacity: t.seats,
          status: idx === 0 ? "OCCUPIED" : "VACANT",
        },
      })
      .catch(() => {});
  }
}

export async function ensureDemoShowcaseAccount(verticalCode?: string | null) {
  await ensureOfflineSyncTable();
  const preset = getDemoPreset(verticalCode);

  let plan = await prisma.subscriptionPlan.findFirst({
    where: { code: "DEMO_ENTERPRISE" },
  });
  if (!plan) {
    plan = await prisma.subscriptionPlan.create({
      data: {
        name: "Demo All-Access Showcase",
        code: "DEMO_ENTERPRISE",
        description: "Client presentation sandbox across all verticals",
        price: 0,
        interval: "YEARLY",
        durationDays: 3650,
        maxProducts: 50000,
        maxBillsPerMonth: 100000,
        allowWhatsapp: true,
        allowSms: true,
        allowCreditLedger: true,
        allowBarcodeTags: true,
        isActive: true,
      },
    });
  }

  const expiresAt = new Date(Date.now() + 365 * 86400000);
  const store = await prisma.store.upsert({
    where: { id: DEMO_STORE_ID },
    update: {
      name: preset.storeName,
      category: preset.storeCategory,
      businessCategoryCode: preset.businessCategoryCode,
      tagline: preset.tagline,
      featureOverridesJson: preset.overrides
        ? JSON.stringify(preset.overrides)
        : null,
      isActive: true,
      subscriptionStatus: "ACTIVE",
      planId: plan.id,
      planExpiresAt: expiresAt,
    },
    create: {
      id: DEMO_STORE_ID,
      name: preset.storeName,
      slug: DEMO_STORE_SLUG,
      category: preset.storeCategory,
      businessCategoryCode: preset.businessCategoryCode,
      ownerName: "BillBadshah Demo Host",
      phone: "8735995467",
      altPhone: "9876543210",
      email: DEMO_USER_EMAIL,
      address: "Demo Experience Center, Ring Road",
      city: "Surat",
      state: "Gujarat",
      gstin: "24AABCU9603R1ZM",
      defaultHsn: "2106",
      upiId: "billbadshah@upi",
      upiName: "BillBadshah Demo",
      invoicePrefix: "DEMO",
      nextInvoiceNo: 101,
      gstEnabled: true,
      taxInclusive: true,
      tagline: preset.tagline,
      featureOverridesJson: preset.overrides
        ? JSON.stringify(preset.overrides)
        : null,
      isActive: true,
      planId: plan.id,
      subscriptionStatus: "ACTIVE",
      planExpiresAt: expiresAt,
    },
    include: { plan: true },
  });

  const pwHash = await bcrypt.hash(DEMO_USER_PASS, 8);
  const user = await prisma.user.upsert({
    where: { email: DEMO_USER_EMAIL },
    update: {
      name: "Client Demo Presenter",
      passwordHash: pwHash,
      role: "STORE_OWNER",
      isActive: true,
      storeId: store.id,
    },
    create: {
      id: "user_demo_showcase",
      name: "Client Demo Presenter",
      email: DEMO_USER_EMAIL,
      phone: "8735995467",
      passwordHash: pwHash,
      role: "STORE_OWNER",
      isActive: true,
      storeId: store.id,
    },
  });

  await seedProductsAndTablesForPreset(store.id, preset);

  // Seed baseline demo customers & sample invoice if store has none
  const custCount = await prisma.customer.count({ where: { storeId: store.id } });
  if (custCount === 0) {
    const c1 = await prisma.customer.create({
      data: {
        storeId: store.id,
        partyType: "CUSTOMER",
        name: "Ramesh Patel (Demo Regular)",
        phone: "9876543210",
        address: "Ring Road, Surat",
        totalBilled: 2450,
        totalPaid: 1850,
        balanceDue: 600,
      },
    });
    await prisma.customer.create({
      data: {
        storeId: store.id,
        partyType: "CUSTOMER",
        name: "Neha Sharma (VIP Member)",
        phone: "9825011223",
        loyaltyPoints: 140,
        visitCount: 8,
        totalBilled: 8900,
        totalPaid: 8900,
        balanceDue: 0,
      },
    });
    await prisma.customer.create({
      data: {
        storeId: store.id,
        partyType: "SUPPLIER",
        name: "Mahavir Wholesale Distributors",
        phone: "9712004455",
        gstin: "24AABCM1234F1Z2",
        totalBilled: 45000,
        totalPaid: 45000,
        balanceDue: 0,
      },
    });

    await prisma.invoice
      .create({
        data: {
          storeId: store.id,
          invoiceNo: "DEMO-100",
          cashierId: user.id,
          customerId: c1.id,
          customerName: c1.name,
          customerPhone: c1.phone,
          docType: "TAX_INVOICE",
          orderType: "COUNTER",
          subtotal: 1238.1,
          discountAmount: 0,
          taxAmount: 61.9,
          grandTotal: 1300,
          paymentMode: "UPI",
          paymentStatus: "PAID",
          paidAmount: 1300,
          dueAmount: 0,
          upiPaid: 1300,
          status: "PAID",
          items: {
            create: [
              {
                productName: preset.products[0]?.name || "Sample Showcase Item",
                barcode: preset.products[0]?.barcode || "8901010001011",
                unit: preset.products[0]?.unit || "pcs",
                qty: 1,
                mrp: 1500,
                unitPrice: 1300,
                gstRate: 5,
                taxAmount: 61.9,
                lineTotal: 1300,
              },
            ],
          },
        },
      })
      .catch(() => {});

    await prisma.kitchenOrder
      .create({
        data: {
          id: `kot_demo_${randomUUID().slice(0, 8)}`,
          storeId: store.id,
          kotNo: "KOT-101",
          orderType: "ONLINE",
          channel: "SWIGGY",
          station: "MAIN_KITCHEN",
          status: "PREPARING",
          customerName: "Ankit Mehta (Online Order)",
          customerPhone: "9898012345",
          itemsJson: JSON.stringify([
            {
              productName: preset.products[0]?.name || "Sample Order Item",
              qty: 2,
              unit: preset.products[0]?.unit || "pcs",
              unitPrice: 250,
              gstRate: 5,
            },
          ]),
          subtotal: 500,
          totalAmount: 500,
        },
      })
      .catch(() => {});
  }

  return { store, user, preset };
}

export async function switchDemoVertical(verticalCode: string) {
  const { store, preset } = await ensureDemoShowcaseAccount(verticalCode);
  return { store, preset };
}
