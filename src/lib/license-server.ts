import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";

const DEFAULT_LICENSE_SECRET = "BillBadshah-POS-Offline-License-Secret-2026-v1";

function getLicenseSecret(): string {
  return process.env.LICENSE_SIGNING_SECRET?.trim() || DEFAULT_LICENSE_SECRET;
}

let licenseTableEnsured = false;

export type LicenseStatus = "ACTIVE" | "REVOKED";

export interface SoftwareLicenseDTO {
  id: string;
  licenseKey: string;
  storeId: string | null;
  storeName: string;
  customerPhone: string | null;
  customerEmail: string | null;
  durationDays: number;
  maxMachines: number;
  activatedMachines: string[];
  status: LicenseStatus;
  issuedAt: string;
  expiresAt: string;
  notes: string | null;
  createdAt: string;
}

export async function ensureLicenseTable(): Promise<void> {
  if (licenseTableEnsured) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`softwarelicense\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`licenseKey\` VARCHAR(191) NOT NULL,
        \`storeId\` VARCHAR(191) NULL,
        \`storeName\` VARCHAR(191) NOT NULL,
        \`customerPhone\` VARCHAR(64) NULL,
        \`customerEmail\` VARCHAR(191) NULL,
        \`durationDays\` INT NOT NULL DEFAULT 365,
        \`maxMachines\` INT NOT NULL DEFAULT 1,
        \`activatedMachinesJson\` LONGTEXT NOT NULL,
        \`status\` VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
        \`issuedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`expiresAt\` DATETIME(3) NOT NULL,
        \`notes\` TEXT NULL,
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`softwarelicense_licenseKey_key\`(\`licenseKey\`),
        INDEX \`softwarelicense_storeId_idx\`(\`storeId\`),
        INDEX \`softwarelicense_status_expiresAt_idx\`(\`status\`, \`expiresAt\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    licenseTableEnsured = true;
  } catch (err) {
    console.warn("ensureLicenseTable warning:", err);
  }
}

function formatYmdUtc(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

export function sanitizeStoreCode8(raw: string): string {
  const clean = raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
  return clean.length >= 2 ? clean : "BILLPOS1";
}

export function signLicenseKey(params: {
  storeCode: string;
  issuedAt: Date;
  expiresAt: Date;
  durationDays: number;
  nonce4?: string;
}): string {
  const code8 = sanitizeStoreCode8(params.storeCode);
  const issuedYmd = formatYmdUtc(params.issuedAt);
  const expiryYmd = formatYmdUtc(params.expiresAt);
  const days = Math.max(1, Math.min(3650, Math.round(params.durationDays)));
  const nonce = (
    params.nonce4 || crypto.randomBytes(2).toString("hex")
  )
    .toUpperCase()
    .slice(0, 4);

  const canonical = `BB1|${code8}|${issuedYmd}|${expiryYmd}|${days}D|${nonce}`;
  const sig10 = crypto
    .createHmac("sha256", getLicenseSecret())
    .update(canonical)
    .digest("hex")
    .toUpperCase()
    .slice(0, 10);

  return `BB1-${code8}-${issuedYmd}-${expiryYmd}-${days}D-${nonce}-${sig10}`;
}

export function verifySignedLicenseKey(rawKey: string): {
  valid: boolean;
  storeCode?: string;
  issuedYmd?: string;
  expiryYmd?: string;
  durationDays?: number;
  expiresAt?: Date;
  error?: string;
} {
  const key = rawKey.trim().toUpperCase();
  const parts = key.split("-");
  if (parts.length !== 7 || parts[0] !== "BB1") {
    return { valid: false, error: "Invalid activation key format." };
  }
  const [, code8, issuedYmd, expiryYmd, daysToken, nonce, sig10] = parts;
  if (
    !/^[A-Z0-9]{2,8}$/.test(code8) ||
    !/^\d{8}$/.test(issuedYmd) ||
    !/^\d{8}$/.test(expiryYmd) ||
    !/^\d+D$/.test(daysToken) ||
    !/^[A-Z0-9]{4}$/.test(nonce) ||
    !/^[A-F0-9]{10}$/.test(sig10)
  ) {
    return { valid: false, error: "Malformed activation key segments." };
  }

  const canonical = `BB1|${code8}|${issuedYmd}|${expiryYmd}|${daysToken}|${nonce}`;
  const expectedSig = crypto
    .createHmac("sha256", getLicenseSecret())
    .update(canonical)
    .digest("hex")
    .toUpperCase()
    .slice(0, 10);

  if (expectedSig !== sig10) {
    return { valid: false, error: "Activation key signature verification failed." };
  }

  const y = Number(expiryYmd.slice(0, 4));
  const m = Number(expiryYmd.slice(4, 6)) - 1;
  const d = Number(expiryYmd.slice(6, 8));
  const expiresAt = new Date(Date.UTC(y, m, d, 23, 59, 59));

  return {
    valid: true,
    storeCode: code8,
    issuedYmd,
    expiryYmd,
    durationDays: Number(daysToken.slice(0, -1)),
    expiresAt,
  };
}

interface RawLicenseRow {
  id: string;
  licenseKey: string;
  storeId: string | null;
  storeName: string;
  customerPhone: string | null;
  customerEmail: string | null;
  durationDays: number;
  maxMachines: number;
  activatedMachinesJson: string;
  status: string;
  issuedAt: Date | string;
  expiresAt: Date | string;
  notes: string | null;
  createdAt: Date | string;
}

function mapLicenseRow(r: RawLicenseRow): SoftwareLicenseDTO {
  let machines: string[] = [];
  try {
    const parsed = JSON.parse(r.activatedMachinesJson);
    if (Array.isArray(parsed)) machines = parsed.map((x) => String(x));
  } catch {
    machines = [];
  }
  return {
    id: r.id,
    licenseKey: r.licenseKey,
    storeId: r.storeId,
    storeName: r.storeName,
    customerPhone: r.customerPhone,
    customerEmail: r.customerEmail,
    durationDays: Number(r.durationDays) || 365,
    maxMachines: Number(r.maxMachines) || 1,
    activatedMachines: machines,
    status: r.status === "REVOKED" ? "REVOKED" : "ACTIVE",
    issuedAt: new Date(r.issuedAt).toISOString(),
    expiresAt: new Date(r.expiresAt).toISOString(),
    notes: r.notes,
    createdAt: new Date(r.createdAt).toISOString(),
  };
}

export async function listSoftwareLicenses(limit = 200): Promise<SoftwareLicenseDTO[]> {
  await ensureLicenseTable();
  const rows = await prisma.$queryRawUnsafe<RawLicenseRow[]>(
    `SELECT * FROM \`softwarelicense\` ORDER BY \`createdAt\` DESC LIMIT ?`,
    limit
  );
  return rows.map(mapLicenseRow);
}

