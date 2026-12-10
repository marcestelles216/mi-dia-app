// Service worker mínimo: guarda el aspecto de la app para que abra rápido.
// Los datos siempre llegan en vivo de Firebase y Google Calendar.
const V = "midia-v24";
const BASE = ["./", "index.html", "css/app.css", "js/main.js", "js/demo-ayuda.js", "js/util.js", "js/store.js", "js/seed.js", "js/gcal.js", "js/calendario.js", "js/horario.js", "js/series.js", "js/volcado.js", "js/semana.js", "js/departamento.js", "js/guardado.js", "js/config.js", "img/sello.png", "img/ranas.jpg", "manifest.webmanifest"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(BASE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/__/")) return;
  // Primero la red (para tener siempre la última versión); si no hay conexión, la copia guardada.
  e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(V).then((ca) => ca.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match("index.html"))));
});
