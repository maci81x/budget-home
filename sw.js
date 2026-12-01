// Budget Home · service worker: serve la pagina anche senza rete.
// La pagina si prende sempre prima dalla rete, quindi una versione nuova arriva da sola.
// Le risposte di Supabase non passano mai da questa cache.
const CACHE = 'bh-app';
const PAGINA = new URL('./index.html', self.location).href;
const GUSCIO = [PAGINA, ...['./manifest.json', './icona.png', './icona-192.png'].map(f => new URL(f, self.location).href)];
const LIBRERIA = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await Promise.all([...GUSCIO, LIBRERIA].map(async u => {
    const r = await fetch(u, {cache: 'no-cache'});
    if (!r.ok) throw new Error(u + ' ' + r.status);
    await c.put(u, r);
  }));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function primaLaRete(richiesta, chiave, evento) {
  const c = await caches.open(CACHE);
  const rete = fetch(richiesta, {cache: 'no-cache'}).then(async r => {
    if (r.ok && !r.redirected) await c.put(chiave, r.clone());
    return r;
  });
  evento.waitUntil(rete.catch(() => {}));
  const copia = () => c.match(chiave);
  try {
    // con una rete lentissima, dopo 5 secondi si apre la copia
    const r = await Promise.race([rete, new Promise(ok => setTimeout(ok, 5000))]);
    if (r && r.status < 500) return r;
    return (await copia()) || r || rete;
  } catch (err) {
    return (await copia()) || Response.error();
  }
}

self.addEventListener('fetch', e => {
  const {request: q} = e, u = new URL(q.url);
  if (q.method !== 'GET') return;
  if (q.mode === 'navigate') {
    // solo la pagina dell'app: un altro file aperto nel browser non deve prendere il suo posto nella copia
    if (u.origin === self.location.origin && [new URL('./', PAGINA).pathname, new URL(PAGINA).pathname].includes(u.pathname))
      e.respondWith(primaLaRete(q.url, PAGINA, e));
  } else if (q.url === LIBRERIA) {
    e.respondWith(caches.match(LIBRERIA).then(r => r || fetch(q)));
  } else if (GUSCIO.slice(1).includes(q.url)) {
    e.respondWith(primaLaRete(q, q.url, e));
  }
});
