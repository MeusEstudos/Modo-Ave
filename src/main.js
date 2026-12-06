/**
 * Modo Ave — controlador da aplicação (SPA com rotas por hash).
 * Jornada: Escolha da categoria → Quiz (com progresso salvo) → Revelação → Selfie →
 * Fusão com IA local → Relatório + Cartão → Minhas personalidades aviárias (com análise geral).
 * Também cuida das telas "IA Offline" (download do modelo) e "Seus dados" (transparência).
 */
import { AXES, BIRDS, BIRDS_BY_ID, seedBirds, getAllBirds, saveResult, listResults, getResult, deleteResult } from './db/birdsDatabase.js';
import { resolveImageMap, prefetchImages, countCachedImages, getBirdDrawable, getImageCredits, bundledCount } from './db/imageResolver.js';
import { computeUserVector, matchBirds, axisLabel, analyzeCollection } from './quiz/quizEngine.js';
import { detectHardware, generateArt, modelManager, MODEL_FILES, OPFS_DIR } from './ai/webgpuEngine.js';
import { renderCard, shareCard, downloadBlob, canvasToBlob } from './ui/cardGenerator.js';
import { drawCover } from './ai/artFallback.js';
import { ic, hydrateIcons } from './ui/icons.js';
import { CATEGORIES, CATEGORIES_BY_ID, categoryVerdict } from './quiz/categories.js';

const $ = (s, el = document) => el.querySelector(s);
/** Escapa caracteres especiais para inserir texto com segurança no HTML. */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Formata bytes em MB ou GB para exibição. */
const fmtMB = (b) => (b / 1e6 >= 1000 ? (b / 1e9).toFixed(2) + ' GB' : (b / 1e6).toFixed(1) + ' MB');

const state = {
  birds: BIRDS,
  category: null, // categoria do quiz em andamento (geral, trabalho, amor…)
  answers: [],
  qIndex: 0,
  match: null,
  photo: null, // canvas 512 com o rosto
  art: null, engine: null, engineNote: null, settings: null,
  savedId: null, cardFormat: 'stories', cardCanvas: null,
  hardware: null
};
let hardwarePromise = null;
/** Detecta o hardware uma única vez e reaproveita o resultado (promessa memorizada). */
const getHardware = () => (hardwarePromise ||= detectHardware().then((h) => (state.hardware = h)));

// ───────────────────────────── Utilidades UI ─────────────────────────────

let toastTimer;
/** Mostra uma mensagem curta e temporária no rodapé da tela. */
function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

/** Obtém a imagem de uma ave (foto embutida, foto em cache ou ilustração SVG). */
async function birdImgSrc(bird) {
  const d = await getBirdDrawable(bird);
  return { src: d.img.src, source: d.source, credit: d.credit, img: d.img };
}

// ───────────────────────────── Roteador ─────────────────────────────

const SCREENS = ['home', 'quiz', 'reveal', 'photo', 'generating', 'report', 'diary', 'setup', 'dados'];

/** Roteador: mostra a tela correspondente ao hash da URL e protege telas que dependem de estado. */
async function route() {
  const hash = location.hash.replace('#', '') || 'home';
  let [name, param] = hash.split('/');
  if (!SCREENS.includes(name)) name = 'home';
  if (['reveal', 'photo'].includes(name) && !state.match) name = 'home';
  if (name === 'report' && !param && !state.art) name = 'home';
  if (name !== 'photo') stopCamera();
  for (const s of SCREENS) $(`#screen-${s}`).hidden = s !== name;
  // O rodapé fica em todas as telas; o aviso de privacidade some só na própria tela de dados
  // (onde seria repetido) e durante a geração da arte. O copyright aparece sempre.
  $('.app-footer__privacy').hidden = ['dados', 'generating'].includes(name);
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  if (name === 'quiz') startQuiz(param);
  if (name === 'home') renderResumeBanner();
  if (name === 'reveal') renderReveal();
  if (name === 'photo') renderPhoto();
  if (name === 'report') param ? openSaved(param) : renderReport();
  if (name === 'diary') renderDiary();
  if (name === 'setup') renderSetup();
  if (name === 'dados') renderDataReport();
}

// ───────────────────────────── Home ─────────────────────────────

/** Faixa animada com 12 aves sorteadas na tela inicial. */
async function renderHeroBirds() {
  const picks = [...BIRDS].sort(() => Math.random() - 0.5).slice(0, 12);
  const imgs = await Promise.all(picks.map(async (b) => `<img src="${(await birdImgSrc(b)).src}" alt="${esc(b.nomePopular)}" loading="lazy">`));
  $('#heroBirds').innerHTML = `<div class="track">${imgs.join('')}${imgs.join('')}</div>`;
}

// ───────────────────────────── Quiz ─────────────────────────────

// O progresso de cada categoria fica no localStorage (só neste aparelho):
// { [idCategoria]: { answers: number[], qIndex: number, updatedAt: number } }
const PROGRESS_KEY = 'modo-ave.quiz-progress.v1';

/** Lê todos os quizzes em andamento. */
function loadProgress() {
  try { return JSON.parse(localStorage.getItem(PROGRESS_KEY)) || {}; } catch { return {}; }
}
/** Grava (ou apaga, se `data` for null) o progresso de uma categoria. */
function storeProgress(catId, data) {
  const all = loadProgress();
  if (data) all[catId] = { ...data, updatedAt: Date.now() }; else delete all[catId];
  try {
    if (Object.keys(all).length) localStorage.setItem(PROGRESS_KEY, JSON.stringify(all));
    else localStorage.removeItem(PROGRESS_KEY);
  } catch { /* armazenamento cheio ou bloqueado: segue sem salvar */ }
}
/** Salva o ponto atual do quiz que está aberto. */
function saveCurrentProgress() {
  if (!state.category || !state.answers.length) return;
  storeProgress(state.category, { answers: state.answers.slice(), qIndex: state.qIndex });
}

/** Perguntas da categoria atual. */
const currentQuestions = () => (CATEGORIES_BY_ID[state.category] || CATEGORIES[0]).questions;

/**
 * Entrada da tela de quiz. Sem parâmetro mostra a escolha de categoria;
 * com `#quiz/<categoria>` abre (ou retoma) aquele quiz.
 * @param {string} [catId]
 * @param {boolean} [fresh] true = recomeça do zero, descartando o progresso salvo
 */
