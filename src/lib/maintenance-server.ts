import { prisma } from "@/lib/prisma";

export interface MaintenanceConfigDTO {
  isEnabled: boolean;
  bannerEnabled: boolean;
  autoLockInWindow: boolean;
  title: string;
  message: string;
  startAt: string | null;
  endAt: string | null;
  supportPhone: string;
  supportEmail: string;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface MaintenancePublicState extends MaintenanceConfigDTO {
  isWindowActive: boolean;
  isMaintenanceActive: boolean;
  isBannerVisible: boolean;
  serverNow: string;
}

interface RawMaintenanceRow {
  id: string;
  isEnabled: number | boolean;
  bannerEnabled: number | boolean;
  autoLockInWindow: number | boolean;
  title: string;
  message: string;
  startAt: Date | string | null;
  endAt: Date | string | null;
  supportPhone: string | null;
  supportEmail: string | null;
  updatedBy: string | null;
  updatedAt: Date | string;
}

let maintenanceTableEnsured = false;
let cachedConfig: { data: MaintenanceConfigDTO; expiresAt: number } | null = null;

export function invalidateMaintenanceCache(): void {
  cachedConfig = null;
}

export async function ensureMaintenanceTable(): Promise<void> {
  if (maintenanceTableEnsured) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`systemmaintenance\` (
        \`id\` VARCHAR(64) NOT NULL,
        \`isEnabled\` BOOLEAN NOT NULL DEFAULT false,
        \`bannerEnabled\` BOOLEAN NOT NULL DEFAULT false,
        \`autoLockInWindow\` BOOLEAN NOT NULL DEFAULT false,
        \`title\` VARCHAR(191) NOT NULL DEFAULT 'Scheduled System Maintenance',
        \`message\` TEXT NOT NULL,
        \`startAt\` DATETIME(3) NULL,
        \`endAt\` DATETIME(3) NULL,
        \`supportPhone\` VARCHAR(64) NULL,
        \`supportEmail\` VARCHAR(191) NULL,
        \`updatedBy\` VARCHAR(191) NULL,
        \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    maintenanceTableEnsured = true;
  } catch {
    // Ignore concurrent table create errors
  }
}

function toIsoOrNull(val: Date | string | null | undefined): string | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function defaultConfig(): MaintenanceConfigDTO {
  return {
    isEnabled: false,
    bannerEnabled: false,
    autoLockInWindow: false,
    title: "Scheduled System Maintenance",
    message:
      "BillBadshah POS is undergoing scheduled upgrades to serve you faster. Billing and dashboard services will resume shortly.",
    startAt: null,
    endAt: null,
    supportPhone: "+91 81048 16470",
    supportEmail: "support@billbadshah.in",
    updatedBy: null,
    updatedAt: null,
  };
}

export async function getMaintenanceConfig(): Promise<MaintenanceConfigDTO> {
  const now = Date.now();
  if (cachedConfig && cachedConfig.expiresAt > now) {
    return cachedConfig.data;
  }

  try {
    await ensureMaintenanceTable();
    const rows = await prisma.$queryRawUnsafe<RawMaintenanceRow[]>(
      `SELECT * FROM \`systemmaintenance\` WHERE \`id\` = 'global' LIMIT 1`
    );
    const row = rows[0];
    if (!row) {
      const def = defaultConfig();
      cachedConfig = { data: def, expiresAt: now + 3000 };
      return def;
    }

    const config: MaintenanceConfigDTO = {
      isEnabled: Boolean(row.isEnabled),
      bannerEnabled: Boolean(row.bannerEnabled),
      autoLockInWindow: Boolean(row.autoLockInWindow),
      title: row.title || "Scheduled System Maintenance",
      message: row.message || defaultConfig().message,
      startAt: toIsoOrNull(row.startAt),
      endAt: toIsoOrNull(row.endAt),
      supportPhone: row.supportPhone || "+91 81048 16470",
      supportEmail: row.supportEmail || "support@billbadshah.in",
      updatedBy: row.updatedBy ?? null,
      updatedAt: toIsoOrNull(row.updatedAt),
    };
    cachedConfig = { data: config, expiresAt: now + 3000 };
    return config;
  } catch {
    return defaultConfig();
  }
}

