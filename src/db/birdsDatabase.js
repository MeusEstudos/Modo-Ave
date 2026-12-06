/**
 * Modo Ave — Banco de dados local das aves (IndexedDB).
 *
 * 1. Catálogo completo: 81 espécies vindas dos 3 arquivos .md fornecidos,
 *    enriquecidas via pesquisa (comportamento, ecologia, simbolismo, conservação,
 *    vetor de personalidade, arquétipo e atributos visuais para o SD-Turbo).
 * 2. Operações IndexedDB: popular/ler o catálogo, salvar e listar resultados
 *    do quiz ("Minhas personalidades aviárias") e guardar metadados (ex.: créditos de imagens).
 */
import { AMAZONIA_PANTANAL } from './data/amazoniaPantanal.js';
import { MATA_ATLANTICA_CERRADO } from './data/mataAtlanticaCerrado.js';
import { GRUPOS_ECOLOGICOS } from './data/gruposEcologicos.js';
import { MEMES } from './data/memes.js';
import { birdSvgDataUrl } from '../ui/birdArt.js';

export const AXES = [
  { key: 'sociabilidade', label: 'Sociabilidade', low: 'Introspectivo', high: 'Comunitário' },
  { key: 'energia', label: 'Energia e Ritmo', low: 'Contemplativo', high: 'Intenso' },
  { key: 'exploracao', label: 'Exploração', low: 'Enraizado', high: 'Aventureiro' },
  { key: 'estrategia', label: 'Estratégia', low: 'Analítico', high: 'Intuitivo' },
  { key: 'expressividade', label: 'Expressividade', low: 'Discreto', high: 'Vibrante' }
];

/**
 * Frases de correlação comportamento ↔ personalidade por eixo (polo baixo / polo alto),
 * escritas em tom de meme para o app ser um momento de descontração.
 */
const AXIS_TEXT = {
  sociabilidade: ['seu rolê favorito é receber um "cancelou?" e sentir alívio', 'você chama até o motorista do Uber pro churrasco'],
  energia: ['seu modo padrão é "economia de bateria" (e tá tudo bem)', 'você vive como se a vida tivesse botão de velocidade 2x'],
  exploracao: ['pedir o mesmo prato no mesmo restaurante é sua forma de aventura', 'você já pesquisou passagem só porque estava entediado(a) numa terça-feira'],
  estrategia: ['você faz planilha até pra escolher o sabor da pizza', 'seu plano é "vamo que vamo" e, de algum jeito, sempre dá certo'],
  expressividade: ['você responde áudio de 5 minutos com "kkk ok"', 'você manda áudio de 5 minutos pra contar o que almoçou']
};

const DB_NAME = 'modo-ave';
const DB_VERSION = 1;
export const CATALOG_VERSION = '2026.12.3';

/** Deixa a primeira letra minúscula (para emendar frases). */
const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * Monta o relatório (3 parágrafos) a partir dos dados pesquisados:
 *  1. manchete-meme + essência da ave;
 *  2. comportamento real da espécie "traduzido" em memes dos 3 eixos mais marcantes;
 *  3. green flag, red flag, desafio e simbolismo cultural.
 */
function composeDescription(r, vetor, humor) {
  // Ordena os eixos pelo quanto se afastam do centro (5) e pega os 3 mais marcantes
  const ranked = AXES.map((a, i) => ({ a, v: vetor[i], d: Math.abs(vetor[i] - 5) }))
    .sort((x, y) => y.d - x.d).slice(0, 3);
  const traits = ranked.map(({ a, v }) => AXIS_TEXT[a.key][v >= 5 ? 1 : 0]);
  const p1 = `${humor.meme} ${r.essencia}`;
  const p2 = `Na natureza, essa ave mostra quem é: ${lowerFirst(r.social)} ${r.forrageio} ` +
    `Traduzindo pro mundo dos humanos: ${traits[0]}, ${traits[1]} e ${traits[2]}.`;
  const p3 = `Green flag: ${humor.green} Red flag: ${humor.red} ${r.sombra} ` +
    `E pra fechar com cultura: ${lowerFirst(r.simbolismo)}`;
  return [p1, p2, p3];
}

/** Monta o prompt em inglês para o SD-Turbo a partir dos atributos visuais da ave. */
function buildPrompt(r) {
  return `artistic double exposure portrait of a person merged with a ${r.en}, ${r.visual}, feathers blending into the face and hair, ${r.cenario}, ` +
    'nature-tech editorial illustration, vibrant natural colors, soft cinematic light, highly detailed, masterpiece';
}

/** Converte o registro compacto pesquisado para o esquema completo do banco. */
function toRecord(r, origemArquivo) {
  const vetor = r.v;
  const humor = MEMES[r.id] || { meme: '', green: r.tracos[0], red: r.sombra };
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
    descricaoPersonalidade: composeDescription(r, vetor, humor),
    meme: humor.meme,
    greenFlag: humor.green,
    redFlag: humor.red,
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

/** Converte uma requisição do IndexedDB em Promise. */
function req(r) {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
/** Promise que resolve quando a transação do IndexedDB termina. */
function txDone(tx) {
  return new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
}

/** Abre o banco "modo-ave" e cria as tabelas na primeira vez. */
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

/** Lê um valor da tabela de metadados. */
export async function getMeta(key) {
  const db = await openDB();
  const v = await req(db.transaction('meta').objectStore('meta').get(key));
  return v ? v.value : undefined;
}
/** Grava um valor na tabela de metadados. */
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

/** Lista todas as aves do banco (ou do catálogo em memória). */
export async function getAllBirds() {
  const db = await openDB();
  const list = await req(db.transaction('birds').objectStore('birds').getAll());
  return list.length ? list : BIRDS;
}

/** Busca uma ave pelo id. */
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

// ─────────────── Minhas personalidades aviárias (resultados salvos) ───────────────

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

/** Lista os resultados salvos, do mais recente ao mais antigo. */
export async function listResults() {
  const db = await openDB();
  const all = await req(db.transaction('results').objectStore('results').getAll());
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

/** Busca um resultado salvo pelo id. */
export async function getResult(id) {
  const db = await openDB();
  return req(db.transaction('results').objectStore('results').get(id));
}

/** Apaga um resultado salvo. */
export async function deleteResult(id) {
  const db = await openDB();
  const tx = db.transaction('results', 'readwrite');
  tx.objectStore('results').delete(id);
  return txDone(tx);
}
