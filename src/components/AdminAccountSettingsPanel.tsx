"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  Save,
  Send,
  ShieldCheck,
  User,
} from "lucide-react";

interface AdminAccountSettingsPanelProps {
  initialName: string;
  initialEmail: string;
  initialPhone?: string | null;
  onUpdated: (next: {
    name: string;
    email: string;
    phone: string | null;
  }) => void;
}

function getPasswordStrength(pw: string): {
  label: string;
  barClass: string;
  widthClass: string;
} {
  if (!pw) {
    return { label: "", barClass: "bg-slate-200", widthClass: "w-0" };
  }
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 1) {
    return { label: "Weak", barClass: "bg-rose-500", widthClass: "w-1/3" };
  }
  if (score <= 2) {
    return { label: "Good", barClass: "bg-amber-500", widthClass: "w-2/3" };
  }
  return { label: "Strong", barClass: "bg-emerald-600", widthClass: "w-full" };
}

export function AdminAccountSettingsPanel({
  initialName,
  initialEmail,
  initialPhone,
  onUpdated,
}: AdminAccountSettingsPanelProps) {
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [savedEmail, setSavedEmail] = useState(initialEmail);
  const [phone, setPhone] = useState(initialPhone ?? "");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [smtpInfo, setSmtpInfo] = useState<{
    configured: boolean;
    host: string;
    port: number;
    user: string;
  } | null>(null);
  const [testRecipient, setTestRecipient] = useState(initialEmail);
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [smtpMsg, setSmtpMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/admin/smtp-test")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setSmtpInfo(d);
      })
      .catch(() => {});
  }, []);

  async function handleSendSmtpTest() {
    setTestingSmtp(true);
    setSmtpMsg(null);
    try {
      const res = await fetch("/api/admin/smtp-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: testRecipient.trim() || savedEmail }),
      });
      const d = await res.json();
      if (!res.ok) {
        setSmtpMsg({ ok: false, text: d.error || "SMTP test failed." });
        return;
      }
      setSmtpMsg({ ok: true, text: d.message || "Test email + PDF sent!" });
    } catch {
      setSmtpMsg({ ok: false, text: "Network error testing SMTP." });
    } finally {
      setTestingSmtp(false);
    }
  }

  const normalizedEmail = email.trim().toLowerCase();
  const emailChanged = normalizedEmail !== savedEmail.toLowerCase();
  const passwordChanged = newPassword.trim().length > 0;
  const requiresVerification = emailChanged || passwordChanged;
  const strength = getPasswordStrength(newPassword);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!name.trim()) {
      setError("Display Name is required.");
      return;
    }
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Please enter a valid Super Admin login email.");
      return;
    }
    if (passwordChanged && newPassword.length < 6) {
      setError("New password must be at least 6 characters long.");
      return;
    }
    if (passwordChanged && newPassword !== confirmPassword) {
      setError("New password and confirm password do not match.");
      return;
    }
    if (requiresVerification && !currentPassword) {
      setError(
        "Enter your Current Password to verify email or password change."
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: normalizedEmail,
          phone: phone.trim(),
          currentPassword,
          newPassword: passwordChanged ? newPassword : "",
          confirmPassword: passwordChanged ? confirmPassword : "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update Super Admin settings.");
        return;
      }

      const nextAccount = data.account as {
        name: string;
        email: string;
        phone: string | null;
      };
      setName(nextAccount.name);
      setEmail(nextAccount.email);
      setSavedEmail(nextAccount.email);
      setPhone(nextAccount.phone ?? "");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess(
        data.message || "Super Admin login email & password updated successfully."
      );
      onUpdated(nextAccount);
    } catch {
      setError("Network error while saving Super Admin settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              Super Admin Account &amp; Login Security
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Change your Super Admin login email, display profile, or password
              safely. Your active session stays logged in automatically.
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800">
            <KeyRound className="h-3.5 w-3.5" />
            Current Email: {savedEmail}
          </span>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-4 lg:grid-cols-12"
      >
        {/* Main Credential Form */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-8">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}
          {success && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{success}</span>
            </div>
          )}

          {/* Profile & Login Email Section */}
          <div className="space-y-3">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              1. Admin Profile &amp; Login Email
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Admin Name *
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="BillBadshah Super Admin"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Contact Phone (Optional)
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Super Admin Login Email *</span>
                  {emailChanged && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      Email will change — Current Password required
                    </span>
                  )}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@billbadshah.in"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm font-medium text-slate-900 outline-none focus:border-emerald-600"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  This email will be required on the `/login` screen to sign in
                  as Super Admin.
                </p>
              </div>
            </div>
          </div>

          <hr className="border-slate-200" />

          {/* Password Change Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                2. Change Password &amp; Security Check
              </div>
              <span className="text-[10.5px] text-slate-500">
                Leave new password blank to keep existing password
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Current Password{" "}
                  {requiresVerification ? (
                    <span className="text-rose-600">* (Required)</span>
                  ) : (
                    <span className="text-slate-400">
                      (Required if changing email or password)
                    </span>
                  )}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showCurrentPw ? "text" : "password"}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter your current Super Admin password"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-10 text-sm text-slate-900 outline-none focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showCurrentPw ? "Hide password" : "Show password"}
                  >
                    {showCurrentPw ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  New Password (min 6 chars)
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showNewPw ? "text" : "password"}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-10 text-sm text-slate-900 outline-none focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showNewPw ? "Hide password" : "Show password"}
                  >
                    {showNewPw ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {newPassword && (
                  <div className="mt-1.5 space-y-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full transition-all ${strength.barClass} ${strength.widthClass}`}
                      />
                    </div>
                    <div className="text-[10.5px] font-semibold text-slate-600">
                      Strength: {strength.label}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Confirm New Password
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showConfirmPw ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-10 text-sm text-slate-900 outline-none focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showConfirmPw ? "Hide password" : "Show password"}
                  >
                    {showConfirmPw ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {confirmPassword && newPassword !== confirmPassword && (
                  <p className="mt-1 text-[10.5px] font-semibold text-rose-600">
                    Passwords do not match.
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving Credentials..." : "Save Super Admin Settings"}
            </button>
          </div>
        </div>

        {/* Right Security Guide Column */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Active Super Admin Session
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Role</span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                  SUPER_ADMIN
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Login Email</span>
                <span className="truncate font-bold text-slate-900">
                  {savedEmail}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Display Name</span>
                <span className="truncate font-semibold text-slate-800">
                  {name || initialName}
                </span>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5 text-[11px] text-slate-700">
              <div className="font-bold text-indigo-950">
                Security Tips
              </div>
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  Email ya password change karne par aapka current browser cookie
                  automatically refresh ho jata hai (logout nahi hoga).
                </li>
                <li>
                  Strong password me uppercase, lowercase, number aur special
                  character (`@`, `#`, `!`) use karein.
                </li>
                <li>
                  Next time `/login` par hamesha updated Super Admin email aur
                  naya password use karein.
                </li>
              </ul>
            </div>
          </div>

          {/* SMTP Welcome Email + PDF Test Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                SMTP Mail &amp; PDF Kit
              </div>
              {smtpInfo && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    smtpInfo.configured
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {smtpInfo.configured ? "CONFIGURED" : "ADD APP PASS IN .ENV"}
                </span>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-600">
              New store create hone par client email par automated Welcome Email +
              attached PDF Kit aur SMS format generate hota hai.
            </p>
            {smtpInfo && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600 space-y-0.5">
                <div>
                  Host: <strong className="text-slate-900">{smtpInfo.host}:{smtpInfo.port}</strong>
                </div>
                <div>
                  SMTP User:{" "}
                  <strong className="text-slate-900">
                    {smtpInfo.user || "Not set in .env (SMTP_USER)"}
                  </strong>
                </div>
              </div>
            )}
            <div className="space-y-2">
              <input
                type="email"
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                placeholder="Test email recipient"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-emerald-600"
              />
              <button
                type="button"
                disabled={testingSmtp}
                onClick={handleSendSmtpTest}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5 text-emerald-400" />
                {testingSmtp ? "Sending Test PDF..." : "Send Test Email + Sample PDF"}
              </button>
              {smtpMsg && (
                <div
                  className={`rounded-xl border px-3 py-2 text-[11px] font-semibold ${
                    smtpMsg.ok
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-rose-200 bg-rose-50 text-rose-700"
                  }`}
                >
                  {smtpMsg.text}
                </div>
              )}
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
