import { prisma } from "@/lib/prisma";

let syncTableEnsured = false;

/**
 * Auto-creates `offlinesynclog` and `returnexchange` on existing MySQL/MariaDB servers if not yet pushed.
 */
export async function ensureOfflineSyncTable(): Promise<void> {
  if (syncTableEnsured) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`offlinesynclog\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`storeId\` VARCHAR(191) NOT NULL,
        \`clientOpId\` VARCHAR(191) NOT NULL,
        \`opType\` VARCHAR(191) NOT NULL,
        \`status\` VARCHAR(191) NOT NULL DEFAULT 'SYNCED',
        \`resultId\` VARCHAR(191) NULL,
        \`errorMsg\` TEXT NULL,
        \`syncedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`offlinesynclog_clientOpId_key\`(\`clientOpId\`),
        INDEX \`offlinesynclog_storeId_syncedAt_idx\`(\`storeId\`, \`syncedAt\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`returnexchange\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`storeId\` VARCHAR(191) NOT NULL,
        \`returnNo\` VARCHAR(191) NOT NULL,
        \`type\` VARCHAR(191) NOT NULL DEFAULT 'RETURN',
        \`originalInvoiceId\` VARCHAR(191) NULL,
        \`originalInvoiceNo\` VARCHAR(191) NOT NULL,
        \`customerId\` VARCHAR(191) NULL,
        \`customerName\` VARCHAR(191) NOT NULL DEFAULT 'Walk-in Customer',
        \`customerPhone\` VARCHAR(191) NULL,
        \`returnedItemsJson\` LONGTEXT NOT NULL,
        \`exchangedItemsJson\` LONGTEXT NOT NULL,
        \`returnTotal\` DECIMAL(12, 2) NOT NULL,
        \`exchangeTotal\` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        \`netAmount\` DECIMAL(12, 2) NOT NULL,
        \`settlementMode\` VARCHAR(191) NOT NULL DEFAULT 'CASH',
        \`reason\` VARCHAR(191) NULL,
        \`cashierName\` VARCHAR(191) NULL,
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`returnexchange_storeId_returnNo_key\`(\`storeId\`, \`returnNo\`),
        INDEX \`returnexchange_storeId_createdAt_idx\`(\`storeId\`, \`createdAt\`),
        INDEX \`returnexchange_storeId_originalInvoiceId_idx\`(\`storeId\`, \`originalInvoiceId\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    // Ensure BusinessCategory, Expense, Purchase, PurchaseItem tables exist
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`businesscategory\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`code\` VARCHAR(191) NOT NULL,
        \`name\` VARCHAR(191) NOT NULL,
        \`shortLabel\` VARCHAR(191) NOT NULL,
        \`description\` TEXT NULL,
        \`badgeColor\` VARCHAR(191) NOT NULL DEFAULT 'bg-emerald-50 text-emerald-700 border-emerald-200',
        \`productCategoriesJson\` LONGTEXT NOT NULL,
        \`sizePresetsJson\` LONGTEXT NOT NULL,
        \`unitPresetsJson\` LONGTEXT NOT NULL,
        \`defaultHsn\` VARCHAR(191) NOT NULL DEFAULT '2106',
        \`defaultGstRate\` DECIMAL(5, 2) NOT NULL DEFAULT 5.00,
        \`featuresJson\` LONGTEXT NOT NULL,
        \`isActive\` BOOLEAN NOT NULL DEFAULT true,
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`businesscategory_code_key\`(\`code\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`expense\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`storeId\` VARCHAR(191) NOT NULL,
        \`category\` VARCHAR(191) NOT NULL DEFAULT 'General Expense',
        \`title\` VARCHAR(191) NOT NULL,
        \`amount\` DECIMAL(12, 2) NOT NULL,
        \`paymentMode\` VARCHAR(191) NOT NULL DEFAULT 'CASH',
        \`note\` VARCHAR(191) NULL,
        \`recordedBy\` VARCHAR(191) NULL,
        \`spentAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        INDEX \`expense_storeId_spentAt_idx\`(\`storeId\`, \`spentAt\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`purchase\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`storeId\` VARCHAR(191) NOT NULL,
        \`purchaseNo\` VARCHAR(191) NOT NULL,
        \`supplierId\` VARCHAR(191) NULL,
        \`supplierName\` VARCHAR(191) NOT NULL,
        \`supplierPhone\` VARCHAR(191) NULL,
        \`supplierGstin\` VARCHAR(191) NULL,
        \`subtotal\` DECIMAL(12, 2) NOT NULL,
        \`taxAmount\` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        \`grandTotal\` DECIMAL(12, 2) NOT NULL,
        \`paidAmount\` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        \`dueAmount\` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        \`paymentMode\` VARCHAR(191) NOT NULL DEFAULT 'CASH',
        \`notes\` VARCHAR(191) NULL,
        \`purchasedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`purchase_storeId_purchaseNo_key\`(\`storeId\`, \`purchaseNo\`),
        INDEX \`purchase_storeId_purchasedAt_idx\`(\`storeId\`, \`purchasedAt\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`purchaseitem\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`purchaseId\` VARCHAR(191) NOT NULL,
        \`productId\` VARCHAR(191) NULL,
        \`productName\` VARCHAR(191) NOT NULL,
        \`barcode\` VARCHAR(191) NULL,
        \`unit\` VARCHAR(191) NOT NULL DEFAULT 'pcs',
        \`qty\` DECIMAL(10, 3) NOT NULL,
        \`costPrice\` DECIMAL(10, 2) NOT NULL,
        \`gstRate\` DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
        \`taxAmount\` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        \`lineTotal\` DECIMAL(12, 2) NOT NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`purchaseitem_purchaseId_idx\`(\`purchaseId\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);

    const ensureColumn = async (
      tableName: string,
      columnName: string,
      definition: string
    ) => {
      const cols = (await prisma.$queryRawUnsafe(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '${tableName}' AND COLUMN_NAME = '${columnName}'`
      )) as Array<{ COLUMN_NAME: string }>;
      if (!Array.isArray(cols) || cols.length === 0) {
        await prisma.$executeRawUnsafe(
          `ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${definition}`
        );
      }
    };

    await ensureColumn("product", "imageUrl", "TEXT NULL").catch(() => {});
    await ensureColumn("masterbarcode", "imageUrl", "TEXT NULL").catch(() => {});
    await ensureColumn("user", "phone", "VARCHAR(191) NULL").catch(() => {});
    await ensureColumn("store", "logoUrl", "TEXT NULL").catch(() => {});
    await ensureColumn("store", "tagline", "VARCHAR(191) NULL").catch(() => {});
    await ensureColumn("store", "signatureText", "VARCHAR(191) NULL").catch(() => {});
    await ensureColumn("store", "businessCategoryCode", "VARCHAR(191) NULL").catch(() => {});
    await ensureColumn("customer", "partyType", "VARCHAR(191) NOT NULL DEFAULT 'CUSTOMER'").catch(() => {});
    await ensureColumn("customer", "creditLimit", "DECIMAL(12, 2) NOT NULL DEFAULT 0.00").catch(() => {});
    await ensureColumn("customer", "isFixed", "BOOLEAN NOT NULL DEFAULT false").catch(() => {});
    await ensureColumn("customer", "notes", "VARCHAR(191) NULL").catch(() => {});
    await ensureColumn("invoice", "customerGstin", "VARCHAR(191) NULL").catch(() => {});
    await ensureColumn("invoice", "docType", "VARCHAR(191) NOT NULL DEFAULT 'TAX_INVOICE'").catch(() => {});
    await ensureColumn("invoiceitem", "costPrice", "DECIMAL(10, 2) NOT NULL DEFAULT 0.00").catch(() => {});
    syncTableEnsured = true;
  } catch {
    // Ignore if already exists or lacking DDL privileges
  }
}
