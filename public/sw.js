const CACHE_NAME = "vastrabill-pos-v5";
const STATIC_SHELL = [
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

async function fetchWithTimeout(request, ms = 2800) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function stripVaryResponse(res, bodyBuffer) {
  const headers = new Headers(res.headers);
  headers.delete("vary");
  headers.delete("cache-control");
  return new Response(bodyBuffer, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

async function cacheHtmlAndReferencedAssets(pathKey, res) {
  try {
    if (!res || !res.ok || res.redirected || res.type !== "basic") return;
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (!ct.includes("text/html")) return;

    const htmlText = await res.clone().text();
    const cleanRes = stripVaryResponse(res, htmlText);
    const cache = await caches.open(CACHE_NAME);
    await cache.put(new Request(self.location.origin + pathKey), cleanRes);

    // Pre-cache every JS/CSS static bundle referenced in this HTML shell
    const assetMatches =
      htmlText.match(/\/_next\/static\/[^"'\s\\)>]+\.(?:js|css|woff2?)/g) || [];
    const uniqueAssets = Array.from(new Set(assetMatches));
    await Promise.allSettled(
      uniqueAssets.map(async (assetPath) => {
        const assetUrl = self.location.origin + assetPath;
        const already = await cache.match(assetUrl);
        if (already) return;
        const assetRes = await fetch(assetUrl);
        if (assetRes.ok) {
          await cache.put(assetUrl, assetRes);
        }
      })
    );
  } catch {
    // Ignore background cache errors
  }
}

async function cacheRscResponse(pathKey, res) {
  try {
    if (!res || !res.ok || res.redirected || res.type !== "basic") return;
    const buf = await res.clone().arrayBuffer();
    const cleanRes = stripVaryResponse(res, buf);
    const cache = await caches.open(CACHE_NAME);
    await cache.put(
      new Request(self.location.origin + "/__rsc" + pathKey),
      cleanRes
    );
  } catch {
    // Ignore
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Dynamic API calls are handled directly by OfflineSyncProvider / local queue
  if (url.pathname.startsWith("/api/")) return;

  // Cache-first for static icons & manifest
  if (
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(
      caches.match(request, { ignoreVary: true }).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return res;
          })
          .catch(() => caches.match(request, { ignoreVary: true }));
      })
    );
    return;
  }

  // Cache-first for immutable hashed Next.js static bundles (0ms instant load + offline safe)
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(url.href, { ignoreVary: true }).then((cached) => {
        if (cached) return cached;
        return fetchWithTimeout(request, 5000).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(url.href, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // Next.js App Router RSC flight requests (client-side <Link> transitions)
  const isRsc =
    request.headers.get("RSC") === "1" || url.searchParams.has("_rsc");
  if (isRsc && (url.pathname.startsWith("/pos") || url.pathname === "/login")) {
    event.respondWith(
      fetchWithTimeout(request, 2500)
        .then((res) => {
          if (res.ok && !res.redirected) {
            event.waitUntil(cacheRscResponse(url.pathname, res.clone()));
          }
          return res;
        })
        .catch(async () => {
          const cachedRsc = await caches.match(
            self.location.origin + "/__rsc" + url.pathname,
            { ignoreVary: true }
          );
          if (cachedRsc) return cachedRsc;
          // Returning network error causes Next.js <Link> to cleanly fall back to MPA navigate -> cached HTML!
          return Response.error();
        })
    );
    return;
  }

  // Full HTML page navigations & warm-up HTML fetches for /pos* and /login
  if (
    request.mode === "navigate" ||
    url.pathname.startsWith("/pos") ||
    url.pathname === "/login"
  ) {
    event.respondWith(
      fetchWithTimeout(request, 2800)
        .then((res) => {
          if (res.ok && !res.redirected && res.type === "basic") {
            event.waitUntil(
              cacheHtmlAndReferencedAssets(url.pathname, res.clone())
            );
          }
          return res;
        })
        .catch(async () => {
          const exact = await caches.match(
            self.location.origin + url.pathname,
            { ignoreVary: true }
          );
          if (exact) return exact;

          const posFallback = await caches.match(
            self.location.origin + "/pos",
            { ignoreVary: true }
          );
          if (posFallback) return posFallback;

          const loginFallback = await caches.match(
            self.location.origin + "/login",
            { ignoreVary: true }
          );
          if (loginFallback) return loginFallback;

          return new Response(
            "<html><body style='font-family:sans-serif;padding:24px'><h2>Offline Mode</h2><p>Please open POS once while connected to internet to cache pages for offline use.</p></body></html>",
            {
              status: 503,
              headers: { "Content-Type": "text/html; charset=utf-8" },
            }
          );
        })
    );
  }
});
