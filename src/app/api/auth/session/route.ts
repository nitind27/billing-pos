import { NextResponse } from "next/server";
import {
  getCustomerSession,
  getEffectiveStoreId,
  getSession,
} from "@/lib/auth";

export async function GET() {
  const staffSession = await getSession();
  if (staffSession) {
    const activeStoreId = await getEffectiveStoreId(staffSession);
    const targetUrl =
      staffSession.role === "SUPER_ADMIN"
        ? activeStoreId
          ? "/pos"
          : "/admin"
        : staffSession.role === "SCANNER_STAFF"
        ? "/pos/products"
        : "/pos";

    return NextResponse.json({
      authenticated: true,
      kind: "STAFF" as const,
      user: {
        name: staffSession.name,
        email: staffSession.email,
        role: staffSession.role,
        targetUrl,
        hasActiveStore: Boolean(activeStoreId),
      },
    });
  }

  const customerSession = await getCustomerSession();
  if (customerSession) {
    return NextResponse.json({
      authenticated: true,
      kind: "CUSTOMER" as const,
      user: {
        name: customerSession.name,
        phone: customerSession.phone,
        targetUrl: "/user-panel",
      },
    });
  }

  return NextResponse.json({
    authenticated: false,
    kind: null,
    user: null,
  });
}
