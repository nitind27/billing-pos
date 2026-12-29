import type { Metadata } from "next";
import { PublicMenuClient } from "@/components/PublicMenuClient";

export const metadata: Metadata = {
  title: "Today's Special Menu — Live Restaurant & Cafe Menu",
  description:
    "Scan once & view live daily updated Today's Special Menu, Fixed Thalis, single dishes & prices.",
};

export default async function PublicStoreMenuPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <PublicMenuClient slug={slug} />;
}
