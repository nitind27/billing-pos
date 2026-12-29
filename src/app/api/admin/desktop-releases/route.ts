import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import {
  createDesktopRelease,
  deleteDesktopRelease,
  listDesktopReleases,
  toggleDesktopReleaseActive,
} from "@/lib/desktop-releases-server";

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const releases = await listDesktopReleases();
  return NextResponse.json({ ok: true, releases });
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const version = String(body?.version ?? "").trim();
    if (!version) {
      return NextResponse.json(
        { error: "Release version is required (e.g. 1.0.1)." },
        { status: 400 }
      );
    }

    const release = await createDesktopRelease({
      version,
      title: String(body?.title ?? "").trim(),
      releaseNotes: String(body?.releaseNotes ?? "").trim(),
      downloadUrl: String(body?.downloadUrl ?? "/downloads/BillBadshah-POS-Setup.exe").trim(),
      sha256: typeof body?.sha256 === "string" ? body.sha256 : null,
      targetScope: body?.targetScope === "SPECIFIC_STORES" ? "SPECIFIC_STORES" : "ALL",
      targetStoreIds: Array.isArray(body?.targetStoreIds)
        ? body.targetStoreIds
        : [],
      targetLicenseKeys: Array.isArray(body?.targetLicenseKeys)
        ? body.targetLicenseKeys
        : [],
      mandatory: Boolean(body?.mandatory),
    });

    return NextResponse.json({ ok: true, release });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to publish desktop update.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = await request.json().catch(() => ({}));
  const id = String(body?.id ?? "").trim();
  if (!id) {
    return NextResponse.json({ error: "Missing release id" }, { status: 400 });
  }
  await toggleDesktopReleaseActive(id, Boolean(body?.isActive));
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const id = request.nextUrl.searchParams.get("id")?.trim() || "";
  if (!id) {
    return NextResponse.json({ error: "Missing release id" }, { status: 400 });
  }
  await deleteDesktopRelease(id);
  return NextResponse.json({ ok: true });
}
