import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign In — BillBadshah POS Billing Software India",
  description:
    "Sign in to BillBadshah POS Store Counter or Super Admin Console. Fast GST billing, barcode scanner, offline POS & UPI QR across India.",
  alternates: {
    canonical: "/login",
  },
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
