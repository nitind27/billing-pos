import Link from "next/link";
import { Lock, ArrowLeft } from "lucide-react";

interface ModuleDisabledCardProps {
  moduleName: string;
  categoryName: string;
}

export function ModuleDisabledCard({
  moduleName,
  categoryName,
}: ModuleDisabledCardProps) {
  return (
    <div className="flex h-full items-center justify-center bg-slate-50 p-6">
      <div className="max-w-md rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-extrabold text-slate-900">
          {moduleName} Not Enabled
        </h1>
        <p className="text-xs leading-relaxed text-slate-500">
          This module is turned off for{" "}
          <strong className="text-slate-700">{categoryName}</strong>. Your Super
          Admin can enable or customize panel modules from{" "}
          <strong>Super Admin → Categories</strong>.
        </p>
        <div className="pt-2">
          <Link
            href="/pos"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
