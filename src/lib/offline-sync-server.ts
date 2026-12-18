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
    // Ensure product & masterbarcode have imageUrl column on existing MySQL databases
    const ensureImageCol = async (tableName: string) => {
      const cols = (await prisma.$queryRawUnsafe(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '${tableName}' AND COLUMN_NAME = 'imageUrl'`
      )) as Array<{ COLUMN_NAME: string }>;
      if (!Array.isArray(cols) || cols.length === 0) {
        await prisma.$executeRawUnsafe(
          `ALTER TABLE \`${tableName}\` ADD COLUMN \`imageUrl\` TEXT NULL`
        );
      }
    };
    await ensureImageCol("product").catch(() => {});
    await ensureImageCol("masterbarcode").catch(() => {});
    syncTableEnsured = true;
  } catch {
    // Ignore if already exists or lacking DDL privileges
  }
}
