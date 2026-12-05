/**
 * Baixa e embute no app as fotos das 77 aves (licenças livres), com créditos.
 *
 * Fontes, em ordem:
 *   1. Imagem principal do artigo da espécie na Wikipédia (arquivo do Wikimedia Commons),
 *      aceita só se a licença for livre (CC BY, CC BY-SA, CC0, domínio público…).
 *   2. Foto padrão do táxon no iNaturalist com licença CC (cc-by, cc-by-sa, cc0).
 * Saída:
 *   assets/birds/<id>.webp     (máx. 640 px, WebP q≈78)
 *   src/db/birdImages.js       (mapa id → arquivo, autor, licença, fonte)
 *
 * Uso: npm i sharp && node scripts/fetch-bird-images.mjs
 * (roda no GitHub Actions: .github/workflows/fetch-bird-images.yml)
 */
import { writeFile, mkdir } from 'node:fs/promises';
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
const strip = (s = '') => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function json(url) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: UA });
    if (r.ok) return r.json();
    await sleep(1500 * (i + 1));
  }
  throw new Error('HTTP falhou: ' + url);
}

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

async function fromINat(b) {
  const q = await json('https://api.inaturalist.org/v1/taxa?' + new URLSearchParams({ q: b.sci, rank: 'species', per_page: '1' }));
  const t = q.results?.[0];
  const p = t?.default_photo;
  if (!p || !p.license_code || NONFREE_INAT.test(p.license_code)) return null;
  return {
    url: (p.medium_url || p.url).replace('/square.', '/medium.'),
    artist: strip(p.attribution).slice(0, 140),
    license: p.license_code.toUpperCase(), licenseUrl: '',
    source: `https://www.inaturalist.org/taxa/${t.id}`, provider: 'iNaturalist'
  };
}

await mkdir(OUT, { recursive: true });
const map = {};
const missing = [];
for (const b of birds) {
  let meta = null;
  try { meta = await fromWikipedia(b); } catch (e) { console.warn('wiki', b.id, e.message); }
  if (!meta) { try { meta = await fromINat(b); } catch (e) { console.warn('inat', b.id, e.message); } }
  if (!meta) { missing.push(b.id); console.log('✗', b.id); continue; }
  try {
    const r = await fetch(meta.url, { headers: UA });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    const out = await sharp(buf).rotate().resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
    await writeFile(path.join(OUT, `${b.id}.webp`), out);
    map[b.id] = { file: `assets/birds/${b.id}.webp`, ...meta, bytes: out.length };
    console.log('✔', b.id, meta.provider, meta.license, Math.round(out.length / 1024) + ' KB');
  } catch (e) { missing.push(b.id); console.log('✗', b.id, e.message); }
  await sleep(300);
}

const js = `/**
 * Fotos das aves embutidas no app (geradas por scripts/fetch-bird-images.mjs).
 * Todas com licença livre; autor, licença e fonte são exibidos no app.
 * Espécies ausentes usam a ilustração SVG gerada localmente.
 */
export const BIRD_IMAGES = ${JSON.stringify(map, null, 2)};
`;
await writeFile(path.join(root, 'src', 'db', 'birdImages.js'), js);
console.log(`\nTotal: ${Object.keys(map).length}/${birds.length}. Sem foto livre: ${missing.join(', ') || 'nenhuma'}`);
