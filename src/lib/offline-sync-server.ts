import { prisma } from "@/lib/prisma";

let syncTableEnsured = false;

/**
 * Auto-creates `offlinesynclog` on existing MySQL/MariaDB servers if not yet pushed.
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
    syncTableEnsured = true;
  } catch {
    // Ignore if already exists or lacking DDL privileges
  }
}
