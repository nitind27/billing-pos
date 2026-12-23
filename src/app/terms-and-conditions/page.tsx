import type { Metadata } from "next";
import { TermsAndConditionsContent } from "@/components/LegalPagesContent";

export const metadata: Metadata = {
  title: "Terms & Conditions — VastraBill POS & Billin POS Scanner",
  description:
    "Terms and Conditions governing the use of VastraBill POS software and Billin POS Scanner mobile application.",
};

export default function TermsAndConditionsPage() {
  return <TermsAndConditionsContent />;
}
