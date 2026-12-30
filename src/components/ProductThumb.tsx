"use client";

import { useState } from "react";
import { Package } from "lucide-react";

interface ProductThumbProps {
  src?: string | null;
  alt: string;
  sizeClass?: string;
  roundedClass?: string;
  fitClass?: string;
}

export function ProductThumb({
  src,
  alt,
  sizeClass = "h-10 w-10",
  roundedClass = "rounded-lg",
  fitClass = "object-contain p-0.5",
}: ProductThumbProps) {
  const cleanSrc = typeof src === "string" ? src.trim() : "";
  if (!cleanSrc) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center border border-slate-200 bg-slate-100 text-slate-400 ${sizeClass} ${roundedClass}`}
        aria-label={alt}
      >
        <Package className="h-4 w-4" />
      </div>
    );
  }

  return (
    <ProductThumbInner
      key={cleanSrc}
      src={cleanSrc}
      alt={alt}
      sizeClass={sizeClass}
      roundedClass={roundedClass}
      fitClass={fitClass}
    />
  );
}

function ProductThumbInner({
  src,
  alt,
  sizeClass,
  roundedClass,
  fitClass,
}: {
  src: string;
  alt: string;
  sizeClass: string;
  roundedClass: string;
  fitClass: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center border border-slate-200 bg-slate-100 text-slate-400 ${sizeClass} ${roundedClass}`}
        aria-label={alt}
      >
        <Package className="h-4 w-4" />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`shrink-0 border border-slate-200 bg-white ${fitClass} ${sizeClass} ${roundedClass}`}
    />
  );
}
