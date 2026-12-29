import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import type { UserRole as PrismaUserRole } from "@prisma/client";
import type { UserRole } from "@/types/pos";
import { getEffectiveStoreId, getSession, isManagerOrOwner } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ensureExtendedUserRoles } from "@/lib/staff-role-ensure";
import {
  generatePairingCode,
  generateSecretToken,
  getReachableOrigins,
  serializeStation,
} from "@/lib/scanner-bus";

const ASSIGNABLE_STAFF_ROLES: UserRole[] = [
  "MANAGER",
  "CASHIER",
  "SCANNER_STAFF",
  "WAITER",
  "CHEF",
];

function formatStaffRow(
  user: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    isActive: boolean;
    storeId: string | null;
    createdAt: Date;
    updatedAt: Date;
  },
  station: Parameters<typeof serializeStation>[0] | null
) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    storeId: user.storeId,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    scannerStation: station ? serializeStation(station) : null,
  };
}

export async function GET(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isManagerOrOwner(session.role)) {
    return NextResponse.json(
      { error: "Only store owner or manager can manage staff." },
      { status: 403 }
    );
  }

  await ensureExtendedUserRoles();

  const [users, stations] = await Promise.all([
    prisma.user.findMany({
      where: {
        storeId,
        role: { not: "SUPER_ADMIN" },
      },
      orderBy: [{ createdAt: "asc" }],
    }),
    prisma.scannerStation.findMany({
      where: { storeId },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const stationByUserId = new Map<string, (typeof stations)[number]>();
  for (const st of stations) {
    if (st.userId && !stationByUserId.has(st.userId)) {
      stationByUserId.set(st.userId, st);
    }
  }

  return NextResponse.json({
    staff: users.map((u) => formatStaffRow(u, stationByUserId.get(u.id) ?? null)),
    suggestedOrigins: getReachableOrigins(request),
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isManagerOrOwner(session.role)) {
    return NextResponse.json(
      { error: "Only store owner or manager can add staff." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const name = String(body?.name ?? "").trim();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");
    const requestedRole = String(body?.role ?? "CASHIER")
      .trim()
      .toUpperCase() as UserRole;
    const assignScanner =
      requestedRole === "WAITER" || requestedRole === "CHEF"
        ? false
        : body?.assignScanner === undefined
        ? true
        : Boolean(body.assignScanner);
    const scannerLabel = String(body?.scannerLabel ?? "").trim();

    if (!name || !email || password.length < 6) {
      return NextResponse.json(
        {
          error:
            "Staff name, valid email, and password (at least 6 characters) are required.",
        },
        { status: 400 }
      );
    }

    if (!ASSIGNABLE_STAFF_ROLES.includes(requestedRole)) {
      return NextResponse.json(
        { error: "Role must be MANAGER, CASHIER, SCANNER_STAFF, WAITER, or CHEF." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "A user with this email already exists." },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const createUser = async () => {
      if (requestedRole === "WAITER" || requestedRole === "CHEF") {
        await ensureExtendedUserRoles();
        const id = `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        const now = new Date();
        await prisma.$executeRaw`
          INSERT INTO \`user\` (id, name, email, passwordHash, role, isActive, storeId, createdAt, updatedAt)
          VALUES (${id}, ${name}, ${email}, ${passwordHash}, ${requestedRole}, ${true}, ${storeId}, ${now}, ${now})
        `;
        return prisma.user.findUniqueOrThrow({ where: { id } });
      }
      return prisma.user.create({
        data: {
          name,
          email,
          passwordHash,
          role: requestedRole as PrismaUserRole,
          storeId,
          isActive: true,
        },
      });
    };

    let created;
    try {
      created = await createUser();
    } catch {
      await ensureExtendedUserRoles();
      created = await createUser();
    }

    let station = null;
    if (assignScanner) {
      station = await prisma.scannerStation.create({
        data: {
          storeId,
          userId: created.id,
          code: generatePairingCode(6),
          secretToken: generateSecretToken(),
          label: scannerLabel || `${created.name} Scanner`,
          activeScreen: requestedRole === "SCANNER_STAFF" ? "STOCK" : "BILLING",
        },
      });
    }

    return NextResponse.json(
      {
        ok: true,
        staff: formatStaffRow(created, station),
        suggestedOrigins: getReachableOrigins(request),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create staff error:", error);
    return NextResponse.json(
      { error: "Failed to create staff member." },
      { status: 500 }
    );
  }
}
