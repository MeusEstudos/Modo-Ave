/**
 * Gerador de ilustrações SVG artísticas das aves (svgFallback).
 * Cada espécie recebe uma composição única a partir da sua paleta (`cores`) e da sua
 * morfologia (`forma`): céu em gradiente, sol, copas em camadas e a silhueta estilizada
 * da ave com plumagem em gradiente e traços de penas. Funciona 100% offline e é usada
 * como imagem base do pipeline Img2Img quando a foto real ainda não está em cache.
 */

/** Hash simples do id para variar a composição de cada ave. */
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Clareia (amt>0) ou escurece (amt<0) uma cor hexadecimal. */
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
  r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

/** Parâmetros morfológicos por tipo de ave. */
const SHAPES = {
  perching:    { bw: 118, bh: 84, tilt: -18, head: 40, beak: [26, 9, 0.1], tail: [86, 26], legs: 34, neck: 0, crest: 0 },
  parrot:      { bw: 96, bh: 132, tilt: -64, head: 44, beak: [30, 22, 0.9], tail: [170, 26], legs: 26, neck: 0, crest: 0 },
  toucan:      { bw: 104, bh: 118, tilt: -55, head: 42, beak: [138, 34, 0.25], tail: [96, 30], legs: 26, neck: 0, crest: 0 },
  raptor:      { bw: 116, bh: 150, tilt: -70, head: 46, beak: [30, 22, 1.1], tail: [110, 44], legs: 40, neck: 0, crest: 0 },
  owl:         { bw: 132, bh: 156, tilt: -84, head: 66, beak: [16, 14, 1.0], tail: [50, 40], legs: 20, neck: 0, crest: 0, owl: true },
  wader:       { bw: 120, bh: 72, tilt: -10, head: 30, beak: [96, 10, 0.05], tail: [60, 30], legs: 150, neck: 120, crest: 0 },
  duck:        { bw: 168, bh: 80, tilt: 0, head: 36, beak: [44, 16, -0.05], tail: [40, 30], legs: 0, neck: 50, crest: 0, water: true },
  hummingbird: { bw: 70, bh: 34, tilt: -26, head: 22, beak: [92, 4, 0.08], tail: [92, 18], legs: 0, neck: 0, crest: 0, hover: true },
  ground:      { bw: 168, bh: 112, tilt: -6, head: 34, beak: [30, 14, 0.4], tail: [100, 50], legs: 72, neck: 40, crest: 1 },
  woodpecker:  { bw: 92, bh: 140, tilt: -80, head: 40, beak: [46, 12, 0], tail: [80, 22], legs: 0, neck: 0, crest: 1, trunk: true },
  penguin:     { bw: 108, bh: 210, tilt: -90, head: 46, beak: [36, 12, 0.15], tail: [20, 20], legs: 14, neck: 0, crest: 0, penguin: true },
  ratite:      { bw: 196, bh: 130, tilt: -4, head: 28, beak: [34, 14, 0.2], tail: [70, 70], legs: 190, neck: 170, crest: 0 },
  swimmer:     { bw: 150, bh: 60, tilt: -6, head: 24, beak: [64, 8, 0], tail: [80, 22], legs: 30, neck: 110, crest: 0, spread: true },
  seabird:     { bw: 120, bh: 56, tilt: 0, head: 30, beak: [62, 14, 0.15], tail: [50, 30], legs: 0, neck: 20, crest: 0, glide: true }
};

/**
 * Gera o SVG (string) da espécie.
 * @param {object} b registro da ave (precisa de id, cores, forma)
 * @param {number} size tamanho em px (quadrado)
 */
