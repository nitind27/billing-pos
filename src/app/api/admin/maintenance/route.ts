import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import {
  getMaintenancePublicState,
  saveMaintenanceConfig,
} from "@/lib/maintenance-server";

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const state = await getMaintenancePublicState();
  return NextResponse.json({ ok: true, maintenance: state });
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const startAt =
      typeof body?.startAt === "string" && body.startAt.trim()
        ? body.startAt.trim()
        : null;
    const endAt =
      typeof body?.endAt === "string" && body.endAt.trim()
        ? body.endAt.trim()
        : null;

    if (startAt && endAt) {
      const s = new Date(startAt).getTime();
      const e = new Date(endAt).getTime();
      if (!Number.isNaN(s) && !Number.isNaN(e) && e <= s) {
        return NextResponse.json(
          { error: "Maintenance End Date/Time must be after Start Date/Time." },
          { status: 400 }
        );
      }
    }

    const saved = await saveMaintenanceConfig({
      isEnabled: Boolean(body?.isEnabled),
      bannerEnabled: Boolean(body?.bannerEnabled),
      autoLockInWindow: Boolean(body?.autoLockInWindow),
      title: String(body?.title ?? ""),
      message: String(body?.message ?? ""),
      startAt,
      endAt,
      supportPhone: String(body?.supportPhone ?? ""),
      supportEmail: String(body?.supportEmail ?? ""),
      updatedBy: session.email || session.name || "SUPER_ADMIN",
    });

    return NextResponse.json({ ok: true, maintenance: saved });
  } catch (err) {
    console.error("Failed saving maintenance settings:", err);
    return NextResponse.json(
      { error: "Failed to save maintenance settings." },
      { status: 500 }
    );
  }
}
