/**
 * Modo de Fusão Artística Híbrida (fallback sem WebGPU) — WebGL + Canvas 2D.
 *
 * Pipeline:
 *  1. Dupla exposição orgânica: o rosto do usuário (P&B contrastado) "preenchido" pela ave/paisagem.
 *  2. Transferência de paleta: mapa de gradiente construído com as cores reais da plumagem.
 *  3. Textura de plumagem: traços procedurais de penas orientados radialmente ao redor do rosto.
 *  4. Filtro pictórico (WebGL): Kuwahara (efeito pintura a óleo) + vinheta + grão.
 *     Se WebGL não estiver disponível, aplica um acabamento equivalente em Canvas 2D.
 */

/** Limita um valor ao intervalo [a, b]. */
const clamp = (x, a = 0, b = 255) => (x < a ? a : x > b ? b : x);
/** Converte cor hexadecimal em [r, g, b]. */
const hexToRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
/** Luminância relativa de uma cor. */
const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Desenha `img` cobrindo totalmente o retângulo (object-fit: cover). */
export function drawCover(ctx, img, x, y, w, h, focusY = 0.45) {
  const iw = img.naturalWidth || img.videoWidth || img.width;
  const ih = img.naturalHeight || img.videoHeight || img.height;
  const s = Math.max(w / iw, h / ih);
  const sw = w / s, sh = h / s;
  const sx = (iw - sw) / 2, sy = Math.max(0, Math.min(ih - sh, (ih - sh) * focusY));
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

/** Cria um canvas fora da tela. */
function makeCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/** Gera uma LUT de 256 cores a partir da paleta (ordenada por luminância, com sombras e luzes). */
function paletteLut(paleta) {
  const stops = paleta.map(hexToRgb).sort((a, b) => lum(a) - lum(b));
  const dark = stops[0].map((v) => v * 0.25), light = stops[stops.length - 1].map((v) => v + (255 - v) * 0.75);
  const all = [dark, ...stops, light];
  const lut = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = (i / 255) * (all.length - 1);
    const k = Math.min(all.length - 2, Math.floor(t)), f = t - k;
    for (let c = 0; c < 3; c++) lut[i * 3 + c] = all[k][c] + (all[k + 1][c] - all[k][c]) * f;
  }
  return lut;
}

/** Penas procedurais ao redor do centro. */
function featherStrokes(ctx, size, paleta, density, seed = 1) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const cx = size / 2, cy = size * 0.46;
  ctx.save();
  ctx.lineCap = 'round';
  const n = Math.round(260 * density);
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const r0 = size * (0.3 + rnd() * 0.22);
    const x = cx + Math.cos(a) * r0, y = cy + Math.sin(a) * r0 * 1.1;
    const len = size * (0.04 + rnd() * 0.07);
    const bend = (rnd() - 0.5) * 0.9;
    ctx.strokeStyle = paleta[i % paleta.length];
    ctx.globalAlpha = 0.12 + rnd() * 0.25;
    ctx.lineWidth = 1 + rnd() * size * 0.006;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + Math.cos(a + bend) * len * 0.6, y + Math.sin(a + bend) * len * 0.6,
      x + Math.cos(a) * len, y + Math.sin(a) * len
    );
    ctx.stroke();
  }
  ctx.restore();
}

