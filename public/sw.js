const CACHE = "scoop-v3";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const base = new URL("./", self.location).href;
      const assets = [
        "./",
        "./index.html",
        "./styles.css",
        "./favicon.svg",
        "./js/app.js",
        "./js/scoop.js",
        "./js/glossary.js",
        "./js/plain.js",
        "./js/practice.js",
        "./js/storage.js",
        "./js/audio.js",
        "./js/speech.js",
        "./js/canvas.js",
        "./data/lessons.json",
        "./data/glossary.json",
        "./fonts/atkinson-hyperlegible-latin-400-normal.woff2",
        "./fonts/atkinson-hyperlegible-latin-700-normal.woff2",
        "./fonts/atkinson-hyperlegible-latin-400-italic.woff2",
        "./fonts/fraunces-latin-600-normal.woff2",
        "./fonts/fraunces-latin-700-normal.woff2",
      ].map((path) => new URL(path, base).href);
      await cache.addAll(assets);
      self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
      self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(
    (async () => {
      const cached = await caches.match(event.request);
      if (cached) return cached;
      try {
        const res = await fetch(event.request);
        const cache = await caches.open(CACHE);
        cache.put(event.request, res.clone());
        return res;
      } catch (err) {
        const fallback = await caches.match("./index.html");
        if (fallback) return fallback;
        throw err;
      }
    })(),
  );
});