function startQuiz(catId, fresh = false) {
  if (!catId || !CATEGORIES_BY_ID[catId]) { renderCategoryPicker(); return; }
  $('#quizPicker').hidden = true;
  $('#quizRunner').hidden = false;
  // Mesma categoria já aberta na memória: só redesenha
  if (state.category === catId && $('#quizStage').dataset.active && !fresh) { renderQuestion(); return; }
  state.category = catId;
  const saved = fresh ? null : loadProgress()[catId];
  if (fresh) storeProgress(catId, null);
  state.answers = saved ? saved.answers.slice() : [];
  state.qIndex = saved ? Math.min(saved.qIndex, CATEGORIES_BY_ID[catId].questions.length - 1) : 0;
  $('#quizStage').dataset.active = '1';
  if (saved) toast(`Continuando de onde você parou: pergunta ${state.qIndex + 1}.`);
  renderQuestion();
}

/** Grade de categorias, com "continuar" para quem tem quiz pela metade. */
function renderCategoryPicker() {
  $('#quizPicker').hidden = false;
  $('#quizRunner').hidden = true;
  const prog = loadProgress();
  $('#catGrid').innerHTML = CATEGORIES.map((c) => {
    const p = prog[c.id];
    const total = c.questions.length;
    const done = p ? p.answers.filter((x) => x != null).length : 0;
    const pct = Math.round((done / total) * 100);
    return `<div class="cat glass${p ? ' cat--progress' : ''}">
      <div class="cat__head"><span class="cat__icon">${ic(c.icon)}</span><div><h3>${esc(c.label)}</h3><small class="muted">${total} perguntas</small></div></div>
      <p class="muted small">${esc(c.blurb)}</p>
      ${p ? `<div class="cat__prog"><div class="progress progress--mini"><div class="progress__bar" style="width:${pct}%"></div></div><small>${done} de ${total} respondidas · ${pct}%</small></div>
        <div class="row"><a class="btn btn--primary" href="#quiz/${c.id}">${ic('play')} Continuar</a><button class="btn btn--ghost" data-restart="${c.id}">${ic('restart')} Recomeçar</button></div>`
      : `<a class="btn btn--soft" href="#quiz/${c.id}">Começar</a>`}
    </div>`;
  }).join('');
  $('#catGrid').querySelectorAll('[data-restart]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.restart;
    storeProgress(id, null);
    if (state.category === id) delete $('#quizStage').dataset.active;
    location.hash = `#quiz/${id}`;
  }));
}

/** Banner na tela inicial quando existe algum quiz pela metade. */
function renderResumeBanner() {
  const prog = loadProgress();
  const ids = Object.keys(prog).filter((id) => CATEGORIES_BY_ID[id]).sort((a, b) => prog[b].updatedAt - prog[a].updatedAt);
  if (!ids.length) { $('#resumeBanner').innerHTML = ''; return; }
  const c = CATEGORIES_BY_ID[ids[0]], p = prog[ids[0]];
  const done = p.answers.filter((x) => x != null).length, total = c.questions.length;
  $('#resumeBanner').innerHTML = `<a class="resume glass" href="#quiz/${c.id}">
    <span class="cat__icon">${ic('bookmark')}</span>
    <span class="resume__txt"><b>Continuar quiz: ${esc(c.label)}</b><small>${done} de ${total} respondidas${ids.length > 1 ? ` · +${ids.length - 1} em andamento` : ''}</small>
    <span class="progress progress--mini"><span class="progress__bar" style="width:${Math.round((done / total) * 100)}%"></span></span></span>
    ${ic('play')}</a>`;
}

/** Desenha a pergunta atual com as 4 respostas e atualiza a barra de progresso. */
function renderQuestion() {
  const qs = currentQuestions();
  const cat = CATEGORIES_BY_ID[state.category];
  const i = state.qIndex, q = qs[i];
  const answered = state.answers.filter((x) => x != null).length;
  const pct = Math.round((answered / qs.length) * 100);
  const left = qs.length - answered;
  $('#quizCat').innerHTML = `${ic(cat.icon)} ${esc(cat.label)}`;
  $('#quizCount').textContent = `Pergunta ${i + 1} de ${qs.length}`;
  $('#quizLeft').textContent = left === 0 ? 'Tudo respondido!' : left === 1 ? `Falta só 1 pergunta · ${pct}% concluído` : `Faltam ${left} perguntas · ${pct}% concluído`;
  $('#quizProgress').style.width = `${pct}%`;
  $('#quizProgress').parentElement.setAttribute('aria-valuenow', pct);
  $('#quizStage').innerHTML = `
    <div class="qcard glass">
      <div class="qcard__icon" aria-hidden="true">${ic(q.icon)}</div>
      <h2>${esc(q.q)}</h2>
      <div class="answers">
        ${q.a.map((a, k) => `<button class="answer${state.answers[i] === k ? ' chosen' : ''}" data-k="${k}"><span class="k">${'ABCD'[k]}</span>${esc(a.t)}</button>`).join('')}
      </div>
    </div>`;
  $('#quizStage').querySelectorAll('.answer').forEach((b) => b.addEventListener('click', () => choose(Number(b.dataset.k), b)));
}

/** Registra a resposta escolhida, salva o progresso, anima a saída do card e avança. */
function choose(k, btn) {
  if (navigator.vibrate) navigator.vibrate(12);
  btn.classList.add('chosen');
  state.answers[state.qIndex] = k;
  const qs = currentQuestions();
  const last = state.qIndex >= qs.length - 1;
  if (!last) storeProgress(state.category, { answers: state.answers.slice(), qIndex: state.qIndex + 1 });
  const card = $('.qcard');
  setTimeout(() => {
    card.classList.add('out');
    setTimeout(() => {
      if (!last) { state.qIndex++; renderQuestion(); }
      else finishQuiz();
    }, 260);
  }, 220);
}

/** Calcula o vetor de personalidade e encontra as aves mais compatíveis. */
function finishQuiz() {
  $('#quizProgress').style.width = '100%';
  delete $('#quizStage').dataset.active;
  storeProgress(state.category, null); // quiz concluído: não precisa mais do progresso
  const vec = computeUserVector(state.answers, currentQuestions());
  state.match = matchBirds(vec, state.birds);
  state.match.category = state.category;
  state.art = null; state.savedId = null; state.photo = null;
  location.hash = '#reveal';
}

