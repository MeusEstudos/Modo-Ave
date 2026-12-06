/**
 * Motor do Quiz de Personalidade e Comportamento.
 * - QUESTIONS: as 10 perguntas do quiz "Geral" (as outras categorias ficam em
 *   categories.js e usam as mesmas funções deste arquivo), 4 respostas cada.
 * - Cada resposta soma pesos (−2 a +2) nos 5 eixos:
 *   [Sociabilidade, Energia/Ritmo, Exploração, Estratégia, Expressividade].
 * - O vetor do usuário é normalizado para 0–10 e comparado a cada ave por
 *   Distância Euclidiana (ranking) + Similaridade de Cosseno (desempate/refino).
 */
import { AXES } from '../db/birdsDatabase.js';

export const QUESTIONS = [
  {
    q: 'É sábado de manhã e o dia está livre. O que você faz?', icon: 'sun',
    a: [
      { t: 'Chamo a turma para um programa coletivo', w: [2, 1, 0, 1, 1] },
      { t: 'Saio sozinho(a) para explorar um lugar onde nunca fui', w: [-1, 1, 2, 1, 0] },
      { t: 'Fico em casa com um livro, um café e silêncio', w: [-2, -2, -1, -1, -1] },
      { t: 'Organizo a casa e planejo a semana', w: [0, 0, -2, -2, -1] }
    ]
  },
  {
    q: 'Num trabalho em grupo, seu papel natural é…', icon: 'users',
    a: [
      { t: 'Quem anima e une a equipe', w: [2, 1, 0, 1, 2] },
      { t: 'Quem analisa e propõe o plano', w: [0, 0, 0, -2, -1] },
      { t: 'Quem executa rápido e resolve', w: [0, 2, 0, 1, 0] },
      { t: 'Quem observa e dá a sugestão certeira no final', w: [-1, -1, 0, -1, -1] }
    ]
  },
  {
    q: 'Surgiu um problema inesperado. Você…', icon: 'zap',
    a: [
      { t: 'Confia no instinto e age na hora', w: [0, 1, 0, 2, 1] },
      { t: 'Para, coleta informações e analisa', w: [0, -1, 0, -2, -1] },
      { t: 'Pede a opinião de pessoas de confiança', w: [2, 0, 0, 0, 1] },
      { t: 'Testa várias soluções até uma funcionar', w: [0, 2, 1, 1, 0] }
    ]
  },
  {
    q: 'Sua viagem dos sonhos é…', icon: 'compass',
    a: [
      { t: 'Mochilão sem roteiro por vários países', w: [1, 1, 2, 2, 1] },
      { t: 'Uma cabana isolada no meio da natureza', w: [-2, -2, 0, 0, -1] },
      { t: 'Voltar àquele lugar especial de sempre', w: [0, -1, -2, -1, 0] },
      { t: 'Um festival numa cidade cheia de gente e cultura', w: [2, 2, 1, 1, 2] }
    ]
  },
  {
    q: 'Numa festa, você geralmente…', icon: 'music',
    a: [
      { t: 'Está no centro da roda, contando histórias', w: [2, 1, 0, 1, 2] },
      { t: 'Conversa a fundo com uma ou duas pessoas', w: [-1, -1, 0, -1, 0] },
      { t: 'Dança a noite inteira', w: [1, 2, 0, 2, 2] },
      { t: 'Observa o ambiente e sai mais cedo', w: [-2, -1, 0, -1, -2] }
    ]
  },
  {
    q: 'Como você costuma expressar o que sente?', icon: 'chat',
    a: [
      { t: 'Falo tudo, na hora, com intensidade', w: [0, 1, 0, 1, 2] },
      { t: 'Mostro com atitudes, não com palavras', w: [0, 0, 0, -1, -1] },
      { t: 'Através da arte: música, escrita, imagens', w: [-1, 0, 0, 1, 1] },
      { t: 'Guardo para mim até entender bem', w: [-1, -1, 0, -2, -2] }
    ]
  },
  {
    q: 'Qual ritmo de vida combina mais com você?', icon: 'spiral',
    a: [
      { t: 'Intenso: muitos projetos ao mesmo tempo', w: [0, 2, 1, 1, 1] },
      { t: 'Constante: um passo por vez, sem pressa', w: [0, -2, -1, -1, 0] },
      { t: 'Variável: depende da inspiração do dia', w: [0, 0, 1, 2, 0] },
      { t: 'Calmo, com longas pausas para contemplar', w: [-1, -2, 0, 0, -1] }
    ]
  },
  {
    q: 'O que mais enche você de orgulho?', icon: 'trophy',
    a: [
      { t: 'Minhas amizades e minha família', w: [2, 0, -1, 0, 1] },
      { t: 'O que construí com esforço e paciência', w: [0, 1, -2, -2, 0] },
      { t: 'Os lugares e experiências que já vivi', w: [0, 1, 2, 1, 1] },
      { t: 'O que aprendi e entendi sobre o mundo', w: [-1, -1, 0, -2, -1] }
    ]
  },
  {
    q: 'Surge a chance de mudar de cidade amanhã. Você sente…', icon: 'map',
    a: [
      { t: 'Empolgação total! Já estou fazendo as malas', w: [0, 1, 2, 2, 1] },
      { t: 'Um frio na barriga, mas eu iria', w: [0, 0, 1, 0, 0] },
      { t: 'Prefiro ficar onde tenho raízes', w: [1, -1, -2, -1, 0] },
      { t: 'Faria uma lista de prós e contras antes', w: [0, 0, 0, -2, -1] }
    ]
  },
  {
    q: 'Escolha um cenário para estar agora:', icon: 'leaf',
    a: [
      { t: 'Topo de uma montanha, vento no rosto', w: [-1, 0, 2, 0, 0] },
      { t: 'Floresta silenciosa ao amanhecer', w: [-2, -1, 0, -1, -1] },
      { t: 'Praia cheia num dia de sol', w: [2, 1, 0, 1, 2] },
      { t: 'Margem de um rio, observando a água', w: [-1, -2, -1, -1, -1] }
    ]
  }
];

