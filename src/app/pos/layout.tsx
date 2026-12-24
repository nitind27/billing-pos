import type { Metadata } from "next";
import { Suspense } from "react";
import { requirePosContext } from "@/lib/pos-context";
import { PosShell } from "@/components/PosShell";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

async function PosLayoutInner({ children }: { children: React.ReactNode }) {
  const { session, store, businessCategories } = await requirePosContext();
  return (
    <PosShell user={session} store={store} businessCategories={businessCategories}>
      {children}
    </PosShell>
  );
}

export default function PosLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen w-full items-center justify-center bg-[#F4F6F9] text-sm font-medium text-slate-500">
          Loading Billing Software...
        </div>
      }
    >
      <PosLayoutInner>{children}</PosLayoutInner>
    </Suspense>
  );
}
