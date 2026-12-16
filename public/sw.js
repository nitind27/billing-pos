const CACHE_NAME = "vastrabill-pos-v8";
const STATIC_SHELL = [
  "/login",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];
const POS_ROUTES = [
  "/pos",
  "/pos/products",
  "/pos/invoices",
  "/pos/ledger",
  "/pos/dashboard",
  "/pos/settings",
  "/pos/staff",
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

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;

  if (data.type === "CLEAR_POS_CACHE") {
    event.waitUntil(clearPosHtmlCache());
    return;
  }

  if (data.type === "PRECACHE_POS_SHELL") {
    const routes = Array.isArray(data.routes) ? data.routes : POS_ROUTES;
    event.waitUntil(
      (async () => {
        let cachedCount = 0;
        for (const route of routes) {
          try {
            const res = await fetch(route, {
              credentials: "same-origin",
              headers: { Accept: "text/html" },
            });
            if (res.ok && !res.redirected && res.type === "basic") {
              await cacheHtmlAndReferencedAssets(route, res);
              cachedCount++;
            }
          } catch {
            // Skip if offline mid-precache
          }
        }
        const clientsList = await self.clients.matchAll({ type: "window" });
        for (const client of clientsList) {
          client.postMessage({
            type: "PRECACHE_POS_DONE",
            cachedCount,
            totalCount: routes.length,
          });
        }
      })()
    );
  }
});

async function clearPosHtmlCache() {
  try {
    const cache = await caches.open(CACHE_NAME);
    const keys = await cache.keys();
    await Promise.all(
      keys
        .filter((req) => {
          const p = new URL(req.url).pathname;
          return p === "/" || p.startsWith("/pos") || p.startsWith("/__rsc");
        })
        .map((req) => cache.delete(req))
    );
  } catch {
    // Ignore
  }
}

function cleanCachedResponse(res, bodyBuffer) {
  const headers = new Headers(res.headers);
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
    if (res.redirected && res.url.includes("/login")) {
      await clearPosHtmlCache();
      return;
    }
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (!ct.includes("text/html")) return;

    const htmlText = await res.text();
    const cleanRes = cleanCachedResponse(res, htmlText);
    const cache = await caches.open(CACHE_NAME);
    await cache.put(new Request(self.location.origin + pathKey), cleanRes);

    // Pre-cache every JS/CSS/font static bundle referenced by this screen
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

  // Dynamic API calls go directly to network / IndexedDB offline handlers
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
        return fetch(request)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(url.href, copy));
            }
            return res;
          })
          .catch(() => new Response("", { status: 504 }));
      })
    );
    return;
  }

  // Stale-While-Revalidate for RSC client transitions (<5ms instant tab switch)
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

        const revalidate = fetch(request)
          .then(async (res) => {
            if (res.ok && !res.redirected) {
              await cacheRscResponse(url.pathname, res.clone());
            }
            return res;
          })
          .finally(finishBg);

        if (cachedRsc) {
          revalidate.catch(() => {});
          return cachedRsc;
        }

        try {
          return await revalidate;
        } catch {
          return Response.error();
        }
      })()
    );
    return;
  }

  // Stale-While-Revalidate for POS & Login HTML pages (instant offline/weak-network load + background refresh)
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
        const cacheKeyPath = url.pathname === "/" ? "/pos" : url.pathname;
        const cachedExact = await caches.match(
          self.location.origin + cacheKeyPath,
          { ignoreVary: true }
        );

        const revalidate = fetch(request)
          .then(async (res) => {
            if (res.redirected && res.url.includes("/login")) {
              await clearPosHtmlCache();
              return res;
            }
            if (res.ok && res.type === "basic") {
              const finalPath = res.redirected
                ? new URL(res.url).pathname
                : url.pathname;
              await cacheHtmlAndReferencedAssets(finalPath, res.clone());
            }
            return res;
          })
          .finally(finishBg);

        if (cachedExact) {
          revalidate.catch(() => {});
          return cachedExact;
        }

        try {
          return await revalidate;
        } catch {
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
            "<html><body style='font-family:sans-serif;padding:24px'><h2>Offline Mode</h2><p>Please open POS once while connected to internet to cache pages for offline billing.</p></body></html>",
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
