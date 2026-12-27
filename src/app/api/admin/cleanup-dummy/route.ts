import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ACTIVE_STORE_COOKIE_NAME, getSession } from "@/lib/auth";
import { purgeAllDummyDataExceptSuperAdmin } from "@/lib/store-cleanup-server";

export async function POST() {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const summary = await purgeAllDummyDataExceptSuperAdmin();
    const cookieStore = await cookies();
    cookieStore.delete(ACTIVE_STORE_COOKIE_NAME);
    return NextResponse.json({
      ok: true,
      ...summary,
      message: "All dummy stores & demo data removed. Only Super Admin kept.",
    });
  } catch (error) {
    console.error("Dummy cleanup error:", error);
    return NextResponse.json(
      { error: "Failed to clean dummy data." },
      { status: 500 }
    );
  }
}
