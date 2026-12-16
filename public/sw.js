const CACHE_NAME = "vastrabill-pos-v4";
const STATIC_SHELL = [
  "/pos",
  "/login",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(STATIC_SHELL.map((u) => cache.add(u)))
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function fetchWithTimeout(request, ms = 3500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache dynamic API mutations or live polling routes
  if (url.pathname.startsWith("/api/")) return;

  // Cache-first for static icons & manifest
  if (
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return res;
          })
          .catch(() => caches.match(request));
      })
    );
    return;
  }

  // Fast network-first (with cache fallback) for immutable Next.js static bundles
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      fetchWithTimeout(request, 3500)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Fast network-first for POS pages, /login, & Next RSC payloads so offline works seamlessly
  if (
    request.mode === "navigate" ||
    url.pathname.startsWith("/pos") ||
    url.pathname === "/login"
  ) {
    event.respondWith(
      fetchWithTimeout(request, 3500)
        .then((res) => {
          if (res.ok && res.type === "basic") {
            const copy = res.clone();
            const pathCopy = request.mode === "navigate" ? res.clone() : null;
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, copy);
              if (pathCopy) cache.put(url.pathname, pathCopy);
            });
          }
          return res;
        })
        .catch(async () => {
          const exact = await caches.match(request);
          if (exact) return exact;
          const byPath = await caches.match(url.pathname);
          if (byPath) return byPath;
          return (await caches.match("/pos")) || caches.match("/login");
        })
    );
  }
});
