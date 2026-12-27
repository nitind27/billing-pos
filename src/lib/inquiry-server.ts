import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";

let inquiryTableEnsured = false;

export type InquiryStatus = "NEW" | "CONTACTED" | "QUOTED" | "CLOSED";

export interface SalesInquiryDTO {
  id: string;
  inquiryNo: string;
  name: string;
  businessName: string | null;
  phone: string;
  email: string | null;
  city: string | null;
  state: string | null;
  businessType: string;
  itemsInterested: string[];
  quantityNote: string | null;
  message: string | null;
  sourcePage: string | null;
  status: InquiryStatus;
  createdAt: string;
  updatedAt: string;
}

export async function ensureInquiryTable(): Promise<void> {
  if (inquiryTableEnsured) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`salesinquiry\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`inquiryNo\` VARCHAR(191) NOT NULL,
        \`name\` VARCHAR(191) NOT NULL,
        \`businessName\` VARCHAR(191) NULL,
        \`phone\` VARCHAR(64) NOT NULL,
        \`email\` VARCHAR(191) NULL,
        \`city\` VARCHAR(191) NULL,
        \`state\` VARCHAR(191) NULL,
        \`businessType\` VARCHAR(191) NOT NULL DEFAULT 'Retail Store',
        \`itemsInterestedJson\` LONGTEXT NOT NULL,
        \`quantityNote\` VARCHAR(191) NULL,
        \`message\` TEXT NULL,
        \`sourcePage\` VARCHAR(191) NULL,
        \`status\` VARCHAR(64) NOT NULL DEFAULT 'NEW',
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`salesinquiry_inquiryNo_key\`(\`inquiryNo\`),
        INDEX \`salesinquiry_status_createdAt_idx\`(\`status\`, \`createdAt\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    inquiryTableEnsured = true;
  } catch (err) {
    console.warn("ensureInquiryTable warning:", err);
  }
}

interface RawInquiryRow {
  id: string;
  inquiryNo: string;
  name: string;
  businessName: string | null;
  phone: string;
  email: string | null;
  city: string | null;
  state: string | null;
  businessType: string;
  itemsInterestedJson: string;
  quantityNote: string | null;
  message: string | null;
  sourcePage: string | null;
  status: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

function mapInquiryRow(row: RawInquiryRow): SalesInquiryDTO {
  let items: string[] = [];
  try {
    const parsed = JSON.parse(row.itemsInterestedJson);
    if (Array.isArray(parsed)) {
      items = parsed.map((x) => String(x));
    }
  } catch {
    items = [];
  }
  const st = row.status.toUpperCase();
  const status: InquiryStatus =
    st === "CONTACTED" || st === "QUOTED" || st === "CLOSED" ? st : "NEW";

  return {
    id: row.id,
    inquiryNo: row.inquiryNo,
    name: row.name,
    businessName: row.businessName,
    phone: row.phone,
    email: row.email,
    city: row.city,
    state: row.state,
    businessType: row.businessType,
    itemsInterested: items,
    quantityNote: row.quantityNote,
    message: row.message,
    sourcePage: row.sourcePage,
    status,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

export async function createSalesInquiry(input: {
  name: string;
  businessName?: string | null;
  phone: string;
  email?: string | null;
  city?: string | null;
  state?: string | null;
  businessType?: string;
  itemsInterested: string[];
  quantityNote?: string | null;
  message?: string | null;
  sourcePage?: string | null;
}): Promise<SalesInquiryDTO> {
  await ensureInquiryTable();
  const id = randomUUID();
  const now = new Date();
  const yy = String(now.getUTCFullYear()).slice(-2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const rand = Math.floor(1000 + Math.random() * 9000);
  const inquiryNo = `INQ-${yy}${mm}${dd}-${rand}`;

  await prisma.$executeRaw`
    INSERT INTO \`salesinquiry\` (
      \`id\`, \`inquiryNo\`, \`name\`, \`businessName\`, \`phone\`, \`email\`,
      \`city\`, \`state\`, \`businessType\`, \`itemsInterestedJson\`,
      \`quantityNote\`, \`message\`, \`sourcePage\`, \`status\`
    ) VALUES (
      ${id},
      ${inquiryNo},
      ${input.name},
      ${input.businessName ?? null},
      ${input.phone},
      ${input.email ?? null},
      ${input.city ?? null},
      ${input.state ?? null},
      ${input.businessType || "Retail Store"},
      ${JSON.stringify(input.itemsInterested)},
      ${input.quantityNote ?? null},
      ${input.message ?? null},
      ${input.sourcePage ?? "/inquiry"},
      'NEW'
    )
  `;

  const rows = await prisma.$queryRaw<RawInquiryRow[]>`
    SELECT * FROM \`salesinquiry\` WHERE \`id\` = ${id} LIMIT 1
  `;
  return mapInquiryRow(rows[0]);
}

export async function listSalesInquiries(limit = 150): Promise<SalesInquiryDTO[]> {
  await ensureInquiryTable();
  const rows = await prisma.$queryRaw<RawInquiryRow[]>`
    SELECT * FROM \`salesinquiry\` ORDER BY \`createdAt\` DESC LIMIT ${limit}
  `;
  return rows.map(mapInquiryRow);
}

export async function updateSalesInquiryStatus(
  id: string,
  status: InquiryStatus
): Promise<SalesInquiryDTO | null> {
  await ensureInquiryTable();
  await prisma.$executeRaw`
    UPDATE \`salesinquiry\`
    SET \`status\` = ${status}, \`updatedAt\` = CURRENT_TIMESTAMP(3)
    WHERE \`id\` = ${id}
  `;
  const rows = await prisma.$queryRaw<RawInquiryRow[]>`
    SELECT * FROM \`salesinquiry\` WHERE \`id\` = ${id} LIMIT 1
  `;
  return rows[0] ? mapInquiryRow(rows[0]) : null;
}

export async function deleteSalesInquiry(id: string): Promise<boolean> {
  await ensureInquiryTable();
  const affected = await prisma.$executeRaw`
    DELETE FROM \`salesinquiry\` WHERE \`id\` = ${id}
  `;
  return Number(affected) > 0;
}