/** Botão voltar do quiz: pergunta anterior ou volta para a escolha de categoria. */
$('#quizBack').addEventListener('click', () => {
  if (state.qIndex > 0) { state.qIndex--; saveCurrentProgress(); renderQuestion(); }
  else { delete $('#quizStage').dataset.active; location.hash = '#quiz'; }
});

/** "Salvar e continuar depois": grava o ponto atual e volta para o início. */
$('#quizSaveLater').addEventListener('click', () => {
  if (state.answers.length) storeProgress(state.category, { answers: state.answers.slice(), qIndex: state.qIndex });
  delete $('#quizStage').dataset.active;
  toast(state.answers.length ? 'Progresso salvo neste aparelho (localStorage do navegador). É só voltar quando quiser.' : 'Nada respondido ainda, mas a categoria fica te esperando.');
  location.hash = '#home';
});

// ───────────────────────────── Revelação ─────────────────────────────

/** Tela de revelação: ave principal, meme, flags e aves secundárias. */
async function renderReveal() {
  const { main, secondary } = state.match;
  const b = main.bird;
  const cat = CATEGORIES_BY_ID[state.match.category] || CATEGORIES[0];
  const verdict = categoryVerdict(cat.id, state.match.userVector, b);
  const img = await birdImgSrc(b);
  const minis = await Promise.all(secondary.map(async (s) => `
    <div class="mini glass"><img src="${(await birdImgSrc(s.bird)).src}" alt=""><div><b>${esc(s.bird.nomePopular)}</b><small>${s.compat}% de afinidade</small></div></div>`));
  $('#revealBox').innerHTML = `
    <p class="eyebrow">${esc(cat.eyebrow)}</p>
    <div class="reveal__img"><img src="${img.src}" alt="${esc(b.nomePopular)}"></div>
    <span class="compat">${main.compat}% de afinidade</span>
    <h1>${esc(b.nomePopular)}</h1>
    <div class="sci">${esc(b.nomeCientifico)}</div>
    <div class="archetype">${esc(b.arquetipo)}</div>
    <blockquote class="meme">“${esc(b.meme)}”</blockquote>
    <p class="lead">${esc(b.descricaoPersonalidade[0].replace(b.meme, '').trim())}</p>
    ${cat.id !== 'geral' ? `<div class="verdict glass"><b>${ic(cat.icon)} ${esc(verdict.headline)}</b><ul>${verdict.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>` : ''}
    <div class="flags"><span>${ic('circle', 'ico--ok')} ${esc(b.greenFlag)}</span><span>${ic('flag', 'ico--bad')} ${esc(b.redFlag)}</span></div>
    <p class="muted small" style="margin-top:18px">Também combinam com você:</p>
    <div class="secondary">${minis.join('')}</div>
    <div class="row" style="justify-content:center">
      <a class="btn btn--accent btn--xl" href="#photo">${ic('camera')} Criar minha arte com a ave</a>
    </div>
    <div class="row" style="justify-content:center">
      <button class="btn btn--ghost" id="revealSkip">Ver relatório sem foto</button>
      <a class="btn btn--ghost" href="#quiz/${cat.id}" id="redo">Refazer quiz</a>
      <a class="btn btn--ghost" href="#quiz">Outra categoria</a>
    </div>`;
  $('#revealSkip').addEventListener('click', () => runGeneration(null));
}

// ───────────────────────────── Foto ─────────────────────────────

let stream = null;
/** Desliga a câmera e libera o dispositivo. */
function stopCamera() {
  if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
  const v = $('#cameraVideo');
  if (v) v.srcObject = null;
}

/** Prepara a tela da selfie e informa qual motor de arte será usado. */
async function renderPhoto() {
  $('#photoPreview').hidden = !state.photo;
  $('#cameraEmpty').hidden = !!state.photo;
  $('#cameraVideo').hidden = true;
  $('#snapPhoto').hidden = true;
  $('#openCamera').hidden = false;
  $('#generateBtn').disabled = !state.photo;
  const pill = $('#enginePill');
  pill.textContent = 'Verificando hardware…';
  const hw = await getHardware();
  const ready = hw.webgpu && await modelManager.isReady();
  pill.classList.toggle('ok', ready);
  pill.innerHTML = ready
    ? ic('zap') + ' <b>IA generativa local ativa</b> — SD-Turbo na sua GPU (WebGPU).'
    : hw.webgpu
      ? ic('palette') + ' Modo <b>Fusão Artística Híbrida</b> ativo. Para usar o SD-Turbo na GPU, <a href="#setup">baixe o modelo de IA offline</a>.'
      : ic('palette') + ' Seu navegador não suporta WebGPU, então usaremos a <b>Fusão Artística Híbrida</b> (WebGL/Canvas). O resultado continua lindo!';
  $('#steps').disabled = !ready;
}

/** Recorta a foto em um quadrado 512×512 centrado no rosto (FaceDetector, quando existe). */
async function cropFace(source) {
  const w = source.videoWidth || source.naturalWidth || source.width;
  const h = source.videoHeight || source.naturalHeight || source.height;
  let box = null;
  if ('FaceDetector' in window) {
    try {
      const faces = await new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 }).detect(source);
      if (faces[0]) box = faces[0].boundingBox;
    } catch { /* sem detector */ }
  }
  let side, cx, cy;
  if (box) { side = Math.min(Math.max(box.width, box.height) * 2.3, w, h); cx = box.x + box.width / 2; cy = box.y + box.height * 0.55; }
  else { side = Math.min(w, h); cx = w / 2; cy = h * (h > w ? 0.42 : 0.5); }
  const sx = Math.max(0, Math.min(w - side, cx - side / 2)), sy = Math.max(0, Math.min(h - side, cy - side / 2));
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');
  if (source instanceof HTMLVideoElement) { ctx.translate(512, 0); ctx.scale(-1, 1); }
  ctx.drawImage(source, sx, sy, side, side, 0, 0, 512, 512);
  return c;
}

