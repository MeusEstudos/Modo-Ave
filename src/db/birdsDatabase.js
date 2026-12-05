/**
 * Modo Ave — Banco de dados local das aves (IndexedDB).
 *
 * 1. Catálogo completo: 77 espécies vindas dos 3 arquivos .md fornecidos,
 *    enriquecidas via pesquisa (comportamento, ecologia, simbolismo, conservação,
 *    vetor de personalidade, arquétipo e atributos visuais para o SD-Turbo).
 * 2. Operações IndexedDB: popular/ler o catálogo, salvar e listar resultados
 *    do quiz ("Diário de Aves") e guardar metadados (ex.: créditos de imagens).
 */
import { AMAZONIA_PANTANAL } from './data/amazoniaPantanal.js';
import { MATA_ATLANTICA_CERRADO } from './data/mataAtlanticaCerrado.js';
import { GRUPOS_ECOLOGICOS } from './data/gruposEcologicos.js';
import { birdSvgDataUrl } from '../ui/birdArt.js';

export const AXES = [
  { key: 'sociabilidade', label: 'Sociabilidade', low: 'Introspectivo', high: 'Comunitário' },
  { key: 'energia', label: 'Energia e Ritmo', low: 'Contemplativo', high: 'Intenso' },
  { key: 'exploracao', label: 'Exploração', low: 'Enraizado', high: 'Aventureiro' },
  { key: 'estrategia', label: 'Estratégia', low: 'Analítico', high: 'Intuitivo' },
  { key: 'expressividade', label: 'Expressividade', low: 'Discreto', high: 'Vibrante' }
];

/** Frases de correlação comportamento ↔ personalidade por eixo (polo baixo / alto). */
const AXIS_TEXT = {
  sociabilidade: ['você precisa de espaço próprio para pensar e prefere poucas conexões, mas profundas', 'você recarrega as energias entre pessoas e cria redes de apoio com facilidade'],
  energia: ['você prefere um ritmo contemplativo, que lhe dá clareza, constância e fôlego longo', 'você vive em ritmo acelerado e transforma ideias em ação muito rápido'],
  exploracao: ['você valoriza raízes, rotinas e territórios afetivos bem cuidados', 'você sente um chamado constante por novos horizontes, lugares e experiências'],
  estrategia: ['você observa, analisa e só age quando enxerga o quadro completo', 'você decide pelo instinto e improvisa com uma confiança admirável'],
  expressividade: ['você se expressa com sutileza, e suas palavras ganham peso justamente por serem bem escolhidas', 'você comunica o que sente com cor, intensidade e verdade']
};

const DB_NAME = 'modo-ave';
const DB_VERSION = 1;
export const CATALOG_VERSION = '2026.12.1';

const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/** Monta o texto rico (3 parágrafos) da personalidade a partir dos dados pesquisados. */
function composeDescription(r, vetor) {
  const ranked = AXES.map((a, i) => ({ a, v: vetor[i], d: Math.abs(vetor[i] - 5) }))
    .sort((x, y) => y.d - x.d).slice(0, 3);
  const traits = ranked.map(({ a, v }) => AXIS_TEXT[a.key][v >= 5 ? 1 : 0]);
  const p1 = r.essencia;
  const p2 = `Na natureza, essa ave mostra quem é: ${lowerFirst(r.social)} ${r.forrageio} ` +
    `Esse jeito de viver ecoa no seu: ${traits[0]}; ${traits[1]}; e ${traits[2]}.`;
  const p3 = `${r.sombra} Simbolicamente, ${lowerFirst(r.simbolismo)} Leve consigo o espírito de "${r.arq}": ` +
    `${r.tracos.map((t) => t.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' e $1')} — qualidades que já voam dentro de você.`;
  return [p1, p2, p3];
}

function buildPrompt(r) {
  return `artistic double exposure portrait of a person merged with a ${r.en}, ${r.visual}, feathers blending into the face and hair, ${r.cenario}, ` +
    'nature-tech editorial illustration, vibrant natural colors, soft cinematic light, highly detailed, masterpiece';
}

