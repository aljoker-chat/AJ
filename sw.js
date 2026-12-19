// Service Worker - شات الجوكر
// بيجيب الملفات من النت الأول (عشان التحديثات توصل فوراً)، ولو مفيش نت بيستخدم النسخة المحفوظة.
const CACHE = "aljoker-v6";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // مش بنتدخل في Firebase والخطوط وأي موقع تاني
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    try {
      const res = await fetch(req.mode === "navigate" ? req : new Request(req, { cache: "no-cache" }));
      if (res && res.status === 200) {
        try {
          const cache = await caches.open(CACHE);
          await cache.put(req, res.clone());
        } catch (_) {}
      }
      return res;
    } catch (err) {
      const cached = await caches.match(req);
      if (cached) return cached;
      if (req.mode === "navigate") {
        const index = await caches.match("./index.html");
        if (index) return index;
      }
      throw err;
    }
  })());
});
