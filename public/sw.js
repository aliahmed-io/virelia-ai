const CACHE_NAME = "family-health-cache-v3";
const OFFLINE_PAGE = "/app-offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.add(new Request(OFFLINE_PAGE, { cache: "reload" }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith("family-health-cache-") && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const { origin, pathname } = new URL(request.url);
  if (origin !== self.location.origin || !/^\/(?:$|(?:ar|en)(?:\/|$))/.test(pathname)) return;

  // Keep server-rendered pages, session responses and medical files out of Cache Storage.
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(CACHE_NAME);
    return (await cache.match(OFFLINE_PAGE)) || Response.error();
  }));
});
