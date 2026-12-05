/**
 * Referências visuais (imagem base) das aves.
 *
 * Fonte: fotografias livres (Creative Commons / domínio público) do Wikimedia Commons,
 * localizadas pela imagem principal do artigo da espécie na Wikipédia (busca pelo nome científico).
 * Na primeira visita online, o app resolve as URLs + créditos (autor/licença) em lote e
 * baixa as imagens para o Cache Storage — a partir daí tudo funciona offline.
 * Sem rede (ou sem licença livre), usa a ilustração SVG gerada localmente (`svgFallback`).
 */
import { BIRDS, getMeta, setMeta, updateBirdImage } from './birdsDatabase.js';
import { BIRD_IMAGES } from './birdImages.js';

/** URL absoluta de uma foto embutida no app (assets/birds/<id>.webp). */
const bundledUrl = (id) => (BIRD_IMAGES[id] ? new URL('../../' + BIRD_IMAGES[id].file, import.meta.url).href : null);
/** Créditos de uma foto embutida, no mesmo formato das resolvidas em tempo de execução. */
const bundledCredit = (id) => BIRD_IMAGES[id] && {
  url: bundledUrl(id), artist: BIRD_IMAGES[id].artist, license: BIRD_IMAGES[id].license,
  licenseUrl: BIRD_IMAGES[id].licenseUrl, filePage: BIRD_IMAGES[id].source, provider: BIRD_IMAGES[id].provider, bundled: true
};

const API = 'https://en.wikipedia.org/w/api.php';
export const IMAGE_CACHE = 'modo-ave-bird-images-v1';
const META_KEY = 'birdImages.v1';
const FREE_LICENSE = /(cc[ -]?by|cc[ -]?0|cc-by-sa|creative commons|public domain|pd-|^pd$|gfdl|no restrictions)/i;

/** Remove tags HTML dos metadados de autoria. */
const stripHtml = (s = '') => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

/** Chamada à API da Wikipédia com CORS liberado (origin=*). */
async function api(params) {
  const url = API + '?' + new URLSearchParams({ format: 'json', origin: '*', ...params });
  const r = await fetch(url, { mode: 'cors' });
  if (!r.ok) throw new Error('Wikipedia API ' + r.status);
  return r.json();
}

/** Resolve imagem principal + créditos para todas as aves (em lotes de 40). */
export async function resolveImageMap(force = false) {
  const cached = await getMeta(META_KEY);
  const pending = BIRDS.filter((b) => !BIRD_IMAGES[b.id]);
  if (!pending.length) return cached || {};
  if (cached && !force && pending.every((b) => cached[b.id])) return cached;
  if (!navigator.onLine) return cached || {};
  const map = { ...(cached || {}) };
  for (let i = 0; i < pending.length; i += 40) {
    const chunk = pending.slice(i, i + 40);
    const data = await api({
      action: 'query', redirects: '1', prop: 'pageimages', piprop: 'name|thumbnail', pithumbsize: '640',
      titles: chunk.map((b) => b.nomeCientifico).join('|')
    });
    const q = data.query || {};
    const alias = {};
    for (const n of q.normalized || []) alias[n.to] = n.from;
    for (const n of q.redirects || []) alias[n.to] = alias[n.from] || n.from;
    const files = {};
    for (const p of Object.values(q.pages || {})) {
      const original = alias[p.title] || p.title;
      const bird = chunk.find((b) => b.nomeCientifico === original);
      if (bird && p.pageimage && p.thumbnail) {
        files['File:' + p.pageimage] = { birdId: bird.id, url: p.thumbnail.source, page: p.title };
      }
    }
    const titles = Object.keys(files);
    if (!titles.length) continue;
    const info = await api({
      action: 'query', prop: 'imageinfo', iiprop: 'extmetadata|url',
      iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl', titles: titles.join('|')
    });
    const inorm = {};
    for (const n of info.query?.normalized || []) inorm[n.to] = n.from;
    for (const p of Object.values(info.query?.pages || {})) {
      const key = inorm[p.title] || p.title;
      const f = files[key] || files[p.title];
      const ii = p.imageinfo && p.imageinfo[0];
      if (!f || !ii) continue;
      const md = ii.extmetadata || {};
      const license = stripHtml(md.LicenseShortName?.value || '');
      if (!FREE_LICENSE.test(license)) continue; // só imagens livres
      map[f.birdId] = {
        url: f.url,
        file: p.title,
        filePage: ii.descriptionurl,
        artist: stripHtml(md.Artist?.value || 'Autor desconhecido').slice(0, 120),
        license,
        licenseUrl: md.LicenseUrl?.value || '',
        article: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(f.page.replace(/ /g, '_'))
      };
    }
  }
  await setMeta(META_KEY, map);
  await Promise.all(Object.entries(map).map(([id, img]) => updateBirdImage(id, img).catch(() => {})));
  return map;
}

