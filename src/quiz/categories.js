/**
 * Modo Ave — Categorias do quiz
 * -----------------------------------------------------------------------------
 * Cada categoria é um quiz independente sobre um "contexto" da vida da pessoa
 * (trabalho, amor, família, amigos, redes sociais) ou o quiz geral original.
 *
 * Todas usam os mesmos 5 eixos, na mesma ordem dos pesos `w`:
 *   [Sociabilidade, Energia/Ritmo, Exploração, Estratégia, Expressividade]
 *   (Estratégia: negativo = analítico, positivo = intuitivo)
 * Por isso o resultado de qualquer categoria cai no mesmo catálogo de 81 aves,
 * e dá pra comparar "quem você é no trabalho" com "quem você é no amor".
 *
 * `poles[eixo] = [lado baixo, lado alto]` são as frases-meme usadas no veredito
 * de cada categoria, escolhidas pelos eixos mais marcantes da pessoa.
 */
import { QUESTIONS as GERAL } from './quizEngine.js';

export const CATEGORIES = [
  {
    id: 'geral',
    label: 'Geral',
    icon: 'feather',
    blurb: 'O clássico: quem é você no geral, sem filtro.',
    eyebrow: 'Sua ave interior é…',
    cardLabel: 'MINHA AVE INTERIOR',
    prefix: 'No geral',
    questions: GERAL,
    poles: [
      ['Recarrega a bateria sozinho(a) e não pede desculpas por isso.', 'Se tem gente reunida, você já está no meio.'],
      ['Vive em câmera lenta, e com estilo.', 'Opera em 2x de velocidade desde que nasceu.'],
      ['Seu lugar favorito é o de sempre, e tá ótimo.', 'Vê um caminho novo e já está nele.'],
      ['Faz planilha até da lista de mercado.', 'Decide no feeling e quase sempre acerta.'],
      ['Fala pouco, mas quando fala todo mundo escuta.', 'Discreto(a) é uma palavra que não te conhece.']
    ]
  },
  {
    id: 'trabalho',
    label: 'No trabalho',
    icon: 'briefcase',
    blurb: 'Reuniões, prazos, e-mails e aquele colega do microondas.',
    eyebrow: 'No trabalho, você é…',
    cardLabel: 'MINHA AVE NO TRABALHO',
    prefix: 'No trabalho',
    questions: [
      { q: 'Segunda-feira, 8h. Primeira coisa que você faz?', icon: 'sun', a: [
        { t: 'Passo na mesa de todo mundo pra dar bom dia', w: [2, 1, 0, 0, 2] },
        { t: 'Abro a lista de tarefas que fiz na sexta', w: [-1, 0, -1, -2, -1] },
        { t: 'Café, fone de ouvido e modo invisível', w: [-2, -1, 0, 0, -2] },
        { t: 'Já resolvo três pendências antes do café', w: [0, 2, 0, 1, 0] }
      ] },
      { q: 'Marcaram uma reunião que podia ser um e-mail. Você…', icon: 'chat', a: [
        { t: 'Vou, falo bastante e ainda conto uma piada', w: [2, 1, 0, 1, 2] },
        { t: 'Vou com uma pauta e cronometro tudo', w: [0, 0, -1, -2, 0] },
        { t: 'Câmera desligada e microfone no mudo', w: [-2, -2, 0, 0, -2] },
        { t: 'Proponho testar um formato novo de reunião', w: [1, 1, 2, 1, 1] }
      ] },
      { q: 'Apareceu um projeto que ninguém sabe fazer. Você…', icon: 'compass', a: [
        { t: 'Levanto a mão na hora: bora descobrir', w: [0, 2, 2, 2, 1] },
        { t: 'Peço uma semana pra pesquisar antes', w: [-1, -1, 0, -2, -1] },
        { t: 'Monto um grupo pra resolver junto', w: [2, 0, 1, 0, 1] },
        { t: 'Finjo que a internet caiu', w: [-1, -2, -2, 0, -1] }
      ] },
      { q: 'Prazo apertadíssimo pra amanhã. Seu modo é…', icon: 'zap', a: [
        { t: 'Virada com energético e playlist épica', w: [0, 2, 0, 2, 1] },
        { t: 'Já estava pronto, eu planejo com antecedência', w: [0, -1, -1, -2, -1] },
        { t: 'Divido as tarefas e coordeno a equipe', w: [2, 1, 0, -1, 1] },
        { t: 'Respiro, faço o essencial e durmo cedo', w: [-1, -2, 0, 0, -1] }
      ] },
      { q: 'No grupo do trabalho, você é quem…', icon: 'users', a: [
        { t: 'Manda figurinha e anima a galera', w: [2, 1, 0, 1, 2] },
        { t: 'Só responde quando é marcado(a)', w: [-2, -1, 0, -1, -2] },
        { t: 'Organiza os links e as datas importantes', w: [0, 0, -1, -2, 0] },
        { t: 'Compartilha ideias novas que viu por aí', w: [1, 1, 2, 1, 1] }
      ] },
      { q: 'Te ofereceram mudar de área amanhã. Você sente…', icon: 'map', a: [
        { t: 'Empolgação: mudança é comigo mesmo', w: [0, 1, 2, 2, 1] },
        { t: 'Preciso de uma planilha de prós e contras', w: [0, 0, -1, -2, -1] },
        { t: 'Gosto da minha equipe, prefiro ficar', w: [1, -1, -2, 0, 0] },
        { t: 'Aceito se meus colegas vierem junto', w: [2, 0, 1, 0, 1] }
      ] },
      { q: 'Seu chefe pediu feedback sincero. Você…', icon: 'chat', a: [
        { t: 'Falo tudo, com emoção e exemplos', w: [1, 1, 0, 1, 2] },
        { t: 'Mando por escrito, bem estruturado', w: [-1, 0, 0, -2, -1] },
        { t: 'Digo que está tudo ótimo (não está)', w: [0, -1, -1, 0, -2] },
        { t: 'Sugiro uma ideia ousada pra mudar o time', w: [0, 1, 2, 1, 1] }
      ] },
      { q: 'Sexta, 17h59. Você…', icon: 'sparkles', a: [
        { t: 'Já estou organizando o happy hour', w: [2, 2, 0, 1, 2] },
        { t: 'Atualizo a lista da semana que vem', w: [-1, 0, -1, -2, -1] },
        { t: 'Desapareço sem fazer barulho', w: [-2, -1, 0, 0, -2] },
        { t: 'Saio direto pra um lugar que nunca fui', w: [0, 1, 2, 1, 0] }
      ] }
    ],
    poles: [
      ['Câmera desligada, mute ligado e entrega impecável.', 'Puxa reunião até pra decidir o sabor do bolo de aniversário.'],
      ['Trabalha no ritmo "devagar e sempre" e nunca surta.', 'Responde e-mail mais rápido que o próprio remetente.'],
      ['Usa o mesmo template desde 2014, e funciona.', 'Já mudou de área três vezes só esse ano.'],
      ['Tem planilha da planilha e backup do backup.', 'Apresenta sem slide e convence todo mundo.'],
      ['Ninguém sabe sua voz, mas todo mundo conhece seu trabalho.', 'É a pessoa do "gente, rapidinho" que fala 40 minutos.']
    ]
  },
  {
    id: 'amor',
    label: 'No amor',
    icon: 'heart',
    blurb: 'Crush, primeiro encontro, ciúme e mensagem visualizada.',
    eyebrow: 'No amor, você é…',
    cardLabel: 'MINHA AVE NO AMOR',
    prefix: 'No amor',
    questions: [
      { q: 'Primeiro encontro ideal?', icon: 'heart', a: [
        { t: 'Festa com os amigos, pra ver se a pessoa se enturma', w: [2, 1, 0, 1, 2] },
        { t: 'Jantar tranquilo com conversa longa', w: [-1, -2, -1, -1, -1] },
        { t: 'Trilha surpresa em um lugar novo', w: [0, 1, 2, 1, 0] },
        { t: 'Cinema: dá pra ficar junto sem ter que falar', w: [-2, -1, -1, 0, -2] }
      ] },
      { q: 'O crush visualizou e não respondeu. Você…', icon: 'eye', a: [
        { t: 'Mando outra mensagem, com áudio de 3 minutos', w: [1, 2, 0, 1, 2] },
        { t: 'Analiso o horário, o status e a última vez online', w: [0, 0, 0, -2, -1] },
        { t: 'Sigo minha vida, quem quer dá um jeito', w: [-1, -1, 0, 1, -1] },
        { t: 'Conto pros amigos e peço opinião de todos', w: [2, 0, 0, 0, 1] }
      ] },
      { q: 'Como você demonstra que gosta de alguém?', icon: 'chat', a: [
        { t: 'Declaro em público, sem vergonha nenhuma', w: [1, 1, 0, 1, 2] },
        { t: 'Com pequenos gestos e atenção aos detalhes', w: [-1, -1, -1, -1, -2] },
        { t: 'Planejando um dia perfeito, passo a passo', w: [0, 0, 0, -2, 0] },
        { t: 'Levando a pessoa pra viver coisas novas comigo', w: [0, 1, 2, 1, 1] }
      ] },
      { q: 'Aniversário de namoro chegando. Você prepara…', icon: 'sparkles', a: [
        { t: 'Festa surpresa com todo mundo que a gente ama', w: [2, 2, 0, 0, 2] },
        { t: 'Uma carta escrita à mão', w: [-2, -2, -1, 0, -1] },
        { t: 'Uma viagem de última hora', w: [0, 1, 2, 2, 1] },
        { t: 'Um roteiro com reservas feitas há dois meses', w: [0, 0, -1, -2, 0] }
      ] },
      { q: 'Na briga de casal, você é quem…', icon: 'zap', a: [
        { t: 'Fala tudo na hora, alto e claro', w: [0, 2, 0, 1, 2] },
        { t: 'Some por um dia pra pensar', w: [-2, -1, 0, -1, -2] },
        { t: 'Traz argumentos e uma linha do tempo', w: [0, 0, 0, -2, 0] },
        { t: 'Faz uma piada e resolve no abraço', w: [1, 0, 0, 2, 1] }
      ] },
      { q: 'Morar junto? Pra você é…', icon: 'nest', a: [
        { t: 'Bora amanhã, vai dar certo!', w: [1, 2, 1, 2, 1] },
        { t: 'Depois de dividir contas, regras e prateleiras', w: [0, -1, -1, -2, -1] },
        { t: 'Só se cada um tiver seu cantinho', w: [-2, -1, 0, 0, -1] },
        { t: 'Melhor ainda: morar juntos em outro país', w: [0, 1, 2, 1, 0] }
      ] },
      { q: 'Programa de domingo a dois?', icon: 'sun', a: [
        { t: 'Almoço com a família inteira', w: [2, 0, -1, 0, 1] },
        { t: 'Sofá, série e cobertor', w: [-1, -2, -1, 0, -1] },
        { t: 'Restaurante novo do outro lado da cidade', w: [0, 1, 2, 1, 1] },
        { t: 'Esporte juntos até cansar', w: [0, 2, 0, 0, 1] }
      ] },
      { q: 'Música que define seu jeito de amar?', icon: 'music', a: [
        { t: 'Sertanejo de sofrência, cantado no karaokê', w: [1, 1, 0, 1, 2] },
        { t: 'Bossa nova baixinha', w: [-1, -2, -1, 0, -2] },
        { t: 'Indie que ninguém conhece', w: [-1, 0, 2, 1, 0] },
        { t: 'A playlist que eu mesmo(a) montei e organizei', w: [0, 0, -1, -2, 0] }
      ] }
    ],
    poles: [
      ['Ama em silêncio, de preferência a 2 metros de distância.', 'Apresenta o crush pra família no segundo encontro.'],
      ['Romance em câmera lenta, tipo novela das seis.', 'Em três semanas já tem nome pro cachorro que vocês vão adotar.'],
      ['Fiel ao mesmo restaurante, à mesma série e à mesma pessoa.', 'Primeiro encontro pode ser em outro estado, sem problema.'],
      ['Faz uma análise SWOT do crush antes de responder.', 'Se apaixona no "oi" e pensa depois.'],
      ['Diz "eu te amo" com um olhar e um café na cama.', 'Declaração no microfone, de preferência com plateia.']
    ]
  },
  {
    id: 'familia',
    label: 'Na família',
    icon: 'home',
    blurb: 'Almoço de domingo, grupo da família e aquela tia.',
    eyebrow: 'Na família, você é…',
    cardLabel: 'MINHA AVE NA FAMÍLIA',
    prefix: 'Na família',
    questions: [
      { q: 'Almoço de domingo na casa da vó. Você…', icon: 'users', a: [
        { t: 'Chego cedo, ajudo e converso com todo mundo', w: [2, 1, 0, 0, 2] },
        { t: 'Fico num canto com o celular e o cachorro', w: [-2, -1, 0, 0, -2] },
        { t: 'Levo um prato novo que aprendi na internet', w: [0, 0, 2, 1, 1] },
        { t: 'Organizo quem traz o quê pra ninguém repetir', w: [1, 0, -1, -2, 0] }
      ] },
      { q: 'No grupo da família, você…', icon: 'chat', a: [
        { t: 'Mando bom dia com flores e piadas', w: [2, 1, 0, 1, 2] },
        { t: 'Silenciei em 2019', w: [-2, -2, 0, 0, -2] },
        { t: 'Desminto as notícias falsas com fontes', w: [0, 0, 0, -2, 1] },
        { t: 'Só apareço pra mandar foto de viagem', w: [0, 0, 2, 1, 1] }
      ] },
      { q: 'A tia pergunta "e os namoradinhos?". Você…', icon: 'smile', a: [
        { t: 'Conto tudo com detalhes, todo mundo ri', w: [1, 1, 0, 1, 2] },
        { t: 'Mudo de assunto com elegância', w: [-1, -1, 0, -1, -1] },
        { t: 'Devolvo com outra pergunta estratégica', w: [0, 0, 0, -2, 0] },
        { t: 'Finjo que o celular tocou e saio', w: [-2, 0, 0, 1, -2] }
      ] },
      { q: 'Viagem em família. Seu papel é…', icon: 'map', a: [
        { t: 'Escolher o destino diferentão', w: [0, 1, 2, 1, 1] },
        { t: 'Fazer o roteiro e a planilha de gastos', w: [0, 0, -1, -2, 0] },
        { t: 'Animar a viagem com música e brincadeiras', w: [2, 2, 0, 1, 2] },
        { t: 'Ir junto e curtir em silêncio', w: [-1, -2, 0, 0, -1] }
      ] },
      { q: 'Teve uma briga na família. Você…', icon: 'zap', a: [
        { t: 'Junto todo mundo pra conversar', w: [2, 1, 0, -1, 1] },
        { t: 'Fico de fora até a poeira baixar', w: [-2, -1, 0, 0, -2] },
        { t: 'Escolho um lado e defendo com paixão', w: [0, 2, 0, 1, 2] },
        { t: 'Mando mensagem particular pra cada um', w: [0, 0, 0, -2, -1] }
      ] },
      { q: 'Natal chegando. Você…', icon: 'sparkles', a: [
        { t: 'Organizo o amigo secreto e o cardápio', w: [1, 1, -1, -2, 0] },
        { t: 'Proponho passar o Natal num lugar novo', w: [0, 1, 2, 1, 1] },
        { t: 'Visto a roupa de Papai Noel', w: [2, 1, 0, 1, 2] },
        { t: 'Apareço pra ceia e durmo depois', w: [-1, -2, -1, 0, -1] }
      ] },
      { q: 'Alguém da família pede conselho. Você…', icon: 'chat', a: [
        { t: 'Escuto com calma e falo pouco', w: [-1, -2, 0, 0, -2] },
        { t: 'Monto um passo a passo da solução', w: [0, 0, 0, -2, 0] },
        { t: 'Falo o que eu sinto, sem rodeio', w: [0, 1, 0, 2, 2] },
        { t: 'Chamo outros parentes pra ajudar', w: [2, 0, 0, 0, 1] }
      ] },
      { q: 'Herdou a casa de praia da família. Você…', icon: 'sun', a: [
        { t: 'Vira ponto de encontro de todo mundo', w: [2, 1, 0, 0, 1] },
        { t: 'Mantenho tudo do jeitinho que a vó deixou', w: [0, -1, -2, -1, -1] },
        { t: 'Reformo inteira e faço algo diferente', w: [0, 2, 2, 1, 1] },
        { t: 'Vou sozinho(a) quando preciso de paz', w: [-2, -2, 0, 0, -1] }
      ] }
    ],
    poles: [
      ['Aparece no almoço, come, some. Lenda viva.', 'Sabe o aniversário até do primo de terceiro grau.'],
      ['Chega no almoço quando já está na sobremesa.', 'Já lavou a louça antes de servirem o café.'],
      ['Guardião(ã) das tradições e da receita da vó.', 'É quem convence a família a passar o Natal na praia.'],
      ['Tem planilha do amigo secreto com histórico de 10 anos.', 'Resolve treta familiar no improviso e no carisma.'],
      ['Ninguém sabe muito da sua vida, e você gosta assim.', 'É o show do almoço de domingo, com bis.']
    ]
  },
  {
    id: 'amigos',
    label: 'Com os amigos',
    icon: 'users',
    blurb: 'Rolê, viagem da turma e quem sempre atrasa.',
    eyebrow: 'Com os amigos, você é…',
    cardLabel: 'MINHA AVE NA AMIZADE',
    prefix: 'Com os amigos',
    questions: [
      { q: 'O grupo combinou um rolê. Você…', icon: 'users', a: [
        { t: 'Fui eu que combinei, claro', w: [2, 1, 0, -1, 1] },
        { t: 'Vou se for perto e acabar cedo', w: [-1, -2, -1, 0, -1] },
        { t: 'Sugiro um lugar que ninguém conhece', w: [0, 1, 2, 1, 1] },
        { t: 'Digo "vou sim" e cancelo uma hora antes', w: [-2, -1, 0, 1, -1] }
      ] },
      { q: 'Viagem com os amigos. Você leva…', icon: 'map', a: [
        { t: 'Caixa de som e muita energia', w: [2, 2, 0, 1, 2] },
        { t: 'Kit de primeiros socorros e o roteiro', w: [0, 0, -1, -2, 0] },
        { t: 'Um livro pro caso de cansar de gente', w: [-2, -1, 0, 0, -2] },
        { t: 'Nada: decido tudo quando chegar', w: [0, 1, 2, 2, 0] }
      ] },
      { q: 'Um amigo está triste. Você…', icon: 'chat', a: [
        { t: 'Apareço na casa dele com comida', w: [1, 1, 0, 1, 1] },
        { t: 'Mando uma mensagem longa e carinhosa', w: [-1, -1, 0, -1, 0] },
        { t: 'Junto a turma pra animar', w: [2, 1, 0, 0, 2] },
        { t: 'Fico do lado em silêncio, só fazendo companhia', w: [-1, -2, 0, 0, -2] }
      ] },
      { q: 'No karaokê, você…', icon: 'music', a: [
        { t: 'Pego o microfone e não solto mais', w: [1, 2, 0, 1, 2] },
        { t: 'Só canto em dueto, pra dividir a vergonha', w: [1, 0, 0, 0, 0] },
        { t: 'Fico de jurado(a), dando notas', w: [-1, -1, 0, -2, -1] },
        { t: 'Escolho uma música estranha que ninguém conhece', w: [0, 0, 2, 1, 1] }
      ] },
      { q: 'Na hora de dividir a conta, você é quem…', icon: 'trophy', a: [
        { t: 'Abre o app e calcula até o centavo', w: [0, 0, -1, -2, 0] },
        { t: 'Paga tudo e diz "depois a gente vê"', w: [1, 1, 0, 2, 1] },
        { t: 'Já foi embora antes da conta chegar', w: [-1, 1, 1, 1, -1] },
        { t: 'Puxa um jogo pra decidir quem paga', w: [2, 1, 1, 1, 2] }
      ] },
      { q: 'Quantos melhores amigos você tem?', icon: 'users', a: [
        { t: 'Uns 30, e todos são os melhores', w: [2, 1, 1, 1, 2] },
        { t: 'Um ou dois, desde a infância', w: [-2, -1, -2, 0, -1] },
        { t: 'Um em cada cidade que já morei', w: [0, 0, 2, 0, 0] },
        { t: 'Tenho uma lista organizada por afinidade', w: [0, 0, 0, -2, 0] }
      ] },
      { q: 'Sexta à noite sem plano. Você…', icon: 'sparkles', a: [
        { t: 'Mando mensagem no grupo até alguém topar', w: [2, 2, 0, 1, 1] },
        { t: 'Que alívio! Pijama e silêncio', w: [-2, -2, 0, 0, -2] },
        { t: 'Saio sozinho(a) pra explorar a cidade', w: [-1, 1, 2, 1, 0] },
        { t: 'Aproveito pra organizar o rolê do sábado', w: [1, 0, -1, -2, 0] }
      ] },
      { q: 'Seu papel no grupo de amigos é…', icon: 'feather', a: [
        { t: 'O(a) palhaço(a) oficial', w: [2, 1, 0, 1, 2] },
        { t: 'O(a) conselheiro(a) sábio(a)', w: [-1, -2, 0, -1, -1] },
        { t: 'O(a) que inventa as aventuras', w: [0, 2, 2, 1, 1] },
        { t: 'O(a) que lembra de tudo e organiza', w: [0, 0, -1, -2, 0] }
      ] }
    ],
    poles: [
      ['Amigo(a) raiz: poucos, bons e vistos uma vez por ano.', 'Tem um grupo de WhatsApp pra cada tipo de rolê.'],
      ['"Vou sim" significa "talvez em 2027".', 'Chega primeiro, sai por último e ainda quer esticar.'],
      ['Mesmo bar, mesma mesa, mesmo pedido. Tradição é tradição.', 'O rolê dele(a) sempre acaba em outra cidade.'],
      ['Divide a conta no app até o centavo, com taxa de serviço.', 'Combina o rolê na hora e dá certo toda vez.'],
      ['Ri por dentro e manda o meme no privado.', 'É o(a) DJ, o(a) MC e o(a) animador(a) da festa.']
    ]
  },
  {
    id: 'redes',
    label: 'Nas redes sociais',
    icon: 'smartphone',
    blurb: 'Stories, comentários, likes e o tal do algoritmo.',
    eyebrow: 'Nas redes sociais, você é…',
    cardLabel: 'MINHA AVE NAS REDES',
    prefix: 'Nas redes',
    questions: [
      { q: 'Quantos stories você posta por dia?', icon: 'smartphone', a: [
        { t: 'Perdi a conta, é uma minissérie', w: [1, 2, 0, 1, 2] },
        { t: 'Nenhum, só observo', w: [-2, -1, 0, 0, -2] },
        { t: 'Um por viagem, bem escolhido', w: [0, 0, 2, -1, 0] },
        { t: 'Só os que eu planejei com legenda pronta', w: [0, 0, 0, -2, 0] }
      ] },
      { q: 'Viu uma polêmica nos comentários. Você…', icon: 'chat', a: [
        { t: 'Entro na discussão com textão', w: [1, 2, 0, 1, 2] },
        { t: 'Leio tudo com pipoca e não comento', w: [-1, -1, 0, -1, -2] },
        { t: 'Mando print pros amigos', w: [2, 0, 0, 0, 1] },
        { t: 'Pesquiso a fonte antes de opinar', w: [0, 0, 0, -2, 0] }
      ] },
      { q: 'Sua foto de perfil é…', icon: 'camera', a: [
        { t: 'Eu com a turma toda', w: [2, 1, 0, 0, 1] },
        { t: 'A mesma há 7 anos', w: [-1, -1, -2, 0, -1] },
        { t: 'Eu num lugar incrível do outro lado do mundo', w: [0, 1, 2, 1, 1] },
        { t: 'Uma paisagem, ou meu gato', w: [-2, -1, 0, 0, -2] }
      ] },
      { q: 'Uma trend nova surgiu. Você…', icon: 'sparkles', a: [
        { t: 'Sou dos primeiros a fazer', w: [1, 2, 1, 2, 2] },
        { t: 'Espero ver se vai pegar', w: [0, -1, -1, -2, -1] },
        { t: 'Faço do meu jeito, diferente de todo mundo', w: [0, 1, 2, 1, 1] },
        { t: 'Ignoro solenemente', w: [-2, -1, -1, 0, -2] }
      ] },
      { q: 'Alguém curtiu uma foto sua de 2015. Você…', icon: 'eye', a: [
        { t: 'Entro em pânico e analiso o perfil todo', w: [0, 1, 0, -2, 0] },
        { t: 'Curto uma dele(a) de 2014, de volta', w: [1, 1, 0, 2, 1] },
        { t: 'Nem percebo, quase não entro', w: [-2, -2, 0, 0, -2] },
        { t: 'Mando no grupo dos amigos na hora', w: [2, 1, 0, 0, 2] }
      ] },
      { q: 'Seu tipo de conteúdo favorito é…', icon: 'leaf', a: [
        { t: 'Vídeos de viagem e lugares escondidos', w: [0, 0, 2, 1, 0] },
        { t: 'Tutorial e organização', w: [0, 0, -1, -2, -1] },
        { t: 'Meme, muito meme', w: [1, 1, 0, 1, 2] },
        { t: 'ASMR e natureza relaxante', w: [-2, -2, 0, 0, -2] }
      ] },
      { q: 'Quanto tempo você passa nas redes por dia?', icon: 'spiral', a: [
        { t: 'Prefiro não saber', w: [1, 1, 0, 2, 1] },
        { t: 'Tenho um limite configurado no celular', w: [0, -1, 0, -2, -1] },
        { t: 'Só entro pra falar com os amigos', w: [2, 0, 0, 0, 0] },
        { t: 'Quase nada, prefiro a vida offline', w: [-2, -1, 1, 0, -2] }
      ] },
      { q: 'Seu último post foi…', icon: 'camera', a: [
        { t: 'Ontem, e já tem 4 comentários meus respondendo', w: [2, 2, 0, 0, 2] },
        { t: 'Um carrossel de 10 fotos de uma viagem', w: [0, 1, 2, 0, 1] },
        { t: 'Há tanto tempo que nem lembro', w: [-2, -2, -1, 0, -2] },
        { t: 'Programado pro melhor horário de engajamento', w: [0, 0, 0, -2, 0] }
      ] }
    ],
    poles: [
      ['Perfil fechado, sem foto e com 12 seguidores selecionados.', 'Responde todos os comentários, inclusive os do primo do vizinho.'],
      ['Posta uma vez por ano, e é um evento.', 'Faz stories até do café, do almoço e da fila do banco.'],
      ['Mesmo filtro desde que o app foi lançado.', 'O feed parece uma revista de turismo.'],
      ['Agenda o post pro horário de pico com hashtag estudada.', 'Posta no impulso e viraliza sem querer.'],
      ['Stalker profissional: vê tudo, nunca curte.', 'Cada post é um espetáculo com trilha sonora.']
    ]
  }
];

/** Acesso rápido por id. */
export const CATEGORIES_BY_ID = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

/**
 * Veredito em tom de meme para uma categoria: pega os 2 eixos mais marcantes
 * do vetor (mais longe do meio, 5) e usa a frase do polo correspondente.
 * @param {string} catId
 * @param {number[]} vec vetor 0–10 da pessoa
 * @param {object} bird ave principal
 * @returns {{headline:string, lines:string[]}}
 */
export function categoryVerdict(catId, vec, bird) {
  const cat = CATEGORIES_BY_ID[catId] || CATEGORIES[0];
  const top = vec.map((v, k) => ({ k, d: Math.abs(v - 5), hi: v >= 5 }))
    .sort((a, b) => b.d - a.d).slice(0, 2);
  return {
    headline: `${cat.prefix}, você é ${bird.nomePopular}.`,
    lines: top.map((t) => cat.poles[t.k][t.hi ? 1 : 0])
  };
}
