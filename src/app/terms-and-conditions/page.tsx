import type { Metadata } from "next";
import { TermsAndConditionsContent } from "@/components/LegalPagesContent";

export const metadata: Metadata = {
  title: "Terms & Conditions — BillBadshah POS & Mobile App",
  description:
    "Terms and Conditions governing the use of BillBadshah POS software (billbadshah.in) and mobile application.",
  alternates: {
    canonical: "/terms-and-conditions",
  },
};

export default function TermsAndConditionsPage() {
  return <TermsAndConditionsContent />;
}
