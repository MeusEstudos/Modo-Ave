/**
 * Modo Ave — Engine de IA local (WebGPU + SD-Turbo ONNX) com fallback gracioso.
 *
 *  • detectHardware()      → verifica navigator.gpu, GPUAdapter, limites de buffer, shader-f16, memória e quota.
 *  • ModelManager          → baixa os pesos do SD-Turbo (Text Encoder, UNet, VAE Encoder/Decoder, Tokenizer)
 *                            para o Origin Private File System (OPFS), com progresso granular, velocidade,
 *                            pausar/retomar (HTTP Range) e limpeza do cache.
 *  • precompose()          → pré-composição 512×512 em <canvas> oculto (rosto + plumagem, blending radial).
 *  • SDTurboPipeline       → Img2Img: VAE Encoder → ruído controlado (denoising_strength) → UNet (1–4 steps,
 *                            Euler Ancestral) → VAE Decoder → <canvas>. Libera tensores a cada etapa.
 *  • generateArt()         → orquestra tudo e cai automaticamente no Modo de Fusão Artística Híbrida
 *                            (WebGL/Canvas 2D) se WebGPU/modelo não estiverem disponíveis ou falharem.
 *
 * Modelo: SD-Turbo exportado para ONNX Runtime Web (fp16) — repositório público
 * "schmuell/sd-turbo-ort-web" no Hugging Face (o mesmo usado na demo oficial do ONNX Runtime Web).
 */
import { ClipTokenizer } from './clipTokenizer.js';
import { fuseArtFallback, drawCover } from './artFallback.js';

export const MODEL_REPO = 'https://huggingface.co/schmuell/sd-turbo-ort-web/resolve/main/';
export const OPFS_DIR = 'modo-ave-sd-turbo';
const ORT_BASE = new URL('../../vendor/ort/', import.meta.url).href;
export const ORT_RUNTIME_FILES = ['ort.webgpu.min.mjs', 'ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm']
  .map((f) => ORT_BASE + f);
export const AI_RUNTIME_CACHE = 'modo-ave-ai-runtime-v1';

/** Arquivos do modelo (tamanhos aproximados; o real vem do servidor). */
export const MODEL_FILES = [
  { id: 'vocab', path: 'tokenizer/vocab.json', label: 'Tokenizer (vocabulário)', approx: 1_060_000 },
  { id: 'merges', path: 'tokenizer/merges.txt', label: 'Tokenizer (merges)', approx: 525_000 },
  { id: 'special', path: 'tokenizer/special_tokens_map.json', label: 'Tokenizer (tokens especiais)', approx: 600 },
  { id: 'text_encoder', path: 'text_encoder/model.onnx', label: 'Text Encoder (CLIP)', approx: 681_000_000 },
  { id: 'vae_encoder', path: 'vae_encoder/model.onnx', label: 'VAE Encoder', approx: 68_400_000 },
  { id: 'vae_decoder', path: 'vae_decoder/model.onnx', label: 'VAE Decoder', approx: 99_000_000 },
  { id: 'unet', path: 'unet/model.onnx', label: 'UNet (SD-Turbo)', approx: 1_730_000_000 }
];
/** Nome do arquivo no OPFS (barras viram "__"). */
const fileName = (f) => f.path.replace(/\//g, '__');
const STATE_KEY = 'modo-ave.model-state.v1';

// ───────────────────────────── Hardware ─────────────────────────────

/**
 * Detecta suporte a WebGPU e limites do dispositivo.
 * @returns {Promise<object>} relatório com `canRunSD` e `reasons`.
 */
export async function detectHardware() {
  const report = {
    webgpu: false, adapterInfo: null, shaderF16: false, maxBufferSize: 0, maxStorageBufferBindingSize: 0,
    deviceMemoryGB: navigator.deviceMemory || null, opfs: !!navigator.storage?.getDirectory,
    quotaGB: null, usageGB: null, isMobile: /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent),
    canRunSD: false, reasons: []
  };
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      report.quotaGB = est.quota ? est.quota / 1e9 : null;
      report.usageGB = est.usage ? est.usage / 1e9 : null;
    }
  } catch { /* sem efeito: pode ignorar */ }

  if (!('gpu' in navigator)) {
    report.reasons.push('Este navegador não expõe WebGPU (navigator.gpu).');
  } else {
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) {
        report.reasons.push('Nenhum adaptador de GPU compatível foi encontrado.');
      } else {
        report.webgpu = true;
        report.shaderF16 = adapter.features.has('shader-f16');
        report.maxBufferSize = adapter.limits.maxBufferSize;
        report.maxStorageBufferBindingSize = adapter.limits.maxStorageBufferBindingSize;
        try {
          const info = adapter.info || (adapter.requestAdapterInfo && await adapter.requestAdapterInfo());
          if (info) report.adapterInfo = [info.vendor, info.architecture, info.description].filter(Boolean).join(' · ');
        } catch { /* sem efeito: pode ignorar */ }
      }
    } catch (e) {
      report.reasons.push('Falha ao solicitar o GPUAdapter: ' + e.message);
    }
  }
  if (report.webgpu) {
    if (!report.shaderF16) report.reasons.push('A GPU não suporta shader-f16 (necessário para o SD-Turbo fp16).');
    if (report.maxBufferSize < 256 * 2 ** 20) report.reasons.push('Limite de buffer da GPU abaixo de 256 MB.');
    if (report.deviceMemoryGB && report.deviceMemoryGB < 4) report.reasons.push(`Memória do dispositivo (${report.deviceMemoryGB} GB) abaixo do recomendado (4 GB+).`);
    if (!report.opfs) report.reasons.push('OPFS indisponível para armazenar o modelo.');
  }
  report.canRunSD = report.webgpu && report.reasons.length === 0;
  return report;
}

