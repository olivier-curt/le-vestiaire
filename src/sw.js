// Le Vestiaire : fonctionne hors ligne après la première ouverture.
// VERSION et FICHIERS_DU_BUILD sont remplis automatiquement par vite.config.js à chaque build.
const VERSION = "vestiaire-dev";
const FICHIERS_DU_BUILD = [];
const SHELL = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
  ...FICHIERS_DU_BUILD,
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(VERSION)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Page : réseau d'abord (pour recevoir les mises à jour), cache si hors ligne.
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((r) => {
          const c = r.clone();
          caches.open(VERSION).then((x) => x.put("index.html", c));
          return r;
        })
        .catch(() => caches.match("index.html", { ignoreVary: true })),
    );
    return;
  }
  // Polices Google et fichiers de l'app : cache d'abord.
  if (url.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(
      caches.match(req, { ignoreVary: true }).then(
        (hit) =>
          hit ||
          fetch(req).then((r) => {
            if (r.ok || r.type === "opaque") {
              const c = r.clone();
              caches.open(VERSION).then((x) => x.put(req, c));
            }
            return r;
          }),
      ),
    );
  }
});