/** Exibe a foto recortada e habilita a geração da arte. */
function showPhoto(canvas) {
  state.photo = canvas;
  const p = $('#photoPreview');
  p.width = p.height = 512;
  p.getContext('2d').drawImage(canvas, 0, 0);
  p.hidden = false;
  $('#cameraEmpty').hidden = true;
  $('#cameraVideo').hidden = true;
  $('#snapPhoto').hidden = true;
  $('#openCamera').hidden = false;
  $('#openCamera').textContent = 'Tirar outra';
  $('#generateBtn').disabled = false;
}

/** Abre a câmera frontal com getUserMedia. */
$('#openCamera').addEventListener('click', async () => {
  try {
    stopCamera();
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1080 }, height: { ideal: 1080 } }, audio: false });
    const v = $('#cameraVideo');
    v.srcObject = stream;
    v.classList.add('mirror');
    v.hidden = false;
    $('#photoPreview').hidden = true;
    $('#cameraEmpty').hidden = true;
    $('#snapPhoto').hidden = false;
    $('#openCamera').hidden = true;
  } catch (e) {
    toast('Não foi possível abrir a câmera. Envie uma foto da galeria.');
  }
});
/** Captura o quadro atual da câmera. */
$('#snapPhoto').addEventListener('click', async () => {
  const c = await cropFace($('#cameraVideo'));
  stopCamera();
  showPhoto(c);
});
/** Carrega uma foto enviada da galeria. */
$('#photoFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = async () => { showPhoto(await cropFace(img)); URL.revokeObjectURL(url); };
  img.onerror = () => toast('Não consegui ler essa imagem.');
  img.src = url;
  e.target.value = '';
});
/** Atualiza o valor exibido da intensidade da transformação. */
$('#strength').addEventListener('input', (e) => { $('#strengthOut').textContent = Number(e.target.value).toFixed(2); });
/** Atualiza o número de passos exibido. */
$('#steps').addEventListener('input', (e) => { $('#stepsOut').textContent = e.target.value; });
/** Gera a arte só com a ave, sem selfie. */
$('#skipPhoto').addEventListener('click', () => runGeneration(null));
/** Gera a arte com a selfie. */
$('#generateBtn').addEventListener('click', () => runGeneration(state.photo));

// ───────────────────────────── Geração ─────────────────────────────

/** Executa a geração da arte (SD-Turbo ou fallback) e abre o relatório. */
async function runGeneration(photo) {
  stopCamera();
  const bird = state.match.main.bird;
  location.hash = '#generating';
  $('#genTitle').textContent = photo ? 'Fundindo você com a sua ave…' : 'Pintando a sua ave…';
  $('#genProgress').style.width = '8%';
  const settings = { strength: Number($('#strength').value), steps: Number($('#steps').value) };
  try {
    const hw = await getHardware();
    const drawable = await getBirdDrawable(bird);
    $('#genProgress').style.width = '18%';
    let stepFrac = 0;
    const res = await generateArt({
      user: photo, bird: drawable.img, birdRecord: bird, ...settings, hardware: hw,
      onStatus: (s) => { $('#genStatus').textContent = s; stepFrac = Math.min(0.9, stepFrac + 0.12); $('#genProgress').style.width = `${18 + stepFrac * 70}%`; },
      onStep: (k, n) => { $('#genProgress').style.width = `${40 + (k / n) * 45}%`; }
    });
    $('#genProgress').style.width = '100%';
    state.art = res.canvas;
    state.engine = res.engine;
    state.engineNote = res.note;
    state.settings = settings;
    state.imageCredit = drawable.credit || null;
    state.savedId = null;
    state.cardCanvas = null;
    location.hash = '#report';
  } catch (e) {
    console.error(e);
    toast('Algo deu errado ao gerar a arte. Tente novamente.');
    location.hash = '#photo';
  }
}

// ───────────────────────────── Relatório ─────────────────────────────

/** HTML do gráfico comparando os 5 eixos da pessoa com os da ave. */
function axesHtml(user, bird) {
  return `<div class="legend"><span><i style="background:var(--arara)"></i>Você</span><span><i style="background:var(--terracota)"></i>${esc(bird.nomePopular)}</span></div>
  <div class="axes">${AXES.map((a, k) => `
    <div class="axis">
      <div class="axis__label"><span>${a.label}</span><span>${axisLabel(k, user[k])}</span></div>
      <div class="axis__track"><span class="axis__bird" style="left:${bird.vetor[k] * 10}%"></span><span class="axis__you" style="left:${user[k] * 10}%"></span></div>
      <div class="axis__ends"><span>${a.low}</span><span>${a.high}</span></div>
    </div>`).join('')}</div>`;
}

