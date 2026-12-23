import {
  DiscountType,
  InvoiceStatus,
  LedgerType,
  MessageChannel,
  MessageStatus,
  PaymentMode,
  PaymentStatus,
  PrismaClient,
  Product,
  StockMoveType,
  StoreCategory,
  SubscriptionStatus,
  UserRole,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_BUSINESS_CATEGORIES } from "../src/lib/categories";

const prisma = new PrismaClient();

interface GroceryItemSpec {
  sku: string;
  barcode: string;
  name: string;
  brand: string;
  category: string;
  size: string;
  packSize: string;
  unit: string;
  allowDecimalQty?: boolean;
  hsnCode: string;
  batchNo?: string;
  expiryDaysOffset?: number;
  costPrice: number;
  mrp: number;
  sellingPrice: number;
  gstRate: number;
  stockQty: number;
  lowStockAt: number;
}

function daysAgo(days: number, hour = 11): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 15, 0, 0);
  return d;
}

function daysFromNow(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(23, 59, 59, 0);
  return d;
}

const FRESHMART_EXTRA_ITEMS: GroceryItemSpec[] = [
  // Staples & Grains
  { sku: "FMK-011", barcode: "8901425002104", name: "Loose Chakki Besan (Gram Flour)", brand: "Loose Farm", category: "Staples & Grains", size: "per kg", packSize: "Loose Kg", unit: "kg", allowDecimalQty: true, hsnCode: "1106", costPrice: 78, mrp: 115, sellingPrice: 98, gstRate: 0, stockQty: 35.5, lowStockAt: 8 },
  { sku: "FMK-012", barcode: "8901425002111", name: "Loose Moong Dal Chilka", brand: "Loose Farm", category: "Staples & Grains", size: "per kg", packSize: "Loose Kg", unit: "kg", allowDecimalQty: true, hsnCode: "0713", costPrice: 108, mrp: 145, sellingPrice: 128, gstRate: 0, stockQty: 28.0, lowStockAt: 6 },
  { sku: "FMK-013", barcode: "8901425002128", name: "Loose Madhur Refined Sugar", brand: "Madhur", category: "Staples & Grains", size: "per kg", packSize: "Loose Kg", unit: "kg", allowDecimalQty: true, hsnCode: "1701", costPrice: 41, mrp: 54, sellingPrice: 48, gstRate: 5, stockQty: 62.0, lowStockAt: 15 },
  { sku: "FMK-014", barcode: "8901725121150", name: "Tata Sampann Unpolished Chana Dal", brand: "Tata Sampann", category: "Staples & Grains", size: "1kg", packSize: "1kg Pack", unit: "pack", hsnCode: "0713", batchNo: "TS-902", expiryDaysOffset: 150, costPrice: 92, mrp: 130, sellingPrice: 114, gstRate: 0, stockQty: 18, lowStockAt: 5 },

  // Dairy & Bakery
  { sku: "FMK-015", barcode: "8901262150118", name: "Amul Taaza Fresh Toned Milk", brand: "Amul", category: "Dairy & Bakery", size: "1L", packSize: "1L Tetra", unit: "pack", hsnCode: "0401", batchNo: "ATZ-23", expiryDaysOffset: 4, costPrice: 64, mrp: 74, sellingPrice: 72, gstRate: 0, stockQty: 26, lowStockAt: 8 },
  { sku: "FMK-016", barcode: "8901262010016", name: "Amul Pasteurised Butter", brand: "Amul", category: "Dairy & Bakery", size: "100g", packSize: "100g Pack", unit: "pack", hsnCode: "0405", batchNo: "AMB-81", expiryDaysOffset: 14, costPrice: 51, mrp: 60, sellingPrice: 58, gstRate: 12, stockQty: 34, lowStockAt: 8 },
  { sku: "FMK-017", barcode: "8901262200141", name: "Amul Malai Fresh Paneer", brand: "Amul", category: "Dairy & Bakery", size: "200g", packSize: "200g Pack", unit: "pack", hsnCode: "0406", batchNo: "AMP-12", expiryDaysOffset: 3, costPrice: 76, mrp: 95, sellingPrice: 90, gstRate: 5, stockQty: 4, lowStockAt: 6 },
  { sku: "FMK-018", barcode: "8904063201102", name: "Britannia 100% Whole Wheat Bread", brand: "Britannia", category: "Dairy & Bakery", size: "400g", packSize: "400g Loaf", unit: "pack", hsnCode: "1905", batchNo: "BRT-23", expiryDaysOffset: 2, costPrice: 44, mrp: 55, sellingPrice: 52, gstRate: 0, stockQty: 15, lowStockAt: 5 },

  // Cooking Oil & Ghee
  { sku: "FMK-019", barcode: "8901435001122", name: "Dhara Kachi Ghani Mustard Oil", brand: "Dhara", category: "Cooking Oil & Ghee", size: "1L", packSize: "1L Bottle", unit: "ltr", hsnCode: "1514", batchNo: "DHR-45", expiryDaysOffset: 200, costPrice: 148, mrp: 195, sellingPrice: 172, gstRate: 5, stockQty: 20, lowStockAt: 5 },
  { sku: "FMK-020", barcode: "8901435002211", name: "Tirupati Cottonseed Cooking Oil", brand: "Tirupati", category: "Cooking Oil & Ghee", size: "5L", packSize: "5L Jar", unit: "pcs", hsnCode: "1512", batchNo: "TRP-88", expiryDaysOffset: 240, costPrice: 620, mrp: 790, sellingPrice: 715, gstRate: 5, stockQty: 9, lowStockAt: 3 },

  // Snacks & Noodles
  { sku: "FMK-021", barcode: "8901063014107", name: "Parle-G Original Gluco Biscuits", brand: "Parle", category: "Snacks & Noodles", size: "800g", packSize: "800g Family Pack", unit: "pack", hsnCode: "1905", batchNo: "PRL-19", expiryDaysOffset: 160, costPrice: 72, mrp: 90, sellingPrice: 85, gstRate: 18, stockQty: 40, lowStockAt: 10 },
  { sku: "FMK-022", barcode: "8901491101837", name: "Lay's India's Magic Masala Chips", brand: "Lay's", category: "Snacks & Noodles", size: "50g", packSize: "50g Pack", unit: "pack", hsnCode: "2005", batchNo: "LYS-52", expiryDaysOffset: 110, costPrice: 16, mrp: 20, sellingPrice: 20, gstRate: 12, stockQty: 65, lowStockAt: 15 },
  { sku: "FMK-023", barcode: "8901233015014", name: "Cadbury Dairy Milk Chocolate", brand: "Cadbury", category: "Snacks & Noodles", size: "50g", packSize: "50g Bar", unit: "pcs", hsnCode: "1806", batchNo: "CDB-41", expiryDaysOffset: 180, costPrice: 41, mrp: 50, sellingPrice: 48, gstRate: 18, stockQty: 48, lowStockAt: 10 },
  { sku: "FMK-024", barcode: "8904063205018", name: "Haldiram's Aloo Bhujia Namkeen", brand: "Haldiram's", category: "Snacks & Noodles", size: "400g", packSize: "400g Pack", unit: "pack", hsnCode: "2106", batchNo: "HLD-63", expiryDaysOffset: 95, costPrice: 84, mrp: 115, sellingPrice: 105, gstRate: 12, stockQty: 22, lowStockAt: 6 },

  // Beverages
  { sku: "FMK-025", barcode: "8906017290011", name: "Bisleri Mineral Water Bottle", brand: "Bisleri", category: "Beverages", size: "1L", packSize: "1L Bottle", unit: "pcs", hsnCode: "2201", costPrice: 13, mrp: 20, sellingPrice: 20, gstRate: 18, stockQty: 120, lowStockAt: 24 },
  { sku: "FMK-026", barcode: "8901058891201", name: "Nescafe Classic Instant Coffee Jar", brand: "Nescafe", category: "Beverages", size: "90g", packSize: "90g Jar", unit: "pcs", hsnCode: "2101", batchNo: "NSC-28", expiryDaysOffset: 260, costPrice: 255, mrp: 340, sellingPrice: 315, gstRate: 18, stockQty: 14, lowStockAt: 4 },
  { sku: "FMK-027", barcode: "8901499008114", name: "Real Mixed Fruit Juice Pack", brand: "Real", category: "Beverages", size: "1L", packSize: "1L Tetra", unit: "pack", hsnCode: "2009", batchNo: "REL-17", expiryDaysOffset: 9, costPrice: 92, mrp: 130, sellingPrice: 115, gstRate: 12, stockQty: 18, lowStockAt: 5 },

  // Personal Care & Household
  { sku: "FMK-028", barcode: "8901314010520", name: "Colgate Strong Teeth Toothpaste", brand: "Colgate", category: "Personal Care", size: "200g", packSize: "200g Saver", unit: "pcs", hsnCode: "3306", batchNo: "CLG-71", expiryDaysOffset: 300, costPrice: 102, mrp: 135, sellingPrice: 122, gstRate: 18, stockQty: 29, lowStockAt: 6 },
  { sku: "FMK-029", barcode: "8901396385103", name: "Dettol Antiseptic Disinfectant Liquid", brand: "Dettol", category: "Personal Care", size: "250ml", packSize: "250ml Bottle", unit: "pcs", hsnCode: "3004", batchNo: "DTL-33", expiryDaysOffset: 360, costPrice: 112, mrp: 145, sellingPrice: 135, gstRate: 12, stockQty: 16, lowStockAt: 4 },
  { sku: "FMK-030", barcode: "8901030711909", name: "Vim Dishwash Gel Lemon Pouch", brand: "Vim", category: "Household", size: "500ml", packSize: "500ml Pouch", unit: "pack", hsnCode: "3402", costPrice: 82, mrp: 115, sellingPrice: 99, gstRate: 18, stockQty: 25, lowStockAt: 6 },
  { sku: "FMK-031", barcode: "8901396112105", name: "Harpic Power Plus Toilet Cleaner", brand: "Harpic", category: "Household", size: "1L", packSize: "1L Bottle", unit: "pcs", hsnCode: "3402", costPrice: 158, mrp: 215, sellingPrice: 192, gstRate: 18, stockQty: 0, lowStockAt: 4 },

  // Spices & Masala
  { sku: "FMK-032", barcode: "8901786101105", name: "Everest Kashmiri Lal Mirch Powder", brand: "Everest", category: "Spices & Masala", size: "100g", packSize: "100g Box", unit: "box", hsnCode: "0904", batchNo: "EVR-44", expiryDaysOffset: 180, costPrice: 74, mrp: 105, sellingPrice: 94, gstRate: 5, stockQty: 3, lowStockAt: 6 },
];

