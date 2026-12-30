"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
  RefreshCw,
  ScanBarcode,
  Shield,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type { AuthUserDTO, StaffMemberDTO, UserRole } from "@/types/pos";
import { QrCodeImage } from "@/components/QrCodeImage";
import { ConfirmModal } from "@/components/ConfirmModal";

interface StaffManagerClientProps {
  currentUser: AuthUserDTO;
  storeName: string;
  businessCategoryCode?: string | null;
  initialStaff: StaffMemberDTO[];
  suggestedOrigins: string[];
}

type AssignableStaffRole = "MANAGER" | "CASHIER" | "SCANNER_STAFF" | "WAITER" | "CHEF";

const ROLE_META: Record<
  AssignableStaffRole,
  { label: string; badge: string; desc: string }
> = {
  WAITER: {
    label: "Waiter / Captain (Order Taker)",
    badge: "bg-orange-100 text-orange-800 border-orange-200",
    desc: "Select table, guest count, Fixed Thali / dishes & send KOT directly to Kitchen",
  },
  CHEF: {
    label: "Chef / Kitchen Cook",
    badge: "bg-rose-100 text-rose-800 border-rose-200",
    desc: "Live Kitchen Display (KDS): sees table bookings, items & marks Preparing -> Ready",
  },
  MANAGER: {
    label: "Store / Outlet Manager",
    badge: "bg-indigo-100 text-indigo-800 border-indigo-200",
    desc: "Full POS access: Live Bookings, Menu/Thali, Tables, Bills, Reports, Staff & Settings",
  },
  CASHIER: {
    label: "Cashier / Counter Billing",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
    desc: "Billing counter, Table bill settle (Cash/UPI/Card), Bills history & Receipt Print",
  },
  SCANNER_STAFF: {
    label: "Scanner / Stock Staff",
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    desc: "Mobile Stock Inward/Reduce, Product Lookup & Wireless PC Scanner",
  },
};