/** Monta o relatório completo (resultado novo ou salvo) e o cartão compartilhável. */
async function renderReport(saved = null) {
  const data = saved || {
    birdId: state.match.main.bird.id, compat: state.match.main.compat,
    secondary: state.match.secondary.map((s) => ({ id: s.bird.id, compat: s.compat })),
    userVector: state.match.userVector, category: state.match.category || 'geral', engine: state.engine, engineNote: state.engineNote, imageCredit: state.imageCredit
  };
  const bird = BIRDS_BY_ID[data.birdId];
  const cat = CATEGORIES_BY_ID[data.category] || CATEGORIES[0];
  const verdict = categoryVerdict(cat.id, data.userVector, bird);
  state.reportCategory = cat.id;
  const secs = await Promise.all(data.secondary.map(async (s) => {
    const b2 = BIRDS_BY_ID[s.id];
    return `<div class="mini glass"><img src="${(await birdImgSrc(b2)).src}" alt=""><div><b>${esc(b2.nomePopular)}</b><small>${s.compat}% · ${esc(b2.arquetipo)}</small></div></div>`;
  }));
  const c = bird.comportamento;
  const credit = data.imageCredit;
  $('#reportBox').innerHTML = `
    <div class="report__left">
      <div class="report__art" id="artHolder">
        <span class="report__badge">${data.compat}% afinidade</span>
        <span class="report__engine">${data.engine === 'sd-turbo' ? ic('zap') + ' SD-Turbo · WebGPU local' : ic('palette') + ' Fusão Artística Híbrida'}</span>
      </div>
      ${credit ? `<p class="credit">Foto base da ave: ${esc(credit.artist)} · ${esc(credit.license)} · <a href="${esc(credit.filePage || credit.article)}" target="_blank" rel="noopener">${esc(credit.provider || 'Wikimedia Commons')}</a></p>` : ''}
      ${data.engineNote ? `<p class="note" style="margin-top:12px">${esc(data.engineNote)}</p>` : ''}
      <div class="card glass cardview" style="margin-top:16px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <h3 style="margin:0">Cartão compartilhável</h3>
          <div class="seg" role="tablist"><button data-f="stories" class="${state.cardFormat === 'stories' ? 'on' : ''}">Stories 9:16</button><button data-f="feed" class="${state.cardFormat === 'feed' ? 'on' : ''}">Feed 1:1</button></div>
        </div>
        <div class="cardview__preview" id="cardPreview"><p class="muted small">Gerando cartão…</p></div>
        <div class="row">
          <button class="btn btn--accent" id="shareBtn">${ic('share')} Compartilhar</button>
          <button class="btn btn--ghost" id="downloadBtn">${ic('download')} Baixar PNG</button>
          ${saved ? '<button class="btn btn--danger" id="deleteBtn">Excluir</button>' : '<button class="btn btn--primary" id="saveBtn">' + ic('save') + ' Salvar nas minhas personalidades</button>'}
        </div>
        <p class="muted small">${saved ? 'Este resultado está salvo só neste aparelho, no IndexedDB do navegador.' : 'Ao salvar, o resultado e a arte ficam só neste aparelho, no IndexedDB do navegador. Nada vai para servidor.'} <a href="#dados">Ver onde</a></p>
      </div>
    </div>
    <div class="report__right">
      <header class="report__head">
        <p class="eyebrow">Relatório de Personalidade · ${esc(cat.label)}</p>
        <h1>${esc(bird.nomePopular)}</h1>
        <div class="sci">${esc(bird.nomeCientifico)}</div>
        <div class="archetype">${esc(bird.arquetipo)}</div>
        <div class="chips">${bird.tracos.map((t) => `<span class="chip chip--accent">${esc(t)}</span>`).join('')}</div>
        <blockquote class="meme">“${esc(bird.meme)}”</blockquote>
      </header>
      ${cat.id !== 'geral' ? `<section class="card glass verdict"><h3>${ic(cat.icon)} ${esc(verdict.headline)}</h3><ul>${verdict.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></section>` : ''}
      <section class="card glass">${bird.descricaoPersonalidade.map((p) => `<p>${esc(p)}</p>`).join('')}</section>
      <section class="card glass"><h3>Seus 5 eixos</h3>${axesHtml(data.userVector, bird)}</section>
      <section class="card glass">
        <h3>Ficha técnica</h3>
        <dl class="facts">
          <div><dt>Bioma / Grupo</dt><dd>${esc(bird.biomaOrigem)}</dd></div>
          <div><dt>Conservação</dt><dd>${esc(bird.statusConservacao)}</dd></div>
          <div><dt>Tamanho</dt><dd>${esc(bird.tamanhoCm)}</dd></div>
          <div><dt>Peso</dt><dd>${esc(bird.pesoGramas)}</dd></div>
          ${bird.distribuicao !== bird.biomaOrigem ? `<div class="wide"><dt>Distribuição</dt><dd>${esc(bird.distribuicao)}</dd></div>` : ''}
          <div class="wide"><dt>Habitat</dt><dd>${esc(bird.habitat)}</dd></div>
          <div class="wide"><dt>Dieta</dt><dd>${esc(bird.dieta)}</dd></div>
        </dl>
      </section>
      <section class="card glass">
        <h3>Comportamento e ecologia</h3>
        <ul class="list">
          <li><b>Vida social:</b> ${esc(c.social)}</li>
          <li><b>Vocalização:</b> ${esc(c.vocalizacao)}</li>
          <li><b>Forrageamento:</b> ${esc(c.forrageamento)}</li>
          <li><b>Ninho:</b> ${esc(c.ninho)}</li>
          <li><b>Papel ecológico:</b> ${esc(c.papelEcologico)}</li>
        </ul>
      </section>
      <section class="card glass">
        <h3>Curiosidades</h3>
        <ul class="list">${bird.curiosidades.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <p style="margin-top:12px"><b>Simbolismo cultural:</b> ${esc(bird.simbolismoCultural)}</p>
      </section>
      <section class="card glass"><h3>Aves secundárias</h3><div class="secondary" style="margin:0">${secs.join('')}</div></section>
      <div class="row"><a class="btn btn--primary" href="#quiz">Refazer o quiz</a><a class="btn btn--ghost" href="#diary">Minhas personalidades aviárias</a></div>
    </div>`;

  // Arte
  const holder = $('#artHolder');
  const artEl = state.art;
  if (artEl) { const clone = document.createElement('canvas'); clone.width = artEl.width; clone.height = artEl.height; clone.getContext('2d').drawImage(artEl, 0, 0); holder.prepend(clone); }

  $('#reportBox').querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => {
    state.cardFormat = b.dataset.f;
    $('#reportBox').querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b));
    drawCardPreview(bird, data.compat);
  }));
  $('#shareBtn').addEventListener('click', async () => {
    const r = await shareCard(state.cardCanvas, bird, cat);
    if (r === 'downloaded') toast('Cartão baixado! Compartilhe pela galeria.');
  });
  $('#downloadBtn').addEventListener('click', async () => downloadBlob(await canvasToBlob(state.cardCanvas), `modo-ave-${bird.id}-${state.cardFormat}.png`));
  if (saved) {
    $('#deleteBtn').addEventListener('click', async () => { await deleteResult(saved.id); toast('Personalidade excluída.'); location.hash = '#diary'; });
  } else {
    $('#saveBtn').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (state.savedId) return toast('Essa já está nas suas personalidades!');
      btn.disabled = true;
      const artBlob = await canvasToBlob(state.art, 'image/jpeg', 0.9);
      const rec = await saveResult({ ...data, answers: state.answers.slice(), artBlob, settings: state.settings });
      state.savedId = rec.id;
      btn.innerHTML = ic('check') + ' Salvo';
      toast('Salvo em Minhas personalidades aviárias, só neste aparelho (IndexedDB do navegador).', 3600);
    });
  }
  drawCardPreview(bird, data.compat);
}

