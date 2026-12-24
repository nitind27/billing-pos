import type { Metadata } from "next";
import { PrivacyPolicyContent } from "@/components/LegalPagesContent";

export const metadata: Metadata = {
  title: "Privacy Policy — BillBadshah POS & Mobile App",
  description:
    "Official Privacy Policy for BillBadshah POS web software (billbadshah.in) and Android mobile application.",
  alternates: {
    canonical: "/privacy-policy",
  },
};

export default function PrivacyPolicyPage() {
  return <PrivacyPolicyContent />;
}