// ───────────────────────────── OPFS / Download ─────────────────────────────

/** Abre (ou cria) a pasta do modelo no OPFS. */
async function modelDir() {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(OPFS_DIR, { create: true });
}

/** Lê do localStorage quais arquivos do modelo já terminaram de baixar. */
function loadState() {
  try { return JSON.parse(localStorage.getItem(STATE_KEY)) || {}; } catch { return {}; }
}
/** Grava o progresso do download no localStorage. */
function saveState(s) { localStorage.setItem(STATE_KEY, JSON.stringify(s)); }

/** Abstração de escrita: Worker + SyncAccessHandle (preferido) ou createWritable. */
class OpfsWriter {
  constructor() { this.worker = null; this.seq = 0; this.pending = new Map(); this.writable = null; }
  /** Abre o arquivo para escrita; retorna quantos bytes já existem (para retomar). */
  async open(name, keep) {
    try {
      if (!this.worker) {
        this.worker = new Worker(new URL('./opfsWriter.worker.js', import.meta.url));
        this.worker.onmessage = (e) => { const p = this.pending.get(e.data.id); if (p) { this.pending.delete(e.data.id); e.data.ok ? p.res(e.data.result) : p.rej(new Error(e.data.error)); } };
      }
      const size = await this.call({ cmd: 'open', dir: OPFS_DIR, name });
      if (!keep && size > 0) await this.call({ cmd: 'truncate' });
      this.mode = 'worker';
      return keep ? size : 0;
    } catch (e) {
      // Alternativa: createWritable, na thread principal
      if (this.worker) { this.worker.terminate(); this.worker = null; }
      const dir = await modelDir();
      const fh = await dir.getFileHandle(name, { create: true });
      const size = keep ? (await fh.getFile()).size : 0;
      this.writable = await fh.createWritable({ keepExistingData: keep });
      if (keep) await this.writable.seek(size);
      this.mode = 'writable';
      return size;
    }
  }
  /** Envia um comando ao worker e aguarda a resposta. */
  call(msg, transfer) {
    return new Promise((res, rej) => {
      const id = ++this.seq;
      this.pending.set(id, { res, rej });
      this.worker.postMessage({ id, ...msg }, transfer || []);
    });
  }
  /** Escreve um pedaço do download no arquivo. */
  async write(u8) {
    if (this.mode === 'worker') { const buf = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength); return this.call({ cmd: 'write', chunk: buf }, [buf]); }
    return this.writable.write(u8);
  }
  /** Fecha o arquivo garantindo que os dados foram gravados. */
  async close() {
    if (this.mode === 'worker' && this.worker) { await this.call({ cmd: 'close' }); }
    else if (this.writable) { await this.writable.close(); this.writable = null; }
  }
  terminate() { if (this.worker) { this.worker.terminate(); this.worker = null; } }
}

