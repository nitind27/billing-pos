const CACHE_NAME = "vastrabill-pos-v7";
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

async function fetchWithTimeout(request, ms = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function cleanCachedResponse(res, bodyBuffer) {
  const headers = new Headers(res.headers);
  // Remove headers that conflict with decoded body buffers or RSC Vary matching
  headers.delete("vary");
  headers.delete("cache-control");
  headers.delete("content-encoding");
  headers.delete("content-length");
  headers.delete("transfer-encoding");
  return new Response(bodyBuffer, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

async function cacheHtmlAndReferencedAssets(pathKey, res) {
  try {
    if (!res || !res.ok || res.type !== "basic") return;
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (!ct.includes("text/html")) return;

    const htmlText = await res.text();
    const cleanRes = cleanCachedResponse(res, htmlText);
    const cache = await caches.open(CACHE_NAME);
    await cache.put(new Request(self.location.origin + pathKey), cleanRes);

    // Pre-cache every JS/CSS/font static asset referenced in this HTML shell
    const assetMatches =
      htmlText.match(/\/_next\/static\/[a-zA-Z0-9_.\-/]+\.(?:js|css|woff2?)/g) ||
      [];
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
    const buf = await res.arrayBuffer();
    const cleanRes = cleanCachedResponse(res, buf);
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

  // Dynamic API calls are handled directly by OfflineSyncProvider / IndexedDB queue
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
        return fetchWithTimeout(request, 8000)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches
                .open(CACHE_NAME)
                .then((cache) => cache.put(url.href, copy));
            }
            return res;
          })
          .catch(() => new Response("", { status: 504 }));
      })
    );
    return;
  }

  // Next.js App Router RSC flight requests (client-side <Link> transitions)
  const isRsc =
    request.headers.get("RSC") === "1" || url.searchParams.has("_rsc");
  if (isRsc && (url.pathname.startsWith("/pos") || url.pathname === "/login")) {
    let finishBg;
    const bgPromise = new Promise((r) => {
      finishBg = r;
    });
    event.waitUntil(bgPromise);

    event.respondWith(
      (async () => {
        const cachedRsc = await caches.match(
          self.location.origin + "/__rsc" + url.pathname,
          { ignoreVary: true }
        );
        try {
          const res = await fetchWithTimeout(request, cachedRsc ? 2200 : 8000);
          if (res.ok && !res.redirected) {
            cacheRscResponse(url.pathname, res.clone()).finally(finishBg);
          } else {
            finishBg();
          }
          return res;
        } catch {
          finishBg();
          if (cachedRsc) return cachedRsc;
          // Forces Next.js <Link> to cleanly navigate as HTML -> instant offline cache hit!
          return Response.error();
        }
      })()
    );
    return;
  }

  // Full HTML page navigations & warm-up HTML fetches
  if (
    request.mode === "navigate" ||
    url.pathname.startsWith("/pos") ||
    url.pathname === "/login" ||
    url.pathname === "/"
  ) {
    let finishBg;
    const bgPromise = new Promise((r) => {
      finishBg = r;
    });
    event.waitUntil(bgPromise);

    event.respondWith(
      (async () => {
        const cachedExact = await caches.match(
          self.location.origin + url.pathname,
          { ignoreVary: true }
        );
        try {
          const res = await fetchWithTimeout(request, cachedExact ? 2500 : 9000);
          if (res.ok && res.type === "basic") {
            const finalPath = res.redirected
              ? new URL(res.url).pathname
              : url.pathname;
            cacheHtmlAndReferencedAssets(finalPath, res.clone()).finally(
              finishBg
            );
          } else {
            finishBg();
          }
          return res;
        } catch {
          finishBg();
          if (cachedExact) return cachedExact;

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
            "<html><body style='font-family:sans-serif;padding:24px'><h2>Offline Mode</h2><p>Please open POS once while online to cache screens for offline billing.</p></body></html>",
            {
              status: 503,
              headers: { "Content-Type": "text/html; charset=utf-8" },
            }
          );
        }
      })()
    );
  }
});
