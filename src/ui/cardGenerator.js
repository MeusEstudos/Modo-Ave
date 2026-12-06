/**
 * Gerador do Cartão Artístico Compartilhável (Canvas de alta resolução).
 *  • Stories: 1080×1920   • Feed: 1080×1080
 * Conteúdo: gradiente orgânico do bioma, arte fundida pela IA em moldura com selo de compatibilidade,
 * ficha técnica da ave, arquétipo + 3 traços e rodapé de divulgação com QR Code gerado localmente.
 */
import qrcode from '../../vendor/qrcode.mjs';

/**
 * URL pública do app (usada no QR Code, no rodapé do cartão e no texto de
 * compartilhamento). É fixa de propósito: mesmo testando em localhost, o QR
 * e o link compartilhado sempre levam ao site publicado. Se o repositório
 * mudar de nome, atualize aqui e nas meta tags og:* do index.html.
 */
export const APP_URL = 'https://meusestudos.github.io/ModoAve/';

const BIOME_SKY = {
  'Amazônia': ['#0E3B2C', '#1E6B4A', '#7FC8A0'],
  'Pantanal': ['#12384A', '#2E7D8C', '#E8B86B'],
  'Mata Atlântica': ['#10382B', '#2E7D5B', '#9AD3B8'],
  'Cerrado': ['#3A2A14', '#A0642A', '#F2C27A'],
  'Aves de Rapina': ['#0B1922', '#2A4A5E', '#A7C4D4'],
  'Aves Aquáticas, Marinhas e Não Voadoras': ['#0B2A3E', '#1F6E99', '#9FD4EC'],
  'Aves Canoras, Urbanas e Domésticas': ['#2A1E3A', '#6A4A8A', '#F2B98A'],
  'Caatinga': ['#4A2A12', '#B5672A', '#F2C27A'],
  'Aves Neotropicais e Florestais': ['#0E3326', '#1E4D3B', '#3898EC']
};

/** Desenha um retângulo com cantos arredondados. */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Quebra um texto em linhas que caibam na largura indicada. */
function wrap(ctx, text, maxW) {
  // quebra em espaços e também após hífens (nomes como "Tucano-de-bico-verde")
  const words = text.split(/\s+/).flatMap((w) => w.split(/(?<=-)/).map((p, i) => (i ? '\u0000' + p : p)));
  const lines = [];
  let line = '';
  for (const raw of words) {
    const glued = raw.startsWith('\u0000');
    const w = glued ? raw.slice(1) : raw;
    const test = line ? line + (glued ? '' : ' ') + w : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/** Reduz o tamanho da fonte até o texto caber na largura. */
function fitText(ctx, text, maxW, font, start, min = 28) {
  let size = start;
  do { ctx.font = font.replace('{s}', size); size -= 2; } while (ctx.measureText(text).width > maxW && size > min);
  return size + 2;
}

/** Desenha QR Code (gerado 100% localmente) com cantos arredondados. */
export function drawQR(ctx, text, x, y, size, dark = '#0B1922', light = '#FFFFFF') {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const pad = size * 0.08;
  ctx.fillStyle = light;
  roundRect(ctx, x, y, size, size, size * 0.12);
  ctx.fill();
  const cell = (size - pad * 2) / n;
  ctx.fillStyle = dark;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (qr.isDark(r, c)) ctx.fillRect(x + pad + c * cell, y + pad + r * cell, Math.ceil(cell), Math.ceil(cell));
  }
}

/** Desenha silhuetas de aves voando no céu do cartão. */
function flyingBirds(ctx, w, h, color, count, seed = 3) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = rnd() * w, y = rnd() * h * 0.35 + h * 0.02, sz = 10 + rnd() * 22;
    ctx.globalAlpha = 0.25 + rnd() * 0.35;
    ctx.lineWidth = 2 + sz * 0.08;
    ctx.beginPath();
    ctx.moveTo(x - sz, y);
    ctx.quadraticCurveTo(x - sz / 2, y - sz * 0.6, x, y);
    ctx.quadraticCurveTo(x + sz / 2, y - sz * 0.6, x + sz, y);
    ctx.stroke();
  }
  ctx.restore();
}