/** Renderiza o cartão em alta resolução e mostra uma prévia reduzida. */
async function drawCardPreview(bird, compat) {
  const cat = CATEGORIES_BY_ID[state.reportCategory] || CATEGORIES[0];
  const card = await renderCard({ art: state.art, bird, compat, format: state.cardFormat, label: cat.cardLabel });
  state.cardCanvas = card;
  const prev = $('#cardPreview');
  prev.innerHTML = '';
  const view = document.createElement('canvas');
  const scale = 0.4;
  view.width = card.width * scale; view.height = card.height * scale;
  view.getContext('2d').drawImage(card, 0, 0, view.width, view.height);
  prev.append(view);
}

/** Abre um resultado salvo a partir do IndexedDB. */
async function openSaved(id) {
  const rec = await getResult(id);
  if (!rec) { location.hash = '#diary'; return; }
  const img = new Image();
  img.src = URL.createObjectURL(rec.artBlob);
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  c.getContext('2d').drawImage(img, 0, 0);
  URL.revokeObjectURL(img.src);
  state.art = c;
  state.answers = rec.answers || [];
  renderReport(rec);
}

// ─────────────── Minhas personalidades aviárias ─────────────────────────────

let diaryUrls = [];
/** Lista as personalidades aviárias salvas, com a análise geral no topo. */
async function renderDiary() {
  diaryUrls.forEach((u) => URL.revokeObjectURL(u));
  diaryUrls = [];
  const list = await listResults();
  renderCollectionAnalysis(list);
  if (!list.length) {
    $('#diaryList').innerHTML = `<div class="empty glass card"><span>${ic('nest')}</span><h3>Nenhuma personalidade salva ainda</h3><p class="muted">Faça o quiz e salve sua primeira ave. Com duas ou mais, rola análise geral.</p><a class="btn btn--primary" href="#quiz">Começar o quiz</a></div>`;
    return;
  }
  $('#diaryList').innerHTML = list.map((r) => {
    const b = BIRDS_BY_ID[r.birdId];
    const url = URL.createObjectURL(r.artBlob);
    diaryUrls.push(url);
    const d = new Date(r.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
    const cat = CATEGORIES_BY_ID[r.category || 'geral'];
    return `<a class="entry" href="#report/${r.id}"><img src="${url}" alt=""><div><span class="entry__cat">${ic(cat.icon)} ${esc(cat.label)}</span><b>${esc(b?.nomePopular || r.birdId)}</b><small>${r.compat}% · ${d}</small></div></a>`;
  }).join('');
}

/** Card de análise geral (aparece com 2 ou mais personalidades salvas). */
async function renderCollectionAnalysis(list) {
  const box = $('#collectionAnalysis');
  if (list.length < 2) {
    box.innerHTML = list.length === 1 ? '<p class="note">Salve mais um quiz para liberar a análise geral das suas personalidades aviárias.</p>' : '';
    return;
  }
  const a = analyzeCollection(list, state.birds, (id) => CATEGORIES_BY_ID[id || 'geral']?.prefix || '');
  // Raio-X por contexto: a ave mais recente de cada categoria já respondida
  const byCat = {};
  list.forEach((r) => { const id = r.category || 'geral'; if (!byCat[id]) byCat[id] = r; });
  const contexts = CATEGORIES.filter((c) => byCat[c.id]);
  const syn = a.synthesis.bird;
  const img = await birdImgSrc(syn);
  box.innerHTML = `
    <section class="card glass analysis analysis--${a.level}">
      <p class="eyebrow">Análise geral · ${a.count} quizzes · ${a.distinct.length} aves diferentes</p>
      <h3>${ic(a.icon)} ${esc(a.title)}</h3>
      <p>${esc(a.text)}</p>
      <div class="mini" style="padding:0;margin:14px 0"><img src="${img.src}" alt=""><div><b>Sua ave-síntese: ${esc(syn.nomePopular)}</b><small>${esc(syn.arquetipo)} · a média de todas as suas versões</small></div></div>
      ${contexts.length >= 2 ? `<h4 style="margin:12px 0 6px">Raio-X por contexto</h4>
      <ul class="contexts">${contexts.map((c) => `<li>${ic(c.icon)} <span>${esc(c.label)}</span><b>${esc(BIRDS_BY_ID[byCat[c.id].birdId]?.nomePopular || '')}</b></li>`).join('')}</ul>` : ''}
      <h4 style="margin:12px 0 6px">Oscilação por eixo</h4>
      <div class="axes">${a.ranges.slice().sort((x, y) => x.k - y.k).map((r) => `
        <div class="axis">
          <div class="axis__label"><span>${AXES[r.k].label}</span><span>${r.range >= 5 ? ic('coaster') + ' montanha-russa' : r.range >= 3 ? ic('waves') + ' maré' : ic('stone') + ' firme'}</span></div>
          <div class="axis__track"><span class="axis__range" style="left:${r.min * 10}%;width:${Math.max(2, r.range * 10)}%"></span><span class="axis__you" style="left:${a.avg[r.k] * 10}%"></span></div>
          <div class="axis__ends"><span>${AXES[r.k].low}</span><span>${AXES[r.k].high}</span></div>
        </div>`).join('')}</div>
      <p class="muted small" style="margin-top:12px">É só brincadeira, não é diagnóstico de nada.</p>
    </section>`;
}

// ───────────────────────────── Seus dados (transparência) ─────────────────────────────

/** Soma recursivamente o tamanho dos arquivos de um diretório do OPFS. */
async function opfsSize(dir) {
  let total = 0, files = 0;
  for await (const [, h] of dir.entries()) {
    if (h.kind === 'file') { total += (await h.getFile()).size; files++; }
    else { const r = await opfsSize(h); total += r.total; files += r.files; }
  }
  return { total, files };
}

/** Mede cada local de armazenamento usado pelo app e mostra para a pessoa. */
async function renderDataReport() {
  const rows = [];
  // IndexedDB: catálogo, resultados (com as artes) e metadados
  try {
    const results = await listResults();
    const artBytes = results.reduce((s, r) => s + (r.artBlob?.size || 0), 0);
    rows.push(['IndexedDB · catálogo de aves', `${state.birds.length} espécies (textos e ilustrações SVG)`, 'Banco local do navegador. Recriado automaticamente se for apagado.']);
    rows.push(['IndexedDB · minhas personalidades', `${results.length} resultado(s) · ${fmtMB(artBytes)} em artes`, 'Respostas do quiz, vetor de personalidade, ave sorteada e a arte final (JPEG). Sua selfie original não é salva.']);
  } catch { rows.push(['IndexedDB', 'indisponível', 'Navegação privada pode bloquear o IndexedDB.']); }
  // OPFS: modelo de IA
  try {
    const root = await navigator.storage.getDirectory();
    let r = { total: 0, files: 0 };
    try { r = await opfsSize(await root.getDirectoryHandle(OPFS_DIR)); } catch { /* sem modelo */ }
    rows.push(['OPFS (sistema de arquivos privado)', r.files ? `${r.files} arquivos · ${fmtMB(r.total)}` : 'vazio', 'Pesos do SD-Turbo, só se você baixou na tela IA Offline.']);
  } catch { rows.push(['OPFS', 'indisponível neste navegador', '']); }
  // Cache Storage: app, fotos das aves e runtime da IA
  if ('caches' in window) {
    for (const name of (await caches.keys()).filter((k) => k.startsWith('modo-ave-'))) {
      const c = await caches.open(name);
      const keys = await c.keys();
      const label = name.includes('shell') ? 'arquivos do app (HTML, CSS, JS, fontes, ícones e fotos embutidas)' : name.includes('bird-images') ? 'fotos de aves baixadas da Wikimedia' : 'runtime da IA (ONNX/WebAssembly)';
      rows.push([`Cache Storage · ${name}`, `${keys.length} arquivos`, `Cópia offline: ${label}.`]);
    }
  }
  // localStorage
  const ls = Object.keys(localStorage).filter((k) => k.startsWith('modo-ave'));
  rows.push(['localStorage', ls.length ? ls.join(', ') : 'nada', 'Progresso do download do modelo de IA e os quizzes pausados com "Salvar e continuar depois" (categoria, respostas dadas e em qual pergunta parou).']);
  rows.push(['Câmera', 'não armazena', 'O vídeo fica só na memória enquanto a câmera está aberta e é desligado ao capturar ou sair da tela.']);
  $('#storageReport').innerHTML = `<dl class="facts">${rows.map(([k, v, d]) => `<div class="wide"><dt>${esc(k)}</dt><dd>${esc(v)}</dd>${d ? `<p class="muted small" style="margin:4px 0 0">${esc(d)}</p>` : ''}</div>`).join('')}</dl>`;
  if (navigator.storage?.estimate) {
    const est = await navigator.storage.estimate();
    const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    $('#storageTotal').textContent = `Total usado pelo Modo Ave neste navegador: ${fmtMB(est.usage || 0)} de ${fmtMB(est.quota || 0)} disponíveis. Armazenamento persistente: ${persisted ? 'sim (o navegador não apaga sozinho)' : 'não (o navegador pode liberar espaço se faltar)'}.`;
  }
}

/** Apaga todos os resultados salvos. */
$('#wipeResults').addEventListener('click', async () => {
  if (!confirm('Apagar todas as personalidades salvas? Não tem volta.')) return;
  for (const r of await listResults()) await deleteResult(r.id);
  toast('Personalidades apagadas.');
  renderDataReport();
});
/** Apaga tudo o que o app guardou e recarrega do zero. */
$('#wipeAll').addEventListener('click', async () => {
  if (!confirm('Apagar tudo: resultados, modelo de IA e caches? O app vai recarregar.')) return;
  await modelManager.clear().catch(() => {});
  for (const k of await caches.keys()) if (k.startsWith('modo-ave-')) await caches.delete(k);
  Object.keys(localStorage).filter((k) => k.startsWith('modo-ave')).forEach((k) => localStorage.removeItem(k));
  indexedDB.deleteDatabase('modo-ave');
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) await reg.unregister();
  location.replace('./');
});

