/**
 * Baixa e embute no app as fotos das 77 aves (licenças livres), com créditos.
 *
 * Fontes, em ordem:
 *   1. Imagem principal do artigo da espécie na Wikipédia (arquivo do Wikimedia Commons),
 *      aceita só se a licença for livre (CC BY, CC BY-SA, CC0, domínio público…).
 *   2. Foto padrão do táxon no iNaturalist com licença CC (cc-by, cc-by-sa, cc0).
 *   3. Busca no Wikimedia Commons pelo nome científico (primeiro arquivo com licença livre).
 * Saída:
 *   assets/birds/<id>.webp     (máx. 640 px, WebP q≈78)
 *   src/db/birdImages.js       (mapa id → arquivo, autor, licença, fonte)
 *
 * Uso: npm i sharp && node scripts/fetch-bird-images.mjs
 * (roda no GitHub Actions: .github/workflows/fetch-bird-images.yml)
 */
import { writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { AMAZONIA_PANTANAL } from '../src/db/data/amazoniaPantanal.js';
import { MATA_ATLANTICA_CERRADO } from '../src/db/data/mataAtlanticaCerrado.js';
import { GRUPOS_ECOLOGICOS } from '../src/db/data/gruposEcologicos.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'assets', 'birds');
const UA = { 'User-Agent': 'bird-image-fetch/1.0 (GitHub Actions; open-source PWA)' };
const FREE = /(cc[ -]?by|cc[ -]?0|cc-by-sa|creative commons|public domain|pd-|^pd$|no restrictions)/i;
const NONFREE_INAT = /^(cc-by-nc|cc-by-nd|cc-by-nc-sa|cc-by-nc-nd)$/i;
const birds = [...AMAZONIA_PANTANAL, ...MATA_ATLANTICA_CERRADO, ...GRUPOS_ECOLOGICOS];
/** Remove tags HTML. */
const strip = (s = '') => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
/** Pausa por alguns milissegundos. */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** fetch com novas tentativas e respeito ao limite de taxa (HTTP 429 / Retry-After). */
async function get(url) {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(url, { headers: UA });
    if (r.ok) return r;
    const wait = Number(r.headers.get('retry-after')) * 1000 || 4000 * 2 ** i;
    console.warn(`  HTTP ${r.status}, nova tentativa em ${Math.round(wait / 1000)}s`);
    await sleep(Math.min(wait, 60000));
  }
  throw new Error('HTTP falhou: ' + url);
}
/** Busca e converte JSON com novas tentativas. */
const json = async (url) => (await get(url)).json();

/** Foto principal do artigo da espécie na Wikipédia, se a licença for livre. */
async function fromWikipedia(b) {
  const api = 'https://en.wikipedia.org/w/api.php?';
  const q = await json(api + new URLSearchParams({ action: 'query', format: 'json', redirects: '1', prop: 'pageimages', piprop: 'name', titles: b.sci }));
  const page = Object.values(q.query?.pages || {})[0];
  if (!page?.pageimage) return null;
  const file = 'File:' + page.pageimage;
  const info = await json(api + new URLSearchParams({ action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '800', titles: file }));
  const ii = Object.values(info.query?.pages || {})[0]?.imageinfo?.[0];
  if (!ii) return null;
  const md = ii.extmetadata || {};
  const license = strip(md.LicenseShortName?.value);
  if (!FREE.test(license)) return null;
  return {
    url: ii.thumburl || ii.url,
    artist: strip(md.Artist?.value || 'Autor desconhecido').slice(0, 140),
    license, licenseUrl: md.LicenseUrl?.value || '',
    source: ii.descriptionurl, provider: 'Wikimedia Commons'
  };
}

/** Foto padrão do táxon no iNaturalist, se a licença for CC livre. */
async function fromINat(b) {
  const q = await json('https://api.inaturalist.org/v1/taxa?' + new URLSearchParams({ q: b.sci, rank: 'species', per_page: '1' }));
  const t = q.results?.[0];
  const p = t?.default_photo;
  if (!p || !p.license_code || NONFREE_INAT.test(p.license_code)) return null;
  return {
    url: (p.medium_url || p.url).replace(/\/(square|medium|small)\./, '/large.'),
    artist: strip(p.attribution).slice(0, 140),
    license: p.license_code.toUpperCase(), licenseUrl: '',
    source: `https://www.inaturalist.org/taxa/${t.id}`, provider: 'iNaturalist'
  };
}

