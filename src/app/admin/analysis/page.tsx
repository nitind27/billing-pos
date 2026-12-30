import type { Metadata } from "next";
import { Suspense } from "react";
import { loadAdminConsoleData } from "@/lib/admin-console-data";
import { AdminConsoleClient } from "@/components/AdminConsoleClient";

export const metadata: Metadata = {
  title: "Page Analysis — Super Admin",
  robots: {
    index: false,
    follow: false,
  },
};

async function AdminAnalysisLoader() {
  const data = await loadAdminConsoleData();
  return <AdminConsoleClient {...data} initialTab="ANALYSIS" />;
}

export default function AdminAnalysisPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9] text-sm font-medium text-slate-500">
          Loading Page Analysis...
        </div>
      }
    >
      <AdminAnalysisLoader />
    </Suspense>
  );
}