export function StaffManagerClient({
  currentUser,
  storeName,
  businessCategoryCode,
  initialStaff,
  suggestedOrigins,
}: StaffManagerClientProps) {
  const isHospitality =
    businessCategoryCode === "RESTAURANT_CAFE" ||
    businessCategoryCode === "HOTEL_RESORT";
  const [staff, setStaff] = useState<StaffMemberDTO[]>(initialStaff);

  useEffect(() => {
    setStaff(initialStaff);
  }, [initialStaff]);
  const [origins] = useState<string[]>(suggestedOrigins);
  const [selectedOrigin, setSelectedOrigin] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const h = window.location.hostname;
      if (h !== "localhost" && h !== "127.0.0.1") {
        return window.location.origin;
      }
    }
    return suggestedOrigins[0] || "";
  });

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AssignableStaffRole>(
    isHospitality ? "WAITER" : "CASHIER"
  );
  const [assignScanner, setAssignScanner] = useState(!isHospitality);
  const [scannerLabel, setScannerLabel] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [qrMember, setQrMember] = useState<StaffMemberDTO | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [editingMember, setEditingMember] = useState<StaffMemberDTO | null>(
    null
  );
  const [editPassword, setEditPassword] = useState("");
  const [editRole, setEditRole] = useState<AssignableStaffRole>("CASHIER");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffMemberDTO | null>(null);

  const counts = useMemo(() => {
    const activeScanners = staff.filter(
      (s) => s.scannerStation?.phoneConnected
    ).length;
    return {
      total: staff.length,
      managers: staff.filter((s) => s.role === "MANAGER").length,
      cashiers: staff.filter((s) => s.role === "CASHIER").length,
      scanners: staff.filter((s) => s.role === "SCANNER_STAFF").length,
      assignedScanners: staff.filter((s) => Boolean(s.scannerStation)).length,
      activeScanners,
    };
  }, [staff]);

  const qrPayload = useMemo(() => {
    if (!qrMember?.scannerStation || !selectedOrigin) return "";
    return JSON.stringify({
      t: "BILLIN_SCANNER",
      u: selectedOrigin.replace(/\/+$/, ""),
      c: qrMember.scannerStation.code,
      k: qrMember.scannerStation.secretToken,
    });
  }, [qrMember, selectedOrigin]);

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/pos/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          role,
          assignScanner,
          scannerLabel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to add staff member.");
        return;
      }
      const created = data.staff as StaffMemberDTO;
      setStaff((prev) => [...prev, created]);
      setAddOpen(false);
      setName("");
      setEmail("");
      setPassword("");
      setScannerLabel("");
      setNotice(
        created.scannerStation
          ? `${created.name} added with Mobile Scanner (${created.scannerStation.code})!`
          : `${created.name} added to store team!`
      );
      if (created.scannerStation) {
        setQrMember(created);
      }
    } catch {
      setError("Network error while adding staff.");
    } finally {
      setSubmitting(false);
    }
  }

  async function patchMember(
    memberId: string,
    payload: Record<string, unknown>,
    successText?: string
  ) {
    setBusyId(memberId);
    setError(null);
    try {
      const res = await fetch(`/api/pos/staff/${memberId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update staff.");
        return null;
      }
      const updated = data.staff as StaffMemberDTO;
      setStaff((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      if (qrMember?.id === updated.id) setQrMember(updated);
      if (successText) setNotice(successText);
      return updated;
    } catch {
      setError("Network error while updating staff.");
      return null;
    } finally {
      setBusyId(null);
    }
  }

  function handleDeleteMember(member: StaffMemberDTO) {
    setDeleteTarget(member);
  }

  async function confirmDeleteMember() {
    if (!deleteTarget) return;
    const member = deleteTarget;
    setBusyId(member.id);
    setError(null);
    try {
      const res = await fetch(`/api/pos/staff/${member.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to delete staff.");
        setDeleteTarget(null);
        return;
      }
      setStaff((prev) => prev.filter((m) => m.id !== member.id));
      if (qrMember?.id === member.id) setQrMember(null);
      setNotice(`${member.name} removed.`);
      setDeleteTarget(null);
    } catch {
      setError("Network error while removing staff.");
      setDeleteTarget(null);
    } finally {
      setBusyId(null);
    }
  }

  function roleBadge(r: UserRole) {
    if (r === "STORE_OWNER") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-white">
          <Shield className="h-3 w-3 text-emerald-400" />
          Store Owner
        </span>
      );
    }
    if (r in ROLE_META) {
      const meta = ROLE_META[r as AssignableStaffRole];
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badge}`}
        >
          {meta.label}
        </span>
      );
    }
    return null;
  }

  return (
    <div className="h-full overflow-y-auto bg-[#F4F6F9] p-4 lg:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Staff &amp; Mobile Scanners — {storeName}
              </h1>
              <p className="text-xs text-slate-500">
                Add Managers, Cashiers &amp; Scanner Staff with app login and wireless PC scanner pairing
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setError(null);
              setAddOpen(true);
            }}
            className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-emerald-700 cursor-pointer"
          >
            <UserPlus className="h-4 w-4" />
            Add Staff + Scanner
          </button>
        </div>

        {/* Metrics */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="text-xs font-medium text-slate-500">Total Team</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">
              {counts.total}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="text-xs font-medium text-slate-500">
              Managers &amp; Cashiers
            </div>
            <div className="mt-1 text-2xl font-extrabold text-emerald-700">
              {counts.managers + counts.cashiers}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="text-xs font-medium text-slate-500">
              Scanner Staff
            </div>
            <div className="mt-1 text-2xl font-extrabold text-amber-600">
              {counts.scanners}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="text-xs font-medium text-slate-500">
              Assigned Scanners
            </div>
            <div className="mt-1 text-2xl font-extrabold text-indigo-700">
              {counts.assignedScanners}
              <span className="ml-1.5 text-xs font-semibold text-emerald-600">
                ({counts.activeScanners} live)
              </span>
            </div>
          </div>
        </div>

        {notice && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-900">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-800">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-rose-700 hover:text-rose-900 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Staff Grid */}
        <div className="grid gap-4 md:grid-cols-2">
          {staff.map((m) => {
            const st = m.scannerStation;
            const isOwner = m.role === "STORE_OWNER";
            const isSelf = m.id === currentUser.userId;
            return (
              <div
                key={m.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-xs transition ${
                  m.isActive
                    ? "border-slate-200"
                    : "border-rose-200 bg-rose-50/30 opacity-85"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-base font-bold text-slate-900">
                          {m.name}
                        </h3>
                        {roleBadge(m.role)}
                        {!m.isActive && (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            Paused
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {m.email}
                      </p>
                    </div>

                    {!isOwner && !isSelf && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() => {
                            setEditRole(
                              m.role === "MANAGER" ||
                                m.role === "CASHIER" ||
                                m.role === "SCANNER_STAFF" ||
                                m.role === "WAITER" ||
                                m.role === "CHEF"
                                ? m.role
                                : "CASHIER"
                            );
                            setEditPassword("");
                            setEditingMember(m);
                          }}
                          title="Edit Role or Reset Password"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() =>
                            patchMember(
                              m.id,
                              { isActive: !m.isActive },
                              `${m.name} ${m.isActive ? "paused" : "activated"}`
                            )
                          }
                          title={m.isActive ? "Pause login" : "Activate login"}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          {m.isActive ? (
                            <PauseCircle className="h-3.5 w-3.5 text-amber-600" />
                          ) : (
                            <PlayCircle className="h-3.5 w-3.5 text-emerald-600" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() => handleDeleteMember(m)}
                          title="Delete staff"
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Embedded Scanner Station Box */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    {st ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                            <ScanBarcode className="h-3.5 w-3.5 text-emerald-600" />
                            <span>{st.label}</span>
                            <span
                              className={`h-2 w-2 rounded-full ${
                                st.phoneConnected
                                  ? "bg-emerald-500"
                                  : "bg-slate-400"
                              }`}
                            />
                            <span className="text-[10px] font-semibold text-slate-500">
                              {st.phoneConnected ? "Connected" : "Ready to Pair"}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-600">
                            <span>Pair Code:</span>
                            <span className="rounded bg-white px-2 py-0.5 font-mono font-bold tracking-widest text-slate-900 border border-slate-200">
                              {st.code}
                            </span>
                            {st.deviceName && (
                              <span className="truncate text-slate-500">
                                • {st.deviceName}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setCopiedCode(false);
                            setQrMember(m);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                        >
                          <QrCode className="h-3.5 w-3.5 text-emerald-400" />
                          Scan QR / Code
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs text-slate-500">
                          No dedicated scanner station assigned yet
                        </div>
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() =>
                            patchMember(
                              m.id,
                              {
                                assignScanner: true,
                                scannerLabel: `${m.name} Scanner`,
                              },
                              `Scanner assigned to ${m.name}`
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Scanner
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Add Staff Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-slate-900 px-5 py-3.5 text-white">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-emerald-400" />
                <h2 className="text-sm font-bold">Add Store Staff Member</h2>
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateStaff} className="space-y-4 p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Staff Name *
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rahul Verma"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Login Email *
                  </label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="rahul@store.in"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  App &amp; Web Login Password *
                </label>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Staff Role &amp; App Permissions
                </label>
                <div className="space-y-2">
                  {(isHospitality
                    ? (["WAITER", "CHEF", "CASHIER", "MANAGER"] as const)
                    : (["CASHIER", "SCANNER_STAFF", "MANAGER"] as const)
                  ).map(
                    (r) => {
                      const meta = ROLE_META[r];
                      const active = role === r;
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => {
                            setRole(r);
                            if (r === "WAITER" || r === "CHEF") {
                              setAssignScanner(false);
                            }
                          }}
                          className={`w-full rounded-xl border p-2.5 text-left transition cursor-pointer ${
                            active
                              ? "border-emerald-600 bg-emerald-50"
                              : "border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-900">
                              {meta.label}
                            </span>
                            {active && (
                              <Check className="h-4 w-4 text-emerald-600" />
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {meta.desc}
                          </p>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {!isHospitality && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={assignScanner}
                    onChange={(e) => setAssignScanner(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-emerald-600"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <Smartphone className="h-3.5 w-3.5 text-emerald-700" />
                      Assign Mobile Scanner Option &amp; Pair QR
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Creates a live scanner station linked to this staff member so they can scan barcodes directly into Billing or Stock.
                    </p>
                  </div>
                </label>
                {assignScanner && (
                  <input
                    value={scannerLabel}
                    onChange={(e) => setScannerLabel(e.target.value)}
                    placeholder="Scanner Name (e.g. Counter 2 / Floor Scanner)"
                    className="mt-2.5 w-full rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-emerald-600"
                  />
                )}
              </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? "Adding..." : "Save Staff"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Scanner Pair QR Modal */}
      {qrMember?.scannerStation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-slate-900 px-5 py-3.5 text-white">
              <div>
                <h3 className="text-sm font-bold">
                  {qrMember.name} — Scanner QR
                </h3>
                <p className="text-[11px] text-slate-300">
                  {qrMember.scannerStation.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQrMember(null)}
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {origins.length > 1 && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Server URL for QR
                  </label>
                  <select
                    value={selectedOrigin}
                    onChange={(e) => setSelectedOrigin(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    {origins.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-4">
                {qrPayload && (
                  <QrCodeImage
                    value={qrPayload}
                    size={190}
                    alt="Staff Scanner Pair QR"
                  />
                )}
                <div className="mt-3 flex items-center gap-2">
                  <span className="rounded-lg border border-slate-300 bg-white px-3 py-1 font-mono text-base font-extrabold tracking-widest text-slate-900">
                    {qrMember.scannerStation.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(
                        qrMember.scannerStation!.code
                      );
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 1500);
                    }}
                    className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-100 cursor-pointer"
                    title="Copy Pair Code"
                  >
                    {copiedCode ? (
                      <Check className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                </div>
                <p className="mt-2 text-center text-[11px] text-slate-500">
                  Staff can either log into the Petpooja mobile app with{" "}
                  <b>{qrMember.email}</b> OR scan this QR directly!
                </p>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={busyId === qrMember.id}
                  onClick={() =>
                    patchMember(
                      qrMember.id,
                      { rotateScannerCode: true },
                      "New scanner pair code generated"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  New Code
                </button>
                <button
                  type="button"
                  onClick={() => setQrMember(null)}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Staff Modal */}
      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-slate-900 px-4 py-3 text-white">
              <h3 className="text-sm font-bold">
                Update {editingMember.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="rounded p-1 text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Role
                </label>
                <select
                  value={editRole}
                  onChange={(e) =>
                    setEditRole(e.target.value as AssignableStaffRole)
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {isHospitality && <option value="WAITER">Waiter / Captain (Order Taker)</option>}
                  {isHospitality && <option value="CHEF">Chef / Kitchen Cook</option>}
                  <option value="MANAGER">Store Manager</option>
                  <option value="CASHIER">Cashier / Billing</option>
                  {!isHospitality && <option value="SCANNER_STAFF">Scanner / Stock Staff</option>}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Reset Password (optional)
                </label>
                <input
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Leave blank to keep current"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyId === editingMember.id}
                  onClick={async () => {
                    const saved = await patchMember(
                      editingMember.id,
                      {
                        role: editRole,
                        ...(editPassword.trim()
                          ? { password: editPassword.trim() }
                          : {}),
                      },
                      `${editingMember.name} updated`
                    );
                    if (saved) setEditingMember(null);
                  }}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove Staff Member?"
        message={
          deleteTarget
            ? `Remove ${deleteTarget.name} (${deleteTarget.email}) from staff? They will no longer be able to log in.`
            : ""
        }
        confirmLabel="Remove Staff"
        busy={Boolean(deleteTarget && busyId === deleteTarget.id)}
        onCancel={() => {
          if (!busyId) setDeleteTarget(null);
        }}
        onConfirm={confirmDeleteMember}
      />
    </div>
  );
}
