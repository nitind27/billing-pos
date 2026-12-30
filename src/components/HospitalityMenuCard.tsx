"use client";

import { Minus, Plus, PlusCircle, UtensilsCrossed } from "lucide-react";
import type { ProductDTO } from "@/types/pos";
import { formatINR } from "@/lib/format";

function getFoodTypeMeta(color?: string | null) {
  const c = (color ?? "").trim().toLowerCase();
  if (c.includes("non")) {
    return {
      border: "border-red-600",
      dot: "bg-red-600",
      bg: "bg-red-50",
      label: "Non-Veg",
    };
  }
  if (c.includes("egg")) {
    return {
      border: "border-amber-600",
      dot: "bg-amber-600",
      bg: "bg-amber-50",
      label: "Egg",
    };
  }
  return {
    border: "border-emerald-700",
    dot: "bg-emerald-700",
    bg: "bg-emerald-50",
    label: "Veg",
  };
}

interface HospitalityMenuCardProps {
  product: ProductDTO;
  qtyInCart: number;
  variant: "grid" | "row";
  isWeightRow?: boolean;
  onAdd: () => void;
  onIncrement: () => void;
  onDecrement: () => void;
  onOpenWeight?: () => void;
}

export function HospitalityMenuCard({
  product,
  qtyInCart,
  variant,
  isWeightRow = false,
  onAdd,
  onIncrement,
  onDecrement,
  onOpenWeight,
}: HospitalityMenuCardProps) {
  const food = getFoodTypeMeta(product.color);
  const subLabel = product.packSize
    ? `${product.category} · ${product.packSize}`
    : product.category;

  if (variant === "row") {
    return (
      <div
        onClick={onAdd}
        className={`flex items-center gap-3 rounded-2xl border bg-white p-2.5 shadow-xs transition cursor-pointer ${
          qtyInCart > 0
            ? "border-orange-500 ring-1 ring-orange-200 bg-orange-50/20"
            : "border-slate-200 hover:border-orange-300 hover:shadow-sm"
        }`}
      >
        {/* Clean Rounded Dish Photo */}
        <div className="relative h-14 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-100 bg-slate-50">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.imageUrl}
              alt={product.name}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-slate-400">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
          )}
          {product.shortcode && (
            <span className="absolute top-1 left-1 rounded bg-slate-950/85 px-1 py-0.2 font-mono text-[8.5px] font-bold text-amber-300">
              #{product.shortcode}
            </span>
          )}
        </div>

        {/* Dish Title + Veg/Non-Veg + Price */}
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13.5px] font-extrabold text-slate-900">
            {product.name}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5">
            <span
              title={food.label}
              className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border ${food.border} ${food.bg}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${food.dot}`} />
            </span>
            <span className="truncate text-[11px] font-semibold text-slate-500">
              {subLabel}
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-sm font-black tabular-nums text-emerald-700">
              {formatINR(product.sellingPrice)}
            </span>
            {product.mrp > product.sellingPrice && (
              <span className="text-[10px] text-slate-400 line-through tabular-nums">
                {formatINR(product.mrp)}
              </span>
            )}
          </div>
        </div>

        {/* Right Controls */}
        <div
          className="flex shrink-0 items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {isWeightRow && onOpenWeight && (
            <button
              type="button"
              onClick={onOpenWeight}
              className="rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[10.5px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              ₹/g
            </button>
          )}
          {qtyInCart > 0 ? (
            <div className="inline-flex h-8 items-center rounded-full bg-orange-500 px-1 text-white shadow-xs">
              <button
                type="button"
                onClick={onDecrement}
                className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-orange-600 cursor-pointer"
                aria-label="Decrease quantity"
              >
                <Minus className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
              <span className="min-w-5 px-1 text-center text-xs font-black tabular-nums">
                {qtyInCart}
              </span>
              <button
                type="button"
                onClick={onIncrement}
                className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-orange-600 cursor-pointer"
                aria-label="Increase quantity"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onAdd}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-orange-500 px-3 text-xs font-extrabold text-white shadow-xs hover:bg-orange-600 active:scale-95 cursor-pointer"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Add
            </button>
          )}
        </div>
      </div>
    );
  }

  // Grid Card (Screenshot Style: Dish Photo -> Title -> Food Dot + Category -> Price + Orange Add Pill)
  return (
    <div
      onClick={onAdd}
      className={`group flex flex-col rounded-2xl border bg-white p-2 shadow-xs transition cursor-pointer ${
        qtyInCart > 0
          ? "border-orange-500 ring-2 ring-orange-100"
          : "border-slate-200 hover:border-orange-300 hover:shadow-md"
      }`}
    >
      {/* Full-width Rounded Food Photo */}
      <div className="relative h-28 w-full overflow-hidden rounded-xl border border-slate-100 bg-slate-50">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-slate-300">
            <UtensilsCrossed className="h-7 w-7" />
          </div>
        )}
        {product.shortcode && (
          <span className="absolute top-1.5 left-1.5 rounded-md bg-slate-950/85 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-amber-300">
            #{product.shortcode}
          </span>
        )}
      </div>

      {/* Tight Info Body */}
      <div className="mt-2 px-0.5">
        <h3 className="truncate text-[13px] font-extrabold text-slate-900">
          {product.name}
        </h3>
        <div className="mt-0.5 flex items-center gap-1.5">
          <span
            title={food.label}
            className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border ${food.border} ${food.bg}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${food.dot}`} />
          </span>
          <span className="truncate text-[11px] font-semibold text-slate-500">
            {subLabel}
          </span>
        </div>
      </div>

      {/* Price + Orange Add Pill Row (Zero Empty Space) */}
      <div
        className="mt-2.5 flex items-center justify-between gap-1 px-0.5 pb-0.5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <div className="truncate text-sm font-black tabular-nums text-emerald-700">
            {formatINR(product.sellingPrice)}
          </div>
          {product.mrp > product.sellingPrice && (
            <div className="text-[9.5px] text-slate-400 line-through tabular-nums">
              {formatINR(product.mrp)}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {isWeightRow && onOpenWeight && qtyInCart <= 0 && (
            <button
              type="button"
              onClick={onOpenWeight}
              className="rounded-lg border border-amber-300 bg-amber-50 px-1.5 py-1 text-[10px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              ₹/g
            </button>
          )}
          {qtyInCart > 0 ? (
            <div className="inline-flex h-7 items-center rounded-full bg-orange-500 px-0.5 text-white shadow-xs">
              <button
                type="button"
                onClick={onDecrement}
                className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-orange-600 cursor-pointer"
                aria-label="Decrease quantity"
              >
                <Minus className="h-3 w-3 stroke-[2.6]" />
              </button>
              <span className="min-w-4 px-1 text-center text-[11.5px] font-black tabular-nums">
                {qtyInCart}
              </span>
              <button
                type="button"
                onClick={onIncrement}
                className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-orange-600 cursor-pointer"
                aria-label="Increase quantity"
              >
                <Plus className="h-3 w-3 stroke-[2.6]" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onAdd}
              className="inline-flex h-7 items-center gap-1 rounded-full bg-orange-500 px-2.5 text-[11.5px] font-extrabold text-white shadow-xs hover:bg-orange-600 active:scale-95 cursor-pointer"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Add
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