/** Converte o registro compacto pesquisado para o esquema completo do banco. */
function toRecord(r, origemArquivo) {
  const vetor = r.v;
  const rec = {
    id: r.id,
    nomePopular: r.n,
    nomeCientifico: r.sci,
    nomeIngles: r.en,
    biomaOrigem: r.bioma,
    distribuicao: r.origem || r.bioma,
    tamanhoCm: r.tam,
    pesoGramas: r.peso,
    dieta: r.dieta,
    habitat: r.habitat,
    comportamento: {
      social: r.social,
      vocalizacao: r.voz,
      forrageamento: r.forrageio,
      ninho: r.ninho,
      papelEcologico: r.papel
    },
    curiosidades: r.curiosidades,
    simbolismoCultural: r.simbolismo,
    statusConservacao: r.status,
    vetorPersonalidade: Object.fromEntries(AXES.map((a, i) => [a.key, vetor[i]])),
    vetor,
    arquetipo: r.arq,
    tracos: r.tracos,
    descricaoPersonalidade: composeDescription(r, vetor),
    aiPromptEn: buildPrompt(r),
    paleta: r.cores,
    forma: r.forma,
    origemArquivo,
    imagemBaseUrl: null // resolvida em tempo de execução (Wikimedia Commons) e cacheada offline
  };
  rec.svgFallback = birdSvgDataUrl({ id: r.id, cores: r.cores, forma: r.forma });
  return rec;
}

export const BIRDS = [
  ...AMAZONIA_PANTANAL.map((r) => toRecord(r, '25 espécies nativas - Pantanal | Amazônia.md')),
  ...MATA_ATLANTICA_CERRADO.map((r) => toRecord(r, '25 espécies nativas - Mata Atlântica | Cerrado.md')),
  ...GRUPOS_ECOLOGICOS.map((r) => toRecord(r, '27 espécies representativas por grupos ecológicos.md'))
];
export const BIRDS_BY_ID = Object.fromEntries(BIRDS.map((b) => [b.id, b]));

// ───────────────────────────── IndexedDB ─────────────────────────────

let dbPromise = null;

function req(r) {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
function txDone(tx) {
  return new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
}

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('birds')) {
        const s = db.createObjectStore('birds', { keyPath: 'id' });
        s.createIndex('bioma', 'biomaOrigem');
      }
      if (!db.objectStoreNames.contains('results')) {
        const s = db.createObjectStore('results', { keyPath: 'id' });
        s.createIndex('createdAt', 'createdAt');
      }
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbPromise;
}

export async function getMeta(key) {
  const db = await openDB();
  const v = await req(db.transaction('meta').objectStore('meta').get(key));
  return v ? v.value : undefined;
}
export async function setMeta(key, value) {
  const db = await openDB();
  const tx = db.transaction('meta', 'readwrite');
  tx.objectStore('meta').put({ key, value });
  return txDone(tx);
}

/** Popula o IndexedDB com o catálogo (somente se a versão mudou). */
export async function seedBirds() {
  const current = await getMeta('catalogVersion');
  if (current === CATALOG_VERSION) return false;
  const db = await openDB();
  const tx = db.transaction('birds', 'readwrite');
  const store = tx.objectStore('birds');
  store.clear();
  for (const b of BIRDS) store.put(b);
  await txDone(tx);
  await setMeta('catalogVersion', CATALOG_VERSION);
  return true;
}

export async function getAllBirds() {
  const db = await openDB();
  const list = await req(db.transaction('birds').objectStore('birds').getAll());
  return list.length ? list : BIRDS;
}

export async function getBird(id) {
  const db = await openDB();
  return (await req(db.transaction('birds').objectStore('birds').get(id))) || BIRDS_BY_ID[id];
}

/** Atualiza a URL/créditos da imagem base resolvida para uma ave. */
export async function updateBirdImage(id, image) {
  const db = await openDB();
  const tx = db.transaction('birds', 'readwrite');
  const store = tx.objectStore('birds');
  const rec = (await req(store.get(id))) || BIRDS_BY_ID[id];
  if (rec) { rec.imagemBaseUrl = image.url; rec.imagemCredito = image; store.put(rec); }
  return txDone(tx);
}

// ─────────────── Diário de Aves (resultados salvos) ───────────────

/**
 * @param {object} result { birdId, compat, secondary:[{id,compat}], userVector, answers, artBlob, engine, settings }
 */
export async function saveResult(result) {
  const db = await openDB();
  const rec = { id: result.id || crypto.randomUUID(), createdAt: Date.now(), ...result };
  const tx = db.transaction('results', 'readwrite');
  tx.objectStore('results').put(rec);
  await txDone(tx);
  return rec;
}

export async function listResults() {
  const db = await openDB();
  const all = await req(db.transaction('results').objectStore('results').getAll());
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getResult(id) {
  const db = await openDB();
  return req(db.transaction('results').objectStore('results').get(id));
}

export async function deleteResult(id) {
  const db = await openDB();
  const tx = db.transaction('results', 'readwrite');
  tx.objectStore('results').delete(id);
  return txDone(tx);
}
