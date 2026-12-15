const CACHE_NAME = "biblora-shell-v3";
const APP_SHELL = ["/", "/offline", "/manifest.webmanifest", "/icon.svg"];
const CACHEABLE_NAVIGATIONS = new Set(["/", "/offline"]);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) {
    return;
  }

  if (request.mode === "navigate") {
    const cacheable = CACHEABLE_NAVIGATIONS.has(url.pathname);

    event.respondWith(
      fetch(request)
        .then((response) => {
          // Never cache authenticated or user-specific pages such as /library,
          // /account, and /read. Only the public shell is eligible for caching.
          if (cacheable && response.ok) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(url.pathname, copy));
          }
          return response;
        })
        .catch(async () => {
          if (cacheable) {
            return (await caches.match(url.pathname)) || (await caches.match("/offline")) || Response.error();
          }
          return (await caches.match("/offline")) || Response.error();
        })
    );
    return;
  }

  if (["style", "script", "font", "image"].includes(request.destination)) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      }))
    );
  }
});
