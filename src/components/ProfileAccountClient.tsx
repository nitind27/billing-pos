"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Mail,
  Phone,
  Globe,
  Save,
  Upload,
  UserCircle2,
} from "lucide-react";
import { BRAND_CONFIG } from "@/lib/brand";
import type { AuthUserDTO, BusinessCategoryDTO, StoreDTO } from "@/types/pos";

interface ProfileAccountClientProps {
  initialUser: AuthUserDTO & { phone?: string | null };
  initialStore: StoreDTO;
  businessCategories: BusinessCategoryDTO[];
}

export function ProfileAccountClient({
  initialUser,
  initialStore,
  businessCategories,
}: ProfileAccountClientProps) {
  const router = useRouter();
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(initialUser.name);
  const [phone, setPhone] = useState(initialUser.phone || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingUser, setSavingUser] = useState(false);
  const [userMsg, setUserMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const canManageStore =
    initialUser.role === "SUPER_ADMIN" ||
    initialUser.role === "STORE_OWNER" ||
    initialUser.role === "MANAGER";

  const [storeForm, setStoreForm] = useState({
    name: initialStore.name,
    phone: initialStore.phone,
    gstin: initialStore.gstin || "",
    address: initialStore.address || "",
    city: initialStore.city || "",
    state: initialStore.state || "",
    tagline: initialStore.tagline || "",
    signatureText: initialStore.signatureText || "",
    invoicePrefix: initialStore.invoicePrefix || "INV",
    footerNote: initialStore.footerNote || "",
    logoUrl: initialStore.logoUrl || "",
    businessCategoryCode:
      initialStore.businessCategoryCode || initialStore.category || "GENERAL",
  });
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingStore, setSavingStore] = useState(false);
  const [storeMsg, setStoreMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingUser(true);
    setUserMsg(null);
    try {
      const res = await fetch("/api/pos/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          ...(newPassword.trim() ? { currentPassword, newPassword } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setUserMsg({ ok: false, text: data.error || "Failed to update account." });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setUserMsg({ ok: true, text: "My Account & Profile updated!" });
      router.refresh();
    } catch {
      setUserMsg({ ok: false, text: "Network error saving account." });
    } finally {
      setSavingUser(false);
    }
  }

  async function handleLogoUpload(file: File | null) {
    if (!file) return;
    setUploadingLogo(true);
    setStoreMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("barcode", `logo_${initialStore.id}`);
      const res = await fetch("/api/pos/product-image", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data?.imageUrl) {
        setStoreMsg({ ok: false, text: data?.error || "Logo upload failed." });
        return;
      }
      setStoreForm((f) => ({ ...f, logoUrl: data.imageUrl }));
      setStoreMsg({ ok: true, text: "Logo uploaded! Click Save Branding to apply to all bills." });
    } catch {
      setStoreMsg({ ok: false, text: "Failed to upload logo." });
    } finally {
      setUploadingLogo(false);
    }
  }

  async function handleSaveBranding(e: React.FormEvent) {
    e.preventDefault();
    setSavingStore(true);
    setStoreMsg(null);
    try {
      const res = await fetch("/api/pos/store", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(storeForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setStoreMsg({ ok: false, text: data.error || "Failed to save store branding." });
        return;
      }
      if (data.store?.logoUrl) {
        setStoreForm((f) => ({ ...f, logoUrl: data.store.logoUrl }));
      }
      setStoreMsg({
        ok: true,
        text: "Store Logo, Bill Name & Branding saved! All Thermal & A4 invoices updated.",
      });
      router.refresh();
    } catch {
      setStoreMsg({ ok: false, text: "Network error while saving branding." });
    } finally {
      setSavingStore(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
            <UserCircle2 className="h-5 w-5 text-emerald-600" />
            My Profile &amp; Store Bill Branding
          </h1>
          <p className="text-xs text-slate-500">
            Manage your login account, upload your shop logo, and customize your name &amp; branding printed on Thermal &amp; A4 bills.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Left: Personal Account & Password */}
          <form
            onSubmit={handleSaveProfile}
            className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <UserCircle2 className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">My Account Details</h2>
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                {initialUser.role}
              </span>
            </div>

            {userMsg && (
              <div
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 font-semibold ${
                  userMsg.ok
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-700"
                }`}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {userMsg.text}
              </div>
            )}

            <div>
              <label className="mb-1 block font-semibold text-slate-700">Full Name *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <label className="mb-1 block font-semibold text-slate-700">Login Email</label>
                <input
                  disabled
                  value={initialUser.email}
                  className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500"
                />
              </div>
              <div className="min-w-0">
                <label className="mb-1 block font-semibold text-slate-700">Mobile Phone</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="98XXXXXXXX"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
                Change Password (Optional)
              </div>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-emerald-600"
              />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 6 characters)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-emerald-600"
              />
            </div>

            <button
              type="submit"
              disabled={savingUser}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {savingUser ? "Saving..." : "Update My Profile"}
            </button>
          </form>

          {/* Right: Store Logo, Shop Name & Invoice Header Branding */}
          <form
            onSubmit={handleSaveBranding}
            className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Shop Logo &amp; Bill Branding
                </h2>
              </div>
              {initialStore.plan && (
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700">
                  Plan: {initialStore.plan.name}
                </span>
              )}
            </div>

            {storeMsg && (
              <div
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 font-semibold ${
                  storeMsg.ok
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-700"
                }`}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {storeMsg.text}
              </div>
            )}

            {/* Logo Upload & Preview */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-bold text-slate-700">
                  Business Logo (Printed on Header &amp; Bills)
                </span>
                {storeForm.logoUrl && canManageStore && (
                  <button
                    type="button"
                    onClick={() => setStoreForm((f) => ({ ...f, logoUrl: "" }))}
                    className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                  >
                    Remove Logo
                  </button>
                )}
              </div>
              <div className="flex items-center gap-3">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1">
                  {storeForm.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={storeForm.logoUrl}
                      alt={storeForm.name}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <ImageIcon className="h-6 w-6 text-slate-300" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleLogoUpload(e.target.files?.[0] ?? null);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    disabled={!canManageStore || uploadingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                  >
                    {uploadingLogo ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5 text-emerald-600" />
                    )}
                    Choose Logo File
                  </button>
                  <input
                    disabled={!canManageStore}
                    value={storeForm.logoUrl}
                    onChange={(e) =>
                      setStoreForm((f) => ({ ...f, logoUrl: e.target.value }))
                    }
                    placeholder="Or paste Logo URL (https://...)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] outline-none focus:border-emerald-600"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <label className="mb-1 block font-semibold text-slate-700">
                  Shop / Store Name (on Bill) *
                </label>
                <input
                  required
                  disabled={!canManageStore}
                  value={storeForm.name}
                  onChange={(e) => setStoreForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                />
              </div>
              <div className="min-w-0">
                <label className="mb-1 block font-semibold text-slate-700">
                  Business Market Type
                </label>
                <select
                  disabled={!canManageStore}
                  value={storeForm.businessCategoryCode}
                  onChange={(e) =>
                    setStoreForm((f) => ({
                      ...f,
                      businessCategoryCode: e.target.value,
                    }))
                  }
                  className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-600"
                >
                  {businessCategories.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.shortLabel}
                    </option>
                  ))}
                </select>
              </div>
              <div className="min-w-0">
                <label className="mb-1 block font-semibold text-slate-700">
                  Bill Tagline / Slogan
                </label>
                <input
                  disabled={!canManageStore}
                  value={storeForm.tagline}
                  onChange={(e) =>
                    setStoreForm((f) => ({ ...f, tagline: e.target.value }))
                  }
                  placeholder="e.g. Pure Quality, Best Price Since 1998"
                  className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-600"
                />
              </div>
              <div className="min-w-0">
                <label className="mb-1 block font-semibold text-slate-700">
                  Invoice Prefix &amp; Signatory
                </label>
                <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2">
                  <input
                    disabled={!canManageStore}
                    value={storeForm.invoicePrefix}
                    onChange={(e) =>
                      setStoreForm((f) => ({
                        ...f,
                        invoicePrefix: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="INV"
                    className="w-full min-w-0 rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-xs uppercase outline-none focus:border-emerald-600"
                  />
                  <input
                    disabled={!canManageStore}
                    value={storeForm.signatureText}
                    onChange={(e) =>
                      setStoreForm((f) => ({ ...f, signatureText: e.target.value }))
                    }
                    placeholder="Signatory name (on A4 bill)"
                    className="w-full min-w-0 rounded-lg border border-slate-300 px-2.5 py-2 text-xs outline-none focus:border-emerald-600"
                  />
                </div>
              </div>
            </div>

            {canManageStore && (
              <button
                type="submit"
                disabled={savingStore}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                <Save className="h-4 w-4" />
                {savingStore ? "Saving..." : "Save Logo & Bill Branding"}
              </button>
            )}
          </form>
        </div>
      </div>

      {/* BillBadshah Customer Support & Official Links */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {BRAND_CONFIG.appName} — Customer Support &amp; Helpdesk
            </h2>
            <p className="text-xs text-slate-500">
              Need help with billing, GST setup, printer, or mobile scanner pairing? Contact our team.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <a
              href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800 hover:bg-emerald-100"
            >
              <Phone className="h-3.5 w-3.5" />
              {BRAND_CONFIG.supportPhone}
            </a>
            <a
              href={`mailto:${BRAND_CONFIG.supportEmail}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-800 hover:bg-slate-100"
            >
              <Mail className="h-3.5 w-3.5 text-emerald-600" />
              {BRAND_CONFIG.supportEmail}
            </a>
            <a
              href={BRAND_CONFIG.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-900 px-3 py-2 text-white hover:bg-slate-800"
            >
              <Globe className="h-3.5 w-3.5 text-emerald-400" />
              {BRAND_CONFIG.websiteLabel}
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