// ─────────────────────────── WebGL: filtro pictórico ───────────────────────────
const VS = `attribute vec2 p; varying vec2 v; void main(){ v = p*0.5+0.5; v.y = 1.0 - v.y; gl_Position = vec4(p,0.0,1.0); }`;
const FS = `precision mediump float;
uniform sampler2D u; uniform vec2 px; uniform float grain; varying vec2 v;
#define R 4
float h(vec2 c){ return fract(sin(dot(c, vec2(12.9898,78.233))) * 43758.5453); }
void main(){
  vec3 m0=vec3(0.),m1=vec3(0.),m2=vec3(0.),m3=vec3(0.);
  vec3 s0=vec3(0.),s1=vec3(0.),s2=vec3(0.),s3=vec3(0.);
  for(int j=-R;j<=0;j++){ for(int i=-R;i<=0;i++){ vec3 c=texture2D(u,v+vec2(float(i),float(j))*px).rgb; m0+=c; s0+=c*c; } }
  for(int j=-R;j<=0;j++){ for(int i=0;i<=R;i++){ vec3 c=texture2D(u,v+vec2(float(i),float(j))*px).rgb; m1+=c; s1+=c*c; } }
  for(int j=0;j<=R;j++){ for(int i=0;i<=R;i++){ vec3 c=texture2D(u,v+vec2(float(i),float(j))*px).rgb; m2+=c; s2+=c*c; } }
  for(int j=0;j<=R;j++){ for(int i=-R;i<=0;i++){ vec3 c=texture2D(u,v+vec2(float(i),float(j))*px).rgb; m3+=c; s3+=c*c; } }
  float n = float((R+1)*(R+1));
  vec3 best = m0/n; float bs = 1e9;
  vec3 mm; float sv;
  mm=m0/n; sv=dot(abs(s0/n-mm*mm),vec3(1.)); if(sv<bs){bs=sv;best=mm;}
  mm=m1/n; sv=dot(abs(s1/n-mm*mm),vec3(1.)); if(sv<bs){bs=sv;best=mm;}
  mm=m2/n; sv=dot(abs(s2/n-mm*mm),vec3(1.)); if(sv<bs){bs=sv;best=mm;}
  mm=m3/n; sv=dot(abs(s3/n-mm*mm),vec3(1.)); if(sv<bs){bs=sv;best=mm;}
  vec3 orig = texture2D(u,v).rgb;
  vec3 col = mix(best, orig, 0.18);
  float d = distance(v, vec2(0.5,0.47));
  col *= smoothstep(0.95, 0.35, d) * 0.35 + 0.65;
  col += (h(v*1000.0)-0.5) * grain;
  gl_FragColor = vec4(col,1.0);
}`;

/** Aplica o filtro pictórico em WebGL (retorna null se WebGL não estiver disponível). */
function webglPaint(srcCanvas) {
  try {
    const out = makeCanvas(srcCanvas.width, srcCanvas.height);
    const gl = out.getContext('webgl', { preserveDrawingBuffer: true, premultipliedAlpha: false });
    if (!gl) return null;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);
    gl.uniform2f(gl.getUniformLocation(prog, 'px'), 1 / srcCanvas.width, 1 / srcCanvas.height);
    gl.uniform1f(gl.getUniformLocation(prog, 'grain'), 0.035);
    gl.viewport(0, 0, out.width, out.height);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const ext = gl.getExtension('WEBGL_lose_context');
    const result = makeCanvas(out.width, out.height);
    result.getContext('2d').drawImage(out, 0, 0);
    if (ext) ext.loseContext();
    return result;
  } catch (e) {
    console.warn('[Modo Ave] WebGL indisponível, usando acabamento Canvas 2D', e);
    return null;
  }
}

/** Acabamento equivalente em Canvas 2D quando não há WebGL. */
function canvasPaint(src) {
  const out = makeCanvas(src.width, src.height);
  const ctx = out.getContext('2d');
  ctx.filter = 'saturate(1.12) contrast(1.06)';
  ctx.drawImage(src, 0, 0);
  ctx.filter = 'none';
  const g = ctx.createRadialGradient(out.width / 2, out.height * 0.47, out.width * 0.3, out.width / 2, out.height / 2, out.width * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.38)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, out.width, out.height);
  return out;
}

/**
 * Fusão artística sem IA generativa.
 * @param {object} o
 * @param {CanvasImageSource|null} o.user rosto do usuário (já enquadrado, quadrado)
 * @param {CanvasImageSource} o.bird imagem da ave
 * @param {string[]} o.paleta cores da plumagem
 * @param {number} o.strength 0.35–0.75 (quanto da ave invade o rosto)
 * @param {number} [o.size]
 */
