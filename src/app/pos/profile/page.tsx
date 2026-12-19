import { ProfileAccountClient } from "@/components/ProfileAccountClient";
import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";

export default async function PosProfilePage() {
  const { session, store, businessCategories } = await requirePosContext();
  const dbUser = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { phone: true },
  });

  return (
    <ProfileAccountClient
      initialUser={{ ...session, phone: dbUser?.phone ?? null }}
      initialStore={store}
      businessCategories={businessCategories}
    />
  );
}
