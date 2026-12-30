import type { Metadata } from "next";
import { Suspense } from "react";
import { loadAdminConsoleData } from "@/lib/admin-console-data";
import {
  AdminConsoleClient,
  type AdminTab,
} from "@/components/AdminConsoleClient";

export const metadata: Metadata = {
  title: "Super Admin Control Tower",
  robots: {
    index: false,
    follow: false,
  },
};

function parseAdminTab(raw?: string): AdminTab {
  const upper = (raw ?? "").toUpperCase();
  if (
    upper === "STORES" ||
    upper === "REMINDERS" ||
    upper === "CATEGORIES" ||
    upper === "PLANS" ||
    upper === "LICENSES" ||
    upper === "UPDATES" ||
    upper === "MAINTENANCE" ||
    upper === "INQUIRIES" ||
    upper === "ANALYSIS" ||
    upper === "SETTINGS"
  ) {
    return upper;
  }
  return "STORES";
}

async function AdminConsoleLoader({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const [data, resolvedParams] = await Promise.all([
    loadAdminConsoleData(),
    searchParams ? searchParams : Promise.resolve<{ tab?: string }>({}),
  ]);
  const initialTab = parseAdminTab(resolvedParams?.tab);

  return <AdminConsoleClient {...data} initialTab={initialTab} />;
}

export default function AdminPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9] text-sm font-medium text-slate-500">
          Loading Super Admin Console...
        </div>
      }
    >
      <AdminConsoleLoader searchParams={searchParams} />
    </Suspense>
  );
}