// ───────────────────────────── Setup IA ─────────────────────────────

/** Tela IA Offline: hardware, status do modelo, imagens e créditos. */
async function renderSetup() {
  const hw = await getHardware();
  const yes = (v) => (v ? ic('check', 'ico--ok') + ' Sim' : ic('x', 'ico--bad') + ' Não');
  $('#hwList').innerHTML = `
    <dt>WebGPU</dt><dd>${yes(hw.webgpu)}</dd>
    ${hw.adapterInfo ? `<dt>GPU</dt><dd>${esc(hw.adapterInfo)}</dd>` : ''}
    <dt>shader-f16</dt><dd>${yes(hw.shaderF16)}</dd>
    <dt>Buffer máx.</dt><dd>${hw.maxBufferSize ? fmtMB(hw.maxBufferSize) : '—'}</dd>
    <dt>Binding máx.</dt><dd>${hw.maxStorageBufferBindingSize ? fmtMB(hw.maxStorageBufferBindingSize) : '—'}</dd>
    <dt>Memória</dt><dd>${hw.deviceMemoryGB ? hw.deviceMemoryGB + ' GB' : 'não informada'}</dd>
    <dt>Armazenamento</dt><dd>${hw.quotaGB ? `${hw.usageGB.toFixed(2)} GB usados de ${hw.quotaGB.toFixed(1)} GB` : '—'}</dd>
    <dt>OPFS</dt><dd>${yes(hw.opfs)}</dd>
    <dt>Motor ativo</dt><dd>${hw.canRunSD ? ic('zap') + ' SD-Turbo (após download)' : ic('palette') + ' Fusão Artística Híbrida'}</dd>`;
  $('#hwNote').textContent = hw.reasons.length ? 'Atenção: ' + hw.reasons.join(' ') + (hw.webgpu ? ' Você ainda pode tentar baixar o modelo — se falhar, o app usa o modo híbrido automaticamente.' : '') : '';
  await refreshModelStatus();
  refreshImageStatus();
  renderCredits();
}

/** Atualiza a interface com o status do download do modelo. */
async function refreshModelStatus() {
  const st = await modelManager.status();
  $('#dlLabel').innerHTML = st.complete ? ic('check', 'ico--ok') + ' Modelo pronto para uso offline' : modelManager.running ? 'Baixando…' : st.loaded ? 'Download parcial' : 'Modelo não baixado';
  $('#dlNumbers').textContent = `${fmtMB(st.loaded)} / ${fmtMB(st.total)}`;
  $('#dlProgress').style.width = `${(st.loaded / st.total) * 100}%`;
  $('#dlFiles').innerHTML = st.files.map((f) => `<li class="${f.done ? 'done' : ''}"><span>${f.done ? ic('check', 'ico--ok') : ic('circle')} ${esc(f.label)}</span><span>${fmtMB(Math.min(f.size, f.total))} / ${fmtMB(f.total)}</span></li>`).join('');
  $('#dlStart').textContent = st.loaded && !st.complete ? '▶ Retomar download' : 'Baixar modelo';
  $('#dlStart').hidden = st.complete || modelManager.running;
  $('#dlPause').hidden = !modelManager.running;
  $('#aiDot').hidden = !st.complete;
  return st;
}

