"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, MonitorPlay } from "lucide-react";
import { SEO_CATEGORIES } from "@/lib/seo-india";
import { resolveCategoryDemo } from "@/lib/category-demos";
import { CategoryPos3DShowcase } from "@/components/CategoryPos3DShowcase";

export function CategoriesInteractiveHub() {
  const [activeSlug, setActiveSlug] = useState<string>(SEO_CATEGORIES[3].slug);
  const stageRef = useRef<HTMLDivElement>(null);

  function activateCategoryDemo(slug: string, shouldScroll: boolean) {
    setActiveSlug(slug);
    if (shouldScroll) {
      stageRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  return (
    <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
            Click Any Category Card to Run Its Live PC + Mobile POS Demo
          </span>
          <h2 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Specialized Billing Solutions Across 16+ Categories
          </h2>
          <p className="mt-1 max-w-2xl text-xs sm:text-sm text-slate-600">
            Neeche kisi bhi industry card ko ON karein — upar PC Monitor, Mobile App aur 80mm POS
            Printer par usi category ka real booking, menu/stock, billing aur payment demo chalne lagega.
          </p>
        </div>
        <Link
          href="/billing-software"
          className="text-xs font-bold text-emerald-700 hover:underline"
        >
          View Complete Pan-India Directory →
        </Link>
      </div>

      {/* Live 3D PC + Mobile + Thermal POS Stage */}
      <div ref={stageRef} className="scroll-mt-20">
        <CategoryPos3DShowcase
          categorySlug={activeSlug}
          onSelectCategory={(slug) => setActiveSlug(slug)}
          showCategorySwitcher
        />
      </div>

      {/* Interactive 16+ Category Cards — Click card to load its exact UI in PC Display above */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {SEO_CATEGORIES.map((cat) => {
          const demo = resolveCategoryDemo(cat.slug);
          const isSelected = cat.slug === activeSlug;
          return (
            <div
              key={cat.slug}
              role="button"
              tabIndex={0}
              onClick={() => activateCategoryDemo(cat.slug, true)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  activateCategoryDemo(cat.slug, true);
                }
              }}
              className={`group flex cursor-pointer flex-col justify-between rounded-2xl border p-4 sm:p-5 text-left transition ${
                isSelected
                  ? "border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-500/20 shadow-md"
                  : "border-slate-200 bg-white shadow-xs hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      isSelected
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-900 text-white"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected ? "animate-pulse bg-white" : ""
                      }`}
                      style={isSelected ? undefined : { backgroundColor: demo.accent }}
                    />
                    {isSelected ? "LIVE ON PC DISPLAY" : "Turn On 3D Demo"}
                  </span>
                  <MonitorPlay
                    className={`h-4 w-4 shrink-0 ${
                      isSelected ? "text-emerald-600" : "text-slate-400 group-hover:text-emerald-600"
                    }`}
                  />
                </div>
                <h3
                  className={`mt-3 text-base font-extrabold ${
                    isSelected
                      ? "text-emerald-800"
                      : "text-slate-900 group-hover:text-emerald-700"
                  }`}
                >
                  {cat.shortName}
                </h3>
                <div className="mt-0.5 text-[10.5px] font-bold text-emerald-700">
                  {demo.badgeText}
                </div>
                <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-600">
                  {cat.description}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap gap-1">
                  {cat.searchAliases.slice(0, 2).map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
                <Link
                  href={`/billing-software/${cat.slug}`}
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[10.5px] font-extrabold text-slate-800 hover:bg-emerald-600 hover:text-white"
                >
                  Full Page <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