/** Máximo absoluto possível por eixo num conjunto de perguntas (para normalizar 0–10). */
const maxAbs = (questions) => AXES.map((_, k) =>
  questions.reduce((s, q) => s + Math.max(...q.a.map((o) => Math.abs(o.w[k]))), 0)
);

/**
 * Calcula o vetor do usuário (0–10) a partir dos índices das respostas.
 * @param {number[]} answers índice da resposta escolhida em cada pergunta
 * @param {Array} [questions=QUESTIONS] perguntas da categoria respondida
 */
export function computeUserVector(answers, questions = QUESTIONS) {
  const MAX_ABS = maxAbs(questions);
  const sum = [0, 0, 0, 0, 0];
  answers.forEach((ai, qi) => {
    const opt = questions[qi]?.a[ai];
    if (opt) opt.w.forEach((w, k) => { sum[k] += w; });
  });
  return sum.map((s, k) => {
    // Amplifica levemente para usar melhor a escala (respostas reais raramente atingem o extremo)
    const n = Math.max(-1, Math.min(1, (s / MAX_ABS[k]) * 2.4));
    return Math.round((5 + 5 * n) * 10) / 10;
  });
}

/** Distância euclidiana entre dois vetores de 5 eixos. */
const euclid = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
/** Similaridade de cosseno com os vetores centrados no meio da escala (5). */
function cosineCentered(a, b) {
  const ac = a.map((x) => x - 5), bc = b.map((x) => x - 5);
  const dot = ac.reduce((s, x, i) => s + x * bc[i], 0);
  const na = Math.hypot(...ac), nb = Math.hypot(...bc);
  return na && nb ? dot / (na * nb) : 0;
}

/** % de compatibilidade (curva gaussiana sobre a distância + bônus de cosseno). */
export function compatibility(user, bird) {
  const d = euclid(user, bird);
  const cos = cosineCentered(user, bird);
  const base = Math.exp(-(d * d) / 70);
  return Math.max(35, Math.min(99, Math.round(100 * (0.88 * base + 0.12 * (cos + 1) / 2))));
}

/**
 * Encontra a ave principal e as 2 secundárias mais próximas.
 * @returns {{ main: {bird, compat, distance}, secondary: Array<{bird, compat, distance}>, userVector }}
 */