const EXTRA_KIRANA_CUSTOMERS = [
  { name: "Rameshbhai Solanki", phone: "9825410101", address: "12 Anand Nagar Society, Adajan", isFixed: true, creditLimit: 6000 },
  { name: "Meenaben Shah", phone: "9825410202", address: "A-204 Riverview Residency", isFixed: true, creditLimit: 4000 },
  { name: "Suresh Agarwal", phone: "9825410303", address: "Shop 5, Vesu Main Road", isFixed: false, creditLimit: 10000 },
  { name: "Kajal Chauhan", phone: "9825410404", address: "Flat 302, Pal Gam Heights", isFixed: true, creditLimit: 3500 },
];

const APNA_BAZAAR_ITEMS: GroceryItemSpec[] = [
  { sku: "ABK-001", barcode: "8909911001018", name: "Dawat Rozana Super Basmati Rice", brand: "Daawat", category: "Staples & Grains", size: "5kg", packSize: "5kg Bag", unit: "pack", hsnCode: "1006", costPrice: 390, mrp: 540, sellingPrice: 485, gstRate: 5, stockQty: 22, lowStockAt: 5 },
  { sku: "ABK-002", barcode: "8909911001025", name: "Loose Moong Whole Green", brand: "Farm Direct", category: "Staples & Grains", size: "per kg", packSize: "Loose Kg", unit: "kg", allowDecimalQty: true, hsnCode: "0713", costPrice: 98, mrp: 135, sellingPrice: 120, gstRate: 0, stockQty: 40, lowStockAt: 8 },
  { sku: "ABK-003", barcode: "8909911001032", name: "Saffola Gold Blended Oil", brand: "Saffola", category: "Cooking Oil & Ghee", size: "1L", packSize: "1L Pouch", unit: "ltr", hsnCode: "1512", batchNo: "SFG-12", expiryDaysOffset: 190, costPrice: 158, mrp: 205, sellingPrice: 185, gstRate: 5, stockQty: 28, lowStockAt: 6 },
  { sku: "ABK-004", barcode: "8909911001049", name: "Mother Dairy Classic Dahi Cup", brand: "Mother Dairy", category: "Dairy & Bakery", size: "400g", packSize: "400g Cup", unit: "pcs", hsnCode: "0403", batchNo: "MDD-09", expiryDaysOffset: 3, costPrice: 38, mrp: 50, sellingPrice: 48, gstRate: 0, stockQty: 18, lowStockAt: 5 },
  { sku: "ABK-005", barcode: "8909911001056", name: "Britannia Good Day Cashew Cookies", brand: "Britannia", category: "Snacks & Noodles", size: "200g", packSize: "200g Pack", unit: "pack", hsnCode: "1905", batchNo: "GDY-42", expiryDaysOffset: 140, costPrice: 34, mrp: 45, sellingPrice: 42, gstRate: 18, stockQty: 50, lowStockAt: 10 },
  { sku: "ABK-006", barcode: "8909911001063", name: "Red Label Natural Care Tea", brand: "Brooke Bond", category: "Beverages", size: "500g", packSize: "500g Box", unit: "box", hsnCode: "0902", batchNo: "RLB-31", expiryDaysOffset: 220, costPrice: 235, mrp: 310, sellingPrice: 285, gstRate: 5, stockQty: 19, lowStockAt: 4 },
  { sku: "ABK-007", barcode: "8909911001070", name: "Dove Cream Beauty Bathing Bar (Pack of 4)", brand: "Dove", category: "Personal Care", size: "400g", packSize: "4 x 100g", unit: "pack", hsnCode: "3401", costPrice: 198, mrp: 270, sellingPrice: 245, gstRate: 18, stockQty: 14, lowStockAt: 4 },
  { sku: "ABK-008", barcode: "8909911001087", name: "Ariel Matic Front Load Detergent", brand: "Ariel", category: "Household", size: "2kg", packSize: "2kg Pack", unit: "pack", hsnCode: "3402", costPrice: 340, mrp: 465, sellingPrice: 420, gstRate: 18, stockQty: 3, lowStockAt: 5 },
  { sku: "ABK-009", barcode: "8909911001094", name: "Catch Haldi Turmeric Powder", brand: "Catch", category: "Spices & Masala", size: "200g", packSize: "200g Pack", unit: "pack", hsnCode: "0910", batchNo: "CTC-11", expiryDaysOffset: 15, costPrice: 66, mrp: 95, sellingPrice: 84, gstRate: 5, stockQty: 24, lowStockAt: 6 },
  { sku: "ABK-010", barcode: "8909911001100", name: "Tata Salt Iodised", brand: "Tata", category: "Staples & Grains", size: "1kg", packSize: "1kg Pack", unit: "pack", hsnCode: "2501", costPrice: 22, mrp: 28, sellingPrice: 27, gstRate: 0, stockQty: 75, lowStockAt: 15 },
];

