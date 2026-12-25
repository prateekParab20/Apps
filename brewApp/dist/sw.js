/* Brewsense minimal service worker — required for installability */
const CACHE = "brewsense-v15";
const PRECACHE = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const isDoc =
    request.mode === "navigate" ||
    request.destination === "document" ||
    url.pathname.endsWith(".html");
  event.respondWith(
    (isDoc
      ? fetch(request)
          .then((res) => {
            if (res.ok && url.origin === self.location.origin) {
              const copy = res.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return res;
          })
          .catch(() => caches.match(request))
      : caches.match(request).then((cached) => {
          const network = fetch(request)
            .then((res) => {
              if (res.ok && url.origin === self.location.origin) {
                const copy = res.clone();
                caches.open(CACHE).then((cache) => cache.put(request, copy));
              }
              return res;
            })
            .catch(() => cached);
          return cached || network;
        })),
  );
});