export function matchBirds(userVector, birds) {
  const ranked = birds.map((bird) => {
    const distance = euclid(userVector, bird.vetor);
    const cos = cosineCentered(userVector, bird.vetor);
    return { bird, distance, score: distance - 0.6 * cos, compat: compatibility(userVector, bird.vetor) };
  }).sort((a, b) => a.score - b.score);
  return { main: ranked[0], secondary: ranked.slice(1, 3), userVector };
}

/** Rótulo textual de um eixo para exibir no relatório. */
export function axisLabel(k, v) {
  const a = AXES[k];
  if (v >= 6.5) return a.high;
  if (v <= 3.5) return a.low;
  return 'Equilibrado';
}

/**
 * Análise geral bem-humorada das "personalidades aviárias" salvas (2 ou mais resultados).
 * Calcula a média dos vetores, a oscilação (amplitude) de cada eixo entre os quizzes
 * e a "ave-síntese" mais próxima da média. O veredito é pura brincadeira:
 * quanto mais os resultados se contradizem, mais perto da "bipolaridade aviária".
 * @param {Array<{userVector:number[], birdId:string}>} results
 * @param {Array} birds catálogo
 */
export function analyzeCollection(results, birds, prefixOf = () => '') {
  const vecs = results.map((r) => r.userVector).filter(Boolean);
  const avg = AXES.map((_, k) => vecs.reduce((s, v) => s + v[k], 0) / vecs.length);
  // Amplitude por eixo: diferença entre o maior e o menor valor já registrado
  const ranges = AXES.map((_, k) => {
    const vals = vecs.map((v) => v[k]);
    return { k, min: Math.min(...vals), max: Math.max(...vals), range: Math.max(...vals) - Math.min(...vals) };
  }).sort((a, b) => b.range - a.range);
  const top = ranges[0];
  const synthesis = matchBirds(avg, birds).main;
  const distinct = [...new Set(results.map((r) => r.birdId))];
  const byId = Object.fromEntries(birds.map((b) => [b.id, b]));
  const name = (id) => byId[id]?.nomePopular || id;
  const axis = AXES[top.k];
  // Números no formato brasileiro (vírgula decimal)
  const f = (n) => n.toFixed(1).replace('.', ',');
  const v1 = results.find((r) => r.userVector?.[top.k] === top.max);
  const v2 = results.find((r) => r.userVector?.[top.k] === top.min);

  let level, icon, title, text;
  if (top.range >= 5 && distinct.length >= 2) {
    level = 'bipolar';
    icon = 'split';
    title = 'Bipolaridade aviária confirmada!';
    // Se os dois extremos vieram de categorias diferentes, cita os contextos ("No trabalho… no amor…")
    const p1 = prefixOf(v1.category), p2 = prefixOf(v2.category);
    const opener = p1 && p2 && p1 !== p2
      ? `${p1} você é ${name(v1.birdId)}, ${p2.charAt(0).toLowerCase() + p2.slice(1)} vira ${name(v2.birdId)}.`
      : `Num quiz você é ${name(v1.birdId)}, no outro vira ${name(v2.birdId)}.`;
    text = `${opener} Seu eixo de ${axis.label} foi de ${f(top.min)} a ${f(top.max)} — uma montanha-russa digna de parque temático. ` +
      'Diagnóstico 100% não-científico: você não tem uma ave interior, tem um aviário inteiro fazendo assembleia. Segunda você é coruja, sexta vira periquito na festa. E tudo bem: versatilidade também é superpoder.';
  } else if (top.range >= 3 && distinct.length >= 2) {
    level = 'migratorio';
    icon = 'compass';
    title = 'Personalidade em modo migratório';
    text = `Você muda de ave conforme a estação: já foi ${distinct.slice(0, 3).map(name).join(', ')}. O eixo que mais oscila é ${axis.label} (de ${f(top.min)} a ${f(top.max)}). ` +
      'Não é indecisão, é rota sazonal — igual ave que desce pro litoral no inverno e volta pra serra no verão.';
  } else {
    level = 'pombo';
    icon = 'target';
    title = 'Coerência de pombo-correio';
    text = `Pode responder mil vezes: você sempre chega no mesmo endereço. Seus quizzes quase não variam (oscilação máxima de ${f(top.range)} ponto em ${axis.label}). ` +
      'Previsível? Talvez. Confiável? Totalmente. Você é a pessoa que todo mundo quer como contato de emergência.';
  }
  return { avg, ranges, synthesis, distinct, level, icon, title, text, count: results.length };
}