export async function createSoftwareLicense(input: {
  storeId?: string | null;
  storeName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  durationDays?: number;
  maxMachines?: number;
  notes?: string | null;
}): Promise<SoftwareLicenseDTO> {
  await ensureLicenseTable();
  const durationDays = Math.max(1, Math.min(3650, Number(input.durationDays) || 365));
  const maxMachines = Math.max(1, Math.min(50, Number(input.maxMachines) || 1));
  const issuedAt = new Date();
  const expiresAt = new Date(issuedAt.getTime() + durationDays * 86400000);

  const licenseKey = signLicenseKey({
    storeCode: input.storeName,
    issuedAt,
    expiresAt,
    durationDays,
  });

  const id = `lic_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  await prisma.$executeRawUnsafe(
    `INSERT INTO \`softwarelicense\`
      (\`id\`, \`licenseKey\`, \`storeId\`, \`storeName\`, \`customerPhone\`, \`customerEmail\`,
       \`durationDays\`, \`maxMachines\`, \`activatedMachinesJson\`, \`status\`, \`issuedAt\`, \`expiresAt\`, \`notes\`)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', 'ACTIVE', ?, ?, ?)`,
    id,
    licenseKey,
    input.storeId || null,
    input.storeName.trim(),
    input.customerPhone?.trim() || null,
    input.customerEmail?.trim().toLowerCase() || null,
    durationDays,
    maxMachines,
    issuedAt,
    expiresAt,
    input.notes?.trim() || null
  );

  const rows = await prisma.$queryRawUnsafe<RawLicenseRow[]>(
    `SELECT * FROM \`softwarelicense\` WHERE \`id\` = ? LIMIT 1`,
    id
  );
  return mapLicenseRow(rows[0]);
}

