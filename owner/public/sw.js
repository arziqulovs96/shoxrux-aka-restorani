// Oddiy service worker: ilova o‘rnatiladigan bo‘lishi va internet bo‘lmasa ham ochilishi uchun.
// API so‘rovlari keshlanmaydi — har doim yangi ma'lumot.
const CACHE = "dostlik-egasi-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || !u.pathname.startsWith("/egasi/")) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => { const c = r.clone(); caches.open(CACHE).then((k) => k.put(e.request, c)); return r; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("/egasi/"))),
  );
});
