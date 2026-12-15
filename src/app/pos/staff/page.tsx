import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { requirePosContext } from "@/lib/pos-context";
import { isManagerOrOwner } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getReachableOrigins, serializeStation } from "@/lib/scanner-bus";
import { StaffManagerClient } from "@/components/StaffManagerClient";

export default async function PosStaffPage() {
  const { session, store } = await requirePosContext();
  if (!isManagerOrOwner(session.role)) {
    redirect("/pos");
  }

  const [users, stations, hdrs] = await Promise.all([
    prisma.user.findMany({
      where: {
        storeId: store.id,
        role: {
          in: ["STORE_OWNER", "MANAGER", "CASHIER", "SCANNER_STAFF"],
        },
      },
      orderBy: [{ createdAt: "asc" }],
    }),
    prisma.scannerStation.findMany({
      where: { storeId: store.id },
      orderBy: { createdAt: "desc" },
    }),
    headers(),
  ]);

  const stationByUserId = new Map<string, (typeof stations)[number]>();
  for (const st of stations) {
    if (st.userId && !stationByUserId.has(st.userId)) {
      stationByUserId.set(st.userId, st);
    }
  }

  const host = hdrs.get("host") || "localhost:3000";
  const proto = hdrs.get("x-forwarded-proto")?.split(",")[0].trim() || "http";
  const fakeReq = new Request(`${proto}://${host}/pos/staff`, {
    headers: hdrs,
  });

  return (
    <StaffManagerClient
      currentUser={session}
      storeName={store.name}
      suggestedOrigins={getReachableOrigins(fakeReq)}
      initialStaff={users.map((u) => {
        const st = stationByUserId.get(u.id);
        return {
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          isActive: u.isActive,
          storeId: u.storeId,
          createdAt: u.createdAt.toISOString(),
          updatedAt: u.updatedAt.toISOString(),
          scannerStation: st ? serializeStation(st) : null,
        };
      })}
    />
  );
}