export async function getMaintenancePublicState(): Promise<MaintenancePublicState> {
  const cfg = await getMaintenanceConfig();
  const nowMs = Date.now();
  const startMs = cfg.startAt ? new Date(cfg.startAt).getTime() : null;
  const endMs = cfg.endAt ? new Date(cfg.endAt).getTime() : null;

  const isWindowActive = Boolean(
    startMs !== null &&
      endMs !== null &&
      !Number.isNaN(startMs) &&
      !Number.isNaN(endMs) &&
      nowMs >= startMs &&
      nowMs <= endMs
  );

  const isMaintenanceActive = Boolean(
    cfg.isEnabled || (cfg.autoLockInWindow && isWindowActive)
  );

  const isBannerVisible = Boolean(
    !isMaintenanceActive &&
      cfg.bannerEnabled &&
      (cfg.message.trim().length > 0 || cfg.startAt !== null || cfg.endAt !== null)
  );

  return {
    ...cfg,
    isWindowActive,
    isMaintenanceActive,
    isBannerVisible,
    serverNow: new Date(nowMs).toISOString(),
  };
}

export async function saveMaintenanceConfig(input: {
  isEnabled: boolean;
  bannerEnabled: boolean;
  autoLockInWindow: boolean;
  title: string;
  message: string;
  startAt: string | null;
  endAt: string | null;
  supportPhone?: string;
  supportEmail?: string;
  updatedBy: string;
}): Promise<MaintenancePublicState> {
  await ensureMaintenanceTable();

  const startDate = input.startAt ? new Date(input.startAt) : null;
  const endDate = input.endAt ? new Date(input.endAt) : null;
  const validStart =
    startDate && !Number.isNaN(startDate.getTime()) ? startDate : null;
  const validEnd =
    endDate && !Number.isNaN(endDate.getTime()) ? endDate : null;

  const title =
    input.title.trim().slice(0, 190) || "Scheduled System Maintenance";
  const message =
    input.message.trim().slice(0, 2000) || defaultConfig().message;
  const supportPhone = (input.supportPhone ?? "+91 81048 16470").trim().slice(0, 64);
  const supportEmail = (input.supportEmail ?? "support@billbadshah.in")
    .trim()
    .slice(0, 190);
  const now = new Date();

  await prisma.$executeRawUnsafe(
    `INSERT INTO \`systemmaintenance\` (
      \`id\`, \`isEnabled\`, \`bannerEnabled\`, \`autoLockInWindow\`,
      \`title\`, \`message\`, \`startAt\`, \`endAt\`,
      \`supportPhone\`, \`supportEmail\`, \`updatedBy\`, \`updatedAt\`
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      \`isEnabled\` = VALUES(\`isEnabled\`),
      \`bannerEnabled\` = VALUES(\`bannerEnabled\`),
      \`autoLockInWindow\` = VALUES(\`autoLockInWindow\`),
      \`title\` = VALUES(\`title\`),
      \`message\` = VALUES(\`message\`),
      \`startAt\` = VALUES(\`startAt\`),
      \`endAt\` = VALUES(\`endAt\`),
      \`supportPhone\` = VALUES(\`supportPhone\`),
      \`supportEmail\` = VALUES(\`supportEmail\`),
      \`updatedBy\` = VALUES(\`updatedBy\`),
      \`updatedAt\` = VALUES(\`updatedAt\`)`,
    "global",
    Boolean(input.isEnabled),
    Boolean(input.bannerEnabled),
    Boolean(input.autoLockInWindow),
    title,
    message,
    validStart,
    validEnd,
    supportPhone || null,
    supportEmail || null,
    input.updatedBy,
    now
  );

  invalidateMaintenanceCache();
  return getMaintenancePublicState();
}