export async function updateSoftwareLicenseStatus(params: {
  id: string;
  status?: LicenseStatus;
  extendDays?: number;
}): Promise<SoftwareLicenseDTO | null> {
  await ensureLicenseTable();
  const rows = await prisma.$queryRawUnsafe<RawLicenseRow[]>(
    `SELECT * FROM \`softwarelicense\` WHERE \`id\` = ? LIMIT 1`,
    params.id
  );
  if (rows.length === 0) return null;
  const current = mapLicenseRow(rows[0]);

  if (params.status) {
    await prisma.$executeRawUnsafe(
      `UPDATE \`softwarelicense\` SET \`status\` = ? WHERE \`id\` = ?`,
      params.status,
      params.id
    );
  }

  if (params.extendDays && params.extendDays > 0) {
    const baseMs = Math.max(Date.now(), new Date(current.expiresAt).getTime());
    const nextExp = new Date(baseMs + params.extendDays * 86400000);
    const issued = new Date(current.issuedAt);
    const totalDays = Math.max(
      1,
      Math.round((nextExp.getTime() - issued.getTime()) / 86400000)
    );
    const refreshedKey = signLicenseKey({
      storeCode: current.storeName,
      issuedAt: issued,
      expiresAt: nextExp,
      durationDays: totalDays,
    });
    await prisma.$executeRawUnsafe(
      `UPDATE \`softwarelicense\` SET \`expiresAt\` = ?, \`durationDays\` = ?, \`licenseKey\` = ?, \`status\` = 'ACTIVE' WHERE \`id\` = ?`,
      nextExp,
      totalDays,
      refreshedKey,
      params.id
    );
  }

  const updated = await prisma.$queryRawUnsafe<RawLicenseRow[]>(
    `SELECT * FROM \`softwarelicense\` WHERE \`id\` = ? LIMIT 1`,
    params.id
  );
  return updated.length > 0 ? mapLicenseRow(updated[0]) : null;
}

export async function deleteSoftwareLicense(id: string): Promise<boolean> {
  await ensureLicenseTable();
  const affected = await prisma.$executeRawUnsafe(
    `DELETE FROM \`softwarelicense\` WHERE \`id\` = ?`,
    id
  );
  return Number(affected) > 0;
}

export async function activateSoftwareLicenseOnline(params: {
  licenseKey: string;
  machineId: string;
  deviceName?: string;
}): Promise<{
  ok: boolean;
  error?: string;
  license?: {
    licenseKey: string;
    storeName: string;
    expiresAt: string;
    durationDays: number;
  };
}> {
  const verified = verifySignedLicenseKey(params.licenseKey);
  if (!verified.valid || !verified.expiresAt) {
    return { ok: false, error: verified.error || "Invalid activation key." };
  }

  await ensureLicenseTable();
  const rows = await prisma.$queryRawUnsafe<RawLicenseRow[]>(
    `SELECT * FROM \`softwarelicense\` WHERE \`licenseKey\` = ? LIMIT 1`,
    params.licenseKey.trim().toUpperCase()
  );

  if (rows.length === 0) {
    // Allow cryptographically signed keys created by Super Admin secret even before sync
    if (verified.expiresAt.getTime() < Date.now()) {
      return { ok: false, error: "This activation key has expired." };
    }
    return {
      ok: true,
      license: {
        licenseKey: params.licenseKey.trim().toUpperCase(),
        storeName: verified.storeCode || "BillBadshah Store",
        expiresAt: verified.expiresAt.toISOString(),
        durationDays: verified.durationDays || 365,
      },
    };
  }

  const lic = mapLicenseRow(rows[0]);
  if (lic.status === "REVOKED") {
    return { ok: false, error: "This activation key has been revoked by Super Admin." };
  }
  if (new Date(lic.expiresAt).getTime() < Date.now()) {
    return { ok: false, error: "This 1-year activation key has expired. Contact Super Admin for renewal." };
  }

  const machineTag = params.deviceName
    ? `${params.machineId} (${params.deviceName.slice(0, 32)})`
    : params.machineId;
  const alreadyBound = lic.activatedMachines.some((m) => m.startsWith(params.machineId));
  if (!alreadyBound) {
    if (lic.activatedMachines.length >= lic.maxMachines) {
      return {
        ok: false,
        error: `Activation limit reached (${lic.maxMachines} PC max). Contact Super Admin to add a machine or reset.`,
      };
    }
    const nextMachines = [...lic.activatedMachines, machineTag];
    await prisma.$executeRawUnsafe(
      `UPDATE \`softwarelicense\` SET \`activatedMachinesJson\` = ? WHERE \`id\` = ?`,
      JSON.stringify(nextMachines),
      lic.id
    );
  }

  return {
    ok: true,
    license: {
      licenseKey: lic.licenseKey,
      storeName: lic.storeName,
      expiresAt: lic.expiresAt,
      durationDays: lic.durationDays,
    },
  };
}