export function birdSvg(b, size = 512) {
  const S = SHAPES[b.forma] || SHAPES.perching;
  const [c0, c1, c2, c3 = '#1E4D3B'] = b.cores;
  const h = hash(b.id);
  const sunX = 120 + (h % 280), sunY = 110 + (h % 70);
  const id = 'g' + (h % 100000);
  const cx = 256, cy = S.legs > 100 ? 220 : 270;

  // Corpo, cabeça e bico calculados em coordenadas locais, depois rotacionados
  const rad = (S.tilt * Math.PI) / 180;
  const hx = cx + Math.cos(rad) * (S.bw * 0.52 + S.neck * 0.55);
  const hy = cy + Math.sin(rad) * (S.bh * 0.5 + S.neck * 0.75) - (S.neck ? S.neck * 0.55 : S.head * 0.25);
  const [bl, bt, curve] = S.beak;
  const bx2 = hx + S.head * 0.85 + bl;
  const by2 = hy + bl * curve * 0.6 + 4;
  const beak = `M${hx + S.head * 0.7},${hy - bt / 2} Q${hx + S.head * 0.7 + bl * 0.6},${hy - bt / 2 + bl * curve * 0.2} ${bx2},${by2} Q${hx + S.head * 0.7 + bl * 0.5},${hy + bt / 2 + 2} ${hx + S.head * 0.6},${hy + bt / 2}Z`;
  const tailA = rad + Math.PI;
  const tx = cx + Math.cos(tailA) * (S.bw * 0.45), ty = cy - Math.sin(rad) * -S.bh * 0.35 + (S.tilt < -40 ? S.bh * 0.45 : 0);
  const tex = tx + Math.cos(tailA + 0.35) * S.tail[0], tey = ty + Math.sin(tailA + 0.35) * S.tail[0] * (S.tilt < -40 ? -1 : 1) + (S.tilt < -40 ? S.tail[0] * 0.9 : 0);
  const tail = `M${tx},${ty - S.tail[1] / 2} L${tex},${tey - S.tail[1] / 2} L${tex + (S.hover ? -16 : 0)},${tey + S.tail[1] / 2} L${tx},${ty + S.tail[1] / 2}Z`;
  const legs = S.legs
    ? `<g stroke="${shade(c2, -0.4)}" stroke-width="${S.legs > 100 ? 5 : 4}" stroke-linecap="round" fill="none">
         <path d="M${cx - 12},${cy + S.bh * 0.42} L${cx - 18},${cy + S.bh * 0.42 + S.legs} l-14,4 M${cx - 18},${cy + S.bh * 0.42 + S.legs} l12,5"/>
         <path d="M${cx + 14},${cy + S.bh * 0.42} L${cx + 22},${cy + S.bh * 0.42 + S.legs} l-14,4 M${cx + 22},${cy + S.bh * 0.42 + S.legs} l12,5"/>
       </g>` : '';
  const neck = S.neck
    ? `<path d="M${cx + S.bw * 0.25},${cy - S.bh * 0.25} Q${(cx + hx) / 2 + 18},${(cy + hy) / 2} ${hx},${hy}" stroke="url(#${id}b)" stroke-width="${Math.max(14, S.head * 0.8)}" stroke-linecap="round" fill="none"/>`
    : '';
  const wingSpread = S.glide || S.spread || S.hover;
  const wing = wingSpread
    ? `<path d="M${cx - 10},${cy - 6} C${cx - 90},${cy - 120} ${cx - 190},${cy - 120} ${cx - 230},${cy - 90} C${cx - 160},${cy - 60} ${cx - 90},${cy - 20} ${cx + 10},${cy + 8}Z" fill="url(#${id}w)" opacity=".95"/>
       <path d="M${cx + 20},${cy - 6} C${cx + 80},${cy - 130} ${cx + 170},${cy - 150} ${cx + 230},${cy - 120} C${cx + 160},${cy - 70} ${cx + 100},${cy - 20} ${cx + 30},${cy + 8}Z" fill="url(#${id}w)" opacity=".85"/>`
    : `<path d="M${cx - S.bw * 0.35},${cy - S.bh * 0.15} C${cx - S.bw * 0.1},${cy - S.bh * 0.55} ${cx + S.bw * 0.45},${cy - S.bh * 0.3} ${cx + S.bw * 0.3},${cy + S.bh * 0.2} C${cx + S.bw * 0.1},${cy + S.bh * 0.45} ${cx - S.bw * 0.5},${cy + S.bh * 0.35} ${cx - S.bw * 0.62},${cy + S.bh * 0.15}Z" fill="url(#${id}w)" transform="rotate(${S.tilt * 0.4} ${cx} ${cy})"/>`;
  const feathers = Array.from({ length: 9 }, (_, i) => {
    const fx = cx - S.bw * 0.3 + i * (S.bw * 0.07), fy = cy - S.bh * 0.05 + (i % 3) * 8;
    return `<path d="M${fx},${fy} q10,${10 + (i % 4) * 3} 22,${4 + (i % 2) * 6}" stroke="${shade(c1, 0.35)}" stroke-width="2" fill="none" opacity=".55"/>`;
  }).join('');
  const crest = S.crest
    ? `<path d="M${hx - 6},${hy - S.head * 0.8} q-10,-34 14,-46 q-2,24 10,30 q4,-20 22,-22 q-8,22 -10,38Z" fill="${c1}"/>`
    : '';
  const owlFace = S.owl
    ? `<circle cx="${hx}" cy="${hy}" r="${S.head * 0.82}" fill="${shade(c2, 0.2)}" opacity=".95"/>
       <circle cx="${hx - S.head * 0.33}" cy="${hy - 4}" r="${S.head * 0.24}" fill="#F2C230"/><circle cx="${hx + S.head * 0.33}" cy="${hy - 4}" r="${S.head * 0.24}" fill="#F2C230"/>
       <circle cx="${hx - S.head * 0.33}" cy="${hy - 4}" r="${S.head * 0.12}" fill="#111"/><circle cx="${hx + S.head * 0.33}" cy="${hy - 4}" r="${S.head * 0.12}" fill="#111"/>`
    : `<circle cx="${hx + S.head * 0.3}" cy="${hy - S.head * 0.15}" r="${Math.max(4, S.head * 0.14)}" fill="#fff"/><circle cx="${hx + S.head * 0.33}" cy="${hy - S.head * 0.15}" r="${Math.max(2.5, S.head * 0.08)}" fill="#111"/>`;
  const belly = S.penguin
    ? `<ellipse cx="${cx + 14}" cy="${cy + 10}" rx="${S.bw * 0.34}" ry="${S.bh * 0.4}" fill="#fff"/>`
    : `<ellipse cx="${cx + S.bw * 0.12}" cy="${cy + S.bh * 0.12}" rx="${S.bw * 0.32}" ry="${S.bh * 0.28}" fill="${c2}" opacity=".55"/>`;
  const trunk = S.trunk ? `<rect x="${cx - 120}" y="0" width="70" height="512" fill="#5A4030"/><rect x="${cx - 120}" y="0" width="16" height="512" fill="#3E2C20" opacity=".6"/>` : '';
  const water = S.water || S.forma === 'swimmer'
    ? `<path d="M0,${cy + 30} Q128,${cy + 20} 256,${cy + 32} T512,${cy + 28} V512 H0Z" fill="#2E6E8A" opacity=".55"/>` : '';
  const leaves = Array.from({ length: 7 }, (_, i) => {
    const lx = (h >> i) % 512, ly = 400 + ((h >> (i + 3)) % 90);
    return `<ellipse cx="${lx}" cy="${ly}" rx="${60 + (i % 3) * 20}" ry="${26 + (i % 2) * 12}" fill="${i % 2 ? '#1E4D3B' : '#2E7D5B'}" opacity="${0.35 + (i % 3) * 0.15}" transform="rotate(${(i * 23) % 50 - 25} ${lx} ${ly})"/>`;
  }).join('');
  const birds = `<g fill="none" stroke="${shade(c3, -0.3)}" stroke-width="3" stroke-linecap="round" opacity=".5">
      <path d="M${380 - (h % 60)},70 q12,-12 24,0 q12,-12 24,0"/><path d="M${60 + (h % 50)},120 q9,-9 18,0 q9,-9 18,0"/></g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
  <defs>
    <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E2EEF4"/><stop offset=".55" stop-color="${shade(c0, 0.75)}"/><stop offset="1" stop-color="${shade(c3, 0.15)}"/></linearGradient>
    <radialGradient id="${id}sun"><stop offset="0" stop-color="#FFF6D8"/><stop offset=".6" stop-color="#FFD98A" stop-opacity=".8"/><stop offset="1" stop-color="#FFD98A" stop-opacity="0"/></radialGradient>
    <linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(c0, 0.18)}"/><stop offset="1" stop-color="${shade(c0, -0.25)}"/></linearGradient>
    <linearGradient id="${id}w" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(c1, 0.1)}"/><stop offset="1" stop-color="${shade(c1, -0.35)}"/></linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#${id}s)"/>
  <circle cx="${sunX}" cy="${sunY}" r="90" fill="url(#${id}sun)"/>
  ${birds}${trunk}${leaves}${water}
  <g transform="translate(256 ${cy}) scale(1.22) translate(-256 -${cy})">
    <path d="${tail}" fill="${shade(c1, -0.3)}"/>
    ${legs}${neck}
    <ellipse cx="${cx}" cy="${cy}" rx="${S.bw / 2}" ry="${S.bh / 2}" fill="url(#${id}b)" transform="rotate(${S.tilt * (S.bh > S.bw ? 0.08 : 1)} ${cx} ${cy})"/>
    ${belly}${wing}${feathers}
    ${crest}
    <circle cx="${hx}" cy="${hy}" r="${S.head}" fill="url(#${id}b)"/>
    ${owlFace}
    <path d="${beak}" fill="${b.forma === 'toucan' ? c2 : shade(c2, -0.1)}" stroke="${shade(c2, -0.5)}" stroke-width="1.5"/>
  </g>
  <rect width="512" height="512" fill="none" stroke="#fff" stroke-opacity=".0"/>
</svg>`;
}

/** Ilustração da ave como data URL (pronta para <img>). */
export const birdSvgDataUrl = (b, size = 512) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(birdSvg(b, size));
