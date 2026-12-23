/* Para que la app abra aunque no haya señal en el súper.
   - Archivos propios: primero la red (siempre lo más nuevo); si tarda o falla, la copia guardada.
   - SDK de Firebase: primero la copia guardada (tiene versión fija en la dirección). */
const CACHE = "nuestro-super-v1";
const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
const BASE = ["./", "css/estilos.css", "js/app.js", "js/texto.js", "js/config.js", "js/vendor/Sortable.min.js",
  "data/recetas.json", "img/avatar/ella.jpg", "img/avatar/yo.jpg"];

self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(async c => {
    await c.addAll(BASE.map(u => new Request(u, { cache: "no-cache" })));
    await Promise.allSettled(["firebase-app.js", "firebase-firestore.js"].map(f => c.add(SDK + f)));
  }));
});
self.addEventListener("activate", e => e.waitUntil(
  // Solo se borran las cachés de esta app: el dominio se comparte con otras.
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("nuestro-super-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

async function red(req) {
  const c = await caches.open(CACHE);
  const guardada = await c.match(req, { ignoreSearch: true });
  const pedido = fetch(req, { cache: "no-cache" }).then(r => {
    if (r.ok) { const u = new URL(req.url); u.search = ""; c.put(u.href, r.clone()); }
    return r;
  });
  if (!guardada) return pedido;
  pedido.catch(() => {});
  return Promise.race([pedido.catch(() => guardada), new Promise(ok => setTimeout(() => ok(guardada), 3000))]);
}
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  if (e.request.url.startsWith(SDK)) {
    e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request.url)) ||
      fetch(e.request).then(r => { if (r.ok) c.put(e.request.url, r.clone()); return r; })));
  } else if (e.request.url.startsWith(self.registration.scope)) e.respondWith(red(e.request));
});
