import type { Metadata } from "next";
import { Suspense } from "react";
import { loadAdminConsoleData } from "@/lib/admin-console-data";
import { AdminConsoleClient } from "@/components/AdminConsoleClient";

export const metadata: Metadata = {
  title: "Inquiries & Leads — Super Admin",
  robots: {
    index: false,
    follow: false,
  },
};

async function AdminInquiriesLoader() {
  const data = await loadAdminConsoleData();
  return <AdminConsoleClient {...data} initialTab="INQUIRIES" />;
}

export default function AdminInquiriesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9] text-sm font-medium text-slate-500">
          Loading Inquiries Console...
        </div>
      }
    >
      <AdminInquiriesLoader />
    </Suspense>
  );
}
