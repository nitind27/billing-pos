import type { Metadata } from "next";
import { BRAND_CONFIG } from "@/lib/brand";
import {
  buildBreadcrumbJsonLd,
  buildOrganizationJsonLd,
} from "@/lib/seo-india";
import {
  JsonLdScript,
  SeoFooter,
  SeoHeader,
} from "@/components/SeoDirectoryChrome";
import { PosInquiryWidget } from "@/components/PosInquiryWidget";

export const metadata: Metadata = {
  title:
    "POS Machine, Thermal Printer, Barcode Scanner & Software Inquiry — BillBadshah",
  description:
    "Request Pan-India pricing & combo quotes for Touch POS Billing Machines, 80mm/58mm Thermal Receipt Printers, Barcode Scanners, Hang-Tag Label Printers & BillBadshah POS Software.",
  keywords: [
    "pos billing machine price india",
    "thermal billing printer 80mm india",
    "barcode scanner for billing shop",
    "pos hardware software combo india",
    "billbadshah inquiry",
  ],
  alternates: {
    canonical: "/inquiry",
  },
};

export default function InquiryPage() {
  return (
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900">
      <JsonLdScript data={buildOrganizationJsonLd()} />
      <JsonLdScript
        data={buildBreadcrumbJsonLd([
          { name: "Home", url: BRAND_CONFIG.websiteUrl },
          {
            name: "Hardware & Software Inquiry",
            url: `${BRAND_CONFIG.websiteUrl}/inquiry`,
          },
        ])}
      />
      <SeoHeader />
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <PosInquiryWidget sourcePage="/inquiry" />
      </main>
      <SeoFooter />
    </div>
  );
}