/**
 * Gerenciador de download/cache do SD-Turbo no OPFS.
 * Eventos (via onProgress): { fileId, fileLoaded, fileTotal, loaded, total, speed, state }
 */
export class ModelManager {
  /** Estado inicial do gerenciador. */
  constructor() {
    this.state = loadState(); // { [id]: { total, done } }
    this.controller = null;
    this.running = false;
    this.onProgress = () => {};
  }

  totalBytes() { return MODEL_FILES.reduce((s, f) => s + (this.state[f.id]?.total || f.approx), 0); }

  /** Verifica no OPFS o tamanho de cada arquivo e se o modelo está completo. */
  async status() {
    const out = { files: [], loaded: 0, total: 0, complete: true };
    let dir = null;
    try { dir = await modelDir(); } catch { /* sem OPFS */ }
    for (const f of MODEL_FILES) {
      let size = 0;
      if (dir) { try { size = (await (await dir.getFileHandle(fileName(f))).getFile()).size; } catch { /* inexistente */ } }
      const total = this.state[f.id]?.total || f.approx;
      const done = !!this.state[f.id]?.done && size === total;
      out.files.push({ ...f, size, total, done });
      out.loaded += Math.min(size, total);
      out.total += total;
      if (!done) out.complete = false;
    }
    return out;
  }

  async isReady() { return (await this.status()).complete; }

