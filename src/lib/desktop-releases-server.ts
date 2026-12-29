import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";

let releasesTableEnsured = false;

export type ReleaseTargetScope = "ALL" | "SPECIFIC_STORES";

export interface DesktopReleaseDTO {
  id: string;
  version: string;
  title: string;
  releaseNotes: string;
  downloadUrl: string;
  sha256: string | null;
  targetScope: ReleaseTargetScope;
  targetStoreIds: string[];
  targetLicenseKeys: string[];
  mandatory: boolean;
  isActive: boolean;
  createdAt: string;
}

interface RawReleaseRow {
  id: string;
  version: string;
  title: string;
  releaseNotes: string;
  downloadUrl: string;
  sha256: string | null;
  targetScope: string;
  targetStoreIdsJson: string;
  targetLicenseKeysJson: string;
  mandatory: number | boolean;
  isActive: number | boolean;
  createdAt: Date | string;
}

export async function ensureDesktopReleasesTable(): Promise<void> {
  if (releasesTableEnsured) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`desktoprelease\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`version\` VARCHAR(64) NOT NULL,
        \`title\` VARCHAR(191) NOT NULL,
        \`releaseNotes\` TEXT NOT NULL,
        \`downloadUrl\` VARCHAR(512) NOT NULL,
        \`sha256\` VARCHAR(128) NULL,
        \`targetScope\` VARCHAR(32) NOT NULL DEFAULT 'ALL',
        \`targetStoreIdsJson\` LONGTEXT NOT NULL,
        \`targetLicenseKeysJson\` LONGTEXT NOT NULL,
        \`mandatory\` BOOLEAN NOT NULL DEFAULT false,
        \`isActive\` BOOLEAN NOT NULL DEFAULT true,
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        INDEX \`desktoprelease_active_created_idx\`(\`isActive\`, \`createdAt\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
  } catch {
    // Ignore if already created concurrently
  }
  releasesTableEnsured = true;
}

function safeParseList(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed)
      ? parsed.map((v) => String(v).trim()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

function mapReleaseRow(r: RawReleaseRow): DesktopReleaseDTO {
  return {
    id: r.id,
    version: r.version,
    title: r.title,
    releaseNotes: r.releaseNotes || "",
    downloadUrl: r.downloadUrl,
    sha256: r.sha256 || null,
    targetScope: r.targetScope === "SPECIFIC_STORES" ? "SPECIFIC_STORES" : "ALL",
    targetStoreIds: safeParseList(r.targetStoreIdsJson),
    targetLicenseKeys: safeParseList(r.targetLicenseKeysJson),
    mandatory: Boolean(r.mandatory),
    isActive: Boolean(r.isActive),
    createdAt:
      r.createdAt instanceof Date
        ? r.createdAt.toISOString()
        : new Date(r.createdAt).toISOString(),
  };
}

export function compareSemver(a: string, b: string): number {
  const pa = a
    .replace(/^v/i, "")
    .split(/[.-]/)
    .map((n) => parseInt(n, 10) || 0);
  const pb = b
    .replace(/^v/i, "")
    .split(/[.-]/)
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export async function listDesktopReleases(): Promise<DesktopReleaseDTO[]> {
  await ensureDesktopReleasesTable();
  const rows = await prisma.$queryRawUnsafe<RawReleaseRow[]>(
    `SELECT * FROM \`desktoprelease\` ORDER BY \`createdAt\` DESC LIMIT 50`
  );
  return rows.map(mapReleaseRow);
}

export async function createDesktopRelease(input: {
  version: string;
  title: string;
  releaseNotes: string;
  downloadUrl: string;
  sha256?: string | null;
  targetScope: ReleaseTargetScope;
  targetStoreIds?: string[];
  targetLicenseKeys?: string[];
  mandatory?: boolean;
}): Promise<DesktopReleaseDTO> {
  await ensureDesktopReleasesTable();
  const id = `rel_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const version = input.version.trim().replace(/^v/i, "");
  const title = input.title.trim() || `BillBadshah POS v${version}`;
  const notes = input.releaseNotes.trim();
  const downloadUrl =
    input.downloadUrl.trim() || "/downloads/BillBadshah-POS-Setup.exe";
  const scope: ReleaseTargetScope =
    input.targetScope === "SPECIFIC_STORES" ? "SPECIFIC_STORES" : "ALL";
  const storeIdsJson = JSON.stringify(
    Array.from(new Set((input.targetStoreIds ?? []).map((s) => s.trim()).filter(Boolean)))
  );
  const licenseKeysJson = JSON.stringify(
    Array.from(
      new Set((input.targetLicenseKeys ?? []).map((s) => s.trim().toUpperCase()).filter(Boolean))
    )
  );

  await prisma.$executeRawUnsafe(
    `INSERT INTO \`desktoprelease\`
      (\`id\`, \`version\`, \`title\`, \`releaseNotes\`, \`downloadUrl\`, \`sha256\`, \`targetScope\`, \`targetStoreIdsJson\`, \`targetLicenseKeysJson\`, \`mandatory\`, \`isActive\`)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    id,
    version,
    title,
    notes,
    downloadUrl,
    input.sha256?.trim() || null,
    scope,
    storeIdsJson,
    licenseKeysJson,
    input.mandatory ? 1 : 0
  );

  const all = await listDesktopReleases();
  const found = all.find((r) => r.id === id);
  if (!found) {
    throw new Error("Failed reading created release.");
  }
  return found;
}

export async function toggleDesktopReleaseActive(
  id: string,
  isActive: boolean
): Promise<void> {
  await ensureDesktopReleasesTable();
  await prisma.$executeRawUnsafe(
    `UPDATE \`desktoprelease\` SET \`isActive\` = ? WHERE \`id\` = ?`,
    isActive ? 1 : 0,
    id
  );
}

export async function deleteDesktopRelease(id: string): Promise<void> {
  await ensureDesktopReleasesTable();
  await prisma.$executeRawUnsafe(
    `DELETE FROM \`desktoprelease\` WHERE \`id\` = ?`,
    id
  );
}

export async function findApplicableRelease(opts: {
  currentVersion: string;
  storeId?: string | null;
  licenseKey?: string | null;
}): Promise<DesktopReleaseDTO | null> {
  const all = await listDesktopReleases();
  const cleanStoreId = (opts.storeId || "").trim();
  const cleanLicense = (opts.licenseKey || "").trim().toUpperCase();

  const matching = all.filter((rel) => {
    if (!rel.isActive) return false;
    if (compareSemver(rel.version, opts.currentVersion) <= 0) return false;
    if (rel.targetScope === "ALL") return true;
    const hitStore =
      Boolean(cleanStoreId) && rel.targetStoreIds.includes(cleanStoreId);
    const hitLicense =
      Boolean(cleanLicense) && rel.targetLicenseKeys.includes(cleanLicense);
    return hitStore || hitLicense;
  });

  matching.sort((a, b) => compareSemver(b.version, a.version));
  return matching[0] ?? null;
}