/** Último recurso: busca no próprio Wikimedia Commons um arquivo com o nome científico e licença livre. */
/**
 * Ajustes manuais: espécies cuja foto automática ficou ruim (ex.: bando distante).
 * Para elas, buscamos no Commons com um termo mais específico e ignoramos o arquivo rejeitado.
 */
const OVERRIDES = {
  'periquito-australiano': { search: 'Melopsittacus undulatus male', reject: /Mount_Hope/i }
};

async function fromCommonsSearch(b, search = `"${b.sci}"`, reject = null) {
  const api = 'https://commons.wikimedia.org/w/api.php?';
  const q = await json(api + new URLSearchParams({
    action: 'query', format: 'json', generator: 'search', gsrsearch: `${search} filetype:bitmap`, gsrnamespace: '6', gsrlimit: '10',
    prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '800'
  }));
  const pages = Object.values(q.query?.pages || {}).sort((x, y) => (x.index || 0) - (y.index || 0));
  for (const p of pages) {
    const ii = p.imageinfo?.[0];
    const md = ii?.extmetadata || {};
    const license = strip(md.LicenseShortName?.value);
    if (!ii || !FREE.test(license) || (reject && reject.test(ii.url))) continue;
    return {
      url: ii.thumburl || ii.url,
      artist: strip(md.Artist?.value || 'Autor desconhecido').slice(0, 140),
      license, licenseUrl: md.LicenseUrl?.value || '',
      source: ii.descriptionurl, provider: 'Wikimedia Commons'
    };
  }
  return null;
}

await mkdir(OUT, { recursive: true });
// Incremental: mantém as fotos já baixadas (se o arquivo existir)
let map = {};
try { map = (await import('../src/db/birdImages.js')).BIRD_IMAGES || {}; } catch { /* primeira execução */ }
for (const id of Object.keys(map)) if (!existsSync(path.join(root, map[id].file))) delete map[id];
const missing = [];
for (const b of birds) {
  const ov = OVERRIDES[b.id];
  if (ov && map[b.id] && ov.reject.test(map[b.id].source || '')) delete map[b.id];
  if (map[b.id]) { console.log('=', b.id); continue; }
  let meta = null;
  if (ov) { try { meta = await fromCommonsSearch(b, ov.search, ov.reject); } catch (e) { console.warn('override', b.id, e.message); } }
  if (!meta) try { meta = await fromWikipedia(b); } catch (e) { console.warn('wiki', b.id, e.message); }
  if (!meta) { try { meta = await fromINat(b); } catch (e) { console.warn('inat', b.id, e.message); } }
  if (!meta) { try { meta = await fromCommonsSearch(b); } catch (e) { console.warn('commons', b.id, e.message); } }
  if (!meta) { missing.push(b.id); console.log('✗', b.id); continue; }
  try {
    const r = await get(meta.url);
    const buf = Buffer.from(await r.arrayBuffer());
    const out = await sharp(buf).rotate().resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
    await writeFile(path.join(OUT, `${b.id}.webp`), out);
    map[b.id] = { file: `assets/birds/${b.id}.webp`, ...meta, bytes: out.length };
    console.log('✔', b.id, meta.provider, meta.license, Math.round(out.length / 1024) + ' KB');
  } catch (e) { missing.push(b.id); console.log('✗', b.id, e.message); }
  await sleep(1200);
}

const js = `/**
 * Fotos das aves embutidas no app (geradas por scripts/fetch-bird-images.mjs).
 * Todas com licença livre; autor, licença e fonte são exibidos no app.
 * Espécies ausentes usam a ilustração SVG gerada localmente.
 */
export const BIRD_IMAGES = ${JSON.stringify(Object.fromEntries(birds.filter((b) => map[b.id]).map((b) => [b.id, map[b.id]])), null, 2)};
`;
await writeFile(path.join(root, 'src', 'db', 'birdImages.js'), js);
console.log(`\nTotal: ${Object.keys(map).length}/${birds.length}. Sem foto livre: ${missing.join(', ') || 'nenhuma'}`);
