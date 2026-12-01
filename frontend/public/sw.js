/* Rumbo service worker: la app abre sin señal (en el aeropuerto, en el avión) con lo último que vio. */
const VERSION = 'rumbo-v1'
const SHELL = `${VERSION}-shell`
const DATA = `${VERSION}-data`

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(['/app/', '/app/manifest.webmanifest', '/app/icons/icon.svg'])))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))),
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  // API: red primero, si no hay señal devolvemos lo último guardado
  if (url.pathname.startsWith('/api/') && !url.pathname.includes('/download/')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(DATA).then((c) => c.put(req, copy))
          }
          return res
        })
        .catch(() =>
          caches.match(req).then(
            (hit) =>
              hit ||
              new Response(JSON.stringify({ detail: 'Sin conexión', offline: true }), {
                status: 503,
                headers: { 'Content-Type': 'application/json' },
              }),
          ),
        ),
    )
    return
  }

  // Archivos compilados: caché primero (tienen hash en el nombre)
  if (url.pathname.startsWith('/app/assets/') || url.pathname.startsWith('/app/icons/')) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone()
            caches.open(SHELL).then((c) => c.put(req, copy))
            return res
          }),
      ),
    )
    return
  }

  // Navegación dentro de la app: red primero, si no el index guardado
  if (req.mode === 'navigate' && url.pathname.startsWith('/app')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(SHELL).then((c) => c.put('/app/', copy))
          return res
        })
        .catch(() => caches.match('/app/')),
    )
  }
})
