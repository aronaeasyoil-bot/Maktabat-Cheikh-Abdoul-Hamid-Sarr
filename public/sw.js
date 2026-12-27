// Hors ligne : fichiers statiques et page de secours. Jamais les médias ni les données privées.
const V = "mk-1", OFFLINE = "/hors-ligne.html";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll([OFFLINE, "/icon-192.png"])).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/") || e.request.headers.has("range")) return;
  if (e.request.mode === "navigate" && /^\/(assets\/|_next\/image)/.test(u.pathname)) return e.respondWith(Response.redirect("/", 302)); // photo ouverte seule
  if (e.request.mode === "navigate") return e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
  if (u.pathname.startsWith("/_next/static/") || u.pathname.startsWith("/assets/images/"))
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(V).then((c) => c.put(e.request, copy)); } return r; })));
});
