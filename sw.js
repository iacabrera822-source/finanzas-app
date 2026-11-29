/* Service worker mínimo: permite instalar la app y abrirla aunque falle la red un momento.
   Todo se pide siempre a la red primero (así cada actualización llega sola) y se guarda una copia
   para cuando falle la red; los datos de la planilla nunca se guardan aquí. */
var CACHE = 'finanzas-v1';
var BASE = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(BASE); })); self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // el endpoint de Google no pasa por aquí
  e.respondWith(fetch(e.request).then(function (r) {
    var copia = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copia); }); return r;
  }).catch(function () { return caches.match(e.request).then(function (r) { return r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()); }); }));
});
