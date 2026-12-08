// Service worker de la PWA de OpenMind.
// Guarda la interfaz en el celular para que abra rapido; el chat, la voz y la memoria siempre van por red.
// Sube VERSION cuando cambies este archivo para limpiar la cache vieja.
const VERSION = 'openmind-v1'
const INICIO = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png']

// Nunca se cachean: API, MCP, login OAuth y metadatos.
const SIEMPRE_RED = ['/api/', '/mcp', '/.well-known/', '/oauth/']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(INICIO)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  // Solo GET del mismo sitio; Supabase, Gemini y la voz pasan directo.
  if (req.method !== 'GET' || url.origin !== self.location.origin) return
  if (SIEMPRE_RED.some((p) => url.pathname.startsWith(p))) return

  // Paginas: primero red (siempre la version nueva); sin red, la ultima guardada.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copia = res.clone()
          caches.open(VERSION).then((c) => c.put('/', copia))
          return res
        })
        .catch(() => caches.match('/')),
    )
    return
  }

  // Archivos con hash de Vite (/assets/...): no cambian, primero cache.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(req).then((guardado) => guardado ?? fetch(req).then((res) => {
        if (res.ok) {
          const copia = res.clone()
          caches.open(VERSION).then((c) => c.put(req, copia))
        }
        return res
      })),
    )
    return
  }

  // Lo demas (iconos, fuentes, modelos 3D): responde con lo guardado y actualiza por detras.
  event.respondWith(
    caches.match(req).then((guardado) => {
      const red = fetch(req).then((res) => {
        if (res.ok) {
          const copia = res.clone()
          caches.open(VERSION).then((c) => c.put(req, copia))
        }
        return res
      }).catch(() => guardado)
      return guardado ?? red
    }),
  )
})
