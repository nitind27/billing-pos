import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getMaintenancePublicState } from "@/lib/maintenance-server";

export async function GET() {
  const [state, session] = await Promise.all([
    getMaintenancePublicState(),
    getSession().catch(() => null),
  ]);

  return NextResponse.json(
    {
      ...state,
      viewerRole: session?.role ?? null,
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
