"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BellRing,
  Boxes,
  BrainCircuit,
  CalendarClock,
  Check,
  ChefHat,
  CloudUpload,
  Database,
  Languages,
  MessageCircle,
  Mic,
  Monitor,
  PackageSearch,
  Pause,
  Play,
  Printer,
  QrCode,
  ReceiptText,
  RotateCcw,
  ScanBarcode,
  Smartphone,
  Sparkles,
  Star,
  TrendingUp,
  Users,
  Wallet,
  Wifi,
  WifiOff,
  Zap,
  type LucideIcon,
} from "lucide-react";

const TICK_MS = 100;

type FeatureId = "voice" | "stock" | "upi" | "scan" | "offline" | "connect";

interface Feature {
  id: FeatureId;
  icon: LucideIcon;
  title: string;
  short: string;
  kicker: string;
  headline: string;
  description: string;
  points: string[];
  duration: number;
  accent: string;
}

const FEATURES: Feature[] = [
  {
    id: "voice",
    icon: Mic,
    title: "AI Voice Billing",
    short: "Speak items, GST & payment",
    kicker: "Hands-free checkout",
    headline: "Say it once. The bill builds itself.",
    description:
      "Speak naturally in Hindi or Hinglish. BillBadshah matches your catalog, sets quantity, GST, discount and payment mode.",
    points: ["Hindi & Hinglish", "Loose weight in ₹ or grams", "Voice GST, discount & payment"],
    duration: 150,
    accent: "#34d399",
  },
  {
    id: "stock",
    icon: BrainCircuit,
    title: "AI Stock & Profit",
    short: "Expiry, reorder & P&L",
    kicker: "Business automation",
    headline: "Your store tells you what to fix next.",
    description:
      "Expiry radar, suggested reorder quantities and dead-stock capital are calculated for you, alongside live profit trends.",
    points: ["25-day expiry alerts", "Auto reorder budget", "Product-wise profit"],
    duration: 90,
    accent: "#fbbf24",
  },
  {
    id: "upi",
    icon: QrCode,
    title: "UPI QR & Auto Print",
    short: "Paid → printed instantly",
    kicker: "Zero-touch payments",
    headline: "Customer pays. The bill prints itself.",
    description:
      "An exact-amount UPI QR sends money straight to your own bank. Once paid, the thermal or A4 GST invoice prints automatically.",
    points: ["Your own UPI ID", "Auto printer detection", "58mm, 80mm & A4 GST"],
    duration: 90,
    accent: "#38bdf8",
  },
  {
    id: "scan",
    icon: ScanBarcode,
    title: "Phone Barcode Scanner",
    short: "Any phone becomes a scanner",
    kicker: "Wireless scanning",
    headline: "Scan on your phone. It lands on the counter.",
    description:
      "Pair any Android phone once and use its camera as a live barcode scanner. Generate and print your own EAN-13 labels too.",
    points: ["One-time pairing", "Real-time cart sync", "EAN-13 label printing"],
    duration: 90,
    accent: "#a78bfa",
  },
  {
    id: "offline",
    icon: WifiOff,
    title: "Offline + Auto Sync",
    short: "Billing never stops",
    kicker: "Always-on counter",
    headline: "Internet down? Keep billing anyway.",
    description:
      "Bills and stock changes are stored locally on your device and sync to the cloud automatically when the connection returns.",
    points: ["Local SQLite storage", "Background auto sync", "Windows, Web & Android"],
    duration: 90,
    accent: "#2dd4bf",
  },
  {
    id: "connect",
    icon: Users,
    title: "Khata, KOT & Customers",
    short: "Reminders, kitchen & user panel",
    kicker: "Connected business",
    headline: "Customers, kitchen and dues stay in sync.",
    description:
      "Send WhatsApp Udhaar reminders, run live kitchen tickets, and give customers their own panel for orders, bills and loyalty.",
    points: ["WhatsApp due reminders", "Live KOT & tables", "Customer User Panel"],
    duration: 90,
    accent: "#fb7185",
  },
];

const inr = (n: number) => {
  const s = Math.round(n).toString();
  if (s.length <= 3) return `₹${s}`;
  return `₹${s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${s.slice(-3)}`;
};

