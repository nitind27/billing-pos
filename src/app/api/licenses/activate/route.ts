import { NextResponse } from "next/server";
import { activateSoftwareLicenseOnline } from "@/lib/license-server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const licenseKey = String(body?.licenseKey ?? "").trim();
    const machineId = String(body?.machineId ?? "").trim() || "DESKTOP-UNKNOWN";
    const deviceName = String(body?.deviceName ?? "").trim() || undefined;

    if (!licenseKey) {
      return NextResponse.json(
        { error: "Activation key is required." },
        { status: 400 }
      );
    }

    const res = await activateSoftwareLicenseOnline({
      licenseKey,
      machineId,
      deviceName,
    });

    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 403 });
    }

    return NextResponse.json({
      ok: true,
      license: res.license,
      message: "1-Year BillBadshah Desktop License activated!",
    });
  } catch (err) {
    console.error("License activation error:", err);
    return NextResponse.json(
      { error: "Unable to verify activation key right now." },
      { status: 500 }
    );
  }
}
