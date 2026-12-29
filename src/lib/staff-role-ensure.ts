import { prisma } from "@/lib/prisma";

let roleEnumEnsured = false;

/**
 * Ensures the MySQL `user.role` ENUM includes MANAGER and SCANNER_STAFF
 * on existing production databases that imported an older dump.
 */
export async function ensureExtendedUserRoles(): Promise<void> {
  if (roleEnumEnsured) return;
  try {
    await prisma.$executeRawUnsafe(
      "ALTER TABLE `user` MODIFY COLUMN `role` ENUM('SUPER_ADMIN','STORE_OWNER','MANAGER','CASHIER','SCANNER_STAFF','WAITER','CHEF') NOT NULL DEFAULT 'STORE_OWNER'"
    );
    roleEnumEnsured = true;
  } catch {
    // Ignore if already altered or lacking ALTER privileges
  }
}