async function upsertStoreProducts(storeId: string, items: GroceryItemSpec[]) {
  const result: Product[] = [];
  for (const item of items) {
    const existing = await prisma.product.findFirst({
      where: {
        storeId,
        OR: [{ sku: item.sku }, { barcode: item.barcode }],
      },
    });
    if (existing) {
      result.push(existing);
      continue;
    }
    const created = await prisma.product.create({
      data: {
        storeId,
        name: item.name,
        sku: item.sku,
        barcode: item.barcode,
        category: item.category,
        brand: item.brand,
        size: item.size,
        unit: item.unit,
        packSize: item.packSize,
        allowDecimalQty: Boolean(item.allowDecimalQty),
        batchNo: item.batchNo ?? null,
        expiryDate: item.expiryDaysOffset ? daysFromNow(item.expiryDaysOffset) : null,
        hsnCode: item.hsnCode,
        costPrice: item.costPrice,
        mrp: item.mrp,
        sellingPrice: item.sellingPrice,
        gstRate: item.gstRate,
        stockQty: item.stockQty,
        lowStockAt: item.lowStockAt,
        isActive: true,
      },
    });
    result.push(created);

    if (item.stockQty > 0) {
      await prisma.stockMovement.create({
        data: {
          storeId,
          productId: created.id,
          type: StockMoveType.INWARD,
          qtyDelta: item.stockQty,
          balanceAfter: item.stockQty,
          reference: "GROCERY-STOCK-INWARD",
          note: `Added ${item.name} (${item.packSize})`,
          createdAt: daysAgo(5, 10),
        },
      });
    }
  }
  return result;
}

