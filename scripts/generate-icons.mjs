/**
 * Gera os ícones PNG do PWA e a thumbnail social a partir do favicon.svg.
 * Uso: node scripts/generate-icons.mjs   (requer Playwright + Chromium)
 * Saída: icons/icon-192.png, icons/icon-512.png, icons/icon-maskable-512.png,
 *        icons/apple-touch-icon.png (180), og-thumbnail-v2.png (1200×630)
 */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = await readFile(path.join(root, 'favicon.svg'), 'utf8');
const svgUrl = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
/** Lê uma fonte local como data URL. */
const font = async (f) => 'data:font/woff2;base64,' + (await readFile(path.join(root, 'fonts', f))).toString('base64');
await mkdir(path.join(root, 'icons'), { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage();

/** Renderiza um HTML e salva o PNG no tamanho exato. */
async function shot(html, w, h, out) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0">${html}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  await writeFile(path.join(root, out), await page.screenshot({ type: 'png', omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } }));
  console.log('✔', out);
}

/** Tag <img> do favicon no tamanho pedido. */
const icon = (s) => `<img src="${svgUrl}" width="${s}" height="${s}" style="display:block">`;
await shot(icon(192), 192, 192, 'icons/icon-192.png');
await shot(icon(512), 512, 512, 'icons/icon-512.png');
// Maskable: ícone com área segura (80%) sobre fundo verde-floresta
await shot(`<div style="width:512px;height:512px;background:#1E4D3B;display:grid;place-items:center">${icon(410)}</div>`, 512, 512, 'icons/icon-maskable-512.png');
// Apple: sem transparência
await shot(`<div style="width:180px;height:180px;background:#F4F8FA">${icon(180)}</div>`, 180, 180, 'icons/apple-touch-icon.png');

const jak = await font('plus-jakarta-sans-latin-600-normal.woff2');
const jak8 = await font('plus-jakarta-sans-latin-800-normal.woff2');
const pf = await font('playfair-display-latin-700-normal.woff2');
const pfi = await font('playfair-display-latin-700-italic.woff2');
await shot(`
<style>
@font-face{font-family:J;src:url(${jak})}@font-face{font-family:J8;src:url(${jak8})}
@font-face{font-family:P;src:url(${pf})}@font-face{font-family:PI;src:url(${pfi})}
.og{width:1200px;height:630px;position:relative;overflow:hidden;font-family:J;color:#fff;
background:linear-gradient(160deg,#0B1922 0%,#1E4D3B 55%,#2E7D5B 100%)}
.sun{position:absolute;right:-120px;top:-160px;width:620px;height:620px;border-radius:50%;
background:radial-gradient(circle,rgba(255,226,170,.85),rgba(224,122,63,.25) 50%,transparent 70%)}
.canopy{position:absolute;left:0;right:0;bottom:0;height:170px}
h1{position:absolute;left:80px;top:150px;margin:0;font:700 82px/1.05 P;max-width:720px}
h1 em{font-family:PI;color:#FFB27A}
p{position:absolute;left:84px;top:390px;margin:0;font-size:28px;opacity:.9;max-width:640px}
.tag{position:absolute;left:84px;top:84px;font:800 26px J8;letter-spacing:.16em;color:#9FE0C0}
.logo{position:absolute;right:120px;top:150px;width:300px;height:300px;border-radius:70px;box-shadow:0 30px 80px rgba(0,0,0,.45)}
</style>
<div class="og"><div class="sun"></div>
<div class="tag">MODO AVE</div>
<h1>Descubra qual <em>ave</em> habita em você</h1>
<p>Quiz de personalidade · 81 espécies · arte com IA local · 100% offline</p>
<img class="logo" src="${svgUrl}">
<svg class="canopy" viewBox="0 0 1200 170" preserveAspectRatio="none"><path d="M0 170V90q70-50 150-10t170-20q100-40 190 20t180-10q90-30 170 20t180-10q70-20 160 10V170Z" fill="#0B2A1F" opacity=".9"/></svg>
</div>`, 1200, 630, 'og-thumbnail-v2.png');

await browser.close();
