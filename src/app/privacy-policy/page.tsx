import type { Metadata } from "next";
import { PrivacyPolicyContent } from "@/components/LegalPagesContent";

export const metadata: Metadata = {
  title: "Privacy Policy — VastraBill POS & Billin POS Scanner",
  description:
    "Official Privacy Policy for VastraBill POS web software and Billin POS Scanner Android mobile application.",
};

export default function PrivacyPolicyPage() {
  return <PrivacyPolicyContent />;
}
