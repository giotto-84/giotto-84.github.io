// Tiene l'app e le zone di mappa già viste sul telefono, per usarle senza campo.
// A ogni modifica dell'app cambia VERSIONE, altrimenti i telefoni tengono quella vecchia.
const VERSIONE = 'app-1';
const MAPPE = 'mappe-1';
const MAX_MAPPE = 3000;          // riquadri di mappa conservati
const FRESCO = 30 * 864e5;       // dopo 30 giorni prova a riscaricarli
const FILE = ['./', 'leaflet.js', 'leaflet.css', 'manifest.webmanifest', 'icon-192.png', 'icon-180.png'];
const SERVER_MAPPE = ['tile.openstreetmap.org', 'server.arcgisonline.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSIONE)
    .then(c => c.addAll(FILE.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    // tocca solo le cache di questa app: il sito ne ospita anche altre
    .then(k => Promise.all(k.filter(n => n.startsWith('app-') && n !== VERSIONE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

let scritte = 0;
async function riquadro(e) {
  const c = await caches.open(MAPPE);
  const salvato = await c.match(e.request.url);
  if (salvato && Date.now() - Number(salvato.headers.get('x-salvato')) < FRESCO) return salvato;
  try {
    const r = await fetch(e.request);
    if (r.ok) {
      const copia = r.clone();
      e.waitUntil((async () => {
        const b = await copia.blob();
        await c.put(e.request.url, new Response(b, { headers: { 'content-type': b.type, 'x-salvato': String(Date.now()), 'access-control-allow-origin': '*' } }));
        if (++scritte % 100 === 1) {
          const k = await c.keys();
          await Promise.all(k.slice(0, Math.max(0, k.length - MAX_MAPPE)).map(x => c.delete(x)));
        }
      })().catch(() => {}));
    }
    return r;
  } catch (err) {
    if (salvato) return salvato;
    throw err;
  }
}

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (SERVER_MAPPE.includes(u.hostname)) return e.respondWith(riquadro(e));
  if (u.origin !== location.origin) return;
  e.respondWith(caches.open(VERSIONE)
    .then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true }))
    .then(r => r || fetch(e.request)));
});
