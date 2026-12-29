"use client";

import { useMemo, useState } from "react";
import { ChefHat, Plus, Trash2 } from "lucide-react";
import type { RecipeIngredientDTO } from "@/types/pos";
import { formatINR } from "@/lib/format";
import { ConfirmModal } from "@/components/ConfirmModal";

interface SimpleProd {
  id: string;
  name: string;
  unit: string;
  stockQty: number;
  costPrice: number;
  sellingPrice: number;
  isRawMaterial: boolean;
  category: string;
}

interface RecipesClientProps {
  initialRecipes: RecipeIngredientDTO[];
  products: SimpleProd[];
}

export function RecipesClient({ initialRecipes, products }: RecipesClientProps) {
  const [recipes, setRecipes] = useState<RecipeIngredientDTO[]>(initialRecipes);
  const [finishedId, setFinishedId] = useState(products[0]?.id ?? "");
  const [rawId, setRawId] = useState(products[1]?.id ?? products[0]?.id ?? "");
  const [rawQty, setRawQty] = useState("0.2");
  const [unit, setUnit] = useState("kg");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RecipeIngredientDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const groupedByDish = useMemo(() => {
    const map = new Map<string, { dishName: string; sellPrice: number; items: RecipeIngredientDTO[]; totalCost: number }>();
    const prodMap = new Map(products.map((p) => [p.id, p]));
    for (const r of recipes) {
      const dish = prodMap.get(r.finishedProductId);
      const cur = map.get(r.finishedProductId) ?? {
        dishName: r.finishedProductName || dish?.name || "Item",
        sellPrice: dish?.sellingPrice ?? 0,
        items: [],
        totalCost: 0,
      };
      cur.items.push(r);
      cur.totalCost += r.rawQtyPerUnit * (r.rawCostPrice ?? 0);
      map.set(r.finishedProductId, cur);
    }
    return [...map.entries()];
  }, [recipes, products]);

  async function refresh() {
    const res = await fetch("/api/pos/recipes");
    if (res.ok) {
      const data = await res.json();
      setRecipes(data.recipes ?? []);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/pos/recipes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          finishedProductId: finishedId,
          rawProductId: rawId,
          rawQtyPerUnit: Number(rawQty) || 0.1,
          unit,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setMsg("Recipe ingredient mapped! Raw stock will auto-deduct on every sale.");
        await refresh();
      } else {
        setMsg(data.error || "Failed to save recipe.");
      }
    } finally {
      setSaving(false);
    }
  }

  function handleDelete(r: RecipeIngredientDTO) {
    setDeleteTarget(r);
  }

  async function confirmDeleteRecipe() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await fetch(`/api/pos/recipes?id=${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
      });
      setDeleteTarget(null);
      await refresh();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto bg-slate-50 p-4 sm:p-6 space-y-5">
      <div className="rounded-2xl bg-slate-900 p-5 text-white">
        <h1 className="flex items-center gap-2 text-lg font-extrabold">
          <ChefHat className="h-5 w-5 text-emerald-400" />
          Recipes &amp; Raw Material Auto-Deduction
        </h1>
        <p className="text-xs text-slate-300">
          Map finished dishes or combo packs to raw ingredients — every sale automatically deducts raw material stock &amp; tracks food cost margin.
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          {msg}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs text-xs md:grid-cols-5"
      >
        <div>
          <label className="mb-1 block font-bold text-slate-600">Finished Item / Dish</label>
          <select
            value={finishedId}
            onChange={(e) => setFinishedId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({formatINR(p.sellingPrice)})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block font-bold text-slate-600">Raw Ingredient</label>
          <select
            value={rawId}
            onChange={(e) => setRawId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (Stock: {p.stockQty} {p.unit})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block font-bold text-slate-600">Qty Used / 1 Unit Sold</label>
          <input
            type="number"
            step="0.001"
            value={rawQty}
            onChange={(e) => setRawQty(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2"
          />
        </div>
        <div>
          <label className="mb-1 block font-bold text-slate-600">Unit</label>
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2"
          >
            <option value="kg">kg</option>
            <option value="gm">gm</option>
            <option value="ltr">ltr</option>
            <option value="ml">ml</option>
            <option value="pcs">pcs</option>
          </select>
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Map Ingredient
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {groupedByDish.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
            No recipes mapped yet. Select a finished item + raw material above to enable automatic consumption deduction.
          </div>
        ) : (
          groupedByDish.map(([fid, group]) => {
            const margin =
              group.sellPrice > 0
                ? Math.round(((group.sellPrice - group.totalCost) / group.sellPrice) * 100)
                : 0;
            return (
              <div
                key={fid}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs text-xs space-y-2.5"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      {group.dishName}
                    </h3>
                    <span className="text-[11px] text-slate-500">
                      Sell: {formatINR(group.sellPrice)} · Est. Food Cost:{" "}
                      {formatINR(group.totalCost)}
                    </span>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                    {margin}% Margin
                  </span>
                </div>
                {group.items.map((r) => (
                  <div key={r.id} className="flex items-center justify-between">
                    <span>
                      {r.rawProductName} —{" "}
                      <strong>
                        {r.rawQtyPerUnit} {r.unit}
                      </strong>{" "}
                      <span className="text-slate-400">
                        (In Stock: {r.rawStockQty})
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(r)}
                      className="text-rose-500 hover:text-rose-700 cursor-pointer"
                      title="Remove Ingredient"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            );
          })
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove Ingredient from Recipe?"
        message={
          deleteTarget
            ? `Remove "${deleteTarget.rawProductName}" from "${deleteTarget.finishedProductName}" recipe?`
            : ""
        }
        confirmLabel="Remove"
        busy={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={confirmDeleteRecipe}
      />
    </div>
  );
}
