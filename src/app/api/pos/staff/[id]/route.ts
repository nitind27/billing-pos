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
  serializeStation,
} from "@/lib/scanner-bus";

const ASSIGNABLE_STAFF_ROLES: UserRole[] = [
  "MANAGER",
  "CASHIER",
  "SCANNER_STAFF",
  "WAITER",
  "CHEF",
];

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isManagerOrOwner(session.role)) {
    return NextResponse.json(
      { error: "Only store owner or manager can update staff." },
      { status: 403 }
    );
  }

  try {
    const { id } = await params;
    const target = await prisma.user.findFirst({
      where: { id, storeId },
    });
    if (!target) {
      return NextResponse.json(
        { error: "Staff member not found." },
        { status: 404 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const updateData: {
      name?: string;
      role?: UserRole;
      isActive?: boolean;
      passwordHash?: string;
    } = {};

    if (typeof body?.name === "string" && body.name.trim()) {
      updateData.name = body.name.trim();
    }

    if (typeof body?.role === "string" && target.role !== "STORE_OWNER") {
      const nextRole = body.role.trim().toUpperCase() as UserRole;
      if (!ASSIGNABLE_STAFF_ROLES.includes(nextRole)) {
        return NextResponse.json(
          { error: "Invalid staff role." },
          { status: 400 }
        );
      }
      updateData.role = nextRole;
    }

    if (typeof body?.isActive === "boolean") {
      if (target.id === session.userId || target.role === "STORE_OWNER") {
        return NextResponse.json(
          { error: "Cannot pause Store Owner or your own active session." },
          { status: 400 }
        );
      }
      updateData.isActive = body.isActive;
    }

    if (typeof body?.password === "string" && body.password.trim()) {
      if (body.password.trim().length < 6) {
        return NextResponse.json(
          { error: "Password must be at least 6 characters." },
          { status: 400 }
        );
      }
      updateData.passwordHash = await bcrypt.hash(body.password.trim(), 10);
    }

    let updated = target;
    const requestedExtendedRole =
      updateData.role === "WAITER" || updateData.role === "CHEF"
        ? updateData.role
        : null;
    if (requestedExtendedRole) {
      await ensureExtendedUserRoles();
      await prisma.$executeRaw`
        UPDATE \`user\` SET role = ${requestedExtendedRole}, updatedAt = ${new Date()} WHERE id = ${target.id}
      `;
      delete updateData.role;
    }
    if (Object.keys(updateData).length > 0) {
      const prismaData = updateData as {
        name?: string;
        role?: PrismaUserRole;
        isActive?: boolean;
        passwordHash?: string;
      };
      try {
        updated = await prisma.user.update({
          where: { id: target.id },
          data: prismaData,
        });
      } catch {
        await ensureExtendedUserRoles();
        updated = await prisma.user.update({
          where: { id: target.id },
          data: prismaData,
        });
      }
    } else if (requestedExtendedRole) {
      updated = await prisma.user.findUniqueOrThrow({ where: { id: target.id } });
    }

    let station = await prisma.scannerStation.findFirst({
      where: { storeId, userId: updated.id },
      orderBy: { createdAt: "desc" },
    });

    if (body?.assignScanner === true && !station) {
      const label =
        typeof body?.scannerLabel === "string" && body.scannerLabel.trim()
          ? body.scannerLabel.trim()
          : `${updated.name} Scanner`;
      station = await prisma.scannerStation.create({
        data: {
          storeId,
          userId: updated.id,
          code: generatePairingCode(6),
          secretToken: generateSecretToken(),
          label,
          activeScreen: updated.role === "SCANNER_STAFF" ? "STOCK" : "BILLING",
        },
      });
    } else if (station && body?.rotateScannerCode === true) {
      station = await prisma.scannerStation.update({
        where: { id: station.id },
        data: {
          code: generatePairingCode(6),
          secretToken: generateSecretToken(),
          deviceName: null,
          lastPhoneSeenAt: null,
        },
      });
    } else if (
      station &&
      typeof body?.scannerLabel === "string" &&
      body.scannerLabel.trim()
    ) {
      station = await prisma.scannerStation.update({
        where: { id: station.id },
        data: { label: body.scannerLabel.trim() },
      });
    }

    return NextResponse.json({
      ok: true,
      staff: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        isActive: updated.isActive,
        storeId: updated.storeId,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
        scannerStation: station ? serializeStation(station) : null,
      },
    });
  } catch (error) {
    console.error("Update staff error:", error);
    return NextResponse.json(
      { error: "Failed to update staff member." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isManagerOrOwner(session.role)) {
    return NextResponse.json(
      { error: "Only store owner or manager can delete staff." },
      { status: 403 }
    );
  }

  const { id } = await params;
  const target = await prisma.user.findFirst({
    where: { id, storeId },
  });
  if (!target) {
    return NextResponse.json(
      { error: "Staff member not found." },
      { status: 404 }
    );
  }
  if (target.role === "STORE_OWNER" || target.id === session.userId) {
    return NextResponse.json(
      { error: "Cannot delete Store Owner or your own logged-in account." },
      { status: 400 }
    );
  }

  await prisma.scannerStation.deleteMany({
    where: { storeId, userId: target.id },
  });
  await prisma.user.delete({ where: { id: target.id } });

  return NextResponse.json({ ok: true });
}
