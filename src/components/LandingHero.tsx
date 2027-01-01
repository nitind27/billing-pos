import Link from "next/link";
import { Bricolage_Grotesque } from "next/font/google";
import {
  ArrowRight,
  Barcode,
  BellRing,
  ChefHat,
  FileSpreadsheet,
  Globe2,
  Layers,
  MapPin,
  MessageCircle,
  Mic,
  Monitor,
  Printer,
  QrCode,
  Scale,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  Users,
  WifiOff,
} from "lucide-react";
import { LandingAuthButtons } from "@/components/LandingAuthButtons";
import { LandingHeroRotator, LandingInteractiveShowcase } from "@/components/LandingInteractiveShowcase";
import { SeoCitySearchBar } from "@/components/SeoCitySearchBar";
import { SEO_CITIES } from "@/lib/seo-india";

const display = Bricolage_Grotesque({ subsets: ["latin"], display: "swap" });

const CAPABILITIES = [
  { icon: Mic, label: "AI Voice Billing" },
  { icon: Sparkles, label: "Smart Automation" },
  { icon: FileSpreadsheet, label: "GST & GSTR-1 Reports" },
  { icon: Barcode, label: "Barcode Scanner" },
  { icon: QrCode, label: "Direct UPI QR" },
  { icon: Printer, label: "Auto Thermal Print" },
  { icon: Scale, label: "Loose-Weight Billing" },
  { icon: BellRing, label: "Expiry Alerts" },
  { icon: TrendingUp, label: "Profit & Loss" },
  { icon: WifiOff, label: "Offline Mode" },
  { icon: MessageCircle, label: "WhatsApp Khata" },
  { icon: ChefHat, label: "Restaurant KOT" },
  { icon: Users, label: "Customer Panel" },
  { icon: ShieldCheck, label: "Staff Permissions" },
];

export function LandingHero() {
  const stats = [
    { icon: Layers, val: "16+", lbl: "Business modes" },
    { icon: Globe2, val: "36", lbl: "States & UTs" },
    { icon: MapPin, val: `${SEO_CITIES.length}+`, lbl: "Indian cities" },
    { icon: WifiOff, val: "100%", lbl: "Offline ready" },
  ];

  return (
    <section className="relative z-20 overflow-x-clip bg-[#030b08] text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="bb-aurora absolute -left-40 -top-40 h-[560px] w-[560px] rounded-full bg-emerald-500/20 blur-[120px]" />
        <div
          className="bb-aurora absolute -right-32 top-10 h-[460px] w-[460px] rounded-full bg-amber-400/10 blur-[120px]"
          style={{ animationDelay: "-6s" }}
        />
        <div className="absolute left-1/2 top-[45%] h-[420px] w-[800px] -translate-x-1/2 rounded-full bg-teal-500/10 blur-[140px]" />
        <div className="absolute inset-0 [background-image:linear-gradient(to_right,rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.035)_1px,transparent_1px)] [background-size:64px_64px] [mask-image:radial-gradient(ellipse_80%_50%_at_50%_0%,black,transparent)]" />
        <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-emerald-400/40 to-transparent" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 pb-5 pt-4 sm:px-6 lg:pb-6 lg:pt-5">
        <div className="grid items-center gap-4 lg:grid-cols-[1.2fr_0.8fr] lg:gap-8">
          <div className="bb-rise">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-300/25 bg-emerald-400/10 py-0.5 pl-1 pr-3 text-[11px] font-semibold text-emerald-100">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400 px-2 py-0.5 text-[10px] font-bold text-emerald-950">
                <Sparkles className="h-2.5 w-2.5" /> AI
              </span>
              Voice Billing &amp; Business Automation
            </div>

            <h1
              className={`${display.className} mt-2.5 text-[2rem] font-extrabold leading-[1.04] tracking-[-0.03em] sm:text-[2.65rem] xl:text-[3.1rem]`}
            >
              Just speak.{" "}
              <span className="bb-gradient-text">AI runs your billing.</span>
            </h1>
          </div>

          <div className="bb-rise lg:border-l lg:border-white/10 lg:pl-6" style={{ animationDelay: "100ms" }}>
            <p className="text-[13.5px] leading-relaxed text-white/75 sm:text-sm">
              BillBadshah is India&apos;s AI-powered GST POS. Create bills by{" "}
              <strong className="font-semibold text-white">voice in Hindi or Hinglish</strong>, let{" "}
              <strong className="font-semibold text-white">automation</strong> watch your stock, expiry and profit,
              and collect UPI with auto-printed receipts —{" "}
              <strong className="font-semibold text-emerald-300">even without internet</strong>.
            </p>
          </div>
        </div>

        <div
          className="bb-rise mt-3.5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
          style={{ animationDelay: "160ms" }}
        >
          <LandingAuthButtons variant="hero" align="left" />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 lg:flex-col lg:items-end">
            <LandingHeroRotator />
            <span className="inline-flex items-center gap-3 text-[11px] font-medium text-white/45">
              <span className="inline-flex items-center gap-1"><Monitor className="h-3 w-3" /> Windows</span>
              <span className="inline-flex items-center gap-1"><Globe2 className="h-3 w-3" /> Web</span>
              <span className="inline-flex items-center gap-1"><Smartphone className="h-3 w-3" /> Android</span>
            </span>
          </div>
        </div>

        <div className="bb-rise mt-4 lg:mt-5" style={{ animationDelay: "240ms" }}>
          <LandingInteractiveShowcase />
        </div>
      </div>

      <div className="bb-marquee-wrap relative overflow-hidden border-y border-white/[0.07] bg-white/[0.02] py-2.5 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
        <div className="bb-marquee flex w-max">
          {[0, 1].map((copy) => (
            <ul key={copy} aria-hidden={copy === 1} className="flex shrink-0 items-center gap-7 pr-7">
              {CAPABILITIES.map(({ icon: Icon, label }) => (
                <li key={label} className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-white/70">
                  <Icon className="h-3.5 w-3.5 text-emerald-300" />
                  {label}
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>

      <div className="relative z-40 mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:py-6">
        <div className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:gap-8">
          <div className="space-y-3">
            <div>
              <h2 className={`${display.className} text-xl font-bold tracking-tight sm:text-2xl`}>
                Find BillBadshah for your city &amp; business
              </h2>
              <p className="mt-1 text-xs text-white/55">
                Search any Indian city, state or business category to see a setup made for you.
              </p>
            </div>
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2 sm:grid-cols-4">
              {stats.map(({ icon: Icon, val, lbl }) => (
                <div key={lbl} className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-2.5 py-2">
                  <Icon className="h-4 w-4 shrink-0 text-emerald-300" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold leading-none tabular-nums">{val}</div>
                    <div className="mt-0.5 truncate text-[10px] text-white/50">{lbl}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-white/[0.02] p-3.5 sm:p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-300">
                Pan-India directory
              </span>
              <Link
                href="/billing-software"
                className="inline-flex items-center gap-1 text-xs font-semibold text-white/70 transition hover:text-emerald-300"
              >
                Explore all locations <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <SeoCitySearchBar />
          </div>
        </div>
      </div>
    </section>
  );
}
