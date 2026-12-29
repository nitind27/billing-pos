"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Clock,
  Download,
  ExternalLink,
  Inbox,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import type { InquiryStatus, SalesInquiryDTO } from "@/lib/inquiry-server";
import { formatDateTime } from "@/lib/format";
import { ConfirmModal } from "@/components/ConfirmModal";

interface AdminInquiriesPanelProps {
  inquiries: SalesInquiryDTO[];
  updatingInqId: string | null;
  deletingInqId: string | null;
  refreshing: boolean;
  onRefresh: () => void;
  onUpdateStatus: (id: string, status: InquiryStatus) => void;
  onDelete: (id: string) => void;
  onConvertToStore: (inquiry: SalesInquiryDTO) => void;
}

const STATUS_BADGE: Record<InquiryStatus, string> = {
  NEW: "border-amber-200 bg-amber-100 text-amber-900",
  CONTACTED: "border-sky-200 bg-sky-100 text-sky-900",
  QUOTED: "border-indigo-200 bg-indigo-100 text-indigo-900",
  CLOSED: "border-emerald-200 bg-emerald-100 text-emerald-900",
};

export function AdminInquiriesPanel({
  inquiries,
  updatingInqId,
  deletingInqId,
  refreshing,
  onRefresh,
  onUpdateStatus,
  onDelete,
  onConvertToStore,
}: AdminInquiriesPanelProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | InquiryStatus>("ALL");
  const [deleteTarget, setDeleteTarget] = useState<SalesInquiryDTO | null>(null);

  const counts = useMemo(() => {
    return {
      ALL: inquiries.length,
      NEW: inquiries.filter((i) => i.status === "NEW").length,
      CONTACTED: inquiries.filter((i) => i.status === "CONTACTED").length,
      QUOTED: inquiries.filter((i) => i.status === "QUOTED").length,
      CLOSED: inquiries.filter((i) => i.status === "CLOSED").length,
    };
  }, [inquiries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inquiries.filter((inq) => {
      if (statusFilter !== "ALL" && inq.status !== statusFilter) return false;
      if (!q) return true;
      return (
        inq.inquiryNo.toLowerCase().includes(q) ||
        inq.name.toLowerCase().includes(q) ||
        (inq.businessName ?? "").toLowerCase().includes(q) ||
        inq.phone.includes(q) ||
        (inq.city ?? "").toLowerCase().includes(q) ||
        (inq.state ?? "").toLowerCase().includes(q) ||
        inq.businessType.toLowerCase().includes(q) ||
        inq.itemsInterested.some((it) => it.toLowerCase().includes(q))
      );
    });
  }, [inquiries, search, statusFilter]);

  function handleExportCsv() {
    const header = [
      "Inquiry No",
      "Status",
      "Name",
      "Business Name",
      "Phone",
      "Email",
      "City",
      "State",
      "Business Type",
      "Items Interested",
      "Quantity",
      "Source",
      "Created At",
    ];
    const escapeCell = (val: string) =>
      `"${val.replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
    const rows = filtered.map((i) =>
      [
        i.inquiryNo,
        i.status,
        i.name,
        i.businessName ?? "",
        i.phone,
        i.email ?? "",
        i.city ?? "",
        i.state ?? "",
        i.businessType,
        i.itemsInterested.join("; "),
        i.quantityNote ?? "",
        i.sourcePage ?? "/",
        i.createdAt,
      ]
        .map(escapeCell)
        .join(",")
    );
    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `billbadshah-inquiries-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Inbox className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-extrabold text-slate-900">
                POS Hardware &amp; Software Inquiries
              </h2>
              {counts.NEW > 0 && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800">
                  {counts.NEW} New Pending
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Manage all leads from landing page &amp; public inquiry form, send WhatsApp quotes, or convert directly into a Billing Store.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/inquiry"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Public Form
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Refreshing..." : "Refresh Leads"}
          </button>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {(
          [
            { key: "ALL", label: "All Inquiries", tone: "border-slate-900 bg-slate-900 text-white" },
            { key: "NEW", label: "New", tone: "border-amber-500 bg-amber-500 text-slate-950" },
            { key: "CONTACTED", label: "Contacted", tone: "border-sky-600 bg-sky-600 text-white" },
            { key: "QUOTED", label: "Quoted", tone: "border-indigo-600 bg-indigo-600 text-white" },
            { key: "CLOSED", label: "Closed", tone: "border-emerald-600 bg-emerald-600 text-white" },
          ] as const
        ).map((st) => {
          const active = statusFilter === st.key;
          return (
            <button
              key={st.key}
              type="button"
              onClick={() => setStatusFilter(st.key)}
              className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-left transition cursor-pointer ${
                active
                  ? `${st.tone} shadow-sm`
                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
              }`}
            >
              <span className="text-xs font-bold">{st.label}</span>
              <span
                className={`rounded-lg px-2 py-0.5 text-xs font-extrabold tabular-nums ${
                  active ? "bg-black/15" : "bg-slate-100 text-slate-900"
                }`}
              >
                {counts[st.key]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by inquiry #, customer name, phone, shop, city, or hardware..."
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none focus:border-emerald-600"
          />
        </div>
        <div className="text-xs text-slate-500">
          Showing <strong>{filtered.length}</strong> of {inquiries.length} leads
        </div>
      </div>

      {/* Inquiries List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <Inbox className="h-6 w-6" />
          </div>
          <div className="text-sm font-bold text-slate-900">
            {inquiries.length === 0
              ? "No inquiries received yet"
              : "No inquiries match your filters"}
          </div>
          <p className="text-xs text-slate-500">
            Leads submitted from the landing page (#inquiry) or /inquiry page appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filtered.map((inq) => {
            const waText = encodeURIComponent(
              `Hello ${inq.name}, thank you for your BillBadshah POS inquiry (${inq.inquiryNo}) for ${inq.itemsInterested.join(", ")}. Here is our best quote & demo details:`
            );

            return (
              <div
                key={inq.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300 hover:shadow-md"
              >
                <div className="space-y-3">
                  {/* Top Row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-extrabold text-emerald-700">
                          {inq.inquiryNo}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">
                          {inq.businessType}
                        </span>
                        {inq.sourcePage && (
                          <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                            {inq.sourcePage}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-extrabold text-slate-900">
                        {inq.name}
                        {inq.businessName ? (
                          <span className="font-semibold text-slate-600">
                            {" "}
                            · {inq.businessName}
                          </span>
                        ) : null}
                      </h3>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${STATUS_BADGE[inq.status]}`}
                    >
                      {inq.status}
                    </span>
                  </div>

                  {/* Contact & Location Meta */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                      <Phone className="h-3.5 w-3.5 text-emerald-600" />
                      {inq.phone}
                    </span>
                    {inq.email && (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5 text-slate-400" />
                        {inq.email}
                      </span>
                    )}
                    {(inq.city || inq.state) && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-indigo-500" />
                        {[inq.city, inq.state].filter(Boolean).join(", ")}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <Clock className="h-3 w-3" />
                      {formatDateTime(inq.createdAt)}
                    </span>
                  </div>

                  {/* Requested Hardware / Software */}
                  <div className="flex flex-wrap gap-1.5">
                    {inq.itemsInterested.map((it) => (
                      <span
                        key={it}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700"
                      >
                        {it}
                      </span>
                    ))}
                  </div>

                  {/* Quantity & Message */}
                  {(inq.quantityNote || inq.message) && (
                    <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs text-slate-700">
                      {inq.quantityNote && (
                        <div className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                          <Building2 className="h-3.5 w-3.5 text-emerald-600" />
                          {inq.quantityNote}
                        </div>
                      )}
                      {inq.message && (
                        <p className={inq.quantityNote ? "mt-1" : ""}>
                          {inq.message}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Action Footer */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                    <a
                      href={`tel:+91${inq.phone}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-white hover:bg-emerald-700"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      Call
                    </a>
                    <a
                      href={`https://wa.me/91${inq.phone}?text=${waText}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-800 hover:bg-emerald-100"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      WhatsApp Quote
                    </a>
                    <button
                      type="button"
                      onClick={() => onConvertToStore(inq)}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-indigo-800 hover:bg-indigo-100 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create Store
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <select
                      disabled={updatingInqId === inq.id}
                      value={inq.status}
                      onChange={(e) =>
                        onUpdateStatus(inq.id, e.target.value as InquiryStatus)
                      }
                      aria-label={`Status for ${inq.inquiryNo}`}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-emerald-600"
                    >
                      <option value="NEW">NEW</option>
                      <option value="CONTACTED">CONTACTED</option>
                      <option value="QUOTED">QUOTED</option>
                      <option value="CLOSED">CLOSED</option>
                    </select>
                    <button
                      type="button"
                      disabled={deletingInqId === inq.id}
                      onClick={() => setDeleteTarget(inq)}
                      title="Delete Inquiry"
                      className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Sales Inquiry?"
        message={
          deleteTarget
            ? `Delete inquiry ${deleteTarget.inquiryNo} (${deleteTarget.name}) permanently?`
            : ""
        }
        confirmLabel="Delete Inquiry"
        busy={Boolean(deleteTarget && deletingInqId === deleteTarget.id)}
        onCancel={() => {
          if (!deletingInqId) setDeleteTarget(null);
        }}
        onConfirm={() => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          setDeleteTarget(null);
          onDelete(id);
        }}
      />
    </div>
  );
}
