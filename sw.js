/**
 * Modo Ave — Service Worker (nativo, estruturado).
 *  • Precache de 100% do App Shell: HTML, CSS, JS, fontes, ícones, banco de aves e ilustrações.
 *  • Cache-first para fotos das aves (Wikimedia Commons) e para o runtime do ONNX (WASM).
 *  • Os pesos do SD-Turbo NÃO passam por aqui: ficam no OPFS (gerenciados por webgpuEngine.js).
 */
const VERSION = 'v1.0.0';
const SHELL_CACHE = `modo-ave-shell-${VERSION}`;
const IMAGE_CACHE = 'modo-ave-bird-images-v1';
const AI_RUNTIME_CACHE = 'modo-ave-ai-runtime-v1';

const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './og-thumbnail.png',
  './src/main.js',
  './src/styles/main.css',
  './src/db/birdsDatabase.js',
  './src/db/imageResolver.js',
  './src/db/data/amazoniaPantanal.js',
  './src/db/data/mataAtlanticaCerrado.js',
  './src/db/data/gruposEcologicos.js',
  './src/quiz/quizEngine.js',
  './src/ai/webgpuEngine.js',
  './src/ai/clipTokenizer.js',
  './src/ai/artFallback.js',
  './src/ai/opfsWriter.worker.js',
  './src/ui/cardGenerator.js',
  './src/ui/birdArt.js',
  './vendor/qrcode.mjs',
  './fonts/plus-jakarta-sans-latin-400-normal.woff2',
  './fonts/plus-jakarta-sans-latin-500-normal.woff2',
  './fonts/plus-jakarta-sans-latin-600-normal.woff2',
  './fonts/plus-jakarta-sans-latin-700-normal.woff2',
  './fonts/plus-jakarta-sans-latin-800-normal.woff2',
  './fonts/playfair-display-latin-400-normal.woff2',
  './fonts/playfair-display-latin-600-normal.woff2',
  './fonts/playfair-display-latin-700-normal.woff2',
  './fonts/playfair-display-latin-400-italic.woff2',
  './fonts/playfair-display-latin-600-italic.woff2',
  './fonts/playfair-display-latin-700-italic.woff2'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = [SHELL_CACHE, IMAGE_CACHE, AI_RUNTIME_CACHE];
    for (const k of await caches.keys()) if (k.startsWith('modo-ave-') && !keep.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req, { ignoreSearch: false });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
  return res;
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(req, { ignoreSearch: true });
  const net = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
  return hit || (await net) || (req.mode === 'navigate' ? cache.match('./index.html') : Response.error());
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Pesos do modelo (Hugging Face) → sempre rede (vão para o OPFS); Range requests não podem ser cacheadas
  if (/huggingface\.co|hf\.co|xethub/.test(url.hostname) || req.headers.has('range')) return;

  // Fotos das aves (Wikimedia) → cache-first
  if (url.hostname === 'upload.wikimedia.org') {
    event.respondWith(cacheFirst(req, IMAGE_CACHE).catch(() => Response.error()));
    return;
  }
  // API da Wikipédia → rede (metadados já ficam no IndexedDB)
  if (url.hostname.endsWith('wikipedia.org')) return;

  if (url.origin === self.location.origin) {
    // Runtime ONNX (≈29 MB) → cache-first sob demanda
    if (url.pathname.includes('/vendor/ort/')) {
      event.respondWith(cacheFirst(req, AI_RUNTIME_CACHE));
      return;
    }
    if (req.mode === 'navigate') {
      event.respondWith(staleWhileRevalidate(new Request('./index.html')));
      return;
    }
    event.respondWith(staleWhileRevalidate(req));
  }
});

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });
