/* Change this version whenever the offline shell or precache list changes. */
const CACHE_NAME = "andrix-learning-shell-v1.0.8";
const APP_SCOPE = new URL(self.registration.scope);
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./quiz.html",
  "./quiz.html?paragraph=greek-science",
  "./parent.html",
  "./achievements.html",
  "./learning.css",
  "./engine.js",
  "./progress.js",
  "./catalog.js",
  "./quiz.js?v=20261215-snapshotrestore",
  "./parent.js",
  "./achievements.js",
  "./pwa.js",
  "./manifest.webmanifest",
  "./data/history.json",
  "./data/questions.json",
  "./data/assessments.json",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/andrix-icon.svg",
  "./assets/andrix-icon-192.png",
  "./assets/badge-first-steps.png",
  "./assets/badge-historian.png",
  "./assets/badge-laurel-star.png",
  "./assets/badge-patient-scholar.png",
  "./assets/greek-amphora.jpg",
  "./assets/greek-owl.jpg",
  "./assets/greek-palace.jpg",
  "./assets/greek-ship.jpg",
  "./assets/greek-theatre.jpg",
  "./assets/greek-torch.jpg"
];

function isAppRequest(url) {
  return url.origin === APP_SCOPE.origin && url.pathname.startsWith(APP_SCOPE.pathname);
}

function isPrivateOrApi(request, url) {
  return request.method !== "GET" || request.headers.has("Authorization") ||
    url.pathname.includes("/api/") || url.hostname.endsWith(".workers.dev");
}

async function cacheableFetch(request, cache) {
  const response = await fetch(request);
  if (response.ok && response.type === "basic") await cache.put(request, response.clone());
  return response;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(PRECACHE_URLS.map((path) => new Request(new URL(path, APP_SCOPE), { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith("andrix-learning-shell-") && name !== CACHE_NAME).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (!isAppRequest(url) || isPrivateOrApi(request, url)) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await cacheableFetch(request, cache);
        if (response.ok) return response;
        return await cache.match(request, { ignoreSearch: true }) ||
          await cache.match(new URL("./index.html", APP_SCOPE).href) || response;
      }
      catch {
        return await cache.match(request, { ignoreSearch: true }) ||
          await cache.match(new URL("./index.html", APP_SCOPE).href) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) {
      event.waitUntil(cacheableFetch(request, cache).catch(() => undefined));
      return cached;
    }
    try { return await cacheableFetch(request, cache); }
    catch { return Response.error(); }
  })());
});
