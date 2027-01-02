import { prisma } from "@/lib/prisma";

let syncTableEnsured = false;
let ensurePromise: Promise<void> | null = null;

/**
 * Auto-creates auxiliary tables on existing MySQL/MariaDB servers if not yet pushed.
 * Uses a singleflight promise lock so concurrent requests never cause parallel DDL locks.
 */
export async function ensureOfflineSyncTable(): Promise<void> {
  if (syncTableEnsured) return;
  if (ensurePromise) return ensurePromise;
  ensurePromise = runEnsureOfflineSyncTable().finally(() => {
    ensurePromise = null;
  });
  return ensurePromise;
}

async function runEnsureOfflineSyncTable(): Promise<void> {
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
    await ensureColumn("store", "featureOverridesJson", "LONGTEXT NULL").catch(() => {});
    await ensureColumn("customer", "partyType", "VARCHAR(191) NOT NULL DEFAULT 'CUSTOMER'").catch(() => {});
    await ensureColumn("customer", "creditLimit", "DECIMAL(12, 2) NOT NULL DEFAULT 0.00").catch(() => {});
    await ensureColumn("customer", "isFixed", "BOOLEAN NOT NULL DEFAULT false").catch(() => {});
    await ensureColumn("customer", "notes", "VARCHAR(191) NULL").catch(() => {});
    await ensureColumn("invoice", "customerGstin", "VARCHAR(191) NULL").catch(() => {});
    await ensureColumn("invoice", "docType", "VARCHAR(191) NOT NULL DEFAULT 'TAX_INVOICE'").catch(() => {});
    await ensureColumn("invoice", "orderType", "VARCHAR(191) NOT NULL DEFAULT 'COUNTER'").catch(() => {});
    await ensureColumn("invoice", "tableName", "VARCHAR(191) NULL").catch(() => {});
    await ensureColumn("invoice", "kotNo", "VARCHAR(191) NULL").catch(() => {});
    await ensureColumn("invoice", "serviceCharge", "DECIMAL(10, 2) NOT NULL DEFAULT 0.00").catch(() => {});
    await ensureColumn("invoice", "packagingCharge", "DECIMAL(10, 2) NOT NULL DEFAULT 0.00").catch(() => {});
    await ensureColumn("invoice", "couponCode", "VARCHAR(191) NULL").catch(() => {});
    await ensureColumn("invoice", "loyaltyEarned", "INT NOT NULL DEFAULT 0").catch(() => {});
    await ensureColumn("invoice", "loyaltyRedeemed", "INT NOT NULL DEFAULT 0").catch(() => {});
    await ensureColumn("invoiceitem", "costPrice", "DECIMAL(10, 2) NOT NULL DEFAULT 0.00").catch(() => {});
    await ensureColumn("product", "shortcode", "VARCHAR(191) NULL").catch(() => {});
    await ensureColumn("product", "isRawMaterial", "BOOLEAN NOT NULL DEFAULT false").catch(() => {});
    await ensureColumn("product", "modifiersJson", "LONGTEXT NULL").catch(() => {});
    await ensureColumn("customer", "loyaltyPoints", "INT NOT NULL DEFAULT 0").catch(() => {});
    await ensureColumn("customer", "walletBalance", "DECIMAL(12, 2) NOT NULL DEFAULT 0.00").catch(() => {});
    await ensureColumn("customer", "visitCount", "INT NOT NULL DEFAULT 0").catch(() => {});

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`diningtable\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`storeId\` VARCHAR(191) NOT NULL,
        \`areaName\` VARCHAR(191) NOT NULL DEFAULT 'Main Dining',
        \`tableName\` VARCHAR(191) NOT NULL,
        \`capacity\` INT NOT NULL DEFAULT 4,
        \`status\` VARCHAR(191) NOT NULL DEFAULT 'VACANT',
        \`currentKotId\` VARCHAR(191) NULL,
        \`guestCount\` INT NOT NULL DEFAULT 0,
        \`notes\` VARCHAR(191) NULL,
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`diningtable_storeId_tableName_key\`(\`storeId\`, \`tableName\`),
        INDEX \`diningtable_storeId_areaName_idx\`(\`storeId\`, \`areaName\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`kitchenorder\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`storeId\` VARCHAR(191) NOT NULL,
        \`kotNo\` VARCHAR(191) NOT NULL,
        \`tableId\` VARCHAR(191) NULL,
        \`tableName\` VARCHAR(191) NULL,
        \`orderType\` VARCHAR(191) NOT NULL DEFAULT 'DINE_IN',
        \`channel\` VARCHAR(191) NOT NULL DEFAULT 'COUNTER',
        \`station\` VARCHAR(191) NOT NULL DEFAULT 'MAIN_KITCHEN',
        \`status\` VARCHAR(191) NOT NULL DEFAULT 'PREPARING',
        \`customerName\` VARCHAR(191) NOT NULL DEFAULT 'Guest',
        \`customerPhone\` VARCHAR(191) NULL,
        \`deliveryAddress\` VARCHAR(191) NULL,
        \`itemsJson\` LONGTEXT NOT NULL,
        \`subtotal\` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        \`totalAmount\` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        \`notes\` VARCHAR(191) NULL,
        \`invoiceId\` VARCHAR(191) NULL,
        \`createdBy\` VARCHAR(191) NULL,
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`kitchenorder_storeId_kotNo_key\`(\`storeId\`, \`kotNo\`),
        INDEX \`kitchenorder_storeId_status_createdAt_idx\`(\`storeId\`, \`status\`, \`createdAt\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`recipeingredient\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`storeId\` VARCHAR(191) NOT NULL,
        \`finishedProductId\` VARCHAR(191) NOT NULL,
        \`rawProductId\` VARCHAR(191) NOT NULL,
        \`rawQtyPerUnit\` DECIMAL(10, 4) NOT NULL,
        \`unit\` VARCHAR(191) NOT NULL DEFAULT 'kg',
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`recipeingredient_storeId_finishedProductId_rawProductId_key\`(\`storeId\`, \`finishedProductId\`, \`rawProductId\`),
        INDEX \`recipeingredient_storeId_finishedProductId_idx\`(\`storeId\`, \`finishedProductId\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`coupon\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`storeId\` VARCHAR(191) NOT NULL,
        \`code\` VARCHAR(191) NOT NULL,
        \`title\` VARCHAR(191) NOT NULL,
        \`discountType\` VARCHAR(191) NOT NULL DEFAULT 'PERCENT',
        \`discountValue\` DECIMAL(10, 2) NOT NULL,
        \`minOrderAmount\` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        \`maxDiscount\` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        \`isActive\` BOOLEAN NOT NULL DEFAULT true,
        \`usedCount\` INT NOT NULL DEFAULT 0,
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`coupon_storeId_code_key\`(\`storeId\`, \`code\`),
        INDEX \`coupon_storeId_isActive_idx\`(\`storeId\`, \`isActive\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`shiftregister\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`storeId\` VARCHAR(191) NOT NULL,
        \`openedBy\` VARCHAR(191) NOT NULL,
        \`closedBy\` VARCHAR(191) NULL,
        \`openingCash\` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        \`expectedCash\` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        \`actualCash\` DECIMAL(12, 2) NULL,
        \`variance\` DECIMAL(12, 2) NULL,
        \`totalSales\` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        \`totalCash\` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        \`totalUpi\` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        \`totalCard\` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        \`totalCredit\` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        \`totalExpenses\` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        \`invoiceCount\` INT NOT NULL DEFAULT 0,
        \`status\` VARCHAR(191) NOT NULL DEFAULT 'OPEN',
        \`notes\` VARCHAR(191) NULL,
        \`openedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`closedAt\` DATETIME(3) NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`shiftregister_storeId_status_openedAt_idx\`(\`storeId\`, \`status\`, \`openedAt\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`storereminder\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`storeId\` VARCHAR(191) NULL,
        \`title\` VARCHAR(191) NOT NULL,
        \`message\` TEXT NOT NULL,
        \`type\` VARCHAR(191) NOT NULL DEFAULT 'GENERAL',
        \`dueAt\` DATETIME(3) NULL,
        \`targetPhone\` VARCHAR(191) NULL,
        \`targetName\` VARCHAR(191) NULL,
        \`status\` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
        \`createdBy\` VARCHAR(191) NOT NULL DEFAULT 'SUPER_ADMIN',
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        INDEX \`storereminder_storeId_status_createdAt_idx\`(\`storeId\`, \`status\`, \`createdAt\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`customeraccount\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`name\` VARCHAR(191) NOT NULL,
        \`phone\` VARCHAR(191) NOT NULL,
        \`email\` VARCHAR(191) NULL,
        \`city\` VARCHAR(191) NULL,
        \`address\` TEXT NULL,
        \`photoUrl\` LONGTEXT NULL,
        \`passwordHash\` VARCHAR(191) NOT NULL,
        \`isActive\` BOOLEAN NOT NULL DEFAULT true,
        \`lastLoginAt\` DATETIME(3) NULL,
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`customeraccount_phone_key\`(\`phone\`),
        INDEX \`customeraccount_email_idx\`(\`email\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    // Safely add altPhone and defaultHsn columns on store if not yet pushed
    const storeCols = await prisma.$queryRawUnsafe<Array<{ COLUMN_NAME: string }>>(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'store' AND COLUMN_NAME IN ('altPhone', 'defaultHsn')`
    );
    const existingColSet = new Set(storeCols.map((c) => c.COLUMN_NAME));
    if (!existingColSet.has("altPhone")) {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE \`store\` ADD COLUMN \`altPhone\` VARCHAR(64) NULL`
      );
    }
    if (!existingColSet.has("defaultHsn")) {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE \`store\` ADD COLUMN \`defaultHsn\` VARCHAR(64) NULL`
      );
    }

    // Safely add read-performance indexes if missing (pure index metadata; preserves 100% of existing rows)
    const idxRows = await prisma.$queryRawUnsafe<
      Array<{ TABLE_NAME: string; INDEX_NAME: string }>
    >(
      `SELECT TABLE_NAME, INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('product', 'invoice') AND INDEX_NAME IN ('product_storeId_shortcode_idx', 'product_storeId_isActive_name_idx')`
    );
    const existingIdx = new Set(
      idxRows.map((r) => `${r.TABLE_NAME}:${r.INDEX_NAME}`)
    );
    if (!existingIdx.has("product:product_storeId_shortcode_idx")) {
      await prisma
        .$executeRawUnsafe(
          `CREATE INDEX \`product_storeId_shortcode_idx\` ON \`product\`(\`storeId\`, \`shortcode\`)`
        )
        .catch(() => {});
    }
    if (!existingIdx.has("product:product_storeId_isActive_name_idx")) {
      await prisma
        .$executeRawUnsafe(
          `CREATE INDEX \`product_storeId_isActive_name_idx\` ON \`product\`(\`storeId\`, \`isActive\`, \`name\`)`
        )
        .catch(() => {});
    }

    syncTableEnsured = true;
  } catch {
    // Ignore if already exists or lacking DDL privileges
  }
}