async function createSampleGroceryBills(params: {
  storeId: string;
  prefix: string;
  cashierId: string;
  products: Product[];
  customers: { id: string; name: string; phone: string }[];
  startNo: number;
  count: number;
}) {
  const { storeId, prefix, cashierId, products, customers, startNo, count } = params;
  const inStockProducts = products.filter((p) => Number(p.stockQty) >= 2);
  let nextNo = startNo;
  const modes = [
    PaymentMode.UPI,
    PaymentMode.CASH,
    PaymentMode.CARD,
    PaymentMode.SPLIT,
    PaymentMode.CREDIT,
  ];

  let createdCount = 0;
  for (let i = 0; i < count; i++) {
    const invoiceNo = `${prefix}-${String(nextNo).padStart(4, "0")}`;
    const alreadyExists = await prisma.invoice.findUnique({
      where: { storeId_invoiceNo: { storeId, invoiceNo } },
      select: { id: true },
    });
    nextNo += 1;
    if (alreadyExists) continue;

    const cust = customers[i % customers.length];
    const mode = modes[i % modes.length];
    const isEstimate = i === count - 1;
    const p1 = inStockProducts[(i * 3) % inStockProducts.length];
    const p2 = inStockProducts[(i * 3 + 1) % inStockProducts.length];
    const p3 = inStockProducts[(i * 3 + 2) % inStockProducts.length];

    const lines = [
      { prod: p1, qty: p1.allowDecimalQty ? 1.5 : 2 },
      { prod: p2, qty: p2.allowDecimalQty ? 2.0 : 1 },
      { prod: p3, qty: 1 },
    ];

    let subtotal = 0;
    let taxAmount = 0;
    const itemsData = lines.map((line) => {
      const unitPrice = Number(line.prod.sellingPrice);
      const gstRate = Number(line.prod.gstRate);
      const gross = unitPrice * line.qty;
      const lineTax = Number(((gross * gstRate) / (100 + gstRate)).toFixed(2));
      const lineSub = Number((gross - lineTax).toFixed(2));
      subtotal += lineSub;
      taxAmount += lineTax;
      return {
        productId: line.prod.id,
        productName: line.prod.name,
        barcode: line.prod.barcode,
        size: line.prod.size,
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
        lineTotal: Number(gross.toFixed(2)),
      };
    });

    const discountAmount = i % 2 === 0 ? 25 : 0;
    const rawTotal = subtotal + taxAmount - discountAmount;
    const grandTotal = Math.max(10, Math.round(rawTotal));
    const roundOff = Number((grandTotal - rawTotal).toFixed(2));
    const invDate = daysAgo(i % 7, 10 + (i % 9));

    let cashPaid = 0;
    let upiPaid = 0;
    let cardPaid = 0;
    let paidAmount = grandTotal;
    let dueAmount = 0;
    let payStatus: PaymentStatus = PaymentStatus.PAID;

    if (mode === PaymentMode.CASH) cashPaid = grandTotal;
    else if (mode === PaymentMode.UPI) upiPaid = grandTotal;
    else if (mode === PaymentMode.CARD) cardPaid = grandTotal;
    else if (mode === PaymentMode.SPLIT) {
      cashPaid = Math.floor(grandTotal / 2);
      upiPaid = grandTotal - cashPaid;
    } else if (mode === PaymentMode.CREDIT) {
      paidAmount = Math.floor(grandTotal * 0.35);
      upiPaid = paidAmount;
      dueAmount = grandTotal - paidAmount;
      payStatus = PaymentStatus.PARTIAL;
    }

    const inv = await prisma.invoice.create({
      data: {
        storeId,
        invoiceNo,
        cashierId,
        customerId: cust.id,
        customerName: cust.name,
        customerPhone: cust.phone,
        docType: isEstimate ? "ESTIMATE" : "TAX_INVOICE",
        orderType: "COUNTER",
        couponCode: discountAmount > 0 ? "KIRANA5" : null,
        loyaltyEarned: Math.max(1, Math.floor(grandTotal / 100)),
        subtotal: Number(subtotal.toFixed(2)),
        discountType: DiscountType.FLAT,
        discountValue: discountAmount,
        discountAmount,
        taxAmount: Number(taxAmount.toFixed(2)),
        roundOff,
        grandTotal,
        paymentMode: mode,
        paymentStatus: payStatus,
        paidAmount,
        dueAmount,
        cashPaid,
        upiPaid,
        cardPaid,
        status: InvoiceStatus.PAID,
        notes: isEstimate ? "Monthly ration estimate quote" : "Kirana counter grocery bill",
        createdAt: invDate,
        items: { create: itemsData },
      },
    });

    const updCust = await prisma.customer.update({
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
          storeId,
          customerId: cust.id,
          invoiceId: inv.id,
          type: LedgerType.DEBIT,
          amount: dueAmount,
          paymentMode: PaymentMode.CREDIT,
          balanceAfter: Number(updCust.balanceDue),
          note: `Monthly Kirana Khata due (${invoiceNo})`,
          createdAt: invDate,
        },
      });
    }

    if (i < 3) {
      await prisma.messageLog.create({
        data: {
          storeId,
          channel: MessageChannel.WHATSAPP,
          provider: "WA_LINK",
          recipientPhone: cust.phone,
          recipientName: cust.name,
          purpose: "INVOICE",
          referenceNo: invoiceNo,
          body: `Namaste ${cust.name}, your grocery bill ${invoiceNo} of ₹${grandTotal} is ready.`,
          status: MessageStatus.WA_LINK,
          createdAt: invDate,
        },
      });
    }

    createdCount += 1;
  }

  await prisma.store.update({
    where: { id: storeId },
    data: { nextInvoiceNo: nextNo },
  });

  return createdCount;
}

