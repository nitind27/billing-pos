import { BRAND_CONFIG } from "@/lib/brand";

export function WhatsAppIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M16 3C8.82 3 3 8.71 3 15.75c0 2.52.75 4.95 2.16 7.04L3.75 28.5l5.95-1.53A13.1 13.1 0 0 0 16 28.5c7.18 0 13-5.71 13-12.75S23.18 3 16 3Zm0 23.22c-2.06 0-4.08-.58-5.82-1.67l-.42-.26-3.53.91.94-3.4-.28-.44A10.42 10.42 0 0 1 5.3 15.75C5.3 9.96 10.1 5.26 16 5.26s10.7 4.7 10.7 10.49c0 5.78-4.8 10.47-10.7 10.47Z"
        fill="currentColor"
      />
      <path
        d="M21.86 18.67c-.32-.16-1.9-.93-2.19-1.03-.3-.11-.51-.16-.72.16-.22.32-.83 1.03-1.02 1.24-.19.21-.38.24-.7.08-.32-.16-1.36-.49-2.6-1.57-.96-.84-1.61-1.88-1.8-2.19-.18-.32-.02-.49.14-.65.15-.14.32-.37.48-.55.16-.19.22-.32.32-.53.11-.21.05-.4-.03-.55-.08-.16-.72-1.72-.99-2.35-.26-.62-.53-.54-.72-.55h-.62c-.21 0-.56.08-.85.4-.3.32-1.13 1.08-1.13 2.64 0 1.56 1.15 3.06 1.32 3.27.16.21 2.27 3.4 5.51 4.77.77.33 1.37.52 1.84.67.77.24 1.48.21 2.04.13.62-.09 1.9-.76 2.17-1.5.27-.74.27-1.37.19-1.5-.08-.14-.3-.22-.62-.38Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function FloatingWhatsAppButton() {
  return (
    <a
      href={BRAND_CONFIG.whatsappDemoUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp for BillBadshah POS Live Demo"
      className="group fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#16A34A] to-[#128C7E] py-2 pl-2.5 pr-4 text-white shadow-xl shadow-emerald-950/30 ring-2 ring-white/90 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-2xl"
    >
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#16A34A] shadow-xs transition-transform group-hover:scale-105">
        <WhatsAppIcon className="h-5 w-5" />
        <span
          className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-400"
          aria-hidden="true"
        />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-100">
          Live Help &amp; Demo
        </span>
        <span className="text-xs font-extrabold tracking-tight text-white">
          WhatsApp Demo
        </span>
      </span>
    </a>
  );
}
