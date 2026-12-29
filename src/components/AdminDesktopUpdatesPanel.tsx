"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  DownloadCloud,
  Globe,
  Loader2,
  Plus,
  Power,
  Send,
  ShieldCheck,
  Store as StoreIcon,
  Trash2,
} from "lucide-react";
import type { StoreDTO } from "@/types/pos";
import type { DesktopReleaseDTO } from "@/lib/desktop-releases-server";
import { formatDateTime } from "@/lib/format";
import { ConfirmModal } from "@/components/ConfirmModal";

export function AdminDesktopUpdatesPanel({ stores }: { stores: StoreDTO[] }) {
  const [releases, setReleases] = useState<DesktopReleaseDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleteReleaseId, setDeleteReleaseId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [version, setVersion] = useState("1.0.1");
  const [title, setTitle] = useState("Performance, Printer & Offline Sync Update");
  const [releaseNotes, setReleaseNotes] = useState(
    "• Improved 24-hour login persistence and instant no-blink launch\n• Smart all-brand USB/COM printer auto-setup\n• Updated live store permissions & order sync"
  );
  const [downloadUrl, setDownloadUrl] = useState("/downloads/BillBadshah-POS-Setup.exe");
  const [targetScope, setTargetScope] = useState<"ALL" | "SPECIFIC_STORES">("ALL");
  const [selectedStoreIds, setSelectedStoreIds] = useState<string[]>([]);
  const [licenseKeysRaw, setLicenseKeysRaw] = useState("");
  const [mandatory, setMandatory] = useState(false);

  async function loadReleases() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/desktop-releases", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { releases?: DesktopReleaseDTO[] };
        setReleases(data.releases || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadReleases();
  }, []);

  function toggleStoreId(id: string) {
    setSelectedStoreIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (
      targetScope === "SPECIFIC_STORES" &&
      selectedStoreIds.length === 0 &&
      !licenseKeysRaw.trim()
    ) {
      setFeedback({
        ok: false,
        text: "Select at least one Store or enter License Key(s) for targeted rollout.",
      });
      return;
    }

    setSaving(true);
    try {
      const targetLicenseKeys = licenseKeysRaw
        .split(/[\n,]+/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);

      const res = await fetch("/api/admin/desktop-releases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version,
          title,
          releaseNotes,
          downloadUrl,
          targetScope,
          targetStoreIds: selectedStoreIds,
          targetLicenseKeys,
          mandatory,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, text: data.error || "Failed to publish update." });
        return;
      }
      setFeedback({
        ok: true,
        text:
          targetScope === "ALL"
            ? `Published v${version} globally for ALL desktop software users ✓`
            : `Published v${version} specifically for ${selectedStoreIds.length} store(s) ✓`,
      });
      await loadReleases();
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(rel: DesktopReleaseDTO) {
    await fetch("/api/admin/desktop-releases", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rel.id, isActive: !rel.isActive }),
    });
    await loadReleases();
  }

  function handleDelete(id: string) {
    setDeleteReleaseId(id);
  }

  async function confirmDeleteRelease() {
    if (!deleteReleaseId) return;
    setDeleting(true);
    try {
      await fetch(`/api/admin/desktop-releases?id=${encodeURIComponent(deleteReleaseId)}`, {
        method: "DELETE",
      });
      setDeleteReleaseId(null);
      await loadReleases();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <div className="font-extrabold text-sm">
              Remote Desktop Software Updates &amp; Per-Store Permission Sync
            </div>
            <p className="mt-0.5 text-emerald-900">
              Publish global updates for everyone or target a specific store/client only. Any
              module/permission change you save under <strong>Stores</strong> also pushes live to
              that store&apos;s Desktop App automatically within seconds!
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handlePublish}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 text-xs lg:col-span-5"
        >
          <div className="flex items-center gap-2 font-extrabold text-slate-900 text-sm">
            <Plus className="h-4 w-4 text-emerald-600" />
            Push Desktop Update Release
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-bold text-slate-600">New Version</label>
              <input
                required
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="1.0.1"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-bold outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-600">Target Audience</label>
              <select
                value={targetScope}
                onChange={(e) =>
                  setTargetScope(
                    e.target.value === "SPECIFIC_STORES" ? "SPECIFIC_STORES" : "ALL"
                  )
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold outline-none"
              >
                <option value="ALL">All Desktop Users (Global)</option>
                <option value="SPECIFIC_STORES">Particular Store(s) Only</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-bold text-slate-600">Update Title</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="New Billing Features & Bug Fixes"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="mb-1 block font-bold text-slate-600">
              Installer Setup URL (.exe)
            </label>
            <input
              required
              value={downloadUrl}
              onChange={(e) => setDownloadUrl(e.target.value)}
              placeholder="/downloads/BillBadshah-POS-Setup.exe"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-[11px] outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="mb-1 block font-bold text-slate-600">
              Release Notes (Shown in Desktop App Update Banner)
            </label>
            <textarea
              rows={3}
              value={releaseNotes}
              onChange={(e) => setReleaseNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 outline-none focus:border-emerald-500"
            />
          </div>

          {targetScope === "SPECIFIC_STORES" && (
            <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3">
              <div className="font-extrabold text-indigo-950">
                Select Target Store(s) ({selectedStoreIds.length} selected)
              </div>
              <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                {stores.map((s) => (
                  <label
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-indigo-100 bg-white px-2.5 py-1.5 cursor-pointer hover:border-indigo-400"
                  >
                    <span className="inline-flex items-center gap-2 font-semibold text-slate-800">
                      <input
                        type="checkbox"
                        checked={selectedStoreIds.includes(s.id)}
                        onChange={() => toggleStoreId(s.id)}
                        className="accent-indigo-600"
                      />
                      <span className="truncate">{s.name}</span>
                    </span>
                    <span className="text-[10px] text-slate-500">{s.phone}</span>
                  </label>
                ))}
              </div>
              <div>
                <label className="mb-1 block font-bold text-indigo-900">
                  Optional Target License Keys (comma separated)
                </label>
                <input
                  value={licenseKeysRaw}
                  onChange={(e) => setLicenseKeysRaw(e.target.value)}
                  placeholder="BBPOS-XXXX-YYYY..."
                  className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 font-mono text-[11px] outline-none"
                />
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={mandatory}
              onChange={(e) => setMandatory(e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
            Mark as Important / Recommended Update
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Publish Update to Desktop Apps
          </button>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs lg:col-span-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-extrabold text-slate-900 text-sm">
              <DownloadCloud className="h-4 w-4 text-emerald-600" />
              Published Desktop Releases ({releases.length})
            </div>
            <button
              type="button"
              onClick={() => void loadReleases()}
              className="rounded-lg border border-slate-200 px-3 py-1 font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Refresh
            </button>
          </div>

          {loading ? (
            <div className="py-10 text-center text-slate-400">Loading releases...</div>
          ) : releases.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-slate-400">
              No desktop update releases published yet. Publish one on the left!
            </div>
          ) : (
            <div className="space-y-2.5">
              {releases.map((rel) => {
                const targetNames = rel.targetStoreIds
                  .map((id) => stores.find((s) => s.id === id)?.name || id)
                  .slice(0, 4);
                return (
                  <div
                    key={rel.id}
                    className={`rounded-xl border p-3.5 space-y-2 ${
                      rel.isActive
                        ? "border-slate-200 bg-slate-50/70"
                        : "border-slate-200 bg-slate-100/70 opacity-65"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-extrabold text-emerald-400">
                            v{rel.version}
                          </span>
                          <span className="font-extrabold text-slate-900 text-sm">
                            {rel.title}
                          </span>
                          {rel.targetScope === "ALL" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              <Globe className="h-3 w-3" />
                              ALL USERS
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                              <StoreIcon className="h-3 w-3" />
                              TARGETED ({rel.targetStoreIds.length} stores
                              {rel.targetLicenseKeys.length > 0
                                ? `, ${rel.targetLicenseKeys.length} keys`
                                : ""}
                              )
                            </span>
                          )}
                          {rel.mandatory && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              Mandatory
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-[10.5px] text-slate-500">
                          {formatDateTime(rel.createdAt)} · URL:{" "}
                          <code className="text-slate-700">{rel.downloadUrl}</code>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggle(rel)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                            rel.isActive
                              ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                              : "bg-slate-200 text-slate-700 hover:bg-slate-300"
                          }`}
                        >
                          <Power className="h-3 w-3" />
                          {rel.isActive ? "Active" : "Paused"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(rel.id)}
                          className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Delete release"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {rel.releaseNotes && (
                      <div className="whitespace-pre-line rounded-lg bg-white p-2.5 text-[11px] text-slate-700 border border-slate-200/70">
                        {rel.releaseNotes}
                      </div>
                    )}

                    {rel.targetScope === "SPECIFIC_STORES" && targetNames.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 text-[10px] text-indigo-800 font-semibold">
                        <CheckCircle2 className="h-3 w-3 text-indigo-600" />
                        Target Stores: {targetNames.join(", ")}
                        {rel.targetStoreIds.length > targetNames.length
                          ? ` +${rel.targetStoreIds.length - targetNames.length} more`
                          : ""}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteReleaseId)}
        title="Delete Desktop Update Release?"
        message="Are you sure you want to delete this published desktop release? Clients will no longer see it for update."
        confirmLabel="Delete Release"
        busy={deleting}
        onCancel={() => {
          if (!deleting) setDeleteReleaseId(null);
        }}
        onConfirm={confirmDeleteRelease}
      />
    </div>
  );
}
