import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicMenuClient } from "@/components/PublicMenuClient";

export const metadata: Metadata = {
  title: "Today's Special Menu — Live Restaurant & Cafe Menu",
  description:
    "Scan once & view live daily updated Today's Special Menu, Fixed Thalis, single dishes & prices.",
};

async function PublicStoreMenuInner({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <PublicMenuClient slug={slug} />;
}

export default function PublicStoreMenuPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] text-sm font-semibold text-slate-500">
          Loading Today&apos;s Menu...
        </div>
      }
    >
      <PublicStoreMenuInner params={params} />
    </Suspense>
  );
}
