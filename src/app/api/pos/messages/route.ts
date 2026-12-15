import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const logs = await prisma.messageLog.findMany({
    where: { storeId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({
    logs: logs.map((l) => ({
      id: l.id,
      channel: l.channel,
      provider: l.provider,
      recipientPhone: l.recipientPhone,
      recipientName: l.recipientName,
      purpose: l.purpose,
      referenceNo: l.referenceNo,
      body: l.body,
      status: l.status,
      errorMessage: l.errorMessage,
      createdAt: l.createdAt.toISOString(),
    })),
  });
}