export function fuseArtFallback({ user, bird, paleta, strength = 0.55, size = 768, seed = 7 }) {
  const c = makeCanvas(size);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  // 1) Fundo: ave/paisagem
  ctx.filter = 'saturate(1.1)';
  drawCover(ctx, bird, 0, 0, size, size, 0.4);
  ctx.filter = 'none';

  if (user) {
    // 2) Dupla exposição: rosto P&B contrastado + ave em "screen"
    const face = makeCanvas(size);
    const f = face.getContext('2d');
    f.filter = 'saturate(0.55) contrast(1.25)';
    drawCover(f, user, 0, 0, size, size, 0.35);
    f.filter = 'none';
    // plumagem "tatuada" na pele: overlay preserva luzes e sombras do rosto
    f.globalCompositeOperation = 'overlay';
    f.globalAlpha = 0.3 + strength * 0.6;
    drawCover(f, bird, 0, 0, size, size, 0.4);
    f.globalAlpha = 1;
    f.globalCompositeOperation = 'soft-light';
    f.fillStyle = paleta[0] || '#888';
    f.globalAlpha = 0.25 + strength * 0.3;
    f.fillRect(0, 0, size, size);
    f.globalAlpha = 1;
    // máscara radial suave (rosto no centro, ave nas bordas)
    f.globalCompositeOperation = 'destination-in';
    const m = f.createRadialGradient(size / 2, size * 0.46, size * (0.12 + (0.75 - strength) * 0.25), size / 2, size * 0.46, size * 0.52);
    m.addColorStop(0, 'rgba(0,0,0,1)');
    m.addColorStop(0.7, 'rgba(0,0,0,0.75)');
    m.addColorStop(1, 'rgba(0,0,0,0)');
    f.fillStyle = m;
    f.fillRect(0, 0, size, size);
    ctx.drawImage(face, 0, 0);

    // Ave "companheira" no ombro: retrato circular com borda esfumada (garante a ave visível)
    const cs = size * 0.42, cx0 = size - cs * 0.92, cy0 = size - cs * 0.95;
    const comp = makeCanvas(Math.round(cs));
    const cc = comp.getContext('2d');
    cc.filter = 'saturate(1.2) contrast(1.1)';
    drawCover(cc, bird, 0, 0, cs, cs, 0.4);
    cc.filter = 'none';
    cc.globalCompositeOperation = 'destination-in';
    const cm = cc.createRadialGradient(cs / 2, cs / 2, cs * 0.28, cs / 2, cs / 2, cs / 2);
    cm.addColorStop(0, 'rgba(0,0,0,1)');
    cm.addColorStop(1, 'rgba(0,0,0,0)');
    cc.fillStyle = cm;
    cc.fillRect(0, 0, cs, cs);
    ctx.drawImage(comp, cx0, cy0);
  }

  // 3) Transferência de paleta (gradient map) misturada à imagem
  const lut = paletteLut(paleta);
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  const mix = 0.14 + strength * 0.22;
  for (let i = 0; i < d.length; i += 4) {
    const l = clamp(Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2])) * 3;
    d[i] = d[i] + (lut[l] - d[i]) * mix;
    d[i + 1] = d[i + 1] + (lut[l + 1] - d[i + 1]) * mix;
    d[i + 2] = d[i + 2] + (lut[l + 2] - d[i + 2]) * mix;
  }
  ctx.putImageData(img, 0, 0);

  // 4) Textura de plumagem
  featherStrokes(ctx, size, paleta, 0.6 + strength, seed);

  // 5) Filtro pictórico WebGL (ou Canvas 2D) + realce final de contraste/saturação
  const painted = webglPaint(c) || canvasPaint(c);
  const out = makeCanvas(size);
  const o = out.getContext('2d');
  o.filter = 'contrast(1.12) saturate(1.2)';
  o.drawImage(painted, 0, 0);
  return out;
}
