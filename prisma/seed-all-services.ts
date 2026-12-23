import {
  Customer,
  DiningTable,
  DiscountType,
  Invoice,
  InvoiceItem,
  InvoiceStatus,
  LedgerType,
  MessageChannel,
  MessageStatus,
  PaymentMode,
  PaymentStatus,
  PlanInterval,
  PrismaClient,
  Product,
  StockMoveType,
  StoreCategory,
  SubscriptionStatus,
  UserRole,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  DEFAULT_BUSINESS_CATEGORIES,
  getStarterTablesForCategory,
  isServiceUnit,
} from "../src/lib/categories";

const prisma = new PrismaClient();

interface ProductSeedSpec {
  name: string;
  category: string;
  brand?: string;
  size?: string;
  color?: string;
  fabric?: string;
  unit: string;
  packSize?: string;
  allowDecimalQty?: boolean;
  batchNo?: string;
  expiryDaysOffset?: number;
  hsnCode?: string;
  shortcode?: string;
  isRawMaterial?: boolean;
  costPrice: number;
  mrp: number;
  sellingPrice: number;
  gstRate: number;
  stockQty: number;
  lowStockAt: number;
}

interface VerticalSeedSpec {
  businessCategoryCode: string;
  category: StoreCategory;
  storeName: string;
  slug: string;
  ownerName: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  address: string;
  gstin: string;
  upiId: string;
  invoicePrefix: string;
  tagline: string;
  gstEnabled: boolean;
  taxInclusive: boolean;
  products: ProductSeedSpec[];
  suppliers: { name: string; phone: string; gstin?: string; address: string }[];
  expenses: { category: string; title: string; amount: number; mode: string }[];
  coupons: {
    code: string;
    title: string;
    discountType: "PERCENT" | "FLAT";
    discountValue: number;
    minOrderAmount: number;
    maxDiscount: number;
  }[];
  kots?: {
    orderType: string;
    channel: string;
    station: string;
    status: string;
    tableName?: string;
    notes?: string;
    itemIndices: number[];
    linkedToInvoice?: boolean;
  }[];
  reminders: { title: string; message: string; type: string; daysDue: number }[];
}

function daysAgo(days: number, hour = 14): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, Math.floor(Math.random() * 50), 0, 0);
  return d;
}

function daysFromNow(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(23, 59, 59, 0);
  return d;
}

function computeEan13(seed12: string): string {
  const digits = seed12.replace(/\D/g, "").padEnd(12, "0").slice(0, 12);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const val = Number(digits[i]);
    sum += i % 2 === 0 ? val : val * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return `${digits}${check}`;
}