  /** Inicia ou retoma o download de todos os arquivos pendentes. */
  async download() {
    if (this.running) return;
    this.running = true;
    this.controller = new AbortController();
    const writer = new OpfsWriter();
    let st = await this.status();
    let loaded = st.loaded;
    let lastT = performance.now(), lastBytes = loaded, speed = 0;
    try {
      // Cacheia também o runtime do ONNX (≈29 MB) para inferência offline
      await this.cacheRuntime();
      for (const f of st.files) {
        if (f.done) continue;
        const start = await writer.open(fileName(f), true);
        const headers = start > 0 ? { Range: `bytes=${start}-` } : {};
        const resp = await fetch(MODEL_REPO + f.path, { headers, signal: this.controller.signal, mode: 'cors' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status} ao baixar ${f.path}`);
        let offset = start;
        if (start > 0 && resp.status === 200) { // servidor ignorou o Range → recomeça
          await writer.close(); await writer.open(fileName(f), false); loaded -= start; offset = 0;
        }
        const range = resp.headers.get('Content-Range');
        const len = Number(resp.headers.get('Content-Length')) || 0;
        const total = range ? Number(range.split('/')[1]) : offset + len || f.total;
        this.state[f.id] = { total, done: false };
        saveState(this.state);
        const reader = resp.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          await writer.write(value);
          offset += value.byteLength;
          loaded += value.byteLength;
          const now = performance.now();
          if (now - lastT > 500) { speed = ((loaded - lastBytes) / (now - lastT)) * 1000; lastT = now; lastBytes = loaded; }
          this.onProgress({ fileId: f.id, label: f.label, fileLoaded: offset, fileTotal: total, loaded, total: this.totalBytes(), speed, state: 'downloading' });
        }
        await writer.close();
        this.state[f.id] = { total, done: offset >= total };
        saveState(this.state);
      }
      st = await this.status();
      this.onProgress({ loaded: st.loaded, total: st.total, speed: 0, state: st.complete ? 'complete' : 'paused' });
    } catch (e) {
      try { await writer.close(); } catch { /* sem efeito: pode ignorar */ }
      const paused = e.name === 'AbortError';
      this.onProgress({ loaded, total: this.totalBytes(), speed: 0, state: paused ? 'paused' : 'error', error: paused ? null : e.message });
      if (!paused) throw e;
    } finally {
      writer.terminate();
      this.running = false;
    }
  }

  pause() { if (this.controller) this.controller.abort(); }

  /** Apaga o modelo do OPFS e o runtime do cache. */
  async clear() {
    this.pause();
    const root = await navigator.storage.getDirectory();
    try { await root.removeEntry(OPFS_DIR, { recursive: true }); } catch { /* inexistente */ }
    this.state = {}; saveState(this.state);
    try { await caches.delete(AI_RUNTIME_CACHE); } catch { /* sem efeito: pode ignorar */ }
    releaseSessions();
  }

  /** Guarda no cache o runtime ONNX/WebAssembly para rodar a IA offline. */
  async cacheRuntime() {
    if (!('caches' in window)) return;
    const cache = await caches.open(AI_RUNTIME_CACHE);
    for (const url of ORT_RUNTIME_FILES) {
      if (!(await cache.match(url))) { try { await cache.add(url); } catch { /* servido pelo SW depois */ } }
    }
  }

  /** Lê um arquivo do modelo do OPFS. */
  async readFile(id) {
    const f = MODEL_FILES.find((x) => x.id === id);
    const dir = await modelDir();
    return (await dir.getFileHandle(fileName(f))).getFile();
  }
}

// ───────────────────────────── Tensores / fp16 ─────────────────────────────

const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
/** Converte um float32 para float16 (bits em Uint16). */
function toHalf(v) {
  f32[0] = v;
  const x = u32[0];
  const sign = (x >> 16) & 0x8000;
  let exp = ((x >> 23) & 0xff) - 127 + 15;
  let mant = x & 0x7fffff;
  if (exp <= 0) { if (exp < -10) return sign; mant = (mant | 0x800000) >> (1 - exp); return sign | ((mant + 0x1000) >> 13); }
  if (exp >= 31) return sign | 0x7c00;
  const h = sign | (exp << 10) | ((mant + 0x1000) >> 13);
  return h;
}
/** Converte float16 (bits em Uint16) para número JavaScript. */
function fromHalf(h) {
  const s = (h & 0x8000) ? -1 : 1, e = (h >> 10) & 0x1f, m = h & 0x3ff;
  if (e === 0) return s * 2 ** -14 * (m / 1024);
  if (e === 31) return m ? NaN : s * Infinity;
  return s * 2 ** (e - 15) * (1 + m / 1024);
}
/** Converte um array float32 inteiro para float16. */
const toF16Array = (a) => { const o = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) o[i] = toHalf(a[i]); return o; };
/** Normaliza a saída de um tensor (fp16 ou fp32) para Float32Array. */
function toF32Array(data) {
  if (data instanceof Float32Array) return data;
  if (typeof Float16Array !== 'undefined' && data instanceof Float16Array) return Float32Array.from(data);
  if (data instanceof Uint16Array) { const o = new Float32Array(data.length); for (let i = 0; i < data.length; i++) o[i] = fromHalf(data[i]); return o; }
  return Float32Array.from(data);
}

/** Ruído gaussiano determinístico (mesma semente, mesma arte). */
function randn(n, seed) {
  // PRNG determinístico (mulberry32) + Box–Muller
  let a = seed >>> 0;
  const rnd = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 2) {
    const u = Math.max(rnd(), 1e-7), v = rnd();
    const r = Math.sqrt(-2 * Math.log(u));
    out[i] = r * Math.cos(2 * Math.PI * v);
    if (i + 1 < n) out[i + 1] = r * Math.sin(2 * Math.PI * v);
  }
  return out;
}

// ───────────────────────────── Pré-composição ─────────────────────────────

/**
 * Pré-compõe rosto do usuário + ave em canvas oculto 512×512.
 * Blending radial: rosto nítido no centro, texturas/plumagem/asas da ave ao redor.
 */
export function precompose(user, bird, { size = 512, strength = 0.55 } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.filter = 'saturate(1.15) contrast(1.05)';
  drawCover(ctx, bird, 0, 0, size, size, 0.4);
  ctx.filter = 'none';
  if (user) {
    const f = document.createElement('canvas');
    f.width = f.height = size;
    const fx = f.getContext('2d');
    fx.filter = 'brightness(1.05) contrast(1.08)';
    drawCover(fx, user, 0, 0, size, size, 0.35);
    fx.filter = 'none';
    fx.globalCompositeOperation = 'destination-in';
    const inner = size * (0.2 + (0.75 - strength) * 0.2);
    const g = fx.createRadialGradient(size / 2, size * 0.46, inner, size / 2, size * 0.46, size * 0.5);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.65, 'rgba(0,0,0,0.85)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    fx.fillStyle = g;
    fx.fillRect(0, 0, size, size);
    ctx.drawImage(f, 0, 0);
    // sobreposição sutil da plumagem por cima (dupla exposição leve)
    ctx.globalAlpha = 0.18;
    ctx.globalCompositeOperation = 'soft-light';
    drawCover(ctx, bird, 0, 0, size, size, 0.4);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  return c;
}

/** ImageData → Float32 NCHW [1,3,H,W] normalizado em [-1, 1]. */
export function canvasToTensorData(canvas) {
  const { width: w, height: h } = canvas;
  const px = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const out = new Float32Array(3 * w * h);
  const plane = w * h;
  for (let i = 0; i < plane; i++) {
    out[i] = px[i * 4] / 127.5 - 1;
    out[plane + i] = px[i * 4 + 1] / 127.5 - 1;
    out[2 * plane + i] = px[i * 4 + 2] / 127.5 - 1;
  }
  return out;
}

/** Float32 NCHW [-1,1] → canvas. */
function tensorToCanvas(data, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const plane = w * h;
  for (let i = 0; i < plane; i++) {
    img.data[i * 4] = Math.max(0, Math.min(255, (data[i] / 2 + 0.5) * 255));
    img.data[i * 4 + 1] = Math.max(0, Math.min(255, (data[plane + i] / 2 + 0.5) * 255));
    img.data[i * 4 + 2] = Math.max(0, Math.min(255, (data[2 * plane + i] / 2 + 0.5) * 255));
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// ───────────────────────────── Scheduler (Euler Ancestral) ─────────────────────────────

/** Tabela de alphas acumulados do Stable Diffusion (1000 passos). */
const ALPHAS_CUMPROD = (() => {
  // betas "scaled_linear" do Stable Diffusion: linspace(sqrt(0.00085), sqrt(0.012), 1000)^2
  const a = new Float64Array(1000);
  let prod = 1;
  const b0 = Math.sqrt(0.00085), b1 = Math.sqrt(0.012);
  for (let i = 0; i < 1000; i++) { const b = (b0 + (b1 - b0) * (i / 999)) ** 2; prod *= 1 - b; a[i] = prod; }
  return a;
})();
/** Nível de ruído (sigma) de um timestep. */
const sigmaAt = (t) => Math.sqrt((1 - ALPHAS_CUMPROD[t]) / ALPHAS_CUMPROD[t]);

/**
 * Timesteps de Img2Img no estilo diffusers (spacing "trailing"):
 * set_timesteps(ceil(steps/strength)) e mantém os últimos `steps`.
 */
export function img2imgTimesteps(steps, strength) {
  const total = Math.max(steps, Math.ceil(steps / strength));
  const ts = [];
  for (let i = 0; i < total; i++) ts.push(Math.round(1000 - i * (1000 / total)) - 1);
  return ts.slice(total - steps);
}

// ───────────────────────────── Sessões ONNX ─────────────────────────────

let ort = null;
const sessions = {};

/** Carrega o ONNX Runtime Web (WebGPU) local sob demanda. */
async function loadOrt() {
  if (ort) return ort;
  ort = await import(/* webpackIgnore: true */ ORT_BASE + 'ort.webgpu.min.mjs');
  ort.env.wasm.wasmPaths = ORT_BASE;
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  ort.env.logLevel = 'warning';
  return ort;
}

const DIM_OVERRIDES = {
  text_encoder: { batch_size: 1, sequence_length: 77 },
  vae_encoder: { batch_size: 1, num_channels: 3, height: 512, width: 512 },
  unet: { batch_size: 1, num_channels: 4, height: 64, width: 64, sequence_length: 77 },
  vae_decoder: { batch_size: 1, num_channels_latent: 4, height_latent: 64, width_latent: 64 }
};

/** Cria (ou reaproveita) a sessão ONNX de um componente do modelo. */
async function getSession(manager, id, onStatus) {
  if (sessions[id]) return sessions[id];
  const o = await loadOrt();
  onStatus?.(`Carregando ${MODEL_FILES.find((f) => f.id === id).label} do armazenamento local…`);
  const file = await manager.readFile(id);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const opts = {
    executionProviders: ['webgpu'],
    enableMemPattern: false,
    enableCpuMemArena: false,
    graphOptimizationLevel: 'all',
    freeDimensionOverrides: DIM_OVERRIDES[id],
    extra: { session: { disable_prepacking: '1', use_device_allocator_for_initializers: '1', use_ort_model_bytes_directly: '1', use_ort_model_bytes_for_initializers: '1' } }
  };
  sessions[id] = await o.InferenceSession.create(bytes, opts);
  return sessions[id];
}

/** Libera sessões ONNX e a memória de GPU associada. */
export async function releaseSessions(ids = Object.keys(sessions)) {
  for (const id of ids) {
    if (sessions[id]) { try { await sessions[id].release(); } catch { /* sem efeito: pode ignorar */ } delete sessions[id]; }
  }
}

/** Tipo de um input (usa session.inputMetadata do ORT ≥1.22, com fallback). */
function inputType(sess, name, fallback) {
  const md = sess.inputMetadata;
  if (Array.isArray(md)) { const m = md.find((x) => x.name === name); if (m?.type) return m.type; }
  return fallback;
}

/** Cria um tensor fp16 ou fp32 conforme o que o modelo espera. */
function makeTensor(o, type, f32data, dims) {
  if (type === 'float16') return new o.Tensor('float16', toF16Array(f32data), dims);
  return new o.Tensor('float32', f32data instanceof Float32Array ? f32data : Float32Array.from(f32data), dims);
}
/** Cria o tensor do timestep no tipo exigido pela UNet. */
function timestepTensor(o, type, t) {
  if (type === 'int64') return new o.Tensor('int64', BigInt64Array.from([BigInt(t)]), [1]);
  if (type === 'int32') return new o.Tensor('int32', Int32Array.from([t]), [1]);
  if (type === 'float16') return new o.Tensor('float16', Uint16Array.from([toHalf(t)]), [1]);
  return new o.Tensor('float32', Float32Array.from([t]), [1]);
}
/** Libera tensores da GPU imediatamente (evita falta de memória no celular). */
const dispose = (...ts) => ts.forEach((t) => { try { t?.dispose?.(); } catch { /* sem efeito: pode ignorar */ } });

// ───────────────────────────── Pipeline SD-Turbo Img2Img ─────────────────────────────

export class SDTurboPipeline {
  constructor(manager) { this.manager = manager; this.tokenizer = null; }

  /** Carrega o tokenizador CLIP a partir dos arquivos no OPFS. */
  async loadTokenizer() {
    if (this.tokenizer) return this.tokenizer;
    const [v, m, s] = await Promise.all(['vocab', 'merges', 'special'].map((id) => this.manager.readFile(id).then((f) => f.text())));
    this.tokenizer = new ClipTokenizer(JSON.parse(v), m, JSON.parse(s || '{}'));
    return this.tokenizer;
  }

  /**
   * @param {HTMLCanvasElement} initCanvas pré-composição 512×512
   * @param {object} p { prompt, strength (0.35–0.75), steps (1–4), seed, lowMemory, onStatus, onStep }
   * @returns {Promise<HTMLCanvasElement>}
   */
  async run(initCanvas, { prompt, strength = 0.55, steps = 2, seed = Date.now() % 1e9, lowMemory = false, onStatus = () => {}, onStep = () => {} }) {
    const o = await loadOrt();
    const tok = await this.loadTokenizer();

    // 1) Texto → embeddings
    onStatus('Codificando o prompt da espécie…');
    const te = await getSession(this.manager, 'text_encoder', onStatus);
    const ids = tok.tokenize(prompt);
    const idName = te.inputNames[0];
    const idType = inputType(te, idName, 'int32');
    const idsTensor = idType === 'int64' ? new o.Tensor('int64', BigInt64Array.from(ids, (x) => BigInt(x)), [1, 77]) : new o.Tensor('int32', ids, [1, 77]);
    const teOut = await te.run({ [idName]: idsTensor });
    let hidden = teOut[te.outputNames.includes('last_hidden_state') ? 'last_hidden_state' : te.outputNames[0]];
    dispose(idsTensor);
    for (const k of te.outputNames) if (teOut[k] !== hidden) dispose(teOut[k]);
    if (lowMemory) await releaseSessions(['text_encoder']);

    // 2) Imagem → latente (VAE Encoder)
    onStatus('Codificando a pré-composição no espaço latente (VAE)…');
    const ve = await getSession(this.manager, 'vae_encoder', onStatus);
    const veIn = ve.inputNames[0];
    const imgTensor = makeTensor(o, inputType(ve, veIn, 'float16'), canvasToTensorData(initCanvas), [1, 3, 512, 512]);
    const veOut = await ve.run({ [veIn]: imgTensor });
    const latentT = veOut[ve.outputNames[0]];
    const init = toF32Array(await latentT.getData?.() ?? latentT.data);
    dispose(imgTensor, latentT);
    if (lowMemory) await releaseSessions(['vae_encoder']);
    const SCALE = 0.18215;

    // 3) Ruído controlado (denoising_strength) + UNet (Euler Ancestral)
    const ts = img2imgTimesteps(steps, strength);
    const n = init.length;
    const noise = randn(n, seed);
    let x = new Float32Array(n);
    const s0 = sigmaAt(ts[0]);
    for (let i = 0; i < n; i++) x[i] = init[i] * SCALE + noise[i] * s0;

    const unet = await getSession(this.manager, 'unet', onStatus);
    const sampleName = unet.inputNames.find((k) => /sample/.test(k)) || unet.inputNames[0];
    const tName = unet.inputNames.find((k) => /time/.test(k)) || unet.inputNames[1];
    const hName = unet.inputNames.find((k) => /hidden|encoder/.test(k)) || unet.inputNames[2];
    const sType = inputType(unet, sampleName, 'float16');
    const tType = inputType(unet, tName, 'float16');
    const hType = inputType(unet, hName, sType);
    if (hType !== hidden.type) {
      const conv = makeTensor(o, hType, toF32Array(await hidden.getData?.() ?? hidden.data), hidden.dims);
      dispose(hidden); hidden = conv;
    }

    let denoised = null;
    for (let k = 0; k < ts.length; k++) {
      const t = ts[k], sigma = sigmaAt(t);
      onStatus(`Fundindo traços com a IA — passo ${k + 1} de ${ts.length}…`);
      onStep(k + 1, ts.length);
      const scaleIn = 1 / Math.sqrt(sigma * sigma + 1);
      const scaled = new Float32Array(n);
      for (let i = 0; i < n; i++) scaled[i] = x[i] * scaleIn;
      const sampleT = makeTensor(o, sType, scaled, [1, 4, 64, 64]);
      const timeT = timestepTensor(o, tType, t);
      const out = await unet.run({ [sampleName]: sampleT, [tName]: timeT, [hName]: hidden });
      const epsT = out[unet.outputNames[0]];
      const eps = toF32Array(await epsT.getData?.() ?? epsT.data);
      dispose(sampleT, timeT, epsT);

      denoised = new Float32Array(n);
      for (let i = 0; i < n; i++) denoised[i] = x[i] - sigma * eps[i];
      if (k < ts.length - 1) {
        const sNext = sigmaAt(ts[k + 1]);
        const sUp = Math.sqrt((sNext * sNext * (sigma * sigma - sNext * sNext)) / (sigma * sigma));
        const sDown = Math.sqrt(sNext * sNext - sUp * sUp);
        const z = randn(n, seed + 1000 + k);
        const nx = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const d = (x[i] - denoised[i]) / sigma;
          nx[i] = x[i] + d * (sDown - sigma) + z[i] * sUp;
        }
        x = nx;
      }
      await new Promise((r) => setTimeout(r, 0)); // mantém a UI responsiva
    }
    dispose(hidden);
    if (lowMemory) await releaseSessions(['unet']);

    // 4) Latente → imagem (VAE Decoder)
    onStatus('Revelando a arte (VAE Decoder)…');
    const vd = await getSession(this.manager, 'vae_decoder', onStatus);
    const vdIn = vd.inputNames[0];
    const lat = new Float32Array(n);
    for (let i = 0; i < n; i++) lat[i] = denoised[i] / SCALE;
    const latT = makeTensor(o, inputType(vd, vdIn, 'float16'), lat, [1, 4, 64, 64]);
    const vdOut = await vd.run({ [vdIn]: latT });
    const imgOut = vdOut[vd.outputNames[0]];
    const pixels = toF32Array(await imgOut.getData?.() ?? imgOut.data);
    dispose(latT, imgOut);
    if (lowMemory) await releaseSessions(['vae_decoder']);
    return tensorToCanvas(pixels, 512, 512);
  }
}

// ───────────────────────────── Orquestração ─────────────────────────────

let pipeline = null;
export const modelManager = new ModelManager();

/**
 * Gera a arte final (WebGPU SD-Turbo ou fallback híbrido).
 * @returns {Promise<{canvas: HTMLCanvasElement, engine: 'sd-turbo'|'hybrid', note?: string}>}
 */
export async function generateArt({ user, bird, birdRecord, strength = 0.55, steps = 2, preferAI = true, hardware, onStatus = () => {}, onStep = () => {} }) {
  const hw = hardware || await detectHardware();
  if (preferAI && hw.webgpu && await modelManager.isReady()) {
    try {
      pipeline = pipeline || new SDTurboPipeline(modelManager);
      onStatus('Preparando a pré-composição…');
      const init = precompose(user, bird, { strength });
      const lowMemory = hw.isMobile || (hw.deviceMemoryGB && hw.deviceMemoryGB <= 8);
      const canvas = await pipeline.run(init, { prompt: birdRecord.aiPromptEn, strength, steps, lowMemory, onStatus, onStep });
      return { canvas: upscale(canvas, 768), engine: 'sd-turbo' };
    } catch (e) {
      console.error('[Modo Ave] Falha no SD-Turbo, usando fallback híbrido:', e);
      await releaseSessions();
      onStatus('A GPU não deu conta desta vez — aplicando a Fusão Artística Híbrida…');
      const canvas = fuseArtFallback({ user, bird, paleta: birdRecord.paleta, strength });
      return { canvas, engine: 'hybrid', note: 'O SD-Turbo falhou neste dispositivo (' + (e.message || e) + '). Usamos a Fusão Artística Híbrida.' };
    }
  }
  onStatus('Aplicando a Fusão Artística Híbrida (WebGL/Canvas)…');
  await new Promise((r) => setTimeout(r, 30));
  const canvas = fuseArtFallback({ user, bird, paleta: birdRecord.paleta, strength });
  const note = !hw.webgpu ? 'WebGPU indisponível neste navegador — usamos a Fusão Artística Híbrida.'
    : !preferAI ? null : 'O modelo SD-Turbo ainda não foi baixado — usamos a Fusão Artística Híbrida.';
  return { canvas, engine: 'hybrid', note };
}

/** Amplia a arte de 512 para 768 px com suavização de alta qualidade. */
function upscale(src, size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, size, size);
  return c;
}
