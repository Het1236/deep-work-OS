const CACHE = 'life-os-v1'
const APP_SHELL = ['/']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(APP_SHELL)).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  // The phone screens say "no internet" themselves; the cached home page would be the wrong page.
  if (url.pathname === '/m') return
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/auth')) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () =>
        (await caches.match(request)) ||
        (await caches.match('/')) ||
        new Response('<h1>Offline</h1><p>Reconnect to use Life OS.</p>', {
          headers: { 'Content-Type': 'text/html' },
        })
      )
    )
  }
})
