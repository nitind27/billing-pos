import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import {
  createSoftwareLicense,
  deleteSoftwareLicense,
  listSoftwareLicenses,
  updateSoftwareLicenseStatus,
  type LicenseStatus,
} from "@/lib/license-server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const licenses = await listSoftwareLicenses(250);
  return NextResponse.json({ licenses });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const storeId =
      typeof body?.storeId === "string" && body.storeId.trim()
        ? body.storeId.trim()
        : null;
    let storeName = String(body?.storeName ?? "").trim();
    let customerPhone = String(body?.customerPhone ?? "").trim() || null;
    let customerEmail = String(body?.customerEmail ?? "").trim() || null;

    if (storeId) {
      const store = await prisma.store.findUnique({
        where: { id: storeId },
        select: { name: true, phone: true, email: true },
      });
      if (store) {
        storeName = storeName || store.name;
        customerPhone = customerPhone || store.phone;
        customerEmail = customerEmail || store.email;
      }
    }

    if (!storeName) {
      return NextResponse.json(
        { error: "Please select a store or enter a Store / Client name." },
        { status: 400 }
      );
    }

    const durationDays = Math.max(1, Math.min(3650, Number(body?.durationDays) || 365));
    const maxMachines = Math.max(1, Math.min(50, Number(body?.maxMachines) || 1));
    const notes = String(body?.notes ?? "").trim() || null;

    const license = await createSoftwareLicense({
      storeId,
      storeName,
      customerPhone,
      customerEmail,
      durationDays,
      maxMachines,
      notes,
    });

    return NextResponse.json({ license }, { status: 201 });
  } catch (err) {
    console.error("Create license error:", err);
    return NextResponse.json(
      { error: "Failed to generate activation key." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    const body = await request.json();
    const id = String(body?.id ?? "").trim();
    if (!id) {
      return NextResponse.json({ error: "License id is required." }, { status: 400 });
    }
    const status =
      body?.status === "ACTIVE" || body?.status === "REVOKED"
        ? (body.status as LicenseStatus)
        : undefined;
    const extendDays =
      typeof body?.extendDays === "number" && body.extendDays > 0
        ? body.extendDays
        : undefined;

    const license = await updateSoftwareLicenseStatus({ id, status, extendDays });
    if (!license) {
      return NextResponse.json({ error: "License not found." }, { status: 404 });
    }
    return NextResponse.json({ license });
  } catch (err) {
    console.error("Update license error:", err);
    return NextResponse.json(
      { error: "Failed to update license." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { searchParams } = new URL(request.url);
  const id = String(searchParams.get("id") ?? "").trim();
  if (!id) {
    return NextResponse.json({ error: "License id required." }, { status: 400 });
  }
  const deleted = await deleteSoftwareLicense(id);
  if (!deleted) {
    return NextResponse.json({ error: "License not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
