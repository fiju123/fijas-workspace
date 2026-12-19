const fallbackCache = 'fijas-workspace-offline-v1'
const fallback = '/offline.html'

self.addEventListener('install', event => {
  event.waitUntil(caches.open(fallbackCache).then(cache => cache.add(fallback)))
})

self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    self.clients.claim(),
    caches.keys().then(keys => Promise.all(keys
      .filter(key => key.startsWith('fijas-workspace-offline-') && key !== fallbackCache)
      .map(key => caches.delete(key)))),
  ]))
})

self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || request.mode !== 'navigate' || url.origin !== self.location.origin) return
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(fallbackCache)
    return (await cache.match(fallback)) || Response.error()
  }))
})
