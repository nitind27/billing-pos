"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaRegistrar() {
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      if (process.env.NODE_ENV !== "production") {
        // In dev mode, unregister any previously installed SW so Turbopack chunks are never stale
        const hadController = Boolean(navigator.serviceWorker.controller);
        (async () => {
          try {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.unregister()));
            if ("caches" in window) {
              const keys = await caches.keys();
              await Promise.all(keys.map((k) => caches.delete(k)));
            }
            if (hadController && !sessionStorage.getItem("vb_sw_reloaded")) {
              sessionStorage.setItem("vb_sw_reloaded", "1");
              window.location.reload();
            }
          } catch {
            // Ignore cleanup errors
          }
        })();
      } else {
        navigator.serviceWorker
          .register("/sw.js", { scope: "/", updateViaCache: "none" })
          .then((reg) => reg.update().catch(() => {}))
          .catch(() => {});
      }
    }

    function onBeforeInstall(e: Event) {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, []);

  if (!installPrompt || dismissed) return null;

  return (
    <div className="no-print fixed bottom-16 right-4 z-40 flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs text-white shadow-xl md:bottom-4">
      <button
        type="button"
        onClick={async () => {
          await installPrompt.prompt();
          const choice = await installPrompt.userChoice;
          if (choice.outcome === "accepted") {
            setInstallPrompt(null);
          }
        }}
        className="flex items-center gap-1.5 font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
      >
        <Download className="h-4 w-4" />
        Install Billing App (PWA)
      </button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="rounded p-0.5 text-slate-400 hover:text-white cursor-pointer"
        aria-label="Dismiss install prompt"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