/** Baixa todas as imagens resolvidas para o Cache Storage (uso offline). */
export async function prefetchImages(map, onProgress = () => {}) {
  if (!('caches' in window)) return;
  const cache = await caches.open(IMAGE_CACHE);
  const entries = Object.values(map).filter((m) => !m.bundled);
  let done = 0;
  const queue = [...entries];
  const worker = async () => {
    while (queue.length) {
      const img = queue.shift();
      try {
        if (!(await cache.match(img.url))) {
          const r = await fetch(img.url, { mode: 'cors' });
          if (r.ok) await cache.put(img.url, r);
        }
      } catch { /* segue para a próxima */ }
      onProgress(++done, entries.length);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
}

/** Conta quantas fotos estão disponíveis offline. */
export async function countCachedImages(map) {
  if (!('caches' in window) || !map) return 0;
  const cache = await caches.open(IMAGE_CACHE);
  let n = 0;
  for (const img of Object.values(map)) if (img.bundled || await cache.match(img.url)) n++;
  return n;
}

/** Carrega uma imagem com CORS habilitado (para uso no canvas). */
function loadImage(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.decoding = 'async';
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
}

/**
 * Retorna um elemento desenhável (Image/ImageBitmap) da ave: foto livre em cache → rede → SVG.
 * @returns {Promise<{img: CanvasImageSource, source: 'photo'|'svg', credit?: object}>}
 */
export async function getBirdDrawable(bird) {
  const local = bundledCredit(bird.id);
  if (local) {
    try { return { img: await loadImage(local.url), source: 'photo', credit: local }; } catch { /* segue */ }
  }
  const map = (await getMeta(META_KEY)) || {};
  const credit = map[bird.id];
  if (credit) {
    try {
      let blob = null;
      if ('caches' in window) {
        const cache = await caches.open(IMAGE_CACHE);
        const hit = await cache.match(credit.url);
        if (hit) blob = await hit.blob();
        else if (navigator.onLine) {
          const r = await fetch(credit.url, { mode: 'cors' });
          if (r.ok) { await cache.put(credit.url, r.clone()); blob = await r.blob(); }
        }
      }
      if (blob) {
        const url = URL.createObjectURL(blob);
        const img = await loadImage(url);
        return { img, source: 'photo', credit };
      }
    } catch { /* cai para o SVG */ }
  }
  const img = await loadImage(bird.svgFallback);
  return { img, source: 'svg' };
}

/** Créditos de todas as fotos: embutidas + resolvidas em tempo de execução. */
export async function getImageCredits() {
  const out = { ...((await getMeta(META_KEY)) || {}) };
  for (const id of Object.keys(BIRD_IMAGES)) out[id] = bundledCredit(id);
  return out;
}

/** Quantidade de fotos que já vêm embutidas no app. */
export const bundledCount = () => Object.keys(BIRD_IMAGES).length;
