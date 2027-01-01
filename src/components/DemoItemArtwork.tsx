"use client";

export type DemoArtKey =
  | "thali"
  | "curry"
  | "roti"
  | "chai"
  | "suite"
  | "meal"
  | "laundry"
  | "rice"
  | "sugar"
  | "oil"
  | "tea"
  | "kurta"
  | "jeans"
  | "saree"
  | "shoes"
  | "mithai"
  | "cake"
  | "ladoo"
  | "tablet"
  | "syrup"
  | "thermometer"
  | "phone"
  | "case"
  | "charger"
  | "hair"
  | "facial"
  | "serum"
  | "opd"
  | "blood"
  | "lab"
  | "engine_oil"
  | "filter"
  | "wrench"
  | "paint"
  | "putty"
  | "hinges"
  | "gold_ring"
  | "silver_anklet"
  | "gift_box"
  | "gym_pass"
  | "whey"
  | "dumbbell"
  | "blazer"
  | "iron"
  | "wash_kg"
  | "keyboard"
  | "paper"
  | "usb"
  | "audit"
  | "growth"
  | "training";

export function DemoItemArtwork({
  art,
  className = "h-12 w-full",
}: {
  art: DemoArtKey;
  className?: string;
}) {
  switch (art) {
    case "thali":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <defs>
            <linearGradient id="thaliBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fff7ed" />
              <stop offset="100%" stopColor="#fed7aa" />
            </linearGradient>
          </defs>
          <rect width="120" height="72" rx="10" fill="url(#thaliBg)" />
          <ellipse cx="60" cy="38" rx="36" ry="26" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="2" />
          <ellipse cx="60" cy="38" rx="31" ry="21" fill="#f8fafc" />
          <circle cx="44" cy="30" r="7" fill="#f97316" />
          <circle cx="60" cy="26" r="7" fill="#eab308" />
          <circle cx="76" cy="30" r="7" fill="#16a34a" />
          <ellipse cx="52" cy="46" rx="12" ry="7" fill="#f59e0b" />
          <ellipse cx="73" cy="46" rx="8" ry="6" fill="#ffffff" stroke="#cbd5e1" />
        </svg>
      );
    case "curry":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#fef2f2" />
          <ellipse cx="60" cy="44" rx="28" ry="14" fill="#9a3412" />
          <ellipse cx="60" cy="39" rx="25" ry="11" fill="#ea580c" />
          <rect x="47" y="34" width="8" height="7" rx="2" fill="#fde68a" />
          <rect x="59" y="36" width="8" height="7" rx="2" fill="#fef3c7" />
          <rect x="69" y="33" width="7" height="6" rx="2" fill="#fde68a" />
          <circle cx="55" cy="35" r="2" fill="#16a34a" />
          <circle cx="66" cy="42" r="2" fill="#16a34a" />
        </svg>
      );
    case "roti":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#fffbeb" />
          <ellipse cx="56" cy="40" rx="26" ry="16" fill="#d97706" />
          <ellipse cx="64" cy="36" rx="25" ry="15" fill="#f59e0b" stroke="#b45309" strokeWidth="1" />
          <circle cx="58" cy="34" r="3" fill="#78350f" opacity="0.5" />
          <circle cx="70" cy="38" r="2.5" fill="#78350f" opacity="0.5" />
          <rect x="60" y="30" width="9" height="6" rx="2" fill="#fef08a" />
        </svg>
      );
    case "chai":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#fef3c7" />
          <path d="M44 28 h28 l-4 28 h-20 z" fill="#ffffff" stroke="#78350f" strokeWidth="2" />
          <path d="M72 33 h6 a5 5 0 0 1 0 12 h-7" fill="none" stroke="#78350f" strokeWidth="2" />
          <ellipse cx="58" cy="28" rx="14" ry="4" fill="#b45309" />
          <path d="M52 19 q3 -5 0 -9 M61 20 q3 -5 0 -9" fill="none" stroke="#92400e" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "suite":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#e0f2fe" />
          <rect x="24" y="34" width="72" height="22" rx="5" fill="#0284c7" />
          <rect x="24" y="24" width="12" height="32" rx="3" fill="#0369a1" />
          <rect x="38" y="28" width="18" height="9" rx="3" fill="#ffffff" />
          <rect x="59" y="28" width="18" height="9" rx="3" fill="#ffffff" />
          <rect x="36" y="40" width="60" height="10" rx="3" fill="#bae6fd" />
        </svg>
      );
    case "meal":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#fff7ed" />
          <path d="M30 48 a30 24 0 0 1 60 0 z" fill="#cbd5e1" stroke="#64748b" strokeWidth="2" />
          <circle cx="60" cy="22" r="4" fill="#475569" />
          <rect x="24" y="48" width="72" height="6" rx="3" fill="#334155" />
        </svg>
      );
    case "rice":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#ecfdf5" />
          <rect x="38" y="16" width="44" height="44" rx="8" fill="#fef3c7" stroke="#b45309" strokeWidth="2" />
          <rect x="42" y="26" width="36" height="16" rx="4" fill="#059669" />
          <text x="60" y="37" textAnchor="middle" fontSize="9" fontWeight="bold" fill="#fff">5 KG</text>
          <path d="M44 16 l6 -5 h20 l6 5" fill="#d97706" />
        </svg>
      );
    case "sugar":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#f0fdf4" />
          <rect x="30" y="42" width="60" height="16" rx="5" fill="#0f172a" />
          <rect x="42" y="46" width="36" height="8" rx="2" fill="#34d399" />
          <path d="M38 40 l8 -18 h28 l8 18 z" fill="#ffffff" stroke="#94a3b8" strokeWidth="1.5" />
          <text x="60" y="35" textAnchor="middle" fontSize="9" fontWeight="bold" fill="#0f172a">444g</text>
        </svg>
      );
    case "oil":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#fefce8" />
          <rect x="48" y="12" width="24" height="9" rx="2" fill="#dc2626" />
          <rect x="40" y="21" width="40" height="40" rx="8" fill="#facc15" stroke="#ca8a04" strokeWidth="2" />
          <circle cx="60" cy="41" r="10" fill="#ffffff" />
          <text x="60" y="44" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#ca8a04">1L</text>
        </svg>
      );
    case "tea":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#ecfdf5" />
          <rect x="40" y="16" width="40" height="42" rx="6" fill="#065f46" />
          <rect x="45" y="24" width="30" height="20" rx="3" fill="#fde047" />
          <text x="60" y="37" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#064e3b">TEA</text>
        </svg>
      );
    case "kurta":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#eef2ff" />
          <path d="M46 16 l14 6 l14 -6 l16 14 l-9 8 l-7 -6 v28 h-28 v-28 l-7 6 l-9 -8 z" fill="#059669" />
          <line x1="60" y1="22" x2="60" y2="38" stroke="#ecfdf5" strokeWidth="2" />
        </svg>
      );
    case "jeans":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#eff6ff" />
          <path d="M42 14 h36 l4 44 h-15 l-7 -24 l-7 24 h-15 z" fill="#1e3a8a" />
          <line x1="43" y1="20" x2="77" y2="20" stroke="#f59e0b" strokeWidth="2" />
        </svg>
      );
    case "saree":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#fdf2f8" />
          <rect x="34" y="16" width="52" height="40" rx="6" fill="#be185d" />
          <rect x="34" y="42" width="52" height="10" fill="#facc15" />
          <rect x="46" y="16" width="10" height="40" fill="#f59e0b" opacity="0.6" />
        </svg>
      );
    case "shoes":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#f1f5f9" />
          <path d="M28 46 q10 -20 26 -14 l22 10 q14 2 14 10 h-62 z" fill="#0f172a" />
          <rect x="28" y="50" width="62" height="5" rx="2" fill="#34d399" />
        </svg>
      );
    case "mithai":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#fffbeb" />
          <rect x="30" y="20" width="60" height="36" rx="6" fill="#d97706" />
          <polygon points="44,30 54,30 50,42 40,42" fill="#fef3c7" />
          <polygon points="58,30 68,30 64,42 54,42" fill="#fde68a" />
          <polygon points="72,30 82,30 78,42 68,42" fill="#fef3c7" />
        </svg>
      );
    case "cake":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#fff1f2" />
          <rect x="36" y="34" width="48" height="22" rx="5" fill="#78350f" />
          <rect x="36" y="29" width="48" height="9" rx="4" fill="#f43f5e" />
          <rect x="58" y="16" width="4" height="13" fill="#facc15" />
          <circle cx="60" cy="14" r="3" fill="#f97316" />
        </svg>
      );
    case "ladoo":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#fff7ed" />
          <circle cx="48" cy="42" r="12" fill="#f59e0b" />
          <circle cx="72" cy="42" r="12" fill="#d97706" />
          <circle cx="60" cy="27" r="12" fill="#fbbf24" />
        </svg>
      );
    case "tablet":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#f0fdfa" />
          <rect x="34" y="14" width="52" height="44" rx="6" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.5" />
          <circle cx="47" cy="26" r="5" fill="#ffffff" />
          <circle cx="60" cy="26" r="5" fill="#ffffff" />
          <circle cx="73" cy="26" r="5" fill="#ffffff" />
          <circle cx="47" cy="44" r="5" fill="#ffffff" />
          <circle cx="60" cy="44" r="5" fill="#ffffff" />
          <circle cx="73" cy="44" r="5" fill="#ffffff" />
        </svg>
      );
    case "syrup":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#ecfeff" />
          <rect x="52" y="12" width="16" height="8" rx="2" fill="#0f172a" />
          <rect x="44" y="20" width="32" height="38" rx="6" fill="#0d9488" />
          <rect x="48" y="30" width="24" height="16" rx="2" fill="#ffffff" />
          <path d="M60 33 v10 M55 38 h10" stroke="#e11d48" strokeWidth="2.5" />
        </svg>
      );
    case "thermometer":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#eef2ff" />
          <rect x="26" y="28" width="68" height="16" rx="8" fill="#ffffff" stroke="#475569" strokeWidth="2" />
          <rect x="44" y="31" width="26" height="10" rx="2" fill="#e0f2fe" />
          <text x="57" y="39" textAnchor="middle" fontSize="7" fontWeight="bold" fill="#0f172a">98.6</text>
        </svg>
      );
    case "phone":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#eff6ff" />
          <rect x="43" y="10" width="34" height="52" rx="6" fill="#0f172a" />
          <rect x="46" y="14" width="28" height="44" rx="4" fill="#3b82f6" />
          <text x="60" y="39" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#ffffff">5G</text>
        </svg>
      );
    case "case":
    case "charger":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#f1f5f9" />
          <rect x="44" y="20" width="32" height="30" rx="5" fill="#1e293b" />
          <rect x="52" y="12" width="4" height="8" fill="#94a3b8" />
          <rect x="64" y="12" width="4" height="8" fill="#94a3b8" />
          <text x="60" y="39" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#34d399">33W</text>
        </svg>
      );
    case "hair":
    case "facial":
    case "serum":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#fdf2f8" />
          <circle cx="48" cy="36" r="14" fill="#db2777" />
          <rect x="64" y="22" width="18" height="34" rx="5" fill="#f472b6" />
          <rect x="69" y="15" width="8" height="7" fill="#0f172a" />
        </svg>
      );
    case "opd":
    case "blood":
    case "lab":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#ecfeff" />
          <rect x="38" y="16" width="44" height="40" rx="6" fill="#ffffff" stroke="#0891b2" strokeWidth="2" />
          <path d="M60 25 v22 M49 36 h22" stroke="#e11d48" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
    case "engine_oil":
    case "filter":
    case "wrench":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#fff7ed" />
          <rect x="40" y="18" width="38" height="40" rx="6" fill="#ea580c" />
          <rect x="48" y="12" width="12" height="6" fill="#0f172a" />
          <rect x="46" y="30" width="26" height="14" rx="2" fill="#ffffff" />
          <text x="59" y="40" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#9a3412">5W30</text>
        </svg>
      );
    case "paint":
    case "putty":
    case "hinges":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#fef3c7" />
          <rect x="38" y="20" width="44" height="38" rx="4" fill="#d97706" />
          <rect x="36" y="16" width="48" height="6" rx="2" fill="#0f172a" />
          <text x="60" y="42" textAnchor="middle" fontSize="9" fontWeight="bold" fill="#ffffff">20 L</text>
        </svg>
      );
    case "gold_ring":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#fefce8" />
          <circle cx="60" cy="40" r="17" fill="none" stroke="#eab308" strokeWidth="6" />
          <polygon points="60,12 68,21 60,29 52,21" fill="#38bdf8" stroke="#0284c7" strokeWidth="1" />
          <circle cx="84" cy="20" r="2.5" fill="#facc15" />
        </svg>
      );
    case "silver_anklet":
    case "gift_box":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#f8fafc" />
          <ellipse cx="60" cy="38" rx="24" ry="14" fill="none" stroke="#94a3b8" strokeWidth="4" strokeDasharray="5 3" />
          <circle cx="48" cy="50" r="3" fill="#64748b" />
          <circle cx="60" cy="52" r="3" fill="#64748b" />
          <circle cx="72" cy="50" r="3" fill="#64748b" />
        </svg>
      );
    case "gym_pass":
    case "dumbbell":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#f7fee7" />
          <rect x="28" y="24" width="10" height="24" rx="2" fill="#365314" />
          <rect x="82" y="24" width="10" height="24" rx="2" fill="#365314" />
          <rect x="38" y="33" width="44" height="6" fill="#65a30d" />
          <rect x="21" y="28" width="7" height="16" rx="2" fill="#4d7c0f" />
          <rect x="92" y="28" width="7" height="16" rx="2" fill="#4d7c0f" />
        </svg>
      );
    case "whey":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#fff7ed" />
          <rect x="42" y="14" width="36" height="8" rx="2" fill="#0f172a" />
          <rect x="38" y="22" width="44" height="36" rx="6" fill="#1e293b" />
          <rect x="42" y="30" width="36" height="18" rx="3" fill="#65a30d" />
          <text x="60" y="42" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#ffffff">WHEY</text>
        </svg>
      );
    case "blazer":
    case "laundry":
    case "iron":
    case "wash_kg":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#eef2ff" />
          <path d="M46 16 l14 8 l14 -8 l14 14 l-8 8 l-6 -6 v24 h-28 v-24 l-6 6 l-8 -8 z" fill="#312e81" />
          <polygon points="55,20 60,34 65,20" fill="#ffffff" />
        </svg>
      );
    case "keyboard":
    case "paper":
    case "usb":
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#f1f5f9" />
          <rect x="24" y="24" width="72" height="26" rx="5" fill="#0f172a" />
          <rect x="30" y="29" width="60" height="4" rx="1" fill="#475569" />
          <rect x="30" y="36" width="60" height="4" rx="1" fill="#475569" />
          <rect x="42" y="43" width="36" height="4" rx="1" fill="#34d399" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 120 72" className={className}>
          <rect width="120" height="72" rx="10" fill="#ecfdf5" />
          <rect x="38" y="14" width="44" height="44" rx="6" fill="#ffffff" stroke="#059669" strokeWidth="2" />
          <line x1="46" y1="26" x2="74" y2="26" stroke="#0f172a" strokeWidth="3" />
          <line x1="46" y1="35" x2="68" y2="35" stroke="#64748b" strokeWidth="2.5" />
          <line x1="46" y1="43" x2="62" y2="43" stroke="#059669" strokeWidth="2.5" />
        </svg>
      );
  }
}