/** Desenha camadas de copas de árvores no rodapé do cartão. */
function foliage(ctx, w, h, y0, colors) {
  ctx.save();
  for (let layer = 0; layer < 3; layer++) {
    ctx.fillStyle = colors[layer];
    ctx.globalAlpha = 0.55 + layer * 0.15;
    ctx.beginPath();
    ctx.moveTo(0, h);
    const base = y0 + layer * 60;
    for (let x = 0; x <= w + 60; x += 60) {
      const bump = 40 + ((x * (layer + 3)) % 70);
      ctx.quadraticCurveTo(x - 30, base - bump, x, base - ((x * 7) % 30));
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Fundo do cartão com gradiente do bioma e brilho da cor da ave. */
function background(ctx, w, h, bird) {
  const sky = BIOME_SKY[bird.biomaOrigem] || BIOME_SKY['Aves Neotropicais e Florestais'];
  const g = ctx.createLinearGradient(0, 0, w * 0.3, h);
  g.addColorStop(0, sky[0]);
  g.addColorStop(0.55, sky[1]);
  g.addColorStop(1, sky[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // brilho da plumagem
  const rg = ctx.createRadialGradient(w * 0.78, h * 0.12, 10, w * 0.78, h * 0.12, w * 0.8);
  rg.addColorStop(0, (bird.paleta[0] || '#E07A3F') + 'AA');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, w, h);
  flyingBirds(ctx, w, h, '#FFFFFF', 9, bird.id.length * 97);
  foliage(ctx, w, h, h * 0.9, ['#0B2A1F', '#123D2C', '#1E4D3B']);
}

/** Desenha uma etiqueta arredondada com texto e retorna a largura. */
function pill(ctx, text, x, y, { font = '600 30px "Plus Jakarta Sans"', bg = 'rgba(255,255,255,0.16)', fg = '#fff', padX = 24, h = 56 } = {}) {
  ctx.font = font;
  const w = ctx.measureText(text).width + padX * 2;
  ctx.fillStyle = bg;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX, y + h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  return w;
}

/** Selo circular com o percentual de afinidade. */
function badge(ctx, cx, cy, r, compat) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 30;
  const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  g.addColorStop(0, '#E07A3F');
  g.addColorStop(1, '#C2552A');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(cx, cy, r - 10, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = `800 ${Math.round(r * 0.62)}px "Plus Jakarta Sans"`;
  ctx.fillText(compat + '%', cx, cy + r * 0.12);
  ctx.font = `600 ${Math.round(r * 0.2)}px "Plus Jakarta Sans"`;
  ctx.fillText('AFINIDADE', cx, cy + r * 0.44);
  ctx.textAlign = 'left';
}

/** Moldura da arte com sombra e cantos arredondados. */
function artFrame(ctx, art, x, y, size, r = 48) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  roundRect(ctx, x - 14, y - 14, size + 28, size + 28, r + 12);
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, x, y, size, size, r);
  ctx.clip();
  ctx.drawImage(art, 0, 0, art.width, art.height, x, y, size, size);
  ctx.restore();
}

/** Rodapé de divulgação com QR Code e link do app. */
function footer(ctx, w, y, h, compact = false) {
  ctx.save();
  ctx.fillStyle = 'rgba(11,25,34,0.55)';
  roundRect(ctx, 48, y, w - 96, h, 36);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const qrSize = h - 40;
  drawQR(ctx, APP_URL, w - 48 - 20 - qrSize, y + 20, qrSize);
  ctx.fillStyle = '#fff';
  const tx = 88;
  const maxW = w - 96 - qrSize - 100;
  if (compact) {
    ctx.font = '700 30px "Plus Jakarta Sans"';
    ctx.fillText('Descubra qual ave habita em você', tx, y + h / 2 - 8, maxW);
    ctx.font = '500 22px "Plus Jakarta Sans"';
    ctx.globalAlpha = 0.85;
    ctx.fillText('Feito offline com IA no Modo Ave · ' + APP_URL.replace(/^https?:\/\//, ''), tx, y + h / 2 + 28, maxW);
  } else {
    ctx.font = '600 26px "Plus Jakarta Sans"';
    ctx.globalAlpha = 0.75;
    ctx.fillText('MODO AVE', tx, y + 62);
    ctx.globalAlpha = 1;
    ctx.font = '700 40px "Plus Jakarta Sans"';
    wrap(ctx, 'Descubra qual ave habita em você', maxW).forEach((l, i) => ctx.fillText(l, tx, y + 118 + i * 48));
    ctx.font = '500 28px "Plus Jakarta Sans"';
    ctx.globalAlpha = 0.85;
    ctx.fillText('Feito offline com IA no Modo Ave', tx, y + h - 74, maxW);
    ctx.font = '600 26px "Plus Jakarta Sans"';
    ctx.fillStyle = '#9FE0C0';
    ctx.fillText(APP_URL.replace(/^https?:\/\//, '').replace(/\/$/, ''), tx, y + h - 34, maxW);
  }
  ctx.restore();
}

/**
 * Renderiza o cartão.
 * @param {object} o { art: CanvasImageSource, bird, compat, format: 'stories'|'feed', label: título do topo (ex.: 'MINHA AVE NO AMOR') }
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function renderCard({ art, bird, compat, format = 'stories', label = 'MINHA AVE INTERIOR' }) {
  await document.fonts.ready;
  const W = 1080, H = format === 'stories' ? 1920 : 1080;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  background(ctx, W, H, bird);
  ctx.fillStyle = '#fff';

  if (format === 'stories') {
    ctx.font = '700 30px "Plus Jakarta Sans"';
    ctx.globalAlpha = 0.85;
    ctx.fillText(label, 90, 120);
    ctx.globalAlpha = 1;
    const size = 720, ax = (W - size) / 2, ay = 165;
    artFrame(ctx, art, ax, ay, size);
    badge(ctx, ax + size - 40, ay + 40, 96, compat);

    let y = ay + size + 120;
    ctx.fillStyle = '#fff';
    fitText(ctx, bird.nomePopular, W - 180, '700 {s}px "Playfair Display"', 88);
    ctx.fillText(bird.nomePopular, 90, y);
    y += 60;
    ctx.font = 'italic 400 42px "Playfair Display"';
    ctx.globalAlpha = 0.9;
    ctx.fillText(bird.nomeCientifico, 90, y);
    ctx.globalAlpha = 1;
    y += 40;
    let x = 90;
    for (const t of [bird.biomaOrigem.replace('Aves ', ''), bird.tamanhoCm, bird.pesoGramas]) {
      const label = t.length > 28 ? t.slice(0, 27) + '…' : t;
      const wpx = pill(ctx, label, x, y, { font: '600 26px "Plus Jakarta Sans"', h: 50, padX: 20 });
      x += wpx + 14;
      if (x > W - 260) { x = 90; y += 64; }
    }
    y += 130;
    ctx.fillStyle = '#FFD9A8';
    fitText(ctx, bird.arquetipo, W - 180, 'italic 600 {s}px "Playfair Display"', 62);
    ctx.fillText(bird.arquetipo, 90, y);
    y += 40;
    x = 90;
    for (const t of bird.tracos) x += pill(ctx, t, x, y, { bg: 'rgba(224,122,63,0.9)', font: '700 30px "Plus Jakarta Sans"' }) + 16;
    // Manchete-meme da ave (até 3 linhas), o "print" engraçado do cartão
    if (bird.meme) {
      y += 112;
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 34px "Plus Jakarta Sans"';
      const lines = wrap(ctx, '“' + bird.meme + '”', W - 200).slice(0, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      roundRect(ctx, 70, y - 50, W - 140, lines.length * 46 + 36, 24);
      ctx.fill();
      ctx.fillStyle = '#fff';
      lines.forEach((l, i) => ctx.fillText(l, 100, y + i * 46));
    }
    footer(ctx, W, H - 300, 260);
  } else {
    const size = 560, ax = 64, ay = 70;
    artFrame(ctx, art, ax, ay, size, 40);
    badge(ctx, ax + size - 30, ay + 30, 74, compat);
    const tx = ax + size + 60, maxW = W - tx - 56;
    let y = 130;
    ctx.fillStyle = '#fff';
    ctx.font = '700 22px "Plus Jakarta Sans"';
    ctx.globalAlpha = 0.85;
    ctx.fillText(label, tx, y, maxW);
    ctx.globalAlpha = 1;
    y += 70;
    ctx.font = '700 58px "Playfair Display"';
    const nameLines = wrap(ctx, bird.nomePopular, maxW).slice(0, 3);
    nameLines.forEach((l) => { ctx.fillText(l, tx, y); y += 64; });
    ctx.font = 'italic 400 30px "Playfair Display"';
    wrap(ctx, bird.nomeCientifico, maxW).forEach((l) => { ctx.fillText(l, tx, y); y += 38; });
    y += 18;
    ctx.font = '500 24px "Plus Jakarta Sans"';
    ctx.globalAlpha = 0.9;
    ctx.fillText(bird.biomaOrigem.replace('Aves ', ''), tx, y, maxW); y += 34;
    ctx.fillText(`${bird.tamanhoCm} · ${bird.pesoGramas}`, tx, y, maxW); y += 60;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#FFD9A8';
    ctx.font = 'italic 600 38px "Playfair Display"';
    wrap(ctx, bird.arquetipo, maxW).slice(0, 2).forEach((l) => { ctx.fillText(l, tx, y); y += 46; });
    y += 6;
    for (const t of bird.tracos) { pill(ctx, t, tx, y, { bg: 'rgba(224,122,63,0.9)', font: '700 24px "Plus Jakarta Sans"', h: 46, padX: 18 }); y += 58; }
    footer(ctx, W, H - 330 + 120, 190, true);
  }
  return c;
}

/** Converte um canvas em Blob (PNG ou JPEG). */
export const canvasToBlob = (c, type = 'image/png', q = 0.95) => new Promise((r) => c.toBlob(r, type, q));

/**
 * Compartilha o cartão pela Web Share API (com o arquivo PNG) ou, se o
 * navegador não suportar, faz o download como alternativa.
 * @param {HTMLCanvasElement} canvas cartão já renderizado
 * @param {object} bird ave do resultado
 * @param {object|null} category categoria do quiz (muda o título e o texto)
 */
export async function shareCard(canvas, bird, category = null) {
  const blob = await canvasToBlob(canvas);
  const file = new File([blob], `modo-ave-${bird.id}.png`, { type: 'image/png' });
  const data = {
    files: [file],
    title: `${category && category.id !== 'geral' ? category.prefix + ', sou' : 'Minha ave interior:'} ${bird.nomePopular}`,
    text: `${category && category.id !== 'geral' ? category.prefix + ', sou' : 'Sou'} ${bird.arquetipo}: ${bird.nomePopular} (${bird.nomeCientifico}). Descubra qual ave habita em você: ${APP_URL}`
  };
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share(data); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  downloadBlob(blob, file.name);
  return 'downloaded';
}

/** Baixa um Blob como arquivo. */
export function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