export function LandingInteractiveShowcase() {
  const [state, setState] = useState({ index: 0, tick: 0 });
  const [playing, setPlaying] = useState(true);
  const [autoplay, setAutoplay] = useState(true);
  const [visible, setVisible] = useState(true);
  const [reduced, setReduced] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      threshold: 0.15,
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !visible || reduced) return;
    const id = window.setInterval(() => {
      setState((prev) => {
        const next = prev.tick + 1;
        if (next < FEATURES[prev.index].duration) return { index: prev.index, tick: next };
        return { index: autoplay ? (prev.index + 1) % FEATURES.length : prev.index, tick: 0 };
      });
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [playing, visible, autoplay, reduced]);

  const feature = FEATURES[state.index];
  const tick = reduced ? feature.duration - 1 : state.tick;
  const progress = Math.min(100, (tick / feature.duration) * 100);

  function select(index: number) {
    setState({ index, tick: 0 });
    setPlaying(true);
  }

  function onTabKey(e: KeyboardEvent<HTMLDivElement>) {
    const keys: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    const delta = keys[e.key];
    if (!delta) return;
    e.preventDefault();
    const next = (state.index + delta + FEATURES.length) % FEATURES.length;
    select(next);
    tabRefs.current[next]?.focus();
  }

  const Icon = feature.icon;

  return (
    <div ref={rootRef} className="relative">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 rounded-[2.5rem] opacity-40 blur-3xl transition-colors duration-700"
        style={{ background: `radial-gradient(60% 60% at 60% 40%, ${feature.accent}55, transparent 70%)` }}
      />
      <div className="relative overflow-hidden rounded-[1.75rem] p-px">
        <div aria-hidden="true" className="absolute inset-0 bg-white/10" />
        <div
          aria-hidden="true"
          className="bb-spin absolute left-1/2 top-1/2 -ml-[75%] -mt-[75%] aspect-square w-[150%] opacity-70"
          style={{
            background: `conic-gradient(from 0deg, transparent 0 70%, ${feature.accent} 85%, #fcd34d 92%, transparent 100%)`,
          }}
        />
        <div className="relative grid overflow-hidden rounded-[calc(1.75rem-1px)] bg-[#07130f] lg:grid-cols-[250px_1fr] xl:grid-cols-[290px_1fr]">
          {/* Feature rail */}
          <div className="flex min-w-0 flex-col border-b border-white/10 bg-black/25 lg:border-b-0 lg:border-r">
            <div className="hidden items-center justify-between px-5 pb-2 pt-5 lg:flex">
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-200/70">
                Explore features
              </span>
              <span className="font-mono text-[11px] text-white/40">
                0{state.index + 1}/0{FEATURES.length}
              </span>
            </div>
            <div
              role="tablist"
              aria-label="BillBadshah features"
              aria-orientation="vertical"
              onKeyDown={onTabKey}
              className="grid grid-cols-2 gap-1.5 p-3 sm:grid-cols-3 lg:flex lg:flex-1 lg:flex-col lg:gap-1 lg:px-3 lg:pb-3 lg:pt-1"
            >
              {FEATURES.map((f, i) => {
                const FIcon = f.icon;
                const active = i === state.index;
                return (
                  <button
                    key={f.id}
                    ref={(el) => {
                      tabRefs.current[i] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`hero-tab-${f.id}`}
                    aria-selected={active}
                    aria-controls="hero-feature-panel"
                    tabIndex={active ? 0 : -1}
                    onClick={() => select(i)}
                    className={`group relative flex min-w-0 cursor-pointer items-center gap-2 overflow-hidden rounded-2xl px-2 py-2 text-left transition-all duration-300 focus-visible:outline-2 focus-visible:outline-emerald-300 lg:flex-1 lg:gap-3 lg:px-3.5 lg:py-2.5 ${
                      active ? "bg-white/[0.08]" : "bg-white/[0.02] hover:bg-white/[0.04] lg:bg-transparent lg:hover:bg-white/[0.04]"
                    }`}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all duration-300 lg:h-10 lg:w-10"
                      style={{
                        background: active ? f.accent : `${f.accent}1a`,
                        color: active ? "#04110c" : f.accent,
                        boxShadow: active ? `0 0 24px ${f.accent}66` : undefined,
                      }}
                    >
                      <FIcon className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0">
                      <span
                        className={`block text-xs font-bold leading-tight lg:text-[13px] xl:whitespace-nowrap xl:text-sm ${
                          active ? "text-white" : "text-white/70 group-hover:text-white"
                        }`}
                      >
                        {f.title}
                      </span>
                      <span className="hidden truncate text-xs text-white/45 lg:block">{f.short}</span>
                    </span>
                    {active && (
                      <span className="absolute inset-x-3 bottom-0 h-[2px] overflow-hidden rounded-full bg-white/10">
                        <span
                          className="block h-full rounded-full transition-[width] duration-100 ease-linear"
                          style={{ width: `${progress}%`, background: f.accent }}
                        />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className={`items-center gap-2 border-t border-white/10 px-4 py-3 ${reduced ? "hidden" : "hidden lg:flex"}`}>
              <Controls
                playing={playing}
                autoplay={autoplay}
                onPlay={() => setPlaying((p) => !p)}
                onReplay={() => select(state.index)}
                onAutoplay={() => setAutoplay((a) => !a)}
              />
            </div>
          </div>

          {/* Stage */}
          <div
            id="hero-feature-panel"
            role="tabpanel"
            aria-labelledby={`hero-tab-${feature.id}`}
            className="relative flex min-w-0 flex-col p-4 sm:p-6"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-60 [background-image:radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]"
            />
            <div key={feature.id} className="bb-rise relative flex flex-1 flex-col">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="max-w-xl">
                  <div
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em]"
                    style={{ color: feature.accent }}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {feature.kicker}
                  </div>
                  <h3 className="mt-1.5 text-xl font-bold tracking-tight text-white sm:text-2xl">
                    {feature.headline}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-white/60 sm:text-sm">
                    {feature.description}
                  </p>
                </div>
                <span className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-white/60 xl:inline-flex">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full" style={{ background: feature.accent }} />
                  Live preview
                </span>
              </div>

              <div className="mt-5 flex flex-1 flex-col justify-center lg:min-h-[326px]">
                {feature.id === "voice" && (
                  <VoiceScene
                    tick={tick}
                    onInteract={() => {
                      setAutoplay(false);
                      setPlaying(true);
                      setState({ index: 0, tick: 0 });
                    }}
                  />
                )}
                {feature.id === "stock" && <StockScene tick={tick} />}
                {feature.id === "upi" && <UpiScene tick={tick} />}
                {feature.id === "scan" && <ScanScene tick={tick} />}
                {feature.id === "offline" && <OfflineScene tick={tick} />}
                {feature.id === "connect" && <ConnectScene tick={tick} />}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
                {feature.points.map((p, i) => (
                  <span
                    key={p}
                    className="bb-pop inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/80"
                    style={{ animationDelay: `${150 + i * 90}ms` }}
                  >
                    <Check className="h-3.5 w-3.5" style={{ color: feature.accent }} />
                    {p}
                  </span>
                ))}
              </div>
            </div>
            <div className={`relative mt-4 items-center gap-2 ${reduced ? "hidden" : "flex lg:hidden"}`}>
              <Controls
                playing={playing}
                autoplay={autoplay}
                onPlay={() => setPlaying((p) => !p)}
                onReplay={() => select(state.index)}
                onAutoplay={() => setAutoplay((a) => !a)}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Controls({
  playing,
  autoplay,
  onPlay,
  onReplay,
  onAutoplay,
}: {
  playing: boolean;
  autoplay: boolean;
  onPlay: () => void;
  onReplay: () => void;
  onAutoplay: () => void;
}) {
  const btn =
    "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/70 transition hover:bg-white/10 hover:text-white";
  return (
    <>
      <button type="button" onClick={onPlay} aria-label={playing ? "Pause preview" : "Play preview"} className={btn}>
        {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
      </button>
      <button type="button" onClick={onReplay} aria-label="Replay preview" className={btn}>
        <RotateCcw className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        role="switch"
        aria-checked={autoplay}
        onClick={onAutoplay}
        className="ml-auto inline-flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-white/60 hover:text-white"
      >
        Auto tour
        <span className={`relative h-4 w-7 rounded-full transition ${autoplay ? "bg-emerald-400" : "bg-white/15"}`}>
          <span
            className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${autoplay ? "left-3.5" : "left-0.5"}`}
          />
        </span>
      </button>
    </>
  );
}

function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-white/10 bg-white/[0.035] p-4 ${className}`}>{children}</div>
  );
}

/* ---------------- Voice ---------------- */

interface VoiceStep {
  say: string;
  tag: string;
  item?: { name: string; qty: string; price: number; gst: string };
  discount?: number;
  pay?: string;
}

const VOICE_SCENARIOS: { id: string; label: string; shop: string; steps: VoiceStep[] }[] = [
  {
    id: "kirana",
    label: "Kirana",
    shop: "Sharma Kirana Store",
    steps: [
      { say: "Basmati chawal 5 kilo add karo", tag: "Item · 5 kg", item: { name: "Basmati Rice", qty: "5 kg", price: 475, gst: "5%" } },
      { say: "20 rupaye ki cheeni", tag: "Loose · 444 g", item: { name: "Sugar (loose)", qty: "444 g", price: 20, gst: "0%" } },
      { say: "Do packet chai patti", tag: "Qty · 2", item: { name: "Tea 250g", qty: "2 pcs", price: 280, gst: "5%" } },
      { say: "25 rupaye discount, UPI payment", tag: "Discount + UPI", discount: 25, pay: "UPI" },
    ],
  },
  {
    id: "garment",
    label: "Garments",
    shop: "Vastra Fashion",
    steps: [
      { say: "Cotton shirt size L ek piece", tag: "Variant · L", item: { name: "Cotton Shirt (L)", qty: "1 pc", price: 999, gst: "5%" } },
      { say: "Denim jeans 32 waist", tag: "Variant · 32", item: { name: "Denim Jeans (32)", qty: "1 pc", price: 1499, gst: "5%" } },
      { say: "Do pair socks", tag: "Qty · 2", item: { name: "Ankle Socks", qty: "2 pr", price: 198, gst: "5%" } },
      { say: "200 rupaye discount, card se payment", tag: "Discount + Card", discount: 200, pay: "CARD" },
    ],
  },
  {
    id: "cafe",
    label: "Cafe",
    shop: "Spice Route Cafe",
    steps: [
      { say: "Do masala chai", tag: "Qty · 2", item: { name: "Masala Chai", qty: "2 cups", price: 80, gst: "5%" } },
      { say: "Ek paneer tikka sandwich", tag: "Item · 1", item: { name: "Paneer Sandwich", qty: "1 pc", price: 160, gst: "5%" } },
      { say: "Teen cold coffee", tag: "Qty · 3", item: { name: "Cold Coffee", qty: "3 cups", price: 360, gst: "5%" } },
      { say: "50 rupaye discount, cash payment", tag: "Discount + Cash", discount: 50, pay: "CASH" },
    ],
  },
];

const STEP_LEN = 30;
const TYPE_LEN = 18;

function VoiceScene({ tick, onInteract }: { tick: number; onInteract: () => void }) {
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const scenario = VOICE_SCENARIOS[scenarioIdx];
  const stepIdx = Math.min(scenario.steps.length - 1, Math.floor(tick / STEP_LEN));
  const local = tick - stepIdx * STEP_LEN;
  const step = scenario.steps[stepIdx];
  const done = tick >= scenario.steps.length * STEP_LEN;
  const listening = !done && local < TYPE_LEN;
  const chars = done ? step.say.length : Math.ceil((Math.min(local, TYPE_LEN) / TYPE_LEN) * step.say.length);
  const applied = scenario.steps.filter((_, i) => tick >= i * STEP_LEN + TYPE_LEN);
  const items = applied.flatMap((s) => (s.item ? [s.item] : []));
  const discount = applied.reduce((sum, s) => sum + (s.discount ?? 0), 0);
  const pay = applied.find((s) => s.pay)?.pay;
  const subtotal = items.reduce((sum, it) => sum + it.price, 0);
  const total = subtotal - discount;

  return (
    <div className="grid items-stretch gap-4 md:grid-cols-[minmax(0,1fr)_240px] xl:grid-cols-[minmax(0,1fr)_290px]">
      <Panel className="flex flex-col justify-between gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1 rounded-full bg-black/30 p-1">
            {VOICE_SCENARIOS.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setScenarioIdx(i);
                  onInteract();
                }}
                className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  i === scenarioIdx ? "bg-emerald-400 text-emerald-950" : "text-white/60 hover:text-white"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-white/50">
            <Languages className="h-3.5 w-3.5 text-emerald-300" /> Hinglish · हिन्दी
          </span>
        </div>

        <div className="flex items-center gap-4">
          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
            {listening && (
              <>
                <span className="bb-ring absolute inset-0 rounded-full bg-emerald-400/40" />
                <span className="bb-ring absolute inset-0 rounded-full bg-emerald-400/30" style={{ animationDelay: "0.6s" }} />
              </>
            )}
            <span
              className={`relative flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-emerald-300 to-emerald-600 text-emerald-950 shadow-[0_0_40px_rgba(52,211,153,0.55)] transition-transform duration-300 ${
                listening ? "scale-105" : "scale-95"
              }`}
            >
              {done ? <Check className="h-7 w-7" /> : <Mic className="h-7 w-7" />}
            </span>
          </div>
          <div className="flex h-14 min-w-0 flex-1 items-center gap-[2px] overflow-hidden sm:gap-[3px]" aria-hidden="true">
            {Array.from({ length: 48 }, (_, i) => (
              <span
                key={i}
                className={`min-w-0 flex-1 rounded-full ${i >= 28 ? "hidden sm:block" : ""} ${listening ? "bb-wave bg-emerald-300" : "bg-white/15"}`}
                style={{
                  height: listening ? `${30 + ((i * 37) % 70)}%` : "12%",
                  animationDelay: `${(i % 9) * 0.08}s`,
                  animationDuration: `${0.7 + (i % 5) * 0.12}s`,
                  opacity: listening ? 0.45 + ((i * 13) % 55) / 100 : 1,
                }}
              />
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-emerald-300/15 bg-black/30 px-3.5 py-3">
          <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-300/80">
            {done ? "Bill completed" : listening ? "Listening…" : "Understood"}
          </div>
          <div className="mt-1 min-h-[3rem] text-base font-semibold text-white sm:min-h-[1.75rem] sm:text-lg">
            “{step.say.slice(0, chars)}
            {listening ? <span className="bb-caret ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 bg-emerald-300" /> : "”"}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {scenario.steps.map((s, i) => {
            const on = i < applied.length;
            return (
              <span
                key={s.tag}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-all duration-300 ${
                  on ? "bg-emerald-400/15 text-emerald-200" : "bg-white/5 text-white/30"
                }`}
              >
                {on ? <Sparkles className="h-3 w-3" /> : <span className="h-1.5 w-1.5 rounded-full bg-white/25" />}
                {s.tag}
              </span>
            );
          })}
        </div>
      </Panel>

      <div className="relative">
        <div className="mx-auto h-2.5 w-[92%] rounded-full bg-black shadow-inner ring-1 ring-white/10" />
        <div className="bb-receipt relative -mt-1 mx-auto min-h-[300px] w-full max-w-[290px] bg-[#fbf8f0] px-4 pb-6 pt-4 font-mono text-[11px] text-stone-800 shadow-2xl">
          <div className="text-center">
            <div className="text-[12px] font-bold uppercase tracking-wide">{scenario.shop}</div>
            <div className="text-[10px] text-stone-500">TAX INVOICE · #1042</div>
          </div>
          <div className="my-2 border-t border-dashed border-stone-300" />
          <div className="min-h-[108px] space-y-1.5">
            {items.length === 0 && <div className="py-6 text-center text-stone-400">Waiting for your voice…</div>}
            {items.map((it) => (
              <div key={it.name} className="bb-pop flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-semibold">{it.name}</div>
                  <div className="text-[10px] text-stone-500">
                    {it.qty} · GST {it.gst}
                  </div>
                </div>
                <div className="font-semibold tabular-nums">{inr(it.price)}</div>
              </div>
            ))}
          </div>
          <div className="my-2 border-t border-dashed border-stone-300" />
          <div className="flex justify-between text-stone-500">
            <span>Subtotal</span>
            <span className="tabular-nums">{inr(subtotal)}</span>
          </div>
          <div className={`flex justify-between ${discount ? "text-emerald-700" : "text-stone-400"}`}>
            <span>Discount</span>
            <span className="tabular-nums">−{inr(discount)}</span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between text-sm font-bold">
            <span>TOTAL</span>
            <span className="text-lg tabular-nums">{inr(total)}</span>
          </div>
          <div className="mt-2 h-7">
            {pay && (
              <div className="bb-pop flex items-center justify-center gap-1.5 rounded-md bg-emerald-600 py-1.5 font-sans text-[11px] font-bold text-white">
                <BadgeCheck className="h-3.5 w-3.5" />
                {done ? `Paid via ${pay} · Printed` : `Payment: ${pay}`}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Stock ---------------- */

function StockScene({ tick }: { tick: number }) {
  const alerts = [
    { icon: CalendarClock, tone: "#fbbf24", title: "Expiry in 7 days", body: "Amul Paneer · 18 packs", meta: "Clear soon" },
    { icon: PackageSearch, tone: "#38bdf8", title: "Reorder suggested", body: "Toor Dal · 4 days of cover", meta: "+40 kg" },
    { icon: Boxes, tone: "#fb7185", title: "Dead stock found", body: "₹6,400 locked on shelves", meta: "60 days" },
    { icon: TrendingUp, tone: "#34d399", title: "Fast mover", body: "Basmati Rice · 126 sold", meta: "Top SKU" },
  ];
  const bars = [38, 46, 42, 55, 50, 62, 58, 70, 66, 78, 74, 92];
  const profit = Math.round(Math.min(1, tick / 40) * 84250);

  return (
    <div className="grid gap-4 md:grid-cols-[1.1fr_1fr]">
      <Panel>
        <div className="flex items-start justify-between">
          <div>
            <div className="text-xs text-white/50">Net profit this month</div>
            <div className="mt-1 text-3xl font-bold tracking-tight text-white tabular-nums">{inr(profit)}</div>
          </div>
          <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-bold text-emerald-300">+18.4%</span>
        </div>
        <div className="relative mt-5 flex h-36 items-end gap-1.5">
          {bars.map((h, i) => (
            <div
              key={i}
              className="bb-grow flex-1 rounded-t-md bg-gradient-to-t from-amber-500/20 to-amber-300/80"
              style={{ height: `${h}%`, animationDelay: `${i * 60}ms` }}
            />
          ))}
          <svg viewBox="0 0 300 120" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
            <path
              className="bb-draw"
              d="M0 92 C 40 80, 60 86, 90 66 S 150 58, 180 44 S 250 30, 300 10"
              fill="none"
              stroke="#fde68a"
              strokeWidth="2"
            />
          </svg>
        </div>
        <div className="mt-2 flex justify-between text-[10px] text-white/40">
          <span>Jan</span>
          <span>12-month P&amp;L trend</span>
          <span>Dec</span>
        </div>
      </Panel>
      <div className="flex flex-col justify-between gap-2">
        {alerts.map((a, i) => {
          const AIcon = a.icon;
          const on = tick >= 6 + i * 12;
          return (
            <div
              key={a.title}
              className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-all duration-500 ${
                on ? "translate-x-0 border-white/10 bg-white/[0.05] opacity-100" : "translate-x-4 border-transparent opacity-0"
              }`}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: `${a.tone}22`, color: a.tone }}>
                <AIcon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold text-white">{a.title}</div>
                <div className="truncate text-xs text-white/50">{a.body}</div>
              </div>
              <span className="shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold" style={{ background: `${a.tone}1f`, color: a.tone }}>
                {a.meta}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- UPI ---------------- */

function FakeQr() {
  const n = 21;
  const cells: ReactNode[] = [];
  const finder = (x: number, y: number) => {
    const inBox = (bx: number, by: number) => x >= bx && x < bx + 7 && y >= by && y < by + 7;
    for (const [bx, by] of [[0, 0], [14, 0], [0, 14]]) {
      if (inBox(bx, by)) {
        const dx = x - bx;
        const dy = y - by;
        const edge = dx === 0 || dy === 0 || dx === 6 || dy === 6;
        const core = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
        return edge || core;
      }
    }
    return null;
  };
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const f = finder(x, y);
      const on = f ?? (x * 7 + y * 13 + ((x * y) % 5)) % 3 === 0;
      if (on) cells.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />);
    }
  }
  return (
    <svg viewBox={`0 0 ${n} ${n}`} className="h-full w-full" fill="#0f172a" shapeRendering="crispEdges" aria-hidden="true">
      {cells}
    </svg>
  );
}

function UpiScene({ tick }: { tick: number }) {
  const paid = tick >= 30;
  const printing = tick >= 42;
  return (
    <div className="grid items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
      <Panel className="flex flex-col items-center text-center">
        <div className="text-xs font-medium text-white/50">Scan to pay</div>
        <div className="mt-1 text-2xl font-bold text-white tabular-nums">₹1,248</div>
        <div className="relative mt-3 h-36 w-36 overflow-hidden rounded-xl bg-white p-2.5">
          <FakeQr />
          {!paid && <span className="bb-scan absolute inset-x-1 h-0.5 bg-sky-400 shadow-[0_0_12px_#38bdf8]" />}
          {paid && (
            <div className="bb-pop absolute inset-0 flex items-center justify-center bg-emerald-500/90">
              <Check className="h-14 w-14 text-white" strokeWidth={3} />
            </div>
          )}
        </div>
        <div className={`mt-3 text-xs font-semibold ${paid ? "text-emerald-300" : "text-sky-300"}`}>
          {paid ? "Payment received in your bank" : "Waiting for UPI payment…"}
        </div>
      </Panel>

      <div className="relative mx-auto hidden h-px w-16 bg-white/10 md:block" aria-hidden="true">
        {paid && <span className="bb-packet absolute -top-1 h-2 w-2 rounded-full bg-sky-300 shadow-[0_0_10px_#38bdf8]" />}
        <Zap className={`absolute -top-7 left-1/2 h-5 w-5 -translate-x-1/2 ${paid ? "text-sky-300" : "text-white/20"}`} />
      </div>

      <Panel className="flex min-h-[270px] flex-col items-center">
        <div className="flex w-full max-w-[230px] items-center justify-between rounded-xl bg-slate-800 px-3 py-2.5 ring-1 ring-white/10">
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-white">
            <Printer className="h-4 w-4 text-sky-300" /> 80mm Thermal
          </span>
          <span className={`h-2 w-2 rounded-full ${printing ? "bg-emerald-400" : "bg-white/25"}`} />
        </div>
        <div className="h-[200px] w-full max-w-[200px]">
          {printing ? (
            <div className="bb-print">
              <div className="bb-receipt bg-[#fbf8f0] px-3 pb-5 pt-3 font-mono text-[10px] text-stone-800">
                <div className="text-center font-bold">SHARMA KIRANA STORE</div>
                <div className="text-center text-stone-500">GST INVOICE</div>
                <div className="my-1.5 border-t border-dashed border-stone-300" />
                {[["Atta 10kg", "₹460"], ["Oil 1L", "₹165"], ["Ghee 500ml", "₹623"]].map(([a, b]) => (
                  <div key={a} className="flex justify-between">
                    <span>{a}</span>
                    <span>{b}</span>
                  </div>
                ))}
                <div className="my-1.5 border-t border-dashed border-stone-300" />
                <div className="flex justify-between text-stone-500"><span>Incl. GST</span><span>₹59</span></div>
                <div className="flex justify-between text-[12px] font-bold"><span>TOTAL</span><span>₹1,248</span></div>
                <div className="mt-1.5 rounded bg-stone-800 py-0.5 text-center font-bold text-white">You saved ₹86</div>
              </div>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center text-center text-xs text-white/35">
              Printer auto-detected
              <br />
              Ready to print
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}

/* ---------------- Scan ---------------- */

function ScanScene({ tick }: { tick: number }) {
  const products = [
    { name: "Tata Salt 1kg", code: "8904043901015", price: 28 },
    { name: "Maggi Noodles", code: "8901058851298", price: 14 },
    { name: "Dettol Soap", code: "8901396388500", price: 52 },
    { name: "Parle-G", code: "8901719110016", price: 10 },
  ];
  const count = Math.min(products.length, Math.floor((tick + 8) / 16));
  const current = products[Math.min(count, products.length - 1)];
  const total = products.slice(0, count).reduce((s, p) => s + p.price, 0);

  return (
    <div className="mx-auto grid w-full max-w-3xl items-center gap-4 md:grid-cols-[170px_120px_1fr]">
      <div className="bb-float mx-auto w-[160px] rounded-[1.6rem] border-[5px] border-slate-700 bg-slate-950 p-2 shadow-2xl">
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-700" />
        <div className="relative flex h-44 flex-col items-center justify-center overflow-hidden rounded-xl bg-gradient-to-b from-violet-950 to-slate-900">
          <div className="relative h-20 w-28 rounded-md border-2 border-violet-300/70 p-2">
            <div className="flex h-full items-stretch gap-[2px]" aria-hidden="true">
              {Array.from({ length: 22 }, (_, i) => (
                <span key={i} className="bg-white/80" style={{ width: `${(i % 3) + 1}px` }} />
              ))}
            </div>
            <span className="bb-scan absolute inset-x-0 h-0.5 bg-violet-300 shadow-[0_0_10px_#c4b5fd]" />
          </div>
          <div className="mt-3 font-mono text-[9px] text-violet-200">{current.code}</div>
        </div>
        <div className="py-2 text-center text-[10px] font-semibold text-white/60">Phone scanner</div>
      </div>

      <div className="hidden flex-col items-center gap-2 md:flex">
        <Wifi className="h-5 w-5 text-violet-300" />
        <div className="relative h-px w-full bg-violet-300/20">
          <span className="bb-packet absolute -top-1 h-2 w-2 rounded-full bg-violet-300 shadow-[0_0_10px_#c4b5fd]" />
          <span className="bb-packet absolute -top-1 h-2 w-2 rounded-full bg-violet-300" style={{ animationDelay: "0.9s" }} />
        </div>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-white/40">Live sync</span>
      </div>

      <Panel>
        <div className="flex items-center justify-between text-xs font-semibold text-white/70">
          <span className="inline-flex items-center gap-1.5"><Monitor className="h-4 w-4 text-violet-300" /> Counter cart</span>
          <span className="text-white/40">{count} items</span>
        </div>
        <div className="mt-3 min-h-[150px] space-y-1.5">
          {products.slice(0, count).map((p) => (
            <div key={p.code} className="bb-pop flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-xs">
              <span className="font-medium text-white">{p.name}</span>
              <span className="font-semibold text-violet-200 tabular-nums">{inr(p.price)}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-between border-t border-white/10 pt-2 text-sm font-bold text-white">
          <span>Total</span>
          <span className="tabular-nums">{inr(total)}</span>
        </div>
      </Panel>
    </div>
  );
}

/* ---------------- Offline ---------------- */

function OfflineScene({ tick }: { tick: number }) {
  const online = tick >= 50;
  const queued = online ? Math.max(0, 4 - Math.floor((tick - 50) / 6)) : Math.min(4, Math.floor(tick / 10) + 1);
  const synced = online ? 4 - queued : 0;
  return (
    <div className="grid items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
      <Panel>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
            <Database className="h-4 w-4 text-teal-300" /> Your counter
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
              online ? "bg-emerald-400/15 text-emerald-300" : "bg-rose-400/15 text-rose-300"
            }`}
          >
            {online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {online ? "Online" : "Offline"}
          </span>
        </div>
        <div className="mt-4 min-h-[150px] space-y-1.5">
          {Array.from({ length: queued }, (_, i) => (
            <div key={i} className="bb-pop flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-xs text-white/80">
              <span>Bill #OFF-{210 + i}</span>
              <span className="text-teal-200">Saved locally</span>
            </div>
          ))}
          {queued === 0 && <div className="py-10 text-center text-xs text-emerald-300">All bills synced</div>}
        </div>
      </Panel>

      <div className="relative mx-auto hidden h-px w-20 md:block" aria-hidden="true">
        <div className={`h-px w-full ${online ? "bg-teal-300/40" : "border-t border-dashed border-rose-300/40"}`} />
        {online && queued > 0 && <span className="bb-packet absolute -top-1 h-2 w-2 rounded-full bg-teal-300 shadow-[0_0_10px_#5eead4]" />}
      </div>

      <Panel className="flex min-h-[230px] flex-col items-center justify-center text-center">
        <span className={`flex h-16 w-16 items-center justify-center rounded-2xl transition-colors duration-500 ${online ? "bg-teal-400/20 text-teal-300" : "bg-white/5 text-white/30"}`}>
          <CloudUpload className="h-8 w-8" />
        </span>
        <div className="mt-3 text-sm font-semibold text-white">Cloud sync</div>
        <div className="mt-1 text-xs text-white/50">{online ? `${synced} of 4 bills uploaded` : "Will sync when back online"}</div>
        <div className="mt-4 h-1.5 w-40 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-teal-300 transition-all duration-500" style={{ width: `${(synced / 4) * 100}%` }} />
        </div>
      </Panel>
    </div>
  );
}

/* ---------------- Connect ---------------- */

function ConnectScene({ tick }: { tick: number }) {
  const kotStage = tick < 25 ? 0 : tick < 55 ? 1 : 2;
  const stages = ["Preparing", "Ready", "Served"];
  const reminded = tick >= 15;
  const settled = tick >= 60;
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <Panel className="flex flex-col">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-white">
          <Wallet className="h-4 w-4 text-rose-300" /> Udhaar Khata
        </div>
        <div className="mt-3 text-xs text-white/50">Ramesh Kumar · due today</div>
        <div className="text-2xl font-bold text-white tabular-nums">{settled ? "₹0" : "₹2,350"}</div>
        <div className="mt-3 min-h-[64px]">
          {reminded && (
            <div className="bb-pop rounded-xl rounded-tl-sm bg-[#0b3d2e] p-2.5 text-[11px] leading-snug text-emerald-50">
              <MessageCircle className="mr-1 inline h-3 w-3" />
              Namaste! ₹2,350 is due. Pay here via UPI.
            </div>
          )}
        </div>
        <div className={`mt-auto pt-2 text-xs font-semibold ${settled ? "text-emerald-300" : "text-white/40"}`}>
          {settled ? "✓ Payment received" : reminded ? "Reminder sent on WhatsApp" : "Scheduling reminder…"}
        </div>
      </Panel>

      <Panel className="flex flex-col">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-white">
          <ChefHat className="h-4 w-4 text-amber-300" /> Kitchen KOT
        </div>
        <div className="mt-3 rounded-xl bg-black/25 p-3 text-xs text-white/80">
          <div className="font-semibold text-white">Table 4 · #K-118</div>
          <div className="mt-1">2 × Paneer Tikka</div>
          <div>4 × Butter Naan</div>
        </div>
        <div className="mt-auto flex gap-1 pt-3">
          {stages.map((s, i) => (
            <span
              key={s}
              className={`flex-1 rounded-md py-1 text-center text-[10px] font-bold transition-colors duration-300 ${
                i <= kotStage ? "bg-amber-300 text-amber-950" : "bg-white/5 text-white/40"
              }`}
            >
              {s}
            </span>
          ))}
        </div>
      </Panel>

      <Panel className="flex flex-col">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-white">
          <Smartphone className="h-4 w-4 text-indigo-300" /> User Panel
        </div>
        <div className="mt-3 space-y-2 text-xs">
          <div className="flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-2 text-white/80">
            <span className="inline-flex items-center gap-1.5"><ReceiptText className="h-3.5 w-3.5" /> My bills</span>
            <span className="font-semibold text-white">12</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-2 text-white/80">
            <span className="inline-flex items-center gap-1.5"><Star className="h-3.5 w-3.5 text-amber-300" /> Loyalty pts</span>
            <span className="font-semibold text-white tabular-nums">{Math.round(240 + Math.min(tick, 60) * 2)}</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-2 text-white/80">
            <span className="inline-flex items-center gap-1.5"><BellRing className="h-3.5 w-3.5" /> Order</span>
            <span className="font-semibold text-emerald-300">On the way</span>
          </div>
        </div>
        <Link href="/user-panel" className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-bold text-indigo-300 hover:text-indigo-200">
          Open User Panel <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </Panel>
    </div>
  );
}

/* ---------------- Headline ---------------- */

const HEADLINE_WORDS = ["Kirana stores", "Restaurants", "Pharmacies", "Showrooms", "Salons & clinics"];

export function LandingHeroRotator() {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setI((v) => (v + 1) % HEADLINE_WORDS.length), 2400);
    return () => window.clearInterval(id);
  }, []);
  return (
    <span className="inline-flex items-center gap-2 text-sm text-white/60">
      Built for
      <span key={i} className="bb-rise inline-block font-semibold text-amber-200">
        {HEADLINE_WORDS[i]}
      </span>
    </span>
  );
}
