import { MessageCircle } from "lucide-react";
import { BRAND_CONFIG } from "@/lib/brand";

export function FloatingWhatsAppButton() {
  return (
    <a
      href={BRAND_CONFIG.whatsappDemoUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp for BillBadshah POS Demo"
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-3 text-xs font-extrabold text-slate-950 shadow-xl shadow-emerald-950/30 ring-2 ring-white/80 transition hover:scale-105 hover:bg-[#1ebe5d]"
    >
      <MessageCircle className="h-5 w-5 fill-slate-950/15" />
      <span>WhatsApp Demo</span>
    </a>
  );
}
