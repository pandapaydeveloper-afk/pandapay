const STATIC_CACHE = "pandapay-static-v2";
const WALLET_CACHE = "pandapay-wallet-v1";

const PRECACHE_URLS = [
  "/manifest.webmanifest",
  "/brand/logo-app-icon.png",
  "/brand/logo-app-icon-maskable.png",
  "/brand/ficha-panda.png",
  "/brand/ficha-panda-bartender.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  const allowed = new Set([STATIC_CACHE, WALLET_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !allowed.has(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isExcludedPath(pathname) {
  return (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/superadmin") ||
    pathname.startsWith("/staff") ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/api/admin") ||
    pathname.startsWith("/api/superadmin") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/webhooks") ||
    pathname.startsWith("/api/qr") ||
    pathname.startsWith("/api/client/checkout")
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isExcludedPath(url.pathname)) return;

  // Billetera Mis QR y su API: network-first con respaldo offline para boliches con baja señal
  if (
    url.pathname === "/mis-qr" ||
    url.pathname === "/api/client/my-qrs"
  ) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(WALLET_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request)),
    );
    return;
  }

  // Assets estáticos y marca: cache-first con refresco en segundo plano
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/brand/") ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches
                .open(STATIC_CACHE)
                .then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkFetch;
      }),
    );
  }
});
