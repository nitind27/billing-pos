import type { Metadata } from "next";
import { CustomerUserPanelClient } from "@/components/CustomerUserPanelClient";

export const metadata: Metadata = {
  title: "Customer User Panel — Bills, Orders, Loyalty & Khata",
  description:
    "BillBadshah User Panel: Sign in with your mobile number to explore local stores, place orders, download GST bills, check loyalty points & settle Khata dues.",
  alternates: {
    canonical: "/user-panel",
  },
};

export default function UserPanelPage() {
  return <CustomerUserPanelClient />;
}
