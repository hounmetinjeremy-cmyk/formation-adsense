// Service worker minimal : rend l'application installable et affiche une page hors ligne.
// Les pages protegees et l'API ne sont jamais mises en cache (connexion et paiement toujours verifies en ligne).
const V = "fa-v1";
const ASSETS = ["/offline", "/manifest.json", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== V).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
  if (r.mode === "navigate") {
    e.respondWith(fetch(r).catch(() => caches.match("/offline")));
    return;
  }
  if (ASSETS.includes(u.pathname)) {
    e.respondWith(caches.match(r).then((c) => c || fetch(r)));
  }
});