const VERTICAL_SPECS: VerticalSeedSpec[] = [
  {
    businessCategoryCode: "CLOTH_RETAIL",
    category: StoreCategory.CLOTH_RETAIL,
    storeName: "Urban Thread Fashion Studio",
    slug: "urban-thread-fashion",
    ownerName: "Aarav Mehta",
    phone: "9825011101",
    email: "cloth@billinpos.in",
    city: "Ahmedabad",
    state: "Gujarat",
    address: "Shop 14, Fashion Street, CG Road",
    gstin: "24AABCU9603R1ZM",
    upiId: "urbanthread@okaxis",
    invoicePrefix: "UTF",
    tagline: "Everyday & Festive Ethnic Fashion",
    gstEnabled: true,
    taxInclusive: true,
    products: [
      { name: "Men's Slim Fit Oxford Shirt", category: "Shirts", brand: "Louis Philippe", size: "L", color: "Sky Blue", fabric: "100% Cotton", unit: "pcs", hsnCode: "6205", costPrice: 780, mrp: 1499, sellingPrice: 1299, gstRate: 12, stockQty: 26, lowStockAt: 5 },
      { name: "Classic Indigo Tapered Jeans", category: "Jeans", brand: "Levi's", size: "32", color: "Dark Indigo", fabric: "Stretch Denim", unit: "pcs", hsnCode: "6203", costPrice: 1150, mrp: 2299, sellingPrice: 1999, gstRate: 12, stockQty: 18, lowStockAt: 4 },
      { name: "Festive Lakhnavi Kurta Set", category: "Kurtas", brand: "Manyavar", size: "XL", color: "Ivory Cream", fabric: "Cotton Silk", unit: "set", hsnCode: "6205", costPrice: 1420, mrp: 2799, sellingPrice: 2499, gstRate: 12, stockQty: 14, lowStockAt: 4 },
      { name: "Kanjivaram Zari Border Saree", category: "Sarees", brand: "Vastra Kala", size: "Free Size", color: "Royal Maroon", fabric: "Art Silk", unit: "pcs", hsnCode: "5407", costPrice: 1950, mrp: 3999, sellingPrice: 3499, gstRate: 5, stockQty: 9, lowStockAt: 3 },
      { name: "Oversized Crew Neck T-Shirt", category: "T-Shirts", brand: "Jack & Jones", size: "M", color: "Olive Green", fabric: "Combed Cotton", unit: "pcs", hsnCode: "6109", costPrice: 360, mrp: 799, sellingPrice: 649, gstRate: 5, stockQty: 38, lowStockAt: 8 },
      { name: "Formal Pleated Cotton Chinos", category: "Trousers", brand: "Van Heusen", size: "34", color: "Khaki Beige", fabric: "Twill Cotton", unit: "pcs", hsnCode: "6203", costPrice: 820, mrp: 1699, sellingPrice: 1449, gstRate: 12, stockQty: 3, lowStockAt: 5 },
      { name: "Kids Denim Sherpa Jacket", category: "Kids Wear", brand: "Gini & Jony", size: "S", color: "Washed Blue", fabric: "Denim Fleece", unit: "pcs", hsnCode: "6201", costPrice: 650, mrp: 1299, sellingPrice: 1099, gstRate: 12, stockQty: 12, lowStockAt: 4 },
      { name: "Winter Zipper Fleece Hoodie", category: "Winter Wear", brand: "Puma", size: "L", color: "Charcoal Black", fabric: "Fleece", unit: "pcs", hsnCode: "6110", costPrice: 920, mrp: 1899, sellingPrice: 1599, gstRate: 12, stockQty: 15, lowStockAt: 4 },
      { name: "Full-Grain Leather Formal Belt", category: "Accessories", brand: "Woodland", size: "34", color: "Tan Brown", fabric: "Leather", unit: "pcs", hsnCode: "4203", costPrice: 320, mrp: 699, sellingPrice: 549, gstRate: 18, stockQty: 2, lowStockAt: 5 },
    ],
    suppliers: [
      { name: "Surat Textile Looms Pvt Ltd", phone: "9898011221", gstin: "24AABCS1122K1Z1", address: "Ring Road Textile Market, Surat" },
      { name: "Mumbai Apparel Distributors", phone: "9820199882", gstin: "27AAACM9988M1Z5", address: "Lower Parel, Mumbai" },
    ],
    expenses: [
      { category: "Store Rent", title: "Showroom Monthly Rent", amount: 28000, mode: "UPI" },
      { category: "Utilities", title: "AC & Showroom Lighting Bill", amount: 4650, mode: "UPI" },
      { category: "Packaging", title: "Printed Paper Carry Bags (500 pcs)", amount: 1850, mode: "CASH" },
    ],
    coupons: [
      { code: "STYLE10", title: "Flat 10% Off Above ₹1500", discountType: "PERCENT", discountValue: 10, minOrderAmount: 1500, maxDiscount: 500 },
      { code: "FESTIVE200", title: "₹200 Off Ethnic Wear", discountType: "FLAT", discountValue: 200, minOrderAmount: 2000, maxDiscount: 200 },
    ],
    reminders: [
      { title: "Restock Formal Chinos & Belts", message: "2 fast-moving SKU items are below threshold.", type: "GENERAL", daysDue: 1 },
      { title: "Supplier Payment Due", message: "Surat Textile Looms invoice settlement scheduled.", type: "PAYMENT_DUE", daysDue: 3 },
    ],
  },
  {
    businessCategoryCode: "GROCERY",
    category: StoreCategory.GROCERY,
    storeName: "FreshMart Super Kirana",
    slug: "freshmart-super-kirana",
    ownerName: "Kiranbhai Desai",
    phone: "9825122202",
    email: "grocery@billinpos.in",
    city: "Surat",
    state: "Gujarat",
    address: "Plot 8, Adajan Gam Main Road",
    gstin: "24AABCF2202R1Z8",
    upiId: "freshmart@okicici",
    invoicePrefix: "FMK",
    tagline: "Daily Needs, Staples & Fresh Dairy",
    gstEnabled: true,
    taxInclusive: true,
    products: [
      { name: "India Gate Classic Basmati Rice", category: "Staples & Grains", brand: "India Gate", size: "5kg", unit: "pack", packSize: "5kg Bag", hsnCode: "1006", costPrice: 460, mrp: 640, sellingPrice: 575, gstRate: 5, stockQty: 24, lowStockAt: 5 },
      { name: "Loose Desi Toor Dal", category: "Staples & Grains", brand: "Loose Farm", size: "per kg", unit: "kg", packSize: "Loose Kg", allowDecimalQty: true, hsnCode: "0713", costPrice: 122, mrp: 165, sellingPrice: 148, gstRate: 0, stockQty: 45.5, lowStockAt: 10 },
      { name: "Aashirvaad Shudh Chakki Atta", category: "Staples & Grains", brand: "Aashirvaad", size: "10kg", unit: "pack", packSize: "10kg", hsnCode: "1101", batchNo: "ASH-2612", expiryDaysOffset: 90, costPrice: 365, mrp: 470, sellingPrice: 425, gstRate: 0, stockQty: 19, lowStockAt: 5 },
      { name: "Fortune Sunlite Sunflower Oil", category: "Cooking Oil & Ghee", brand: "Fortune", size: "1L", unit: "ltr", packSize: "1L Pouch", batchNo: "FRT-884", expiryDaysOffset: 180, hsnCode: "1512", costPrice: 118, mrp: 155, sellingPrice: 138, gstRate: 5, stockQty: 36, lowStockAt: 8 },
      { name: "Amul Gold Full Cream Milk", category: "Dairy & Bakery", brand: "Amul", size: "500ml", unit: "pack", packSize: "500ml", batchNo: "AML-22D", expiryDaysOffset: 2, hsnCode: "0401", costPrice: 30, mrp: 33, sellingPrice: 33, gstRate: 0, stockQty: 42, lowStockAt: 10 },
      { name: "Amul Pure Cow Ghee", category: "Cooking Oil & Ghee", brand: "Amul", size: "500ml", unit: "box", packSize: "500ml Jar", batchNo: "AMG-104", expiryDaysOffset: 12, hsnCode: "0405", costPrice: 280, mrp: 345, sellingPrice: 325, gstRate: 12, stockQty: 3, lowStockAt: 5 },
      { name: "Maggi 2-Minute Masala Noodles", category: "Snacks & Noodles", brand: "Nestle", size: "70g", unit: "pack", packSize: "70g Pack", batchNo: "MAG-119", expiryDaysOffset: 140, hsnCode: "1902", costPrice: 11.5, mrp: 14, sellingPrice: 14, gstRate: 12, stockQty: 96, lowStockAt: 20 },
      { name: "Tata Tea Gold Leaf", category: "Beverages", brand: "Tata Tea", size: "250g", unit: "pack", packSize: "250g", hsnCode: "0902", costPrice: 124, mrp: 165, sellingPrice: 150, gstRate: 5, stockQty: 28, lowStockAt: 6 },
      { name: "MDH Garam Masala Blend", category: "Spices & Masala", brand: "MDH", size: "100g", unit: "box", packSize: "100g", batchNo: "MDH-77", expiryDaysOffset: 14, hsnCode: "0910", costPrice: 68, mrp: 94, sellingPrice: 85, gstRate: 5, stockQty: 22, lowStockAt: 6 },
      { name: "Surf Excel Easy Wash Detergent", category: "Household", brand: "Surf Excel", size: "1kg", unit: "pack", packSize: "1kg", hsnCode: "3402", costPrice: 116, mrp: 150, sellingPrice: 138, gstRate: 18, stockQty: 4, lowStockAt: 6 },
    ],
    suppliers: [
      { name: "Patel FMCG Wholesale Hub", phone: "9825044551", gstin: "24AABCP4455D1Z2", address: "APMC Market Yard, Surat" },
      { name: "Amul Dairy Authorized Agency", phone: "9825066772", gstin: "24AAACA6677L1Z9", address: "Athwa Gate, Surat" },
    ],
    expenses: [
      { category: "Helper Wages", title: "Delivery Boy Daily Allowance", amount: 750, mode: "CASH" },
      { category: "Refrigeration", title: "Chiller Maintenance & Ice", amount: 1200, mode: "CASH" },
      { category: "Packaging", title: "Kirana Brown Bags & Twine", amount: 680, mode: "UPI" },
    ],
    coupons: [
      { code: "KIRANA5", title: "5% Off Monthly Ration", discountType: "PERCENT", discountValue: 5, minOrderAmount: 1000, maxDiscount: 250 },
      { code: "FRESH50", title: "₹50 Off on Fresh Basket", discountType: "FLAT", discountValue: 50, minOrderAmount: 500, maxDiscount: 50 },
    ],
    reminders: [
      { title: "Check Amul Milk & Ghee Batch Expiry", message: "Daily dairy batch expires soon; rotate front shelf.", type: "STOCK_EXPIRY", daysDue: 1 },
      { title: "Low Stock on Surf Excel 1kg", message: "Only 4 packs remaining in shelf.", type: "GENERAL", daysDue: 2 },
    ],
  },
  {
    businessCategoryCode: "RESTAURANT_CAFE",
    category: StoreCategory.GENERAL,
    storeName: "Spice Courtyard Cafe & Kitchen",
    slug: "spice-courtyard-cafe",
    ownerName: "Rohan Kulkarni",
    phone: "9823033303",
    email: "cafe@billinpos.in",
    city: "Pune",
    state: "Maharashtra",
    address: "Lane 6, Koregaon Park",
    gstin: "27AABCS3303F1Z4",
    upiId: "spicecourtyard@okhdfcbank",
    invoicePrefix: "SCC",
    tagline: "Woodfire Bistro, Tandoor & Specialty Coffee",
    gstEnabled: true,
    taxInclusive: false,
    products: [
      { name: "Paneer Butter Masala", category: "Main Course", size: "Full", unit: "plate", shortcode: "PBM", hsnCode: "9963", costPrice: 95, mrp: 310, sellingPrice: 280, gstRate: 5, stockQty: 999, lowStockAt: 0 },
      { name: "Garlic Butter Naan", category: "Breads & Rice", size: "Regular", unit: "pcs", shortcode: "GBN", hsnCode: "9963", costPrice: 18, mrp: 75, sellingPrice: 65, gstRate: 5, stockQty: 999, lowStockAt: 0 },
      { name: "Crispy Masala Dosa", category: "Starters & Snacks", size: "Regular", unit: "plate", shortcode: "MD", hsnCode: "9963", costPrice: 40, mrp: 160, sellingPrice: 140, gstRate: 5, stockQty: 999, lowStockAt: 0 },
      { name: "Hyderabadi Veg Dum Biryani", category: "Breads & Rice", size: "Full", unit: "bowl", shortcode: "VB", hsnCode: "9963", costPrice: 85, mrp: 280, sellingPrice: 250, gstRate: 5, stockQty: 999, lowStockAt: 0 },
      { name: "Farmhouse Woodfire Pizza", category: "Fast Food & Pizza", size: "Medium", unit: "pcs", shortcode: "FWP", hsnCode: "9963", costPrice: 120, mrp: 420, sellingPrice: 360, gstRate: 5, stockQty: 999, lowStockAt: 0 },
      { name: "Classic Belgian Cold Coffee", category: "Tea, Coffee & Shakes", size: "Large", unit: "cup", shortcode: "CC", hsnCode: "9963", costPrice: 35, mrp: 170, sellingPrice: 149, gstRate: 5, stockQty: 999, lowStockAt: 0 },
      { name: "Kullad Adrak Masala Chai", category: "Tea, Coffee & Shakes", size: "Regular", unit: "cup", shortcode: "MC", hsnCode: "9963", costPrice: 10, mrp: 50, sellingPrice: 40, gstRate: 5, stockQty: 999, lowStockAt: 0 },
      { name: "Maharaja Executive Veg Thali", category: "Combos & Thali", size: "Full", unit: "combo", shortcode: "THL", hsnCode: "9963", costPrice: 110, mrp: 360, sellingPrice: 320, gstRate: 5, stockQty: 999, lowStockAt: 0 },
      { name: "Hot Sizzling Brownie & Ice Cream", category: "Desserts & Ice Cream", size: "Regular", unit: "plate", shortcode: "BRN", hsnCode: "9963", costPrice: 55, mrp: 210, sellingPrice: 185, gstRate: 5, stockQty: 999, lowStockAt: 0 },
      { name: "Fresh Malai Paneer Block", category: "Raw Ingredients", unit: "kg", allowDecimalQty: true, isRawMaterial: true, hsnCode: "0406", costPrice: 340, mrp: 420, sellingPrice: 400, gstRate: 5, stockQty: 18.5, lowStockAt: 4 },
      { name: "Aged Basmati Kitchen Sack", category: "Raw Ingredients", unit: "kg", allowDecimalQty: true, isRawMaterial: true, hsnCode: "1006", costPrice: 92, mrp: 120, sellingPrice: 110, gstRate: 5, stockQty: 32, lowStockAt: 8 },
      { name: "Mozzarella Pizza Cheese", category: "Raw Ingredients", unit: "kg", allowDecimalQty: true, isRawMaterial: true, hsnCode: "0406", costPrice: 440, mrp: 520, sellingPrice: 500, gstRate: 12, stockQty: 10, lowStockAt: 2 },
    ],
    suppliers: [
      { name: "Sahyadri Fresh Dairy & Vegetables", phone: "9823099112", address: "Market Yard, Gultekdi, Pune" },
      { name: "Metro HoReCa Kitchen Supplies", phone: "9823088443", gstin: "27AAACM3321R1Z2", address: "Viman Nagar, Pune" },
    ],
    expenses: [
      { category: "Kitchen Gas", title: "Commercial LPG Cylinder Refill (2)", amount: 3840, mode: "CASH" },
      { category: "Staff Meal & Tea", title: "Kitchen Staff Shift Allowance", amount: 950, mode: "CASH" },
    ],
    coupons: [
      { code: "CAFE15", title: "15% Off Table Dining", discountType: "PERCENT", discountValue: 15, minOrderAmount: 600, maxDiscount: 300 },
      { code: "BISTRO100", title: "₹100 Off Combos & Pizza", discountType: "FLAT", discountValue: 100, minOrderAmount: 799, maxDiscount: 100 },
    ],
    kots: [
      { orderType: "DINE_IN", channel: "COUNTER", station: "TANDOOR_KITCHEN", status: "PREPARING", tableName: "T1", notes: "Less spicy paneer", itemIndices: [0, 1, 5] },
      { orderType: "DELIVERY", channel: "ZOMATO", station: "MAIN_KITCHEN", status: "READY", notes: "Cutlery required", itemIndices: [4, 5, 8] },
      { orderType: "ONLINE", channel: "DIRECT", station: "APP_ORDER", status: "PREPARING", notes: "Customer App order - extra green chutney", itemIndices: [3, 6] },
      { orderType: "DINE_IN", channel: "COUNTER", station: "MAIN_KITCHEN", status: "SERVED", tableName: "A1", itemIndices: [7, 6], linkedToInvoice: true },
    ],
    reminders: [
      { title: "Weekend Zomato Promo Check", message: "Review active menu pricing for weekend dinner rush.", type: "GENERAL", daysDue: 2 },
    ],
  },
  {
    businessCategoryCode: "HOTEL_RESORT",
    category: StoreCategory.GENERAL,
    storeName: "Royal Heritage Inn & Suites",
    slug: "royal-heritage-inn",
    ownerName: "Vikramaditya Rathore",
    phone: "9829044404",
    email: "hotel@billinpos.in",
    city: "Jaipur",
    state: "Rajasthan",
    address: "Bani Park Heritage Enclave",
    gstin: "08AABCR4404H1Z6",
    upiId: "royalheritage@okicici",
    invoicePrefix: "RHI",
    tagline: "Boutique Suites, Dining & Concierge",
    gstEnabled: true,
    taxInclusive: false,
    products: [
      { name: "Deluxe AC King Room Tariff", category: "Room Stay & Tariff", size: "Deluxe", unit: "night", shortcode: "DLX", hsnCode: "9963", costPrice: 1200, mrp: 3600, sellingPrice: 3200, gstRate: 12, stockQty: 999, lowStockAt: 0 },
      { name: "Royal Heritage Suite Stay", category: "Room Stay & Tariff", size: "Suite", unit: "night", shortcode: "STE", hsnCode: "9963", costPrice: 2200, mrp: 6500, sellingPrice: 5800, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Standard AC Room Tariff", category: "Room Stay & Tariff", size: "Standard AC", unit: "night", shortcode: "STD", hsnCode: "9963", costPrice: 800, mrp: 2500, sellingPrice: 2200, gstRate: 12, stockQty: 999, lowStockAt: 0 },
      { name: "Rajasthani Dal Baati Churma Platter", category: "Room Service Food", size: "Full Plate", unit: "plate", shortcode: "DBC", hsnCode: "9963", costPrice: 120, mrp: 420, sellingPrice: 380, gstRate: 5, stockQty: 999, lowStockAt: 0 },
      { name: "Continental Morning Buffet Breakfast", category: "Restaurant & Dining", size: "Full Plate", unit: "plate", shortcode: "BFB", hsnCode: "9963", costPrice: 110, mrp: 350, sellingPrice: 299, gstRate: 5, stockQty: 999, lowStockAt: 0 },
      { name: "Darbar Banquet Conference Hall", category: "Banquet & Hall", size: "Full Day", unit: "hr", shortcode: "BNQ", hsnCode: "9963", costPrice: 800, mrp: 3000, sellingPrice: 2500, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Express Guest Suit Laundry", category: "Laundry & Housekeeping", unit: "service", shortcode: "LND", hsnCode: "9997", costPrice: 80, mrp: 300, sellingPrice: 250, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Ayurvedic Abhyanga Spa Session", category: "Spa & Amenities", size: "Full Day", unit: "service", shortcode: "SPA", hsnCode: "9997", costPrice: 400, mrp: 1800, sellingPrice: 1500, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Jaipur Airport Sedan Transfer", category: "Travel & Cab Desk", unit: "service", shortcode: "CAB", hsnCode: "9964", costPrice: 450, mrp: 1100, sellingPrice: 950, gstRate: 5, stockQty: 999, lowStockAt: 0 },
      { name: "Pantry Coffee Beans Arabica", category: "Pantry Raw Material", unit: "kg", allowDecimalQty: true, isRawMaterial: true, hsnCode: "0901", costPrice: 750, mrp: 950, sellingPrice: 900, gstRate: 5, stockQty: 6.5, lowStockAt: 2 },
    ],
    suppliers: [
      { name: "Jaipur Linen & Amenity House", phone: "9829011220", gstin: "08AABCJ1120P1Z3", address: "MI Road, Jaipur" },
      { name: "PinkCity Hospitality Gourmet", phone: "9829033445", address: "C-Scheme, Jaipur" },
    ],
    expenses: [
      { category: "Housekeeping", title: "Fresh Linen Wash & Disinfectants", amount: 3400, mode: "UPI" },
      { category: "Garden & Pool", title: "Courtyard Maintenance", amount: 2200, mode: "CASH" },
    ],
    coupons: [
      { code: "STAY10", title: "10% Off Direct Room Booking", discountType: "PERCENT", discountValue: 10, minOrderAmount: 3000, maxDiscount: 1200 },
      { code: "DINNER150", title: "₹150 Off Room Service", discountType: "FLAT", discountValue: 150, minOrderAmount: 800, maxDiscount: 150 },
    ],
    kots: [
      { orderType: "DINE_IN", channel: "COUNTER", station: "ROOM_SERVICE", status: "PREPARING", tableName: "Room 101", notes: "Deliver at 8 PM", itemIndices: [3, 4] },
      { orderType: "ONLINE", channel: "DIRECT", station: "APP_ORDER", status: "READY", tableName: "Suite 201", notes: "Guest morning spa & breakfast", itemIndices: [4, 7] },
    ],
    reminders: [
      { title: "Suite 201 Late Checkout Request", message: "Extended till 2:00 PM approved by front desk.", type: "GENERAL", daysDue: 1 },
    ],
  },
  {
    businessCategoryCode: "SWEET_SHOP",
    category: StoreCategory.GENERAL,
    storeName: "Bikaner Royal Mithai & Bakers",
    slug: "bikaner-royal-mithai",
    ownerName: "Mahendra Agarwal",
    phone: "9826055505",
    email: "mithai@billinpos.in",
    city: "Indore",
    state: "Madhya Pradesh",
    address: "56 Dukan Food Street, New Palasia",
    gstin: "23AABCB5505M1Z1",
    upiId: "bikanermithai@okaxis",
    invoicePrefix: "BRM",
    tagline: "Pure Desi Ghee Mithai, Namkeen & Celebration Cakes",
    gstEnabled: true,
    taxInclusive: true,
    products: [
      { name: "Silver Leaf Kaju Katli", category: "Dry Fruit Mithai", size: "500g", unit: "kg", allowDecimalQty: true, shortcode: "KK", batchNo: "KK-1222", expiryDaysOffset: 10, hsnCode: "2106", costPrice: 680, mrp: 1120, sellingPrice: 1040, gstRate: 5, stockQty: 24.5, lowStockAt: 4 },
      { name: "Pure Desi Ghee Motichoor Ladoo", category: "Desi Ghee Sweets", size: "1kg", unit: "kg", allowDecimalQty: true, shortcode: "ML", batchNo: "ML-1222", expiryDaysOffset: 5, hsnCode: "2106", costPrice: 360, mrp: 640, sellingPrice: 580, gstRate: 5, stockQty: 30, lowStockAt: 5 },
      { name: "Saffron Kesar Rasmalai", category: "Bengali Sweets", size: "1 Piece", unit: "pcs", shortcode: "RM", batchNo: "RM-TODAY", expiryDaysOffset: 2, hsnCode: "2106", costPrice: 28, mrp: 65, sellingPrice: 55, gstRate: 5, stockQty: 64, lowStockAt: 12 },
      { name: "Crispy Hot Kesar Jalebi", category: "Desi Ghee Sweets", size: "250g", unit: "kg", allowDecimalQty: true, shortcode: "JLB", expiryDaysOffset: 2, hsnCode: "2106", costPrice: 240, mrp: 480, sellingPrice: 440, gstRate: 5, stockQty: 18, lowStockAt: 4 },
      { name: "Ratlami Laung Sev & Bhujia", category: "Namkeen & Farsan", size: "500g", unit: "pack", packSize: "500g", expiryDaysOffset: 60, hsnCode: "2106", costPrice: 95, mrp: 165, sellingPrice: 150, gstRate: 12, stockQty: 45, lowStockAt: 10 },
      { name: "Belgian Choco Truffle Cake", category: "Cakes & Pastries", size: "500g", unit: "pcs", shortcode: "BTC", expiryDaysOffset: 3, hsnCode: "1905", costPrice: 240, mrp: 550, sellingPrice: 499, gstRate: 18, stockQty: 12, lowStockAt: 3 },
      { name: "Royal Dry Fruit Celebration Hamper", category: "Gift Hampers", size: "Gift Tray", unit: "box", shortcode: "DFH", expiryDaysOffset: 30, hsnCode: "2106", costPrice: 820, mrp: 1499, sellingPrice: 1350, gstRate: 12, stockQty: 16, lowStockAt: 4 },
      { name: "Pista Badam Kulhad Lassi", category: "Beverages & Lassi", unit: "pcs", shortcode: "LSS", expiryDaysOffset: 1, hsnCode: "0403", costPrice: 32, mrp: 90, sellingPrice: 80, gstRate: 5, stockQty: 30, lowStockAt: 6 },
      { name: "Fresh Danedar Khoya / Mawa", category: "Desi Ghee Sweets", unit: "kg", allowDecimalQty: true, isRawMaterial: true, hsnCode: "0401", costPrice: 310, mrp: 380, sellingPrice: 360, gstRate: 5, stockQty: 25, lowStockAt: 5 },
    ],
    suppliers: [
      { name: "Malwa Pure Ghee & Khoya Dairy", phone: "9826011441", address: "Chhawani Mandi, Indore" },
      { name: "Jodhpur Kaju & Almond Traders", phone: "9826077889", gstin: "23AABCJ7788N1Z7", address: "Siyaganj, Indore" },
    ],
    expenses: [
      { category: "Packaging Boxes", title: "Gold Foil Sweet Boxes 1kg (200 pcs)", amount: 3200, mode: "CASH" },
      { category: "Halwai Wages", title: "Morning Mithai Karigar Shift", amount: 2400, mode: "CASH" },
    ],
    coupons: [
      { code: "MITHAI10", title: "10% Off Festival Gift Boxes", discountType: "PERCENT", discountValue: 10, minOrderAmount: 800, maxDiscount: 350 },
      { code: "CAKE75", title: "₹75 Off Celebration Cakes", discountType: "FLAT", discountValue: 75, minOrderAmount: 450, maxDiscount: 75 },
    ],
    kots: [
      { orderType: "ONLINE", channel: "DIRECT", station: "MITHAI_COUNTER", status: "PREPARING", notes: "Write Happy Birthday Aarav on cake", itemIndices: [5, 0] },
      { orderType: "TAKEAWAY", channel: "WHATSAPP", station: "PACKING_DESK", status: "READY", notes: "Gift wrap tray with ribbon", itemIndices: [6, 2] },
    ],
    reminders: [
      { title: "Rasmalai & Lassi Daily Fresh Check", message: "Clear fresh dairy mithai batches at closing.", type: "STOCK_EXPIRY", daysDue: 1 },
    ],
  },
  {
    businessCategoryCode: "MEDICAL_PHARMA",
    category: StoreCategory.GENERAL,
    storeName: "Arogya Plus Care Pharmacy",
    slug: "arogya-plus-pharmacy",
    ownerName: "Dr. Rajesh Joshi",
    phone: "9824066606",
    email: "pharma@billinpos.in",
    city: "Vadodara",
    state: "Gujarat",
    address: "GF-3, Alkapuri Medical Arcade",
    gstin: "24AABCA6606P1Z3",
    upiId: "arogyapharma@okaxis",
    invoicePrefix: "APP",
    tagline: "Licensed Chemist, OTC & Surgical Care",
    gstEnabled: true,
    taxInclusive: true,
    products: [
      { name: "Dolo 650mg Paracetamol", category: "Tablets & Capsules", brand: "Micro Labs", size: "15 Tabs", unit: "strip", batchNo: "DL650-B92", expiryDaysOffset: 240, hsnCode: "3004", costPrice: 21, mrp: 33.75, sellingPrice: 30, gstRate: 12, stockQty: 85, lowStockAt: 15 },
      { name: "Azithral 500mg Tablet", category: "Tablets & Capsules", brand: "Alembic", size: "5 Tabs", unit: "strip", batchNo: "AZ5-221", expiryDaysOffset: 16, hsnCode: "3004", costPrice: 82, mrp: 132, sellingPrice: 118, gstRate: 12, stockQty: 22, lowStockAt: 6 },
      { name: "Pan-D Gastro Capsule", category: "Tablets & Capsules", brand: "Alkem", size: "15 Tabs", unit: "strip", batchNo: "PND-44", expiryDaysOffset: 300, hsnCode: "3004", costPrice: 138, mrp: 210, sellingPrice: 185, gstRate: 12, stockQty: 44, lowStockAt: 10 },
      { name: "Benadryl Cough Formula Syrup", category: "Syrups & Drops", brand: "Johnson", size: "100ml", unit: "btl", batchNo: "BEN-108", expiryDaysOffset: 11, hsnCode: "3004", costPrice: 92, mrp: 138, sellingPrice: 128, gstRate: 12, stockQty: 4, lowStockAt: 8 },
      { name: "Volini Pain Relief Spray", category: "Ointments & Creams", brand: "Sun Pharma", size: "60ml", unit: "pcs", batchNo: "VOL-88", expiryDaysOffset: 190, hsnCode: "3004", costPrice: 155, mrp: 230, sellingPrice: 205, gstRate: 12, stockQty: 19, lowStockAt: 5 },
      { name: "Electral ORS Hydration Sachet", category: "Ayurvedic & OTC", brand: "FDC", size: "21.8g", unit: "pack", batchNo: "ORS-301", expiryDaysOffset: 280, hsnCode: "3004", costPrice: 15, mrp: 22.5, sellingPrice: 21, gstRate: 12, stockQty: 120, lowStockAt: 25 },
      { name: "Betadine 10% Antiseptic Ointment", category: "Ointments & Creams", brand: "Win-Medicare", size: "20g", unit: "tube", batchNo: "BTD-77", expiryDaysOffset: 20, hsnCode: "3004", costPrice: 88, mrp: 135, sellingPrice: 122, gstRate: 12, stockQty: 15, lowStockAt: 5 },
      { name: "Accu-Chek Active 50 Test Strips", category: "Surgical & First Aid", brand: "Roche", size: "50 Strips", unit: "box", batchNo: "ACC-91", expiryDaysOffset: 210, hsnCode: "3822", costPrice: 790, mrp: 1075, sellingPrice: 949, gstRate: 12, stockQty: 11, lowStockAt: 3 },
      { name: "Cerelac Wheat Apple Stage 1", category: "Baby Care & Nutrition", brand: "Nestle", size: "300g", unit: "box", batchNo: "CER-54", expiryDaysOffset: 150, hsnCode: "1901", costPrice: 220, mrp: 295, sellingPrice: 275, gstRate: 18, stockQty: 14, lowStockAt: 4 },
      { name: "Himalaya Liv.52 DS Tablets", category: "Ayurvedic & OTC", brand: "Himalaya", size: "60 Tabs", unit: "btl", batchNo: "LIV-62", expiryDaysOffset: 365, hsnCode: "3004", costPrice: 140, mrp: 205, sellingPrice: 185, gstRate: 12, stockQty: 2, lowStockAt: 5 },
    ],
    suppliers: [
      { name: "Baroda Pharma Medico Stockist", phone: "9824011882", gstin: "24AABCB1188C1Z4", address: "Raopura Pharma Market, Vadodara" },
      { name: "Sun & Alembic Direct Agency", phone: "9824099331", gstin: "24AAACS9933D1Z9", address: "GIDC Makarpura, Vadodara" },
    ],
    expenses: [
      { category: "Cold Storage", title: "Vaccine Fridge Backup & Maintenance", amount: 1650, mode: "UPI" },
      { category: "Store Staff", title: "Evening Pharmacist Allowance", amount: 1200, mode: "CASH" },
    ],
    coupons: [
      { code: "MED10", title: "Flat 10% Off Chronic Medicines", discountType: "PERCENT", discountValue: 10, minOrderAmount: 500, maxDiscount: 300 },
      { code: "CARE50", title: "₹50 Off Baby & Wellness Orders", discountType: "FLAT", discountValue: 50, minOrderAmount: 400, maxDiscount: 50 },
    ],
    reminders: [
      { title: "Expiring Batch Return: Benadryl & Azithral", message: "2 medicine batches expire within 20 days. Send credit note to stockist.", type: "STOCK_EXPIRY", daysDue: 2 },
      { title: "Restock Himalaya Liv.52 DS", message: "Only 2 bottles left in OTC rack.", type: "GENERAL", daysDue: 1 },
    ],
  },
  {
    businessCategoryCode: "ELECTRONICS",
    category: StoreCategory.GENERAL,
    storeName: "TechZone Mobile & Appliances",
    slug: "techzone-mobile-appliances",
    ownerName: "Siddharth Rao",
    phone: "9845077707",
    email: "electronics@billinpos.in",
    city: "Bengaluru",
    state: "Karnataka",
    address: "100 Feet Road, Indiranagar",
    gstin: "29AABCT7707E1Z5",
    upiId: "techzone@okicici",
    invoicePrefix: "TZM",
    tagline: "Smartphones, Audio, Appliances & Official Warranty",
    gstEnabled: true,
    taxInclusive: true,
    products: [
      { name: "Samsung Galaxy M35 5G (8GB/128GB)", category: "Smartphones", brand: "Samsung", size: "128GB", color: "Moonlight Blue", unit: "pcs", hsnCode: "8517", costPrice: 16200, mrp: 22999, sellingPrice: 19499, gstRate: 18, stockQty: 8, lowStockAt: 2 },
      { name: "Redmi Note 14 Pro 5G", category: "Smartphones", brand: "Xiaomi", size: "256GB", color: "Phantom Purple", unit: "pcs", hsnCode: "8517", costPrice: 21500, mrp: 28999, sellingPrice: 25999, gstRate: 18, stockQty: 6, lowStockAt: 2 },
      { name: "boAt Airdopes 141 ANC TWS", category: "Earphones & Audio", brand: "boAt", size: "1 Yr Warranty", color: "Active Black", unit: "pcs", hsnCode: "8518", costPrice: 820, mrp: 2990, sellingPrice: 1399, gstRate: 18, stockQty: 24, lowStockAt: 5 },
      { name: "Anker 25W PD Fast USB-C Adapter", category: "Chargers & Cables", brand: "Anker", size: "1 Yr Warranty", unit: "pcs", hsnCode: "8504", costPrice: 480, mrp: 1299, sellingPrice: 899, gstRate: 18, stockQty: 30, lowStockAt: 6 },
      { name: "SanDisk Ultra 64GB USB 3.0 Drive", category: "Computer & Peripherals", brand: "SanDisk", size: "64GB", unit: "pcs", hsnCode: "8523", costPrice: 310, mrp: 750, sellingPrice: 499, gstRate: 18, stockQty: 3, lowStockAt: 5 },
      { name: "Logitech M240 Silent Wireless Mouse", category: "Computer & Peripherals", brand: "Logitech", size: "1 Yr Warranty", color: "Graphite", unit: "pcs", hsnCode: "8471", costPrice: 780, mrp: 1495, sellingPrice: 1149, gstRate: 18, stockQty: 14, lowStockAt: 4 },
      { name: "LG 32-Inch HD Ready Smart LED TV", category: "Home Appliances", brand: "LG", size: "1 Yr Warranty", unit: "pcs", hsnCode: "8528", costPrice: 12800, mrp: 21990, sellingPrice: 15990, gstRate: 18, stockQty: 4, lowStockAt: 2 },
      { name: "Luminous 150Ah Tall Tubular Battery", category: "Batteries & Inverters", brand: "Luminous", size: "1 Yr Warranty", unit: "pcs", hsnCode: "8507", costPrice: 11400, mrp: 16500, sellingPrice: 13900, gstRate: 28, stockQty: 5, lowStockAt: 2 },
      { name: "9H Edge Tempered Glass + Armor Case", category: "Mobile Covers & Glass", brand: "Spigen", size: "Standard", unit: "set", hsnCode: "3926", costPrice: 110, mrp: 499, sellingPrice: 299, gstRate: 18, stockQty: 52, lowStockAt: 10 },
    ],
    suppliers: [
      { name: "Ingram Micro Electronics India", phone: "9845011223", gstin: "29AAACI1122Q1Z8", address: "Koramangala Tech Park, Bengaluru" },
      { name: "Redington Mobile Distributors", phone: "9845099881", gstin: "29AAACR9988W1Z1", address: "SP Road, Bengaluru" },
    ],
    expenses: [
      { category: "Display & Demo", title: "Demo Phone Security Locks & Stands", amount: 2800, mode: "UPI" },
      { category: "Courier & Logistics", title: "Local Hyperlocal Delivery Charges", amount: 920, mode: "CASH" },
    ],
    coupons: [
      { code: "TECH500", title: "₹500 Instant Cashback on Phones", discountType: "FLAT", discountValue: 500, minOrderAmount: 10000, maxDiscount: 500 },
      { code: "ACCESS15", title: "15% Off Covers, Chargers & Audio", discountType: "PERCENT", discountValue: 15, minOrderAmount: 500, maxDiscount: 400 },
    ],
    reminders: [
      { title: "Collect Bajaj Finserv Settlement", message: "Follow up on EMI downpayment reconciliation.", type: "PAYMENT_DUE", daysDue: 2 },
    ],
  },
  {
    businessCategoryCode: "SALON_SPA",
    category: StoreCategory.GENERAL,
    storeName: "Aura Luxe Salon & Spa",
    slug: "aura-luxe-salon",
    ownerName: "Meera Kapoor",
    phone: "9820088808",
    email: "salon@billinpos.in",
    city: "Mumbai",
    state: "Maharashtra",
    address: "Linking Road, Bandra West",
    gstin: "27AABCA8808S1Z7",
    upiId: "auraluxesalon@okaxis",
    invoicePrefix: "ALS",
    tagline: "Unisex Hair Studio, Facials, Bridal & Spa Lounge",
    gstEnabled: true,
    taxInclusive: true,
    products: [
      { name: "Signature Haircut & Blowdry", category: "Haircut & Styling", size: "30 Min", unit: "service", shortcode: "HC", hsnCode: "9997", costPrice: 120, mrp: 750, sellingPrice: 650, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Luxury Beard Trim & Hot Towel Shave", category: "Beard & Shave", size: "30 Min", unit: "service", shortcode: "BRD", hsnCode: "9997", costPrice: 60, mrp: 400, sellingPrice: 350, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "O3+ Radiance Gold Cleanup & Facial", category: "Facial & Cleanup", size: "60 Min", unit: "session", shortcode: "FCL", hsnCode: "9997", costPrice: 450, mrp: 2400, sellingPrice: 1999, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Aromatherapy Swedish Full Body Spa", category: "Massage & Spa", size: "60 Min", unit: "hr", shortcode: "SPA", hsnCode: "9997", costPrice: 520, mrp: 2999, sellingPrice: 2499, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Classic Gel Manicure & Spa Pedicure", category: "Manicure & Pedicure", size: "60 Min", unit: "session", shortcode: "PED", hsnCode: "9997", costPrice: 250, mrp: 1600, sellingPrice: 1350, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Brazilian Keratin Smoothing Therapy", category: "Haircut & Styling", size: "90 Min", unit: "service", shortcode: "KRT", hsnCode: "9997", costPrice: 1200, mrp: 5500, sellingPrice: 4800, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Bridal HD Airbrush Makeup Trial", category: "Bridal & Makeup", size: "Bridal", unit: "service", shortcode: "BRD1", hsnCode: "9997", costPrice: 1800, mrp: 12000, sellingPrice: 9999, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "L'Oreal Mythic Oil Hair Serum 100ml", category: "Retail Cosmetics", brand: "L'Oreal", size: "Premium", unit: "pcs", batchNo: "LOR-402", expiryDaysOffset: 15, hsnCode: "3305", costPrice: 680, mrp: 1190, sellingPrice: 1090, gstRate: 18, stockQty: 10, lowStockAt: 3 },
      { name: "O3+ Single Use Facial Sachet Kit", category: "Salon Consumables", unit: "pack", isRawMaterial: true, batchNo: "O3-22", expiryDaysOffset: 90, hsnCode: "3304", costPrice: 360, mrp: 450, sellingPrice: 450, gstRate: 18, stockQty: 22, lowStockAt: 5 },
    ],
    suppliers: [
      { name: "Bandra Pro Salon Beauty Supplies", phone: "9820055441", gstin: "27AABCB5544T1Z2", address: "Andheri West, Mumbai" },
    ],
    expenses: [
      { category: "Laundry & Towels", title: "Salon Fresh Towels & Gown Wash", amount: 1450, mode: "CASH" },
      { category: "Refreshments", title: "Guest Herbal Tea & Coffee Bar", amount: 880, mode: "UPI" },
    ],
    coupons: [
      { code: "GLOW20", title: "20% Off Facial & Spa Session", discountType: "PERCENT", discountValue: 20, minOrderAmount: 1500, maxDiscount: 600 },
      { code: "CUT100", title: "₹100 Off Haircut + Beard Combo", discountType: "FLAT", discountValue: 100, minOrderAmount: 800, maxDiscount: 100 },
    ],
    kots: [
      { orderType: "DINE_IN", channel: "COUNTER", station: "HAIR_STUDIO", status: "PREPARING", tableName: "Chair 1", notes: "Fade trim + blowdry", itemIndices: [0, 1] },
      { orderType: "ONLINE", channel: "DIRECT", station: "APP_ORDER", status: "READY", tableName: "Cabin 1", notes: "4:30 PM booked via Customer App", itemIndices: [2, 4] },
    ],
    reminders: [
      { title: "Bridal Booking Follow-up (Priya)", message: "Confirm bridal trial timings and advance token.", type: "GENERAL", daysDue: 1 },
    ],
  },
  {
    businessCategoryCode: "REPAIR_SERVICE",
    category: StoreCategory.GENERAL,
    storeName: "MotoCare & Tech Fix Center",
    slug: "motocare-tech-fix",
    ownerName: "Harpreet Singh",
    phone: "9810099909",
    email: "repair@billinpos.in",
    city: "Noida",
    state: "Uttar Pradesh",
    address: "Sector 16 Auto & Tech Market",
    gstin: "09AABCM9909R1Z2",
    upiId: "motocarefix@okhdfcbank",
    invoicePrefix: "MCF",
    tagline: "Multi-Brand Bike/Car Service & Gadget Repair Bays",
    gstEnabled: true,
    taxInclusive: false,
    products: [
      { name: "Complete Vehicle Inspection & Diagnostics", category: "Inspection & Diagnosis", size: "Express", unit: "job", shortcode: "INSP", hsnCode: "9987", costPrice: 80, mrp: 350, sellingPrice: 299, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Periodic Two-Wheeler Full Service", category: "Labor & Service", size: "Full Service", unit: "service", shortcode: "BIKE", hsnCode: "9987", costPrice: 200, mrp: 850, sellingPrice: 699, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Smartphone OLED Screen Replacement", category: "Labor & Service", size: "6 Mo Warranty", unit: "job", shortcode: "SCRN", hsnCode: "9987", costPrice: 1800, mrp: 3800, sellingPrice: 3200, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Laptop Deep Clean & Thermal Paste Job", category: "Labor & Service", size: "Standard Job", unit: "service", shortcode: "LPT", hsnCode: "9987", costPrice: 220, mrp: 1100, sellingPrice: 899, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Castrol Power1 4T Engine Oil 1L", category: "Spare Parts", brand: "Castrol", unit: "ltr", allowDecimalQty: true, isRawMaterial: true, hsnCode: "2710", costPrice: 340, mrp: 520, sellingPrice: 465, gstRate: 18, stockQty: 28, lowStockAt: 6 },
      { name: "Exide Xplore 12V Bike Battery", category: "Batteries & Tyres", brand: "Exide", size: "6 Mo Warranty", unit: "pcs", hsnCode: "8507", costPrice: 1050, mrp: 1650, sellingPrice: 1450, gstRate: 28, stockQty: 8, lowStockAt: 2 },
      { name: "Front Disc Brake Pad Set", category: "Spare Parts", brand: "Bosch", unit: "set", isRawMaterial: true, hsnCode: "8708", costPrice: 210, mrp: 450, sellingPrice: 380, gstRate: 28, stockQty: 14, lowStockAt: 4 },
      { name: "12-Month Priority AMC Protection Plan", category: "AMC & Warranty", size: "Full Service", unit: "service", shortcode: "AMC", hsnCode: "9987", costPrice: 300, mrp: 1999, sellingPrice: 1699, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Heavy Duty USB-C Braided Data Cable", category: "Accessories", brand: "Belkin", unit: "pcs", hsnCode: "8544", costPrice: 240, mrp: 599, sellingPrice: 449, gstRate: 18, stockQty: 4, lowStockAt: 6 },
    ],
    suppliers: [
      { name: "Noida Auto Spares & Lubricants", phone: "9810044332", gstin: "09AABCN4433M1Z5", address: "Mayapuri / Sector 16 Noida" },
      { name: "Nehru Place Tech Spares House", phone: "9810077661", gstin: "07AAACN7766R1Z8", address: "Nehru Place, New Delhi" },
    ],
    expenses: [
      { category: "Workshop Tools", title: "Compressor Servicing & Pneumatic Hose", amount: 1750, mode: "CASH" },
      { category: "Mechanic Tea", title: "Workshop Bay Tea & Snacks", amount: 640, mode: "CASH" },
    ],
    coupons: [
      { code: "FIX150", title: "₹150 Off First Vehicle/Tech Job", discountType: "FLAT", discountValue: 150, minOrderAmount: 650, maxDiscount: 150 },
      { code: "CARE10", title: "10% Off AMC & Accessories", discountType: "PERCENT", discountValue: 10, minOrderAmount: 500, maxDiscount: 300 },
    ],
    kots: [
      { orderType: "DINE_IN", channel: "COUNTER", station: "SERVICE_BAY", status: "PREPARING", tableName: "Bay 1", notes: "DL-3S-AB-4412 Pulsar 150 oil + brake pad", itemIndices: [1, 4, 6] },
      { orderType: "ONLINE", channel: "DIRECT", station: "APP_ORDER", status: "READY", tableName: "Desk 1", notes: "MacBook heating cleanup ready for pickup", itemIndices: [3] },
    ],
    reminders: [
      { title: "Spare Parts Reorder: Braided Cables", message: "Stock dropped to 4 pcs.", type: "GENERAL", daysDue: 2 },
    ],
  },
  {
    businessCategoryCode: "HARDWARE_PAINT",
    category: StoreCategory.GENERAL,
    storeName: "Shree Ganesh Hardware & Paints",
    slug: "shree-ganesh-hardware",
    ownerName: "Mahesh Patel",
    phone: "9825210101",
    email: "hardware@billinpos.in",
    city: "Rajkot",
    state: "Gujarat",
    address: "150 Feet Ring Road, Gondal Chowkdi",
    gstin: "24AABCS1010H1Z1",
    upiId: "ganeshhardware@okicici",
    invoicePrefix: "SGH",
    tagline: "Paints, Plumbing, Electricals & Power Tools",
    gstEnabled: true,
    taxInclusive: true,
    products: [
      { name: "Asian Paints Apex Ultima Exterior", category: "Paints & Primers", brand: "Asian Paints", size: "10L", color: "Morning Glory", unit: "ltr", allowDecimalQty: true, hsnCode: "3209", costPrice: 3650, mrp: 4850, sellingPrice: 4350, gstRate: 18, stockQty: 22, lowStockAt: 5 },
      { name: "Asian Paints TruCare Exterior Primer", category: "Paints & Primers", brand: "Asian Paints", size: "20L", unit: "pcs", hsnCode: "3209", costPrice: 2450, mrp: 3350, sellingPrice: 2950, gstRate: 18, stockQty: 14, lowStockAt: 4 },
      { name: "Astral CPVC Hot & Cold Pipe (10ft)", category: "Pipes & Fittings", brand: "Astral", size: "1 inch", unit: "ft", allowDecimalQty: true, hsnCode: "3917", costPrice: 48, mrp: 75, sellingPrice: 64, gstRate: 18, stockQty: 240, lowStockAt: 40 },
      { name: "Polycab FR PVC Copper Wire 1.5 sqmm", category: "Electricals & Wires", brand: "Polycab", size: "Standard", color: "Red", unit: "mtr", allowDecimalQty: true, hsnCode: "8544", costPrice: 17, mrp: 28, sellingPrice: 23, gstRate: 18, stockQty: 450, lowStockAt: 80 },
      { name: "Birla White WallCare Putty", category: "Tiles & Adhesives", brand: "Birla White", size: "40kg", unit: "bag", hsnCode: "3214", costPrice: 680, mrp: 980, sellingPrice: 840, gstRate: 28, stockQty: 35, lowStockAt: 8 },
      { name: "Bosch Concrete Drill Bit Set (7 Pcs)", category: "Fasteners & Tools", brand: "Bosch", size: "Standard", unit: "set", hsnCode: "8207", costPrice: 380, mrp: 699, sellingPrice: 549, gstRate: 18, stockQty: 3, lowStockAt: 5 },
      { name: "SS 304 Drywall Wood Screw Box (200)", category: "Fasteners & Tools", brand: "Hilti", size: "1 inch", unit: "box", hsnCode: "7318", costPrice: 165, mrp: 320, sellingPrice: 260, gstRate: 18, stockQty: 28, lowStockAt: 6 },
      { name: "Cera Wall-Hung Ceramic Wash Basin", category: "Sanitaryware", brand: "Cera", size: "Standard", color: "Snow White", unit: "pcs", hsnCode: "6910", costPrice: 1850, mrp: 3200, sellingPrice: 2650, gstRate: 18, stockQty: 7, lowStockAt: 2 },
    ],
    suppliers: [
      { name: "Asian Paints Rajkot Depot", phone: "9825244550", gstin: "24AAACA4455K1Z8", address: "Metoda GIDC, Rajkot" },
      { name: "Gujarat Sanitary & Pipes Agency", phone: "9825277880", gstin: "24AABCG7788P1Z4", address: "Dhebar Road, Rajkot" },
    ],
    expenses: [
      { category: "Loading & Unloading", title: "Putty & Pipe Tempo Unloading Labour", amount: 1400, mode: "CASH" },
      { category: "Tinting Machine", title: "Paint Colorant Cartridge Refill", amount: 2100, mode: "UPI" },
    ],
    coupons: [
      { code: "BUILD5", title: "5% Contractor Discount Above ₹5000", discountType: "PERCENT", discountValue: 5, minOrderAmount: 5000, maxDiscount: 1000 },
    ],
    reminders: [
      { title: "Contractor Khata Follow-up", message: "Collect pending paint & sanitary site balance.", type: "PAYMENT_DUE", daysDue: 3 },
    ],
  },
  {
    businessCategoryCode: "CLINIC_LAB",
    category: StoreCategory.GENERAL,
    storeName: "Lifeline OPD Clinic & Diagnostics",
    slug: "lifeline-clinic-lab",
    ownerName: "Dr. Ananya Sen",
    phone: "9811011212",
    email: "clinic@billinpos.in",
    city: "New Delhi",
    state: "Delhi",
    address: "Block B-14, Lajpat Nagar II",
    gstin: "07AABCL1121C1Z9",
    upiId: "lifelineclinic@okaxis",
    invoicePrefix: "LCL",
    tagline: "Multi-Specialty OPD, Pathology Lab & Digital X-Ray",
    gstEnabled: false,
    taxInclusive: true,
    products: [
      { name: "General Physician OPD Consultation", category: "OPD Consultation", size: "Normal", unit: "visit", shortcode: "OPD", hsnCode: "9993", costPrice: 0, mrp: 600, sellingPrice: 500, gstRate: 0, stockQty: 999, lowStockAt: 0 },
      { name: "Complete Blood Count (CBC + ESR)", category: "Blood & Pathology Tests", size: "Normal", unit: "test", shortcode: "CBC", hsnCode: "9993", costPrice: 90, mrp: 450, sellingPrice: 350, gstRate: 0, stockQty: 999, lowStockAt: 0 },
      { name: "Thyroid Profile (T3, T4, TSH)", category: "Blood & Pathology Tests", size: "Fasting", unit: "test", shortcode: "THY", hsnCode: "9993", costPrice: 140, mrp: 650, sellingPrice: 520, gstRate: 0, stockQty: 999, lowStockAt: 0 },
      { name: "Fasting & PP Blood Sugar Test", category: "Blood & Pathology Tests", size: "Fasting", unit: "test", shortcode: "FBS", hsnCode: "9993", costPrice: 30, mrp: 180, sellingPrice: 140, gstRate: 0, stockQty: 999, lowStockAt: 0 },
      { name: "Digital Chest PA X-Ray Report", category: "X-Ray & Ultrasound", size: "Normal", unit: "report", shortcode: "XRY", hsnCode: "9993", costPrice: 120, mrp: 600, sellingPrice: 480, gstRate: 0, stockQty: 999, lowStockAt: 0 },
      { name: "12-Lead Computerized ECG", category: "X-Ray & Ultrasound", size: "Urgent / Stat", unit: "report", shortcode: "ECG", hsnCode: "9993", costPrice: 60, mrp: 400, sellingPrice: 300, gstRate: 0, stockQty: 999, lowStockAt: 0 },
      { name: "Comprehensive Full Body Checkup (68 Tests)", category: "Health Packages", size: "Full Package", unit: "session", shortcode: "FBC", hsnCode: "9993", costPrice: 450, mrp: 2499, sellingPrice: 1699, gstRate: 0, stockQty: 999, lowStockAt: 0 },
      { name: "Dental Scaling & Ultrasonic Cleaning", category: "Dental & Procedures", size: "Normal", unit: "visit", shortcode: "DNT", hsnCode: "9993", costPrice: 150, mrp: 1200, sellingPrice: 900, gstRate: 0, stockQty: 999, lowStockAt: 0 },
      { name: "Vitamin D3 + B12 Immunity Panel", category: "Blood & Pathology Tests", size: "Normal", unit: "test", shortcode: "VIT", hsnCode: "9993", costPrice: 280, mrp: 1400, sellingPrice: 1100, gstRate: 0, stockQty: 999, lowStockAt: 0 },
    ],
    suppliers: [
      { name: "Thyrocare & Roche Diagnostic Reagents", phone: "9811044990", address: "Okhla Phase III, New Delhi" },
    ],
    expenses: [
      { category: "Lab Reagents", title: "CBC & Biochemistry Analyzer Kit", amount: 5400, mode: "UPI" },
      { category: "Biomedical Waste", title: "Monthly Bio-Waste Pickup Fee", amount: 1500, mode: "UPI" },
    ],
    coupons: [
      { code: "HEALTH20", title: "20% Off Full Body Health Checkup", discountType: "PERCENT", discountValue: 20, minOrderAmount: 1000, maxDiscount: 500 },
    ],
    kots: [
      { orderType: "DINE_IN", channel: "COUNTER", station: "PATHOLOGY", status: "PREPARING", tableName: "Sample Desk", notes: "Fasting blood sample collected", itemIndices: [1, 2] },
      { orderType: "ONLINE", channel: "DIRECT", station: "APP_ORDER", status: "READY", tableName: "OPD Room 1", notes: "5:00 PM OPD Appointment confirmed", itemIndices: [0, 5] },
    ],
    reminders: [
      { title: "Morning Fasting Blood Collection Slots", message: "Ensure 2 phlebotomists ready by 7:00 AM.", type: "GENERAL", daysDue: 1 },
    ],
  },
  {
    businessCategoryCode: "FITNESS_GYM",
    category: StoreCategory.GENERAL,
    storeName: "IronPulse Fitness & Yoga Club",
    slug: "ironpulse-fitness-gym",
    ownerName: "Kabir Gill",
    phone: "9814013130",
    email: "gym@billinpos.in",
    city: "Chandigarh",
    state: "Chandigarh",
    address: "SCO 42, Sector 17-E",
    gstin: "04AABCI1313F1Z2",
    upiId: "ironpulsegym@okicici",
    invoicePrefix: "IPF",
    tagline: "Strength Training, Crossfit, Yoga & Nutrition Bar",
    gstEnabled: true,
    taxInclusive: true,
    products: [
      { name: "Monthly All-Access Gym Membership", category: "Monthly Membership", size: "1 Month", unit: "month", shortcode: "M1", hsnCode: "9997", costPrice: 0, mrp: 2200, sellingPrice: 1800, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Quarterly Pro Fitness Transformation", category: "Quarterly / Annual Plan", size: "3 Months", unit: "pass", shortcode: "Q3", hsnCode: "9997", costPrice: 0, mrp: 5800, sellingPrice: 4500, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Annual VIP Strength & Steam Pass", category: "Quarterly / Annual Plan", size: "1 Year", unit: "pass", shortcode: "Y12", hsnCode: "9997", costPrice: 0, mrp: 18000, sellingPrice: 13999, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "1-on-1 Certified Personal Training", category: "Personal Training", size: "1 Session", unit: "session", shortcode: "PT1", hsnCode: "9997", costPrice: 250, mrp: 1000, sellingPrice: 750, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Morning Power Yoga & Zumba Batch", category: "Yoga & Zumba", size: "1 Month", unit: "month", shortcode: "YGA", hsnCode: "9997", costPrice: 0, mrp: 1800, sellingPrice: 1400, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "ON Gold Standard Whey Protein 2kg", category: "Protein & Supplements", brand: "Optimum Nutrition", unit: "pcs", batchNo: "ON-918", expiryDaysOffset: 18, hsnCode: "2106", costPrice: 5400, mrp: 7299, sellingPrice: 6399, gstRate: 18, stockQty: 6, lowStockAt: 2 },
      { name: "Pre-Workout BCAA Energy Shake", category: "Protein & Supplements", unit: "pcs", shortcode: "BCAA", batchNo: "BC-22", expiryDaysOffset: 120, hsnCode: "2202", costPrice: 60, mrp: 160, sellingPrice: 140, gstRate: 18, stockQty: 38, lowStockAt: 8 },
      { name: "Gym Pro Shaker Bottle + Wrist Wraps", category: "Locker & Merchandise", unit: "pcs", hsnCode: "3924", costPrice: 240, mrp: 699, sellingPrice: 499, gstRate: 18, stockQty: 14, lowStockAt: 4 },
    ],
    suppliers: [
      { name: "Bright Lifecare Supplement Distributors", phone: "9814088776", gstin: "04AABCB8877G1Z6", address: "Industrial Area Phase 1, Chandigarh" },
    ],
    expenses: [
      { category: "Equipment Service", title: "Treadmill Belt Lubrication & Inspection", amount: 2200, mode: "UPI" },
      { category: "Trainer Payout", title: "Visiting Zumba Instructor Fee", amount: 4500, mode: "UPI" },
    ],
    coupons: [
      { code: "FIT500", title: "₹500 Off Quarterly / Annual Plans", discountType: "FLAT", discountValue: 500, minOrderAmount: 4000, maxDiscount: 500 },
    ],
    kots: [
      { orderType: "ONLINE", channel: "DIRECT", station: "FRONT_DESK", status: "PREPARING", notes: "Evening 6 PM batch registration from App", itemIndices: [0, 7] },
    ],
    reminders: [
      { title: "ON Whey Batch Near Expiry Alert", message: "6 tubs approaching discount promotion window.", type: "STOCK_EXPIRY", daysDue: 3 },
      { title: "Monthly Membership Renewals Due", message: "Send renewal link to Rahul & Priya.", type: "RENEWAL", daysDue: 2 },
    ],
  },
  {
    businessCategoryCode: "JEWELLERY",
    category: StoreCategory.GENERAL,
    storeName: "Swarna Mahal Jewellers",
    slug: "swarna-mahal-jewellers",
    ownerName: "Rajendra Soni",
    phone: "9829114140",
    email: "jewellery@billinpos.in",
    city: "Jaipur",
    state: "Rajasthan",
    address: "Shop 21, Johari Bazaar",
    gstin: "08AABCS1414J1Z8",
    upiId: "swarnamahal@okaxis",
    invoicePrefix: "SMJ",
    tagline: "BIS Hallmarked Gold, Diamonds & 925 Sterling Silver",
    gstEnabled: true,
    taxInclusive: false,
    products: [
      { name: "22K Gold Lakshmi Temple Necklace", category: "22K Gold Jewellery", size: "22K", color: "Yellow Gold", unit: "gm", allowDecimalQty: true, hsnCode: "7113", costPrice: 6850, mrp: 7650, sellingPrice: 7350, gstRate: 3, stockQty: 142.5, lowStockAt: 20 },
      { name: "22K Gold Classic Band Ring", category: "22K Gold Jewellery", size: "22K", color: "Yellow Gold", unit: "gm", allowDecimalQty: true, hsnCode: "7113", costPrice: 6850, mrp: 7550, sellingPrice: 7280, gstRate: 3, stockQty: 68.4, lowStockAt: 15 },
      { name: "18K Certified Solitaire Diamond Studs", category: "18K Diamond Jewellery", size: "18K", color: "Rose Gold", unit: "pair", hsnCode: "7113", costPrice: 24500, mrp: 34000, sellingPrice: 29500, gstRate: 3, stockQty: 5, lowStockAt: 2 },
      { name: "925 Sterling Silver Bridal Payal", category: "925 Silver Articles", size: "925 Silver", unit: "pair", hsnCode: "7113", costPrice: 3100, mrp: 4800, sellingPrice: 4200, gstRate: 3, stockQty: 16, lowStockAt: 4 },
      { name: "24K 999.9 Pure Gold Coin (5g)", category: "Coins & Bullion", size: "24K", unit: "pcs", hsnCode: "7118", costPrice: 37500, mrp: 41000, sellingPrice: 39800, gstRate: 3, stockQty: 12, lowStockAt: 3 },
      { name: "Kundan Polki Bridal Choker Set", category: "Imitation & Bridal", size: "Bridal Set", unit: "set", hsnCode: "7117", costPrice: 2800, mrp: 6500, sellingPrice: 5400, gstRate: 3, stockQty: 9, lowStockAt: 2 },
      { name: "Artisan Jewellery Making & Hallmark Fee", category: "Making Charges", size: "Free Size", unit: "pcs", hsnCode: "9988", costPrice: 150, mrp: 950, sellingPrice: 750, gstRate: 5, stockQty: 999, lowStockAt: 0 },
      { name: "999 Silver Kalash & Puja Diya", category: "925 Silver Articles", size: "925 Silver", unit: "gm", allowDecimalQty: true, hsnCode: "7114", costPrice: 88, mrp: 125, sellingPrice: 112, gstRate: 3, stockQty: 850, lowStockAt: 100 },
    ],
    suppliers: [
      { name: "Zaveri Bullion & Hallmark House", phone: "9820012345", gstin: "27AAABZ1234J1Z5", address: "Zaveri Bazaar, Mumbai" },
      { name: "Jaipur Kundan Artisans Guild", phone: "9829098765", address: "Gopal Ji Ka Rasta, Jaipur" },
    ],
    expenses: [
      { category: "Vault Security", title: "Showroom Armed Guard & Insurance", amount: 12000, mode: "UPI" },
      { category: "Hallmarking", title: "BIS HUID Laser Marking Batch Fee", amount: 1950, mode: "UPI" },
    ],
    coupons: [
      { code: "GOLD500", title: "₹500 Off Making Charges", discountType: "FLAT", discountValue: 500, minOrderAmount: 15000, maxDiscount: 500 },
    ],
    reminders: [
      { title: "Update Today's 22K/24K Gold Rate Board", message: "Verify morning MCX bullion opening rates.", type: "GENERAL", daysDue: 1 },
    ],
  },
  {
    businessCategoryCode: "LAUNDRY_DRYCLEAN",
    category: StoreCategory.GENERAL,
    storeName: "SparkleWash Express Laundry",
    slug: "sparklewash-express-laundry",
    ownerName: "Farhan Qureshi",
    phone: "9849015150",
    email: "laundry@billinpos.in",
    city: "Hyderabad",
    state: "Telangana",
    address: "Road No. 12, Banjara Hills",
    gstin: "36AABCS1515L1Z3",
    upiId: "sparklewash@okicici",
    invoicePrefix: "SEL",
    tagline: "Eco Dry Cleaning, Steam Press & Same-Day Wash",
    gstEnabled: true,
    taxInclusive: true,
    products: [
      { name: "Wash & Fold Premium Laundry", category: "Wash & Fold (Kg)", size: "Regular", unit: "kg", allowDecimalQty: true, shortcode: "WF", hsnCode: "9997", costPrice: 25, mrp: 110, sellingPrice: 89, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Shirt / Trouser Steam Iron Press", category: "Steam Iron / Press", size: "Same Day", unit: "pcs", shortcode: "STM", hsnCode: "9997", costPrice: 8, mrp: 35, sellingPrice: 25, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "2-Piece Business Suit Dry Clean", category: "Dry Cleaning", size: "Express 24h", unit: "service", shortcode: "SUT", hsnCode: "9997", costPrice: 90, mrp: 450, sellingPrice: 349, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Silk Saree & Zari Delicate Dry Clean", category: "Saree & Bridal Care", size: "Heavy Care", unit: "pcs", shortcode: "SAR", hsnCode: "9997", costPrice: 110, mrp: 480, sellingPrice: 380, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Double Mink Blanket Sanitize Wash", category: "Carpet & Curtain Wash", size: "Heavy Care", unit: "pcs", shortcode: "BLN", hsnCode: "9997", costPrice: 120, mrp: 450, sellingPrice: 399, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "White Sneakers Deep Foam Spa", category: "Shoe & Bag Spa", size: "Regular", unit: "pair", shortcode: "SHU", hsnCode: "9997", costPrice: 95, mrp: 399, sellingPrice: 299, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Living Room Curtain Wash & Pleat", category: "Carpet & Curtain Wash", size: "Regular", unit: "pcs", shortcode: "CRT", hsnCode: "9997", costPrice: 55, mrp: 220, sellingPrice: 180, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "Monthly Family Wash Combo (20 Kg)", category: "Wash & Fold (Kg)", size: "Regular", unit: "pack", shortcode: "F20", hsnCode: "9997", costPrice: 400, mrp: 1800, sellingPrice: 1499, gstRate: 18, stockQty: 999, lowStockAt: 0 },
    ],
    suppliers: [
      { name: "Deccan Eco Solvents & Softeners", phone: "9849055661", gstin: "36AAACD5566W1Z7", address: "Balanagar Industrial Estate, Hyderabad" },
    ],
    expenses: [
      { category: "Solvents & Detergent", title: "Perc Solvent & Fabric Conditioner Drum", amount: 3600, mode: "UPI" },
      { category: "Pickup Rider", title: "EV Delivery Scooter Charging & Rider Fee", amount: 950, mode: "CASH" },
    ],
    coupons: [
      { code: "SPARKLE15", title: "15% Off First Dry Clean Order", discountType: "PERCENT", discountValue: 15, minOrderAmount: 300, maxDiscount: 250 },
    ],
    kots: [
      { orderType: "DELIVERY", channel: "DIRECT", station: "DRYCLEAN_RACK", status: "PREPARING", tableName: "Rack A1", notes: "Customer App pickup - 2 blazers + 4 shirts", itemIndices: [2, 1] },
      { orderType: "TAKEAWAY", channel: "COUNTER", station: "STEAM_PRESS", status: "READY", tableName: "Press Desk", notes: "Ready on hanger", itemIndices: [3, 5] },
    ],
    reminders: [
      { title: "Deliver Rack A1 Blazers Tonight", message: "Priority 24h express promise to Rahul Sharma.", type: "GENERAL", daysDue: 1 },
    ],
  },
  {
    businessCategoryCode: "GENERAL",
    category: StoreCategory.GENERAL,
    storeName: "Metro Mart Multi-Service Store",
    slug: "metro-mart-multiservice",
    ownerName: "Deepak Bansal",
    phone: "9822016160",
    email: "general@billinpos.in",
    city: "Nagpur",
    state: "Maharashtra",
    address: "Dharampeth Main Shopping Square",
    gstin: "27AABCM1616G1Z4",
    upiId: "metromart@okhdfcbank",
    invoicePrefix: "MMM",
    tagline: "Stationery, Electronics, Gifts & Print Services",
    gstEnabled: true,
    taxInclusive: true,
    products: [
      { name: "Classmate Pulse 6-Subject Spiral Notebook", category: "Stationery", brand: "Classmate", size: "Large", unit: "pcs", hsnCode: "4820", costPrice: 120, mrp: 210, sellingPrice: 185, gstRate: 12, stockQty: 46, lowStockAt: 10 },
      { name: "Parker Vector Matte Black Gift Pen", category: "Stationery", brand: "Parker", size: "Standard", unit: "pcs", hsnCode: "9608", costPrice: 280, mrp: 475, sellingPrice: 425, gstRate: 18, stockQty: 18, lowStockAt: 4 },
      { name: "Casio FX-991CW Scientific Calculator", category: "Electronics", brand: "Casio", size: "Standard", unit: "pcs", hsnCode: "8470", costPrice: 1080, mrp: 1595, sellingPrice: 1449, gstRate: 18, stockQty: 11, lowStockAt: 3 },
      { name: "Portronics Konnect 3-in-1 Charging Cable", category: "Electronics", brand: "Portronics", size: "Standard", unit: "pcs", hsnCode: "8544", costPrice: 165, mrp: 499, sellingPrice: 349, gstRate: 18, stockQty: 3, lowStockAt: 6 },
      { name: "Nivea Soft Light Moisturizing Cream 200ml", category: "Cosmetics", brand: "Nivea", size: "Medium", unit: "pcs", hsnCode: "3304", costPrice: 215, mrp: 360, sellingPrice: 310, gstRate: 18, stockQty: 22, lowStockAt: 5 },
      { name: "Luxury Festive Scented Candle Gift Box", category: "Gift Items", size: "Medium", unit: "box", hsnCode: "3406", costPrice: 290, mrp: 699, sellingPrice: 549, gstRate: 12, stockQty: 14, lowStockAt: 4 },
      { name: "Custom Sublimation Ceramic Mug Printing", category: "Services", size: "Standard", unit: "service", hsnCode: "9989", costPrice: 75, mrp: 299, sellingPrice: 249, gstRate: 18, stockQty: 999, lowStockAt: 0 },
      { name: "A4 Colour Laser Print & Thermal Lamination", category: "Services", size: "Standard", unit: "service", hsnCode: "9989", costPrice: 12, mrp: 50, sellingPrice: 40, gstRate: 18, stockQty: 999, lowStockAt: 0 },
    ],
    suppliers: [
      { name: "Vidarbha Stationery & Gift Traders", phone: "9822088112", gstin: "27AABCV8811S1Z9", address: "Sitabuldi Market, Nagpur" },
    ],
    expenses: [
      { category: "Printer Toner", title: "Colour Laser CMYK Toner Cartridge Set", amount: 3800, mode: "UPI" },
      { category: "Store Tea", title: "Daily Counter Refreshments", amount: 420, mode: "CASH" },
    ],
    coupons: [
      { code: "METRO10", title: "10% Off Back to School & Gifts", discountType: "PERCENT", discountValue: 10, minOrderAmount: 500, maxDiscount: 200 },
    ],
    reminders: [
      { title: "Restock Portronics 3-in-1 Cables", message: "Fast seller down to 3 units.", type: "GENERAL", daysDue: 2 },
    ],
  },
];

const SHARED_CUSTOMERS = [
  { name: "Rahul Sharma", phone: "9876501111", city: "Ahmedabad", address: "B-402 Navrangpura Heights", isFixed: true, creditLimit: 10000 },
  { name: "Priya Patel", phone: "9876502222", city: "Mumbai", address: "14 Pali Hill Residency", isFixed: true, creditLimit: 8000 },
  { name: "Amit Verma", phone: "9876503333", city: "New Delhi", address: "C-19 South Extension", isFixed: false, creditLimit: 5000 },
  { name: "Sneha Nair", phone: "9876504444", city: "Bengaluru", address: "4th Block Koramangala", isFixed: true, creditLimit: 12000 },
  { name: "Vikas Gupta", phone: "9876505555", city: "Pune", address: "FC Road Apartments", isFixed: false, creditLimit: 4000 },
];

async function main() {
  console.log("Seeding ALL 15 service verticals & multi-vertical rich dummy data...");

  const adminHash = await bcrypt.hash("Admin@123", 10);
  const storeHash = await bcrypt.hash("Store@123", 10);
  const customerHash = await bcrypt.hash("Customer@123", 10);

  // 0. Ensure MySQL `user.role` ENUM supports MANAGER & SCANNER_STAFF and heal any empty enum
  try {
    await prisma.$executeRawUnsafe(
      "ALTER TABLE `user` MODIFY COLUMN `role` ENUM('SUPER_ADMIN','STORE_OWNER','MANAGER','CASHIER','SCANNER_STAFF') NOT NULL DEFAULT 'STORE_OWNER'"
    );
    await prisma.$executeRawUnsafe(
      "UPDATE `user` SET `role` = 'SCANNER_STAFF' WHERE `role` = ''"
    );
  } catch {
    // Ignore if lacking ALTER privileges
  }

  // 1. Subscription Plans
  await prisma.subscriptionPlan.upsert({
    where: { code: "STARTER_TRIAL" },
    update: {},
    create: {
      name: "Starter Trial",
      code: "STARTER_TRIAL",
      description: "14-day starter plan for small retail counters",
      price: 0,
      interval: PlanInterval.MONTHLY,
      durationDays: 14,
      maxProducts: 250,
      maxBillsPerMonth: 500,
      allowWhatsapp: true,
      allowSms: false,
      allowCreditLedger: true,
      allowBarcodeTags: true,
      isActive: true,
    },
  });

  const proPlan = await prisma.subscriptionPlan.upsert({
    where: { code: "RETAIL_PRO" },
    update: {},
    create: {
      name: "Retail Pro",
      code: "RETAIL_PRO",
      description: "Complete billing, stock, customer ledger, WhatsApp & SMS gateway support",
      price: 499,
      interval: PlanInterval.MONTHLY,
      durationDays: 30,
      maxProducts: 5000,
      maxBillsPerMonth: 25000,
      allowWhatsapp: true,
      allowSms: true,
      allowCreditLedger: true,
      allowBarcodeTags: true,
      isActive: true,
    },
  });

  // 2. Ensure Super Admin
  await prisma.user.upsert({
    where: { email: "admin@vastrabill.in" },
    update: { passwordHash: adminHash, role: UserRole.SUPER_ADMIN, isActive: true },
    create: {
      name: "Super Admin",
      email: "admin@vastrabill.in",
      passwordHash: adminHash,
      role: UserRole.SUPER_ADMIN,
      isActive: true,
    },
  });

  // 3. Ensure all 15 BusinessCategory rows
  for (const cat of DEFAULT_BUSINESS_CATEGORIES) {
    await prisma.businessCategory.upsert({
      where: { code: cat.code },
      update: {
        name: cat.label,
        shortLabel: cat.shortLabel,
        description: cat.description,
        badgeColor: cat.badgeColor,
        productCategoriesJson: JSON.stringify(cat.productCategories),
        sizePresetsJson: JSON.stringify(cat.sizePresets),
        unitPresetsJson: JSON.stringify(cat.unitPresets),
        defaultHsn: cat.defaultHsn,
        defaultGstRate: cat.defaultGstRate,
        featuresJson: JSON.stringify(cat.features),
        isActive: true,
      },
      create: {
        code: cat.code,
        name: cat.label,
        shortLabel: cat.shortLabel,
        description: cat.description,
        badgeColor: cat.badgeColor,
        productCategoriesJson: JSON.stringify(cat.productCategories),
        sizePresetsJson: JSON.stringify(cat.sizePresets),
        unitPresetsJson: JSON.stringify(cat.unitPresets),
        defaultHsn: cat.defaultHsn,
        defaultGstRate: cat.defaultGstRate,
        featuresJson: JSON.stringify(cat.features),
        isActive: true,
      },
    });
  }

  // 4. Mobile App Customer Accounts (Linked across all stores!)
  for (const sc of SHARED_CUSTOMERS.slice(0, 4)) {
    await prisma.customerAccount.upsert({
      where: { phone: sc.phone },
      update: { name: sc.name, city: sc.city, address: sc.address, isActive: true },
      create: {
        name: sc.name,
        phone: sc.phone,
        email: `${sc.name.toLowerCase().replace(/[^a-z]/g, ".")}@customer.in`,
        city: sc.city,
        address: sc.address,
        passwordHash: customerHash,
        isActive: true,
      },
    });
  }

  const oneYearLater = daysFromNow(365);
  let storesSeeded = 0;

  // 5. Seed each vertical store + staff + catalog + recipes + tables + KOTs + parties + bills + purchases + returns + expenses + shifts + reminders
  for (let vIdx = 0; vIdx < VERTICAL_SPECS.length; vIdx++) {
    const spec = VERTICAL_SPECS[vIdx];
    const catMeta = DEFAULT_BUSINESS_CATEGORIES.find(
      (c) => c.code === spec.businessCategoryCode
    )!;

    const existingStore = await prisma.store.findUnique({
      where: { slug: spec.slug },
      include: { _count: { select: { products: true } } },
    });

    if (existingStore && existingStore._count.products >= 5) {
      console.log(`Skipped existing seeded store: ${spec.storeName}`);
      continue;
    }

    const store = existingStore
      ? existingStore
      : await prisma.store.create({
          data: {
            name: spec.storeName,
            slug: spec.slug,
            category: spec.category,
            businessCategoryCode: spec.businessCategoryCode,
            ownerName: spec.ownerName,
            phone: spec.phone,
            email: spec.email,
            address: spec.address,
            city: spec.city,
            state: spec.state,
            gstin: spec.gstin,
            upiId: spec.upiId,
            upiName: spec.storeName,
            showUpiQrOnScanner: true,
            invoicePrefix: spec.invoicePrefix,
            nextInvoiceNo: 1,
            gstEnabled: spec.gstEnabled,
            taxInclusive: spec.taxInclusive,
            tagline: spec.tagline,
            signatureText: `Authorized Signatory — ${spec.storeName}`,
            footerNote: `Thank you for choosing ${spec.storeName}! Visit again.`,
            planId: proPlan.id,
            subscriptionStatus: SubscriptionStatus.ACTIVE,
            planExpiresAt: oneYearLater,
            isActive: true,
          },
        });

    await prisma.storeMessagingConfig.upsert({
      where: { storeId: store.id },
      update: {},
      create: {
        storeId: store.id,
        whatsappEnabled: true,
        whatsappProvider: "WA_LINK",
        autoSendInvoiceWhatsapp: false,
      },
    });

    // Staff Users: Owner + Cashier + Scanner Staff
    const ownerUser = await prisma.user.upsert({
      where: { email: spec.email },
      update: { storeId: store.id, isActive: true },
      create: {
        name: spec.ownerName,
        email: spec.email,
        phone: spec.phone,
        passwordHash: storeHash,
        role: UserRole.STORE_OWNER,
        storeId: store.id,
        isActive: true,
      },
    });

    const prefixLower = spec.invoicePrefix.toLowerCase();
    await prisma.user.upsert({
      where: { email: `cashier.${prefixLower}@billinpos.in` },
      update: { storeId: store.id, isActive: true },
      create: {
        name: `${spec.invoicePrefix} Counter Cashier`,
        email: `cashier.${prefixLower}@billinpos.in`,
        passwordHash: storeHash,
        role: UserRole.CASHIER,
        storeId: store.id,
        isActive: true,
      },
    });

    await prisma.user.upsert({
      where: { email: `staff.${prefixLower}@billinpos.in` },
      update: { storeId: store.id, isActive: true },
      create: {
        name: `${spec.invoicePrefix} Stock Staff`,
        email: `staff.${prefixLower}@billinpos.in`,
        passwordHash: storeHash,
        role: UserRole.SCANNER_STAFF,
        storeId: store.id,
        isActive: true,
      },
    });

    // Products / Services
    const createdProducts: Product[] = [];
    for (let pIdx = 0; pIdx < spec.products.length; pIdx++) {
      const p = spec.products[pIdx];
      const prefixDigits = catMeta.features.barcodePrefix.padEnd(3, "0").slice(0, 3);
      const barcode = computeEan13(
        `${prefixDigits}${String(vIdx + 10).padStart(2, "0")}${String(pIdx + 1).padStart(7, "0")}`
      );
      const sku = `${spec.invoicePrefix}-${String(pIdx + 1).padStart(3, "0")}`;

      const prod = await prisma.product.create({
        data: {
          storeId: store.id,
          name: p.name,
          sku,
          barcode,
          category: p.category,
          brand: p.brand ?? null,
          size: p.size ?? null,
          color: p.color ?? null,
          fabric: p.fabric ?? null,
          unit: p.unit,
          packSize: p.packSize ?? null,
          allowDecimalQty: Boolean(p.allowDecimalQty),
          batchNo: p.batchNo ?? null,
          expiryDate: p.expiryDaysOffset ? daysFromNow(p.expiryDaysOffset) : null,
          hsnCode: p.hsnCode ?? catMeta.defaultHsn,
          shortcode: p.shortcode ?? null,
          isRawMaterial: Boolean(p.isRawMaterial),
          costPrice: p.costPrice,
          mrp: p.mrp,
          sellingPrice: p.sellingPrice,
          gstRate: p.gstRate,
          stockQty: p.stockQty,
          lowStockAt: p.lowStockAt,
          isActive: true,
        },
      });
      createdProducts.push(prod);

      if (!isServiceUnit(p.unit) && p.stockQty > 0 && p.stockQty < 500) {
        await prisma.stockMovement.create({
          data: {
            storeId: store.id,
            productId: prod.id,
            type: StockMoveType.INWARD,
            qtyDelta: p.stockQty,
            balanceAfter: p.stockQty,
            reference: "OPENING-STOCK",
            note: "Initial inventory batch stocked",
            createdAt: daysAgo(7, 10),
          },
        });
      }
    }

    // Recipe BOM links for recipe-enabled stores (link first finished item to raw materials)
    if (catMeta.features.enableRecipes) {
      const raws = createdProducts.filter((x) => x.isRawMaterial);
      const finished = createdProducts.filter((x) => !x.isRawMaterial);
      for (let rIdx = 0; rIdx < raws.length && rIdx < finished.length; rIdx++) {
        await prisma.recipeIngredient.create({
          data: {
            storeId: store.id,
            finishedProductId: finished[rIdx].id,
            rawProductId: raws[rIdx].id,
            rawQtyPerUnit: raws[rIdx].unit === "kg" || raws[rIdx].unit === "ltr" ? 0.25 : 1,
            unit: raws[rIdx].unit,
          },
        });
      }
    }

    // Customers & Suppliers
    const storeCustomers: Customer[] = [];
    for (let cIdx = 0; cIdx < SHARED_CUSTOMERS.length; cIdx++) {
      const sc = SHARED_CUSTOMERS[cIdx];
      const cust = await prisma.customer.create({
        data: {
          storeId: store.id,
          partyType: "CUSTOMER",
          name: sc.name,
          phone: sc.phone,
          address: `${sc.address}, ${sc.city}`,
          creditLimit: sc.creditLimit,
          isFixed: sc.isFixed,
          loyaltyPoints: 40 + cIdx * 25,
          walletBalance: cIdx === 0 ? 150 : 0,
        },
      });
      storeCustomers.push(cust);
    }

    const storeSuppliers: Customer[] = [];
    for (const sup of spec.suppliers) {
      const sRow = await prisma.customer.create({
        data: {
          storeId: store.id,
          partyType: "SUPPLIER",
          name: sup.name,
          phone: sup.phone,
          gstin: sup.gstin ?? null,
          address: sup.address,
          creditLimit: 100000,
        },
      });
      storeSuppliers.push(sRow);
    }

    // Tables / Rooms / Bays / Chairs / Racks
    const createdTables: DiningTable[] = [];
    if (catMeta.features.enableTablesKot) {
      const starters = getStarterTablesForCategory(spec.businessCategoryCode);
      for (const t of starters) {
        const tbl = await prisma.diningTable.create({
          data: {
            storeId: store.id,
            areaName: t.areaName,
            tableName: t.tableName,
            capacity: t.capacity,
            status: "VACANT",
          },
        });
        createdTables.push(tbl);
      }
    }

    // Coupons
    for (const cp of spec.coupons) {
      await prisma.coupon.create({
        data: {
          storeId: store.id,
          code: cp.code,
          title: cp.title,
          discountType: cp.discountType,
          discountValue: cp.discountValue,
          minOrderAmount: cp.minOrderAmount,
          maxDiscount: cp.maxDiscount,
          isActive: true,
          usedCount: 3,
        },
      });
    }

    // Invoices (4 realistic bills across last 6 days + today!)
    const sellable = createdProducts.filter((p) => !p.isRawMaterial);
    const invoiceConfigs = [
      { daysBack: 0, mode: PaymentMode.UPI, status: PaymentStatus.PAID, custIdx: 0, itemOffset: 0, qty: 2, orderType: catMeta.features.enableTablesKot ? "DINE_IN" : "COUNTER" },
      { daysBack: 0, mode: PaymentMode.CASH, status: PaymentStatus.PAID, custIdx: 1, itemOffset: 2, qty: 1, orderType: "COUNTER" },
      { daysBack: 2, mode: PaymentMode.SPLIT, status: PaymentStatus.PAID, custIdx: 2, itemOffset: 3, qty: 2, orderType: catMeta.features.enableOnlineOrders ? "ONLINE" : "COUNTER" },
      { daysBack: 5, mode: PaymentMode.CREDIT, status: PaymentStatus.PARTIAL, custIdx: 0, itemOffset: 1, qty: 1, orderType: "COUNTER" },
    ];

    let nextInv = 1;
    let todayTotal = 0;
    let todayCash = 0;
    let todayUpi = 0;
    let todayCard = 0;
    let todayCredit = 0;
    let todayCount = 0;
    const createdInvoices: (Invoice & { items: InvoiceItem[] })[] = [];

    for (let i = 0; i < invoiceConfigs.length; i++) {
      const cfg = invoiceConfigs[i];
      const cust = storeCustomers[cfg.custIdx % storeCustomers.length];
      const p1 = sellable[cfg.itemOffset % sellable.length];
      const p2 = sellable[(cfg.itemOffset + 1) % sellable.length];
      const lines = [
        { prod: p1, qty: cfg.qty },
        { prod: p2, qty: 1 },
      ];

      let subtotal = 0;
      let taxAmount = 0;
      const invoiceItemsData = lines.map((line) => {
        const unitPrice = Number(line.prod.sellingPrice);
        const gstRate = spec.gstEnabled ? Number(line.prod.gstRate) : 0;
        const gross = unitPrice * line.qty;
        const lineTax = spec.taxInclusive
          ? Number(((gross * gstRate) / (100 + gstRate)).toFixed(2))
          : Number(((gross * gstRate) / 100).toFixed(2));
        const lineSub = spec.taxInclusive ? gross - lineTax : gross;
        const lineTotal = spec.taxInclusive ? gross : gross + lineTax;
        subtotal += lineSub;
        taxAmount += lineTax;
        return {
          productId: line.prod.id,
          productName: line.prod.name,
          barcode: line.prod.barcode,
          size: line.prod.size,
          color: line.prod.color,
          unit: line.prod.unit,
          packSize: line.prod.packSize,
          hsnCode: line.prod.hsnCode,
          qty: line.qty,
          costPrice: Number(line.prod.costPrice),
          mrp: Number(line.prod.mrp),
          unitPrice,
          discountPct: 0,
          gstRate,
          taxAmount: lineTax,
          lineTotal: Number(lineTotal.toFixed(2)),
        };
      });

      const discountAmount = i === 0 ? Math.min(50, Math.round(subtotal * 0.05)) : 0;
      const rawTotal = subtotal + taxAmount - discountAmount;
      const grandTotal = Math.max(1, Math.round(rawTotal));
      const roundOff = Number((grandTotal - rawTotal).toFixed(2));
      const invDate = daysAgo(cfg.daysBack, 11 + i * 2);

      let cashPaid = 0;
      let upiPaid = 0;
      let cardPaid = 0;
      let paidAmount = grandTotal;
      let dueAmount = 0;

      if (cfg.mode === PaymentMode.CASH) {
        cashPaid = grandTotal;
      } else if (cfg.mode === PaymentMode.UPI) {
        upiPaid = grandTotal;
      } else if (cfg.mode === PaymentMode.SPLIT) {
        cashPaid = Math.floor(grandTotal / 2);
        upiPaid = grandTotal - cashPaid;
      } else if (cfg.mode === PaymentMode.CREDIT) {
        paidAmount = Math.floor(grandTotal * 0.4);
        cashPaid = paidAmount;
        dueAmount = grandTotal - paidAmount;
      }

      const invoiceNo = `${spec.invoicePrefix}-${String(nextInv).padStart(4, "0")}`;
      nextInv += 1;

      const inv = await prisma.invoice.create({
        data: {
          storeId: store.id,
          invoiceNo,
          cashierId: ownerUser.id,
          customerId: cust.id,
          customerName: cust.name,
          customerPhone: cust.phone,
          docType: "TAX_INVOICE",
          orderType: cfg.orderType,
          tableName:
            cfg.orderType === "DINE_IN" && createdTables.length > 0
              ? createdTables[0].tableName
              : null,
          couponCode: discountAmount > 0 && spec.coupons[0] ? spec.coupons[0].code : null,
          loyaltyEarned: Math.max(1, Math.floor(grandTotal / 100)),
          subtotal: Number(subtotal.toFixed(2)),
          discountType: DiscountType.FLAT,
          discountValue: discountAmount,
          discountAmount,
          taxAmount: Number(taxAmount.toFixed(2)),
          roundOff,
          grandTotal,
          paymentMode: cfg.mode,
          paymentStatus: cfg.status,
          paidAmount,
          dueAmount,
          cashPaid,
          upiPaid,
          cardPaid,
          status: InvoiceStatus.PAID,
          notes: `${spec.storeName} sample ${cfg.mode} bill`,
          createdAt: invDate,
          items: { create: invoiceItemsData },
        },
        include: { items: true },
      });
      createdInvoices.push(inv);

      if (cfg.daysBack === 0) {
        todayTotal += grandTotal;
        todayCash += cashPaid;
        todayUpi += upiPaid;
        todayCard += cardPaid;
        todayCredit += dueAmount;
        todayCount += 1;
      }

      // Update customer lifetime stats & ledger for credit bills
      const updatedCust = await prisma.customer.update({
        where: { id: cust.id },
        data: {
          visitCount: { increment: 1 },
          totalBilled: { increment: grandTotal },
          totalPaid: { increment: paidAmount },
          balanceDue: { increment: dueAmount },
          loyaltyPoints: { increment: Math.max(1, Math.floor(grandTotal / 100)) },
        },
      });

      if (dueAmount > 0) {
        await prisma.ledgerEntry.create({
          data: {
            storeId: store.id,
            customerId: cust.id,
            invoiceId: inv.id,
            type: LedgerType.DEBIT,
            amount: dueAmount,
            paymentMode: PaymentMode.CREDIT,
            balanceAfter: Number(updatedCust.balanceDue),
            note: `Balance due on ${invoiceNo}`,
            createdAt: invDate,
          },
        });
      }

      // Message Log (WhatsApp receipt record)
      if (i < 2) {
        await prisma.messageLog.create({
          data: {
            storeId: store.id,
            channel: MessageChannel.WHATSAPP,
            provider: "WA_LINK",
            recipientPhone: cust.phone,
            recipientName: cust.name,
            purpose: "INVOICE",
            referenceNo: invoiceNo,
            body: `Thank you ${cust.name} for shopping at ${spec.storeName}! Bill ${invoiceNo} for ₹${grandTotal} (${cfg.mode}).`,
            status: MessageStatus.WA_LINK,
            createdAt: invDate,
          },
        });
      }
    }

    await prisma.store.update({
      where: { id: store.id },
      data: { nextInvoiceNo: nextInv },
    });

    // KOT / Online / Appointment / Job Cards
    if (spec.kots && spec.kots.length > 0) {
      for (let kIdx = 0; kIdx < spec.kots.length; kIdx++) {
        const k = spec.kots[kIdx];
        const cust = storeCustomers[kIdx % storeCustomers.length];
        const kotItems = k.itemIndices.map((idx) => {
          const pr = createdProducts[idx % createdProducts.length];
          return {
            productId: pr.id,
            productName: pr.name,
            unit: pr.unit,
            qty: 1,
            unitPrice: Number(pr.sellingPrice),
            gstRate: spec.gstEnabled ? Number(pr.gstRate) : 0,
            station: k.station,
          };
        });
        const kotSub = kotItems.reduce((s, it) => s + it.qty * it.unitPrice, 0);
        const tbl = k.tableName
          ? createdTables.find((t) => t.tableName === k.tableName)
          : undefined;

        const createdKot = await prisma.kitchenOrder.create({
          data: {
            storeId: store.id,
            kotNo: `${k.channel === "DIRECT" ? "APP" : "KOT"}-${spec.invoicePrefix}-${kIdx + 101}`,
            tableId: tbl?.id ?? null,
            tableName: k.tableName ?? null,
            orderType: k.orderType,
            channel: k.channel,
            station: k.station,
            status: k.status,
            customerName: cust.name,
            customerPhone: cust.phone,
            deliveryAddress: k.orderType === "DELIVERY" || k.orderType === "ONLINE" ? cust.address : null,
            itemsJson: JSON.stringify(kotItems),
            subtotal: kotSub,
            totalAmount: kotSub,
            notes: k.notes ?? null,
            invoiceId: k.linkedToInvoice && createdInvoices[0] ? createdInvoices[0].id : null,
            createdBy: spec.ownerName,
            createdAt: daysAgo(0, 12 + kIdx),
          },
        });

        if (tbl && k.status !== "SERVED" && k.channel === "COUNTER") {
          await prisma.diningTable.update({
            where: { id: tbl.id },
            data: {
              status: "OCCUPIED",
              currentKotId: createdKot.id,
              guestCount: 2,
            },
          });
        }
      }
    }

    // Purchases for stock-managed stores
    if (catMeta.features.enablePurchases && storeSuppliers.length > 0 && sellable.length >= 2) {
      const sup = storeSuppliers[0];
      const pA = sellable[0];
      const pB = sellable[1];
      const itemsPur = [
        { prod: pA, qty: 10 },
        { prod: pB, qty: 8 },
      ];
      let pSub = 0;
      let pTax = 0;
      const pData = itemsPur.map((it) => {
        const cost = Math.max(10, Number(it.prod.costPrice));
        const gst = Number(it.prod.gstRate);
        const lineSub = Number((cost * it.qty).toFixed(2));
        const lineTax = Number(((lineSub * gst) / 100).toFixed(2));
        pSub += lineSub;
        pTax += lineTax;
        return {
          productId: it.prod.id,
          productName: it.prod.name,
          barcode: it.prod.barcode,
          unit: it.prod.unit,
          qty: it.qty,
          costPrice: cost,
          gstRate: gst,
          taxAmount: lineTax,
          lineTotal: Number((lineSub + lineTax).toFixed(2)),
        };
      });
      const pGrand = Math.round(pSub + pTax);
      const pPaid = Math.round(pGrand * 0.7);
      await prisma.purchase.create({
        data: {
          storeId: store.id,
          purchaseNo: `PUR-${spec.invoicePrefix}-001`,
          supplierId: sup.id,
          supplierName: sup.name,
          supplierPhone: sup.phone,
          supplierGstin: sup.gstin,
          subtotal: Number(pSub.toFixed(2)),
          taxAmount: Number(pTax.toFixed(2)),
          grandTotal: pGrand,
          paidAmount: pPaid,
          dueAmount: pGrand - pPaid,
          paymentMode: "UPI",
          notes: "Monthly supplier stock inward bill",
          purchasedAt: daysAgo(4, 11),
          items: { create: pData },
        },
      });
    }

    // Return / Exchange sample for retail stores
    if (catMeta.features.enableReturnExchange && createdInvoices.length >= 2) {
      const invRet = createdInvoices[1];
      const retIt = invRet.items[0];
      if (retIt) {
        const retAmt = Number(retIt.unitPrice);
        await prisma.returnExchange.create({
          data: {
            storeId: store.id,
            returnNo: `RET-${spec.invoicePrefix}-001`,
            type: "RETURN",
            originalInvoiceId: invRet.id,
            originalInvoiceNo: invRet.invoiceNo,
            customerId: invRet.customerId,
            customerName: invRet.customerName,
            customerPhone: invRet.customerPhone,
            returnedItemsJson: JSON.stringify([
              {
                productId: retIt.productId,
                productName: retIt.productName,
                barcode: retIt.barcode,
                qty: 1,
                unitPrice: retAmt,
                lineTotal: retAmt,
              },
            ]),
            exchangedItemsJson: "[]",
            returnTotal: retAmt,
            exchangeTotal: 0,
            netAmount: -retAmt,
            settlementMode: "CASH",
            reason: "Size / variant customer preference change",
            cashierName: spec.ownerName,
            createdAt: daysAgo(1, 16),
          },
        });
      }
    }

    // Expenses
    let expTotal = 0;
    for (let eIdx = 0; eIdx < spec.expenses.length; eIdx++) {
      const exp = spec.expenses[eIdx];
      await prisma.expense.create({
        data: {
          storeId: store.id,
          category: exp.category,
          title: exp.title,
          amount: exp.amount,
          paymentMode: exp.mode,
          recordedBy: spec.ownerName,
          spentAt: daysAgo(eIdx, 15),
        },
      });
      if (eIdx === 0) expTotal += exp.amount;
    }

    // Shift Registers: 1 CLOSED yesterday + 1 OPEN today
    await prisma.shiftRegister.create({
      data: {
        storeId: store.id,
        openedBy: spec.ownerName,
        closedBy: spec.ownerName,
        openingCash: 2000,
        expectedCash: 4850,
        actualCash: 4850,
        variance: 0,
        totalSales: 7450,
        totalCash: 2850,
        totalUpi: 3600,
        totalCard: 1000,
        totalCredit: 0,
        totalExpenses: 500,
        invoiceCount: 6,
        status: "CLOSED",
        notes: "Yesterday closing tallied with zero variance.",
        openedAt: daysAgo(1, 9),
        closedAt: daysAgo(1, 21),
      },
    });

    await prisma.shiftRegister.create({
      data: {
        storeId: store.id,
        openedBy: spec.ownerName,
        openingCash: 2500,
        expectedCash: 2500 + todayCash,
        totalSales: todayTotal,
        totalCash: todayCash,
        totalUpi: todayUpi,
        totalCard: todayCard,
        totalCredit: todayCredit,
        totalExpenses: expTotal,
        invoiceCount: todayCount,
        status: "OPEN",
        notes: "Active morning counter shift",
        openedAt: daysAgo(0, 9),
      },
    });

    // Store Reminders
    for (const rem of spec.reminders) {
      await prisma.storeReminder.create({
        data: {
          storeId: store.id,
          title: rem.title,
          message: rem.message,
          type: rem.type,
          dueAt: daysFromNow(rem.daysDue),
          status: "PENDING",
          createdBy: "SUPER_ADMIN",
        },
      });
    }

    storesSeeded += 1;
    console.log(`Seeded [${spec.businessCategoryCode}] -> ${spec.storeName} (${createdProducts.length} items, ${createdInvoices.length} bills)`);
  }

  // 6. Platform-wide Broadcast Reminders & Customer App Notices
  const broadcastCount = await prisma.storeReminder.count({ where: { storeId: null } });
  if (broadcastCount === 0) {
    await prisma.storeReminder.createMany({
      data: [
        {
          storeId: null,
          title: "GST E-Filing & Monthly Stock Audit Ready",
          message: "Export your CSV stock sheet and GST report directly from Reports & Analytics.",
          type: "ANNOUNCEMENT",
          dueAt: daysFromNow(5),
          status: "PENDING",
          createdBy: "SUPER_ADMIN",
        },
        {
          storeId: null,
          title: "Welcome Offer Across Partner Stores",
          message: "Hi Rahul! Enjoy festive discounts & zero-fee UPI QR billing across all 15 partner categories.",
          type: "GENERAL",
          targetPhone: "9876501111",
          targetName: "Rahul Sharma",
          dueAt: daysFromNow(7),
          status: "PENDING",
          createdBy: "SUPER_ADMIN",
        },
      ],
    });
  }

  // 7. Ensure rich MasterBarcode records too
  const masterBarcodes = [
    { barcode: "8901063014107", name: "Parle-G Original Gluco Biscuits", brand: "Parle", category: "Snacks & Noodles", packSize: "800g", unit: "pack", hsnCode: "1905", gstRate: 18, suggestedMrp: 90 },
    { barcode: "8901725121112", name: "Aashirvaad Shudh Chakki Atta", brand: "Aashirvaad", category: "Staples & Grains", packSize: "10kg", unit: "pack", hsnCode: "1101", gstRate: 0, suggestedMrp: 470 },
    { barcode: "8901314010520", name: "Colgate Strong Teeth Toothpaste", brand: "Colgate", category: "Personal Care", packSize: "200g", unit: "pcs", hsnCode: "3306", gstRate: 18, suggestedMrp: 135 },
    { barcode: "8901491101837", name: "Lay's India's Magic Masala Chips", brand: "Lay's", category: "Snacks & Noodles", packSize: "50g", unit: "pack", hsnCode: "2005", gstRate: 12, suggestedMrp: 20 },
    { barcode: "8901233015014", name: "Cadbury Dairy Milk Chocolate", brand: "Cadbury", category: "Snacks & Noodles", packSize: "50g", unit: "pcs", hsnCode: "1806", gstRate: 18, suggestedMrp: 50 },
  ];
  for (const mb of masterBarcodes) {
    await prisma.masterBarcode.upsert({
      where: { barcode: mb.barcode },
      update: {},
      create: { ...mb, source: "MASTER" },
    });
  }

  const counts = {
    stores: await prisma.store.count(),
    categories: await prisma.businessCategory.count(),
    users: await prisma.user.count(),
    customerAccounts: await prisma.customerAccount.count(),
    products: await prisma.product.count(),
    customersAndSuppliers: await prisma.customer.count(),
    invoices: await prisma.invoice.count(),
    kitchenOrders: await prisma.kitchenOrder.count(),
    diningTables: await prisma.diningTable.count(),
    purchases: await prisma.purchase.count(),
    returns: await prisma.returnExchange.count(),
    expenses: await prisma.expense.count(),
    coupons: await prisma.coupon.count(),
    shifts: await prisma.shiftRegister.count(),
    reminders: await prisma.storeReminder.count(),
  };

  console.log("ALL-SERVICES SEED COMPLETE:", { storesNewlySeeded: storesSeeded, ...counts });
}

main()
  .catch((e) => {
    console.error("Seed-all error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