async function main() {
  console.log("Seeding rich Grocery & Kirana dummy data...");
  const storeHash = await bcrypt.hash("Store@123", 10);
  const proPlan = await prisma.subscriptionPlan.findUnique({ where: { code: "RETAIL_PRO" } });
  const groceryCat = DEFAULT_BUSINESS_CATEGORIES.find((c) => c.code === "GROCERY")!;

  // 1. Enrich existing FreshMart Super Kirana (grocery@billinpos.in)
  let freshmart = await prisma.store.findFirst({
    where: {
      OR: [
        { slug: "freshmart-super-kirana" },
        { email: "grocery@billinpos.in" },
      ],
    },
  });

  if (!freshmart) {
    freshmart = await prisma.store.create({
      data: {
        name: "FreshMart Super Kirana",
        slug: "freshmart-super-kirana",
        category: StoreCategory.GROCERY,
        businessCategoryCode: "GROCERY",
        ownerName: "Kiranbhai Desai",
        phone: "9825122202",
        email: "grocery@billinpos.in",
        address: "Plot 8, Adajan Gam Main Road",
        city: "Surat",
        state: "Gujarat",
        gstin: "24AABCF2202R1Z8",
        upiId: "freshmart@okicici",
        upiName: "FreshMart Super Kirana",
        showUpiQrOnScanner: true,
        invoicePrefix: "FMK",
        nextInvoiceNo: 1,
        gstEnabled: true,
        taxInclusive: true,
        tagline: "Daily Needs, Staples & Fresh Dairy",
        planId: proPlan?.id ?? null,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        planExpiresAt: daysFromNow(365),
        isActive: true,
      },
    });
  }

  await prisma.storeMessagingConfig.upsert({
    where: { storeId: freshmart.id },
    update: {},
    create: { storeId: freshmart.id, whatsappEnabled: true, whatsappProvider: "WA_LINK" },
  });

  const fmOwner = await prisma.user.upsert({
    where: { email: "grocery@billinpos.in" },
    update: { storeId: freshmart.id, isActive: true },
    create: {
      name: "Kiranbhai Desai",
      email: "grocery@billinpos.in",
      phone: "9825122202",
      passwordHash: storeHash,
      role: UserRole.STORE_OWNER,
      storeId: freshmart.id,
      isActive: true,
    },
  });

  await upsertStoreProducts(freshmart.id, FRESHMART_EXTRA_ITEMS);
  const allFmProducts = await prisma.product.findMany({ where: { storeId: freshmart.id } });

  for (const ec of EXTRA_KIRANA_CUSTOMERS) {
    await prisma.customer.upsert({
      where: { storeId_phone: { storeId: freshmart.id, phone: ec.phone } },
      update: {},
      create: {
        storeId: freshmart.id,
        partyType: "CUSTOMER",
        name: ec.name,
        phone: ec.phone,
        address: ec.address,
        creditLimit: ec.creditLimit,
        isFixed: ec.isFixed,
        loyaltyPoints: 35,
      },
    });
  }

  const fmCustomers = await prisma.customer.findMany({
    where: { storeId: freshmart.id, partyType: "CUSTOMER" },
  });

  const fmStartNo = Math.max(freshmart.nextInvoiceNo, 5);
  const fmAddedBills = await createSampleGroceryBills({
    storeId: freshmart.id,
    prefix: freshmart.invoicePrefix,
    cashierId: fmOwner.id,
    products: allFmProducts,
    customers: fmCustomers,
    startNo: fmStartNo,
    count: 8,
  });

  // Add a Credit Ledger Settlement Payment for Rahul Sharma on FreshMart
  const rahulFm = fmCustomers.find((c) => c.phone === "9876501111");
  if (rahulFm && Number(rahulFm.balanceDue) > 150) {
    const payAmt = 150;
    const afterBal = Number(rahulFm.balanceDue) - payAmt;
    const existingCredit = await prisma.ledgerEntry.findFirst({
      where: { storeId: freshmart.id, customerId: rahulFm.id, type: LedgerType.CREDIT },
    });
    if (!existingCredit) {
      await prisma.customer.update({
        where: { id: rahulFm.id },
        data: { balanceDue: afterBal, totalPaid: { increment: payAmt } },
      });
      await prisma.ledgerEntry.create({
        data: {
          storeId: freshmart.id,
          customerId: rahulFm.id,
          type: LedgerType.CREDIT,
          amount: payAmt,
          paymentMode: PaymentMode.UPI,
          balanceAfter: afterBal,
          note: "Part Khata payment received via GPay",
          createdAt: daysAgo(1, 18),
        },
      });
    }
  }

  // Extra Supplier Purchases for FreshMart
  const fmSuppliers = await prisma.customer.findMany({
    where: { storeId: freshmart.id, partyType: "SUPPLIER" },
  });
  if (fmSuppliers.length > 0 && allFmProducts.length >= 6) {
    const pur2No = "PUR-FMK-002";
    const existsPur2 = await prisma.purchase.findUnique({
      where: { storeId_purchaseNo: { storeId: freshmart.id, purchaseNo: pur2No } },
    });
    if (!existsPur2) {
      const s = fmSuppliers[fmSuppliers.length - 1];
      const pA = allFmProducts[allFmProducts.length - 2];
      const pB = allFmProducts[allFmProducts.length - 3];
      const sub = Number(pA.costPrice) * 12 + Number(pB.costPrice) * 10;
      const tax = Number((sub * 0.12).toFixed(2));
      const grand = Math.round(sub + tax);
      await prisma.purchase.create({
        data: {
          storeId: freshmart.id,
          purchaseNo: pur2No,
          supplierId: s.id,
          supplierName: s.name,
          supplierPhone: s.phone,
          supplierGstin: s.gstin,
          subtotal: sub,
          taxAmount: tax,
          grandTotal: grand,
          paidAmount: grand,
          dueAmount: 0,
          paymentMode: "UPI",
          notes: "Weekly dairy & beverage wholesale stock inward",
          purchasedAt: daysAgo(2, 9),
          items: {
            create: [
              { productId: pA.id, productName: pA.name, barcode: pA.barcode, unit: pA.unit, qty: 12, costPrice: Number(pA.costPrice), gstRate: Number(pA.gstRate), taxAmount: 50, lineTotal: Number(pA.costPrice) * 12 },
              { productId: pB.id, productName: pB.name, barcode: pB.barcode, unit: pB.unit, qty: 10, costPrice: Number(pB.costPrice), gstRate: Number(pB.gstRate), taxAmount: 40, lineTotal: Number(pB.costPrice) * 10 },
            ],
          },
        },
      });
    }
  }

  // 2. Create a 2nd full Grocery Store: Apna Bazaar Kirana & Mart (apnakirana@billinpos.in)
  let apnaStore = await prisma.store.findUnique({ where: { slug: "apna-bazaar-kirana" } });
  if (!apnaStore) {
    apnaStore = await prisma.store.create({
      data: {
        name: "Apna Bazaar Kirana & Mart",
        slug: "apna-bazaar-kirana",
        category: StoreCategory.GROCERY,
        businessCategoryCode: groceryCat.code,
        ownerName: "Sanjay Bansal",
        phone: "9829533311",
        email: "apnakirana@billinpos.in",
        address: "Shop 22, Vaishali Nagar Main Market",
        city: "Jaipur",
        state: "Rajasthan",
        gstin: "08AABCA3311K1Z4",
        upiId: "apnabazaar@okaxis",
        upiName: "Apna Bazaar Kirana",
        showUpiQrOnScanner: true,
        invoicePrefix: "ABK",
        nextInvoiceNo: 1,
        gstEnabled: true,
        taxInclusive: true,
        tagline: "Fresh Ration, Organic Pulses & Home Essentials",
        planId: proPlan?.id ?? null,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        planExpiresAt: daysFromNow(365),
        isActive: true,
      },
    });
  }

  await prisma.storeMessagingConfig.upsert({
    where: { storeId: apnaStore.id },
    update: {},
    create: { storeId: apnaStore.id, whatsappEnabled: true, whatsappProvider: "WA_LINK" },
  });

  const apnaOwner = await prisma.user.upsert({
    where: { email: "apnakirana@billinpos.in" },
    update: { storeId: apnaStore.id, isActive: true },
    create: {
      name: "Sanjay Bansal",
      email: "apnakirana@billinpos.in",
      phone: "9829533311",
      passwordHash: storeHash,
      role: UserRole.STORE_OWNER,
      storeId: apnaStore.id,
      isActive: true,
    },
  });

  await prisma.user.upsert({
    where: { email: "cashier.abk@billinpos.in" },
    update: { storeId: apnaStore.id, isActive: true },
    create: {
      name: "ABK Counter Cashier",
      email: "cashier.abk@billinpos.in",
      passwordHash: storeHash,
      role: UserRole.CASHIER,
      storeId: apnaStore.id,
      isActive: true,
    },
  });

  await upsertStoreProducts(apnaStore.id, APNA_BAZAAR_ITEMS);
  const apnaProducts = await prisma.product.findMany({ where: { storeId: apnaStore.id } });

  const apnaCustomersInput = [
    { name: "Rahul Sharma", phone: "9876501111", address: "B-402 Navrangpura", isFixed: true, creditLimit: 8000 },
    { name: "Priya Patel", phone: "9876502222", address: "14 Pali Hill", isFixed: true, creditLimit: 6000 },
    ...EXTRA_KIRANA_CUSTOMERS.slice(0, 2),
  ];
  for (const c of apnaCustomersInput) {
    await prisma.customer.upsert({
      where: { storeId_phone: { storeId: apnaStore.id, phone: c.phone } },
      update: {},
      create: {
        storeId: apnaStore.id,
        partyType: "CUSTOMER",
        name: c.name,
        phone: c.phone,
        address: c.address,
        creditLimit: c.creditLimit,
        isFixed: c.isFixed,
        loyaltyPoints: 50,
      },
    });
  }
  await prisma.customer.upsert({
    where: { storeId_phone: { storeId: apnaStore.id, phone: "9829588990" } },
    update: {},
    create: {
      storeId: apnaStore.id,
      partyType: "SUPPLIER",
      name: "Jaipur Grain & FMCG Mandi Depot",
      phone: "9829588990",
      gstin: "08AABCJ8899M1Z1",
      address: "Kukerkhera Mandi, Jaipur",
      creditLimit: 150000,
    },
  });

  const apnaCustomers = await prisma.customer.findMany({
    where: { storeId: apnaStore.id, partyType: "CUSTOMER" },
  });
  const apnaAddedBills = await createSampleGroceryBills({
    storeId: apnaStore.id,
    prefix: "ABK",
    cashierId: apnaOwner.id,
    products: apnaProducts,
    customers: apnaCustomers,
    startNo: Math.max(apnaStore.nextInvoiceNo, 1),
    count: 5,
  });

  // Shift & Coupons & Expenses for Apna Bazaar
  if ((await prisma.coupon.count({ where: { storeId: apnaStore.id } })) === 0) {
    await prisma.coupon.createMany({
      data: [
        { storeId: apnaStore.id, code: "KIRANA5", title: "5% Off Monthly Ration", discountType: "PERCENT", discountValue: 5, minOrderAmount: 800, maxDiscount: 200, isActive: true },
        { storeId: apnaStore.id, code: "APNA50", title: "₹50 Off Fresh Grocery", discountType: "FLAT", discountValue: 50, minOrderAmount: 500, maxDiscount: 50, isActive: true },
      ],
    });
  }
  if ((await prisma.expense.count({ where: { storeId: apnaStore.id } })) === 0) {
    await prisma.expense.createMany({
      data: [
        { storeId: apnaStore.id, category: "Store Staff", title: "Helper & Packing Wages", amount: 900, paymentMode: "CASH", recordedBy: "Sanjay Bansal", spentAt: daysAgo(0, 13) },
        { storeId: apnaStore.id, category: "Electricity", title: "Deep Freezer & POS Counter Power", amount: 1850, paymentMode: "UPI", recordedBy: "Sanjay Bansal", spentAt: daysAgo(2, 16) },
      ],
    });
  }
  if ((await prisma.shiftRegister.count({ where: { storeId: apnaStore.id } })) === 0) {
    await prisma.shiftRegister.create({
      data: {
        storeId: apnaStore.id,
        openedBy: "Sanjay Bansal",
        openingCash: 2000,
        expectedCash: 3450,
        totalSales: 4850,
        totalCash: 1450,
        totalUpi: 2400,
        totalCard: 1000,
        totalCredit: 0,
        totalExpenses: 900,
        invoiceCount: 5,
        status: "OPEN",
        notes: "Active grocery counter shift",
        openedAt: daysAgo(0, 8),
      },
    });
  }

  console.log("GROCERY DUMMY SEED COMPLETE:", {
    freshmartProducts: allFmProducts.length,
    freshmartNewBillsAdded: fmAddedBills,
    freshmartTotalInvoices: await prisma.invoice.count({ where: { storeId: freshmart.id } }),
    apnaStoreProducts: apnaProducts.length,
    apnaNewBillsAdded: apnaAddedBills,
    apnaTotalInvoices: await prisma.invoice.count({ where: { storeId: apnaStore.id } }),
  });
}

main()
  .catch((e) => {
    console.error("Grocery seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
