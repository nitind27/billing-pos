"use client";

import { ArrowLeftRight, Pencil, User, UtensilsCrossed } from "lucide-react";
import type { DiningTableDTO, KitchenOrderDTO } from "@/types/pos";
import { formatINR } from "@/lib/format";

interface HospitalityTableCard3DProps {
  table: DiningTableDTO;
  kots: KitchenOrderDTO[];
  usedSeats: number;
  canManage: boolean;
  onSelect: () => void;
  onEdit?: () => void;
  onTransfer?: () => void;
}

export function HospitalityTableCard3D({
  table,
  kots,
  usedSeats,
  canManage,
  onSelect,
  onEdit,
  onTransfer,
}: HospitalityTableCard3DProps) {
  const isBusy = table.status !== "VACANT" && kots.length > 0;
  const hasReady = kots.some((k) => k.status === "READY");
  const isMerged = kots.some((k) => (k.tableName ?? "").includes("+"));
  const cap = table.capacity > 0 ? table.capacity : 4;
  const filledCount = isBusy ? Math.min(cap, Math.max(1, usedSeats)) : 0;
  const freeCount = Math.max(0, cap - filledCount);
  const combinedTotal = kots.reduce((s, k) => s + k.totalAmount, 0);

  const totalSlots = Math.min(Math.max(cap, 2), 10);
  const topSeats = Math.ceil(totalSlots / 2);
  const bottomSeats = totalSlots - topSeats;

  const statusTone = hasReady
    ? {
        border: "border-emerald-400/70 hover:border-emerald-500",
        cardBg: "bg-gradient-to-br from-white to-emerald-50/70",
        badgeBg: "bg-emerald-100 text-emerald-800",
        dotBg: "bg-emerald-500",
        tableTop:
          "bg-gradient-to-br from-emerald-500 to-teal-700 border-b-[4px] border-emerald-950/60 shadow-[0_8px_16px_-4px_rgba(16,185,129,0.4)]",
        chairFilled:
          "bg-emerald-500 border-white text-white shadow-[0_2px_8px_rgba(16,185,129,0.5)]",
        chairBackFilled: "bg-emerald-800",
        footerBg: "bg-emerald-50/90 text-emerald-900",
        label: isMerged ? "Merged" : "Ready",
      }
    : isBusy
    ? {
        border: "border-orange-400/70 hover:border-orange-500",
        cardBg: "bg-gradient-to-br from-white to-orange-50/70",
        badgeBg: "bg-orange-100 text-orange-900",
        dotBg: "bg-orange-500",
        tableTop:
          "bg-gradient-to-br from-orange-500 to-amber-700 border-b-[4px] border-orange-950/60 shadow-[0_8px_16px_-4px_rgba(234,88,12,0.38)]",
        chairFilled:
          "bg-orange-500 border-white text-white shadow-[0_2px_8px_rgba(234,88,12,0.45)]",
        chairBackFilled: "bg-orange-900",
        footerBg: "bg-orange-50/95 text-orange-950",
        label: isMerged
          ? "Merged"
          : kots.length > 1
          ? `${kots.length} Parties`
          : "Occupied",
      }
    : {
        border: "border-slate-200 hover:border-teal-500",
        cardBg: "bg-gradient-to-br from-white to-slate-50/80",
        badgeBg: "bg-teal-50 text-teal-800",
        dotBg: "bg-teal-500",
        tableTop:
          "bg-gradient-to-br from-slate-800 to-slate-950 border-b-[4px] border-black shadow-[0_8px_14px_-5px_rgba(15,23,42,0.35)]",
        chairFilled: "bg-teal-500 border-white text-white",
        chairBackFilled: "bg-teal-800",
        footerBg: "bg-slate-100/90 text-slate-700",
        label: `Free (${freeCount})`,
      };

  const renderChair = (seatIdx: number, isTop: boolean) => {
    const filled = seatIdx < filledCount;
    const backrest = (
      <span
        className={`block h-[3px] w-4 rounded-full transition-colors ${
          filled ? statusTone.chairBackFilled : "bg-slate-300"
        }`}
      />
    );
    const cushion = (
      <span
        className={`flex h-[12px] w-4 items-center justify-center rounded-[4px] border transition-all ${
          filled
            ? `${statusTone.chairFilled} ${isBusy ? "animate-pulse" : ""}`
            : "border-slate-300 bg-slate-200/90"
        }`}
      >
        {filled && <User className="h-2 w-2 stroke-[2.6]" />}
      </span>
    );

    return (
      <div
        key={`${isTop ? "t" : "b"}-${seatIdx}`}
        title={filled ? "Occupied Seat" : "Available Seat"}
        className="flex flex-col items-center gap-[1.5px]"
      >
        {isTop ? (
          <>
            {backrest}
            {cushion}
          </>
        ) : (
          <>
            {cushion}
            {backrest}
          </>
        )}
      </div>
    );
  };

  return (
    <div
      onClick={onSelect}
      className={`group relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border p-2.5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md cursor-pointer ${statusTone.border} ${statusTone.cardBg}`}
    >
      {/* Top Status Strip */}
      <div className="flex items-center justify-between gap-1">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${statusTone.badgeBg}`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${statusTone.dotBg} ${
              isBusy ? "animate-ping" : ""
            }`}
          />
          {statusTone.label}
        </span>

        <div className="flex items-center gap-1">
          <span className="text-[10.5px] font-black tabular-nums text-slate-600">
            {filledCount}/{cap}
          </span>
          {canManage && onEdit && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
              title="Edit or Delete Table"
              className="flex h-6 w-6 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <Pencil className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* 3D Perspective Dining Table + Individual Seats */}
      <div className="my-1.5 flex w-full flex-col items-center justify-center overflow-hidden py-0.5">
        <div
          className="flex max-w-full flex-col items-center gap-1 transition-transform duration-300 group-hover:scale-[1.03]"
          style={{
            transform: "perspective(420px) rotateX(20deg)",
            transformStyle: "preserve-3d",
          }}
        >
          {/* Top Chairs */}
          <div className="flex max-w-full flex-wrap items-center justify-center gap-1">
            {Array.from({ length: topSeats }, (_, i) => renderChair(i, true))}
          </div>

          {/* 3D Tabletop */}
          <div
            className={`flex h-9 max-w-full items-center justify-center gap-1.5 rounded-xl px-2.5 text-white ring-1 ring-white/25 transition-all ${
              totalSlots >= 6 ? "min-w-[88px] sm:min-w-[106px]" : "min-w-[78px] sm:min-w-[88px]"
            } ${statusTone.tableTop}`}
          >
            <UtensilsCrossed className="h-3.5 w-3.5 shrink-0 opacity-90" />
            <span className="truncate text-[11.5px] sm:text-xs font-black tracking-wide">
              {table.tableName}
            </span>
          </div>

          {/* Bottom Chairs */}
          {bottomSeats > 0 && (
            <div className="flex max-w-full flex-wrap items-center justify-center gap-1">
              {Array.from({ length: bottomSeats }, (_, j) =>
                renderChair(topSeats + j, false)
              )}
            </div>
          )}
        </div>
      </div>

      {/* Compact Bottom Footer */}
      {isBusy ? (
        <div
          className={`flex items-center justify-between gap-1.5 rounded-xl px-2 py-1.5 text-[10.5px] ${statusTone.footerBg}`}
        >
          <span className="min-w-0 flex-1 truncate font-extrabold">
            {kots.length > 1
              ? `${kots.length} parties · ${kots[0].customerName || kots[0].kotNo}`
              : kots[0].customerName || kots[0].kotNo}
          </span>
          <span className="shrink-0 font-black tabular-nums text-emerald-700">
            {formatINR(combinedTotal)}
          </span>
          {onTransfer && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTransfer();
              }}
              title="Transfer Table"
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-orange-300 bg-white text-orange-800 hover:bg-orange-100 cursor-pointer"
            >
              <ArrowLeftRight className="h-2.5 w-2.5" />
            </button>
          )}
        </div>
      ) : (
        <div
          className={`flex items-center justify-between rounded-xl px-2 py-1.5 text-[10.5px] font-bold ${statusTone.footerBg}`}
        >
          <span className="truncate text-slate-600">{table.areaName}</span>
          <span className="shrink-0 font-extrabold text-teal-700">
            + Book ({freeCount})
          </span>
        </div>
      )}
    </div>
  );
}
