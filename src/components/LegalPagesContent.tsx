import { BRAND_CONFIG } from "@/lib/brand";
import { LegalDocumentLayout } from "@/components/LegalDocumentLayout";

export function PrivacyPolicyContent() {
  return (
    <LegalDocumentLayout
      activePage="privacy"
      title="Privacy Policy"
      subtitle="How BillBadshah POS and the BillBadshah Mobile App collect, use, protect, and manage store and customer information."
      lastUpdated="December 23, 2026"
    >
      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">1. Overview &amp; Scope</h2>
        <p>
          This Privacy Policy applies to the <strong>BillBadshah POS</strong> web application (
          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
            https://billbadshah.in
          </code>
          ) and the <strong>BillBadshah</strong> Android mobile application (Package ID:{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
            com.billinpos.scanner.billin_pos_scanner
          </code>
          ), operated by <strong>BillBadshah</strong> (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or
          &ldquo;us&rdquo;). By registering or using the Store Portal, Staff Scanner Mode, or Customer /
          User Portal, you agree to the practices described in this policy.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">2. Information We Collect</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="font-bold text-slate-900">A. Store &amp; Staff Accounts</h3>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-600">
              <li>Store name, owner name, phone number, login email, and encrypted password hash.</li>
              <li>
                Business category, GSTIN, store address, UPI VPA ID (for dynamic QR billing), and store logo.
              </li>
              <li>
                Product catalog, inventory counts, GST slabs, purchase bills, expenses, and shift registers.
              </li>
            </ul>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="font-bold text-slate-900">B. Customer / User Portal Accounts</h3>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-600">
              <li>
                Full name, 10-digit mobile contact number, encrypted password hash, and optional email.
              </li>
              <li>
                Optional city, delivery address, and optional profile avatar photo uploaded by the user.
              </li>
              <li>
                Order history, store-linked invoices, receipts, loyalty points, and Khata ledger balances.
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">
          3. Mobile App Permissions (Google Play Disclosure)
        </h2>
        <p>
          The Android app requests only the permissions required to deliver core billing, scanning, and
          ordering features:
        </p>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="px-4 py-2.5 font-bold">Permission</th>
                <th className="px-4 py-2.5 font-bold">Purpose &amp; Usage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="px-4 py-2.5 font-semibold text-slate-900">Camera (CAMERA)</td>
                <td className="px-4 py-2.5 text-slate-600">
                  Used strictly when scanning product barcodes, pairing QR codes, or selecting product/profile
                  photos. No background video or hidden capture is performed.
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-semibold text-slate-900">
                  Microphone (RECORD_AUDIO)
                </td>
                <td className="px-4 py-2.5 text-slate-600">
                  Optional permission used only when the user taps Voice Billing to convert spoken item
                  names and quantities into bill items. Audio is not stored permanently.
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-semibold text-slate-900">Photos / Media Picker</td>
                <td className="px-4 py-2.5 text-slate-600">
                  Allows store owners to attach product images and customers to upload an optional profile
                  picture via the system photo picker.
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-semibold text-slate-900">Internet &amp; Vibration</td>
                <td className="px-4 py-2.5 text-slate-600">
                  Syncs catalogs, invoices, KOTs, and customer bills with the backend server and provides
                  haptic feedback on barcode detection.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">4. How We Use Data</h2>
        <ul className="list-disc space-y-1 pl-5 text-slate-700">
          <li>
            Generate GST/non-GST bills, thermal receipts, PDFs, and barcode labels for authorized stores.
          </li>
          <li>
            Match customer mobile numbers with their bills, loyalty points, Khata credit ledger, and
            active orders across partner stores.
          </li>
          <li>
            Enable offline billing cache locally on the device and synchronize queued bills when
            connectivity returns.
          </li>
          <li>Provide wireless pairing between the mobile scanner and store billing terminal.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">5. UPI Payments &amp; Financial Safety</h2>
        <p>
          When UPI QR or UPI intent payment is selected, the app generates a standard NPCI UPI payment
          link or QR using the merchant store&rsquo;s configured UPI VPA ID and bill amount. Payments
          occur directly in your chosen UPI app (such as Google Pay, PhonePe, Paytm, or BHIM). We never
          collect, read, or store bank credentials, UPI PINs, OTPs, or card CVV numbers.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">6. Data Sharing &amp; Security</h2>
        <p>
          We do <strong>not sell, rent, or trade</strong> your personal or business data with third-party
          advertisers or data brokers. Passwords are salted and hashed with{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">bcrypt</code>, API sessions use
          signed JWT tokens, and network communication uses HTTPS encryption in production. Customer order
          and contact details placed with a specific merchant store are shared solely with that store to
          fulfill the order and issue bills.
        </p>
      </section>

      <section className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
        <h2 className="text-base font-bold text-emerald-950">
          7. Data Retention &amp; Account Deletion Request
        </h2>
        <p className="text-emerald-900">
          Users may request deletion of their Customer / User Portal account or Store account and
          associated personal profile data at any time by emailing{" "}
          <a
            href={`mailto:${BRAND_CONFIG.supportEmail}?subject=Account%20Deletion%20Request%20-%20BillBadshah%20POS`}
            className="font-bold underline"
          >
            {BRAND_CONFIG.supportEmail}
          </a>{" "}
          or call{" "}
          <a href={`tel:${BRAND_CONFIG.supportPhoneTel}`} className="font-bold underline">
            {BRAND_CONFIG.supportPhone}
          </a>{" "}
          with your registered mobile number or email address. Verified deletion requests are processed
          within <strong>7 business days</strong>. Note that completed tax invoices required under
          applicable Indian GST/accounting laws may be retained in anonymized or statutory form as
          required by law.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">8. Children&rsquo;s Privacy</h2>
        <p>
          Our software is intended for retail merchants, business staff, and adult consumers. We do not
          knowingly collect personal information from children under 13 years of age.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">9. Contact Us</h2>
        <p>
          If you have any questions about this Privacy Policy or data handling, contact us at:
        </p>
        <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
          <div>
            <strong>Operator:</strong> {BRAND_CONFIG.appName}
          </div>
          <div>
            <strong>Customer Support Email:</strong>{" "}
            <a
              href={`mailto:${BRAND_CONFIG.supportEmail}`}
              className="font-semibold text-emerald-700 hover:underline"
            >
              {BRAND_CONFIG.supportEmail}
            </a>
          </div>
          <div>
            <strong>Customer Support Phone:</strong>{" "}
            <a
              href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
              className="font-semibold text-emerald-700 hover:underline"
            >
              {BRAND_CONFIG.supportPhone}
            </a>
          </div>
          <div>
            <strong>Website:</strong>{" "}
            <a
              href={BRAND_CONFIG.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-emerald-700 hover:underline"
            >
              {BRAND_CONFIG.websiteUrl}
            </a>
          </div>
        </div>
      </section>
    </LegalDocumentLayout>
  );
}

export function TermsAndConditionsContent() {
  return (
    <LegalDocumentLayout
      activePage="terms"
      title="Terms & Conditions"
      subtitle="Rules and guidelines for using the BillBadshah POS billing platform, Merchant Portal, and Customer Mobile App."
      lastUpdated="December 23, 2026"
    >
      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">1. Acceptance of Terms</h2>
        <p>
          By accessing or using <strong>BillBadshah POS</strong> (web application) or the{" "}
          <strong>BillBadshah</strong> (Android application), you agree to be bound by these
          Terms &amp; Conditions and our Privacy Policy. If you are registering on behalf of a shop,
          restaurant, clinic, or business entity, you confirm that you have authority to bind that
          business to these terms.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">2. Accounts, Roles &amp; Security</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Store &amp; Staff Accounts:</strong> Store Owners are responsible for managing staff
            credentials (Manager, Cashier, Scanner Staff) and ensuring accurate access permissions.
          </li>
          <li>
            <strong>Customer / User Accounts:</strong> Customers register using a valid mobile contact
            number to view their invoices, track orders, and manage store loyalty/Khata balances.
          </li>
          <li>
            You agree to keep your login password confidential and notify us immediately if unauthorized
            access is suspected.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">
          3. Billing, GST Compliance &amp; Business Accuracy
        </h2>
        <p>
          BillBadshah POS provides multi-category billing, HSN/GST calculation, inventory alerts, and
          invoice printing tools. However, each merchant store is solely responsible for verifying:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Correct GST tax percentages, HSN/SAC codes, pricing, MRP, and statutory disclaimers.</li>
          <li>
            Product expiry dates, batch numbers, prescription/medical rules, or local trade licenses.
          </li>
          <li>Official GST return filings and accounting audits with your chartered accountant.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">
          4. Customer Orders, Store Fulfillment &amp; Refunds
        </h2>
        <p>
          Orders placed through the Customer Mobile App are sent directly to the selected independent
          merchant store. BillBadshah is a software technology provider and is not the seller of
          goods or services listed by individual stores. Product availability, delivery timings, service
          quality, returns, exchanges, and refunds are governed by the respective store&rsquo;s policy.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">5. UPI Payments &amp; Credit Ledger</h2>
        <p>
          Dynamic UPI QR codes and payment links connect payers directly to the merchant&rsquo;s
          configured UPI VPA. Merchants should verify payment confirmation in their banking/UPI app before
          handing over goods or printing final paid receipts. Khata / Credit Ledger records are tracked
          for store-customer bookkeeping convenience.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">6. Subscriptions &amp; Offline Sync</h2>
        <p>
          Store access may be subject to active trial or paid subscription plans managed by the platform
          administrator. Offline mode caches catalog data locally on your device and queues transactions
          for sync; users are responsible for syncing offline queues when internet access resumes and
          maintaining periodic backups/exports.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">7. Acceptable Use</h2>
        <p>You agree not to:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Attempt to bypass authentication, access another store&rsquo;s private data, or probe server
            APIs maliciously.
          </li>
          <li>
            Use the platform for counterfeit billing, fraudulent tax evasion, or unlawful goods/services.
          </li>
          <li>Reverse engineer, redistribute, or resell the software without written authorization.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">8. Limitation of Liability</h2>
        <p>
          To the maximum extent permitted by law, BillBadshah provides the web and mobile apps on an
          &ldquo;as-is&rdquo; and &ldquo;as-available&rdquo; basis and shall not be liable for indirect,
          incidental, or consequential damages, network outages, third-party UPI/SMS downtime, or data
          loss caused by device failure prior to offline synchronization.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">9. Termination &amp; Governing Law</h2>
        <p>
          We may suspend or terminate accounts that violate these Terms or engage in abuse. These Terms
          are governed by the laws of <strong>India</strong>, and any disputes shall be subject to the
          competent courts in India.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">10. Support &amp; Contact</h2>
        <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
          <div>
            <strong>Customer Support Email:</strong>{" "}
            <a
              href={`mailto:${BRAND_CONFIG.supportEmail}`}
              className="font-semibold text-emerald-700 hover:underline"
            >
              {BRAND_CONFIG.supportEmail}
            </a>
          </div>
          <div>
            <strong>Customer Support Phone:</strong>{" "}
            <a
              href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
              className="font-semibold text-emerald-700 hover:underline"
            >
              {BRAND_CONFIG.supportPhone}
            </a>
          </div>
          <div>
            <strong>Website:</strong>{" "}
            <a
              href={BRAND_CONFIG.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-emerald-700 hover:underline"
            >
              {BRAND_CONFIG.websiteUrl}
            </a>
          </div>
        </div>
      </section>
    </LegalDocumentLayout>
  );
}