modelManager.onProgress = (p) => {
  if ($('#screen-setup').hidden) return;
  if (p.state === 'downloading') {
    $('#dlLabel').textContent = 'Baixando ' + p.label + '…';
    $('#dlNumbers').textContent = `${fmtMB(p.loaded)} / ${fmtMB(p.total)}`;
    $('#dlProgress').style.width = `${(p.loaded / p.total) * 100}%`;
    $('#dlSpeed').textContent = p.speed ? `${(p.speed / 1e6).toFixed(1)} MB/s` : '';
    const left = p.speed ? (p.total - p.loaded) / p.speed : 0;
    $('#dlState').textContent = left ? `~${Math.ceil(left / 60)} min restantes` : '';
  } else {
    $('#dlSpeed').textContent = '';
    $('#dlState').textContent = p.state === 'paused' ? 'Pausado' : p.state === 'error' ? 'Erro: ' + (p.error || '') : p.state === 'complete' ? 'Concluído!' : '';
    refreshModelStatus();
  }
};

/** Inicia ou retoma o download do modelo SD-Turbo para o OPFS. */
$('#dlStart').addEventListener('click', async () => {
  const hw = await getHardware();
  if (hw.quotaGB && hw.quotaGB - (hw.usageGB || 0) < 3) toast('Pouco espaço livre — o download precisa de ~2,6 GB.');
  if (navigator.storage?.persist) { try { await navigator.storage.persist(); } catch { /* sem efeito: pode ignorar */ } }
  $('#dlStart').hidden = true;
  $('#dlPause').hidden = false;
  modelManager.download().catch((e) => toast('Falha no download: ' + e.message, 4000)).finally(refreshModelStatus);
});
/** Pausa o download (pode ser retomado depois). */
$('#dlPause').addEventListener('click', () => { modelManager.pause(); });
/** Remove o modelo do OPFS e o runtime do cache. */
$('#dlClear').addEventListener('click', async () => {
  await modelManager.clear();
  toast('Cache do modelo removido.');
  refreshModelStatus();
});

/** Mostra quantas espécies têm foto disponível offline. */
async function refreshImageStatus() {
  const map = await getImageCredits();
  const total = Object.keys(map).length;
  const cached = await countCachedImages(map);
  $('#imgStatus').textContent = total
    ? `${cached} de ${BIRDS.length} espécies com foto livre disponível offline (${bundledCount()} já vêm embutidas no app)${BIRDS.length - total ? `; ${BIRDS.length - total} usam ilustração gerada` : ''}.`
    : navigator.onLine ? 'Buscando fotos livres no Wikimedia Commons…' : 'Offline — usando ilustrações geradas localmente.';
}
/** Lista autor, licença e fonte de cada foto de ave. */
async function renderCredits() {
  const map = await getImageCredits();
  $('#creditsList').innerHTML = Object.entries(map).map(([id, c]) =>
    `<li><b>${esc(BIRDS_BY_ID[id]?.nomePopular || id)}</b>: ${esc(c.artist)} — ${esc(c.license)}${c.provider ? ' · ' + esc(c.provider) : ''} (<a href="${esc(c.filePage || c.article)}" target="_blank" rel="noopener">fonte</a>)</li>`).join('') || '<li>Nenhuma foto baixada ainda.</li>';
}
/** Força a atualização das fotos que não vieram embutidas. */
$('#imgSync').addEventListener('click', async () => {
  try {
    const map = await resolveImageMap(true);
    await prefetchImages(map, (d, t) => { $('#imgStatus').textContent = `Salvando fotos offline… ${d}/${t}`; });
  } catch (e) { toast('Não foi possível atualizar as imagens agora.'); }
  refreshImageStatus(); renderCredits();
});

// ───────────────────────────── Inicialização ─────────────────────────────

let deferredInstall = null;
/** Guarda o convite de instalação do PWA para o botão "Instalar". */
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; $('#installBtn').hidden = false; });
/** Abre o diálogo nativo de instalação do PWA. */
$('#installBtn').addEventListener('click', async () => {
  if (!deferredInstall) return;
  deferredInstall.prompt();
  await deferredInstall.userChoice;
  deferredInstall = null;
  $('#installBtn').hidden = true;
});

// Parallax leve nas copas
let ticking = false;
/** Parallax leve das copas das árvores conforme a rolagem. */
window.addEventListener('scroll', () => {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    const y = window.scrollY;
    document.querySelector('.c3').style.transform = `translateY(${y * 0.04}px)`;
    document.querySelector('.c2').style.transform = `translateY(${y * 0.08}px)`;
    document.querySelector('.c1').style.transform = `translateY(${y * 0.12}px)`;
    ticking = false;
  });
}, { passive: true });

/** Em segundo plano, baixa fotos de aves que não vieram embutidas. */
async function backgroundImageSync() {
  try {
    const map = await resolveImageMap();
    await prefetchImages(map);
    renderHeroBirds();
  } catch (e) { console.info('[Modo Ave] imagens das aves ficarão para depois:', e.message); }
}

/** Inicialização: service worker, banco local, rotas e tarefas em segundo plano. */
async function init() {
  hydrateIcons();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW', e));
  }
  try { await seedBirds(); state.birds = await getAllBirds(); } catch (e) { console.warn('IndexedDB indisponível, usando catálogo em memória', e); }
  window.addEventListener('hashchange', route);
  route();
  renderHeroBirds();
  modelManager.isReady().then((ok) => { $('#aiDot').hidden = !ok; }).catch(() => {});
  getHardware();
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1500));
  idle(() => { if (navigator.onLine) backgroundImageSync(); });
}

init();

// Exposto para depuração no console
window.ModoAve = { state, BIRDS, MODEL_FILES, drawCover };
