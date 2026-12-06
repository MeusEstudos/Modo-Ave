# Modo Ave

[![License: CC BY-NC-SA 4.0](https://img.shields.io/badge/License-CC%20BY--NC--SA%204.0-lightgrey.svg)](https://creativecommons.org/licenses/by-nc-sa/4.0/)

[![Modo Ave: descubra qual ave habita em você](og-thumbnail-v3.jpg)](https://meusestudos.github.io/ModoAve/)

> **Descubra qual ave habita em você.** E dê risada no caminho.

O Modo Ave é um **PWA (Progressive Web App) offline-first** de entretenimento e descoberta da avifauna. Você responde a um quiz rápido de personalidade, descobre qual das **81 espécies** combina com você (com um relatório em tom de meme, green flags e red flags), e o app cria uma **arte fundindo sua selfie com a ave**, usando IA generativa que roda **no seu próprio aparelho**, sem servidor.

**Acesse:** https://meusestudos.github.io/ModoAve/
**Instale:** no celular, abra o link e toque em "Instalar app" ou "Adicionar à tela inicial".

> **Onde ficam os dados salvos?** Só no aparelho de quem usa, dentro do armazenamento do navegador. Não existe servidor, cadastro, login nem nuvem.
> - **Personalidades salvas** (respostas, ave, % de afinidade, categoria e arte final): **IndexedDB**, banco `modo-ave`, tabela `results`.
> - **Quizzes pausados** ("Salvar e continuar depois"): **localStorage**, chave `modo-ave.quiz-progress.v1`.
> - **Modelo de IA** (opcional): **OPFS**, pasta `modo-ave-sd-turbo`.
> - **Selfie:** não é salva em lugar nenhum; fica só na memória enquanto a arte é criada.
>
> Dentro do app, isso aparece na tela **"Seus dados"** (ícone de escudo no topo), no rodapé de todas as telas e ao lado dos botões de salvar. Detalhes completos em [Privacidade: onde cada dado fica](#privacidade-onde-cada-dado-fica).

---

## Sumário
1. [Como funciona](#como-funciona)
2. [Funcionalidades](#funcionalidades)
3. [Privacidade: onde cada dado fica](#privacidade-onde-cada-dado-fica)
4. [Tecnologias utilizadas](#tecnologias-utilizadas)
5. [Arquitetura e estrutura de pastas](#arquitetura-e-estrutura-de-pastas)
6. [IA local: WebGPU + SD-Turbo](#ia-local-webgpu--sd-turbo)
7. [O quiz e o cálculo de afinidade](#o-quiz-e-o-cálculo-de-afinidade)
8. [Banco de aves](#banco-de-aves)
9. [Rodar localmente](#rodar-localmente)
10. [Publicação (GitHub Pages)](#publicação-github-pages)
11. [Compatibilidade](#compatibilidade)
12. [Guia de manutenção manual](#guia-de-manutenção-manual)
13. [Créditos de terceiros](#créditos-de-terceiros)
14. [Licença](#licença)

---

## Como funciona

```
Escolha a categoria → Quiz (8 a 10 perguntas) → Sua ave + % de afinidade → Selfie → Arte com IA local
      → Relatório-meme + Cartão para Stories/Feed → Minhas personalidades aviárias
```

1. **Categorias de quiz:** Geral (10 perguntas), No trabalho, No amor, Na família, Com os amigos e Nas redes sociais (8 perguntas cada), com 4 respostas por pergunta. Cada categoria tem seu próprio veredito-meme ("No trabalho, você é…").
2. **Matching:** suas respostas viram um vetor em 5 eixos, comparado com o vetor de cada ave.
3. **Selfie:** pela câmera (com guia oval) ou pela galeria. O rosto é centralizado automaticamente quando o navegador oferece detecção facial.
4. **Fusão artística local:** SD-Turbo na GPU (WebGPU) ou, se não der, a Fusão Artística Híbrida (WebGL/Canvas).
5. **Relatório + cartão:** relatório bem-humorado e cartão em 1080×1920 (Stories) e 1080×1080 (Feed), com QR Code.
6. **Minhas personalidades aviárias:** salve quantos resultados quiser. Com 2 ou mais, o app faz uma **análise geral** e dá um veredito (de "coerência de pombo-correio" a "bipolaridade aviária confirmada"). É brincadeira, não diagnóstico.

## Funcionalidades

| Recurso | Detalhes |
|---|---|
| Categorias | 6 quizzes temáticos (geral, trabalho, amor, família, amigos, redes sociais), com resultado-meme próprio de cada contexto |
| Quiz | Micro-animações, voltar pergunta, barra de progresso com "Pergunta X de Y", quantas faltam e % concluído |
| Salvar e continuar depois | O progresso é salvo a cada resposta. O botão "Salvar e continuar depois" volta para o início, e a tela inicial e a de categorias mostram o quiz pausado para continuar ou recomeçar |
| Resultado-meme | Manchete-meme, green flag e red flag para cada uma das 81 aves |
| Relatório | 3 parágrafos, gráfico dos 5 eixos (você × ave), ficha técnica, comportamento, curiosidades, simbolismo, conservação |
| Aves secundárias | As 2 aves mais próximas, com % de afinidade |
| Arte com IA | SD-Turbo Img2Img na GPU, com ajuste de intensidade (0,35–0,75) e passos (1–4) |
| Fallback | Fusão Artística Híbrida: dupla exposição, paleta da plumagem, penas procedurais e filtro de pintura (Kuwahara) |
| Cartão | Stories 9:16 e Feed 1:1, QR Code gerado no aparelho, compartilhar (Web Share API) ou baixar PNG |
| Análise geral | Média das suas versões, ave-síntese, oscilação por eixo e veredito bem-humorado |
| Seus dados | Tela que mede e mostra cada local de armazenamento, com botões para apagar |
| IA Offline | Hardware detectado, download do modelo com progresso, velocidade, pausar/retomar e limpar |
| Offline | Depois do primeiro acesso, tudo funciona sem internet (o modelo de IA, depois de baixado) |
| Instalação | Manifesto completo, ícones, atalhos e tela cheia (standalone) |
| Tema | Claro e escuro automáticos, layout mobile-first e responsivo |
| Cenário | Céu, sol, copas de árvores em camadas com parallax e um beija-flor animado (WebP com transparência) pairando no topo |
| Ícones | Ícones SVG próprios (sem emojis), que seguem a cor do tema |
| Rodapé | Em todas as telas: aviso de onde ficam os dados, selo da licença CC BY-NC-SA 4.0 (leva ao texto da licença) e "© 2026 Desenvolvido por Marina Micas Jardim." com link para o LinkedIn |
| Prévia do link | Imagem Open Graph 1200×630 em JPEG leve (~60 KB), com o ícone centralizado para funcionar no recorte quadrado do WhatsApp |

## Privacidade: onde cada dado fica

O Modo Ave **não tem servidor, cadastro, login, anúncios nem rastreadores**. Tudo fica no navegador, no aparelho da pessoa. A tela **"Seus dados"** (ícone de escudo) mostra esse quadro dentro do app, com os tamanhos reais.

| Local | O que guarda | Quando |
|---|---|---|
| **IndexedDB** `modo-ave` › `birds` | Catálogo das 81 aves (textos, vetores, ilustrações SVG) | Na primeira abertura |
| **IndexedDB** `modo-ave` › `results` | Resultados salvos: respostas, vetor, ave, % e a **arte final** (JPEG) | Só quando você toca em "Salvar" |
| **IndexedDB** `modo-ave` › `meta` | Versão do catálogo e créditos de fotos baixadas | Automático |
| **OPFS** `modo-ave-sd-turbo/` | Pesos do SD-Turbo (~2,6 GB) | Só se você baixar na tela IA Offline |
| **Cache Storage** `modo-ave-shell-*` | Arquivos do app e fotos embutidas das aves | Na instalação do service worker |
| **Cache Storage** `modo-ave-ai-runtime-v1` | Runtime ONNX/WebAssembly (~29 MB) | Quando você baixa o modelo |
| **Cache Storage** `modo-ave-bird-images-v1` | Fotos baixadas da Wikimedia (só se faltar alguma embutida) | Em segundo plano |
| **localStorage** `modo-ave.model-state.v1` | Progresso do download do modelo | Durante o download |
| **localStorage** `modo-ave.quiz-progress.v1` | Quizzes pausados: categoria, respostas já dadas e em qual pergunta parou | Até você terminar ou recomeçar o quiz (apagado automaticamente ao concluir) |

**O que nunca sai do aparelho:** a selfie (processada só na memória e descartada), as respostas e os resultados.
**O que o app baixa:** os próprios arquivos (GitHub Pages), o modelo de IA (Hugging Face, só sob pedido) e, se necessário, fotos livres da Wikipédia/Wikimedia. Nenhum desses pedidos envia dados da pessoa.
**Compartilhar:** o cartão só sai quando a pessoa toca em "Compartilhar" e escolhe o destino.

### Onde o app avisa isso para a pessoa

- **Tela "Seus dados"** (ícone de escudo no topo): resumo de onde cada dado é salvo, tamanho real de cada armazenamento e botões para apagar.
- **Rodapé de todas as telas:** "Seus dados ficam salvos só neste aparelho…", com link para a tela de dados.
- **Na hora de salvar:** o relatório, o botão "Salvar e continuar depois" do quiz e as mensagens de confirmação dizem onde o dado foi guardado (IndexedDB ou localStorage).
- **Tela inicial e Minhas personalidades aviárias:** link "Veja onde cada dado é guardado".

### Como conferir ou apagar

- **No app:** tela "Seus dados" › "Apagar minhas personalidades salvas" ou "Apagar tudo".
- **No navegador (computador):** DevTools › Application › Storage mostra o IndexedDB `modo-ave`, o localStorage e o OPFS.
- **No celular:** Configurações do navegador › Configurações do site › Modo Ave › Limpar dados (ou desinstalar o app).
- Como tudo fica preso ao navegador, os dados **não passam de um aparelho para outro** e somem se os dados do site forem limpos.
**Apagar:** a tela "Seus dados" apaga só os resultados ou tudo (resultados, modelo, caches e service worker).

## Tecnologias utilizadas

**Base do app**
- **HTML5, CSS3 e JavaScript moderno (ES Modules)**, sem framework e sem etapa de build
- **PWA:** Web App Manifest, **Service Worker** nativo (precache + cache-first + stale-while-revalidate), instalação com `beforeinstallprompt`
- **IndexedDB** (banco local), **OPFS** (Origin Private File System), **Cache Storage**, **localStorage**, **StorageManager** (`estimate`, `persist`)

**IA e gráficos**
- **WebGPU** (`navigator.gpu`, `GPUAdapter`, limites e `shader-f16`)
- **ONNX Runtime Web 1.31** (`onnxruntime-web`, provedor WebGPU, WebAssembly)
- **SD-Turbo** (Stability AI) em ONNX fp16: Text Encoder (CLIP), UNet, VAE Encoder e VAE Decoder
- **Tokenizador CLIP BPE** próprio, em JavaScript puro
- **Scheduler Euler Ancestral** próprio para Img2Img
- **Web Workers** + `FileSystemSyncAccessHandle` para gravar o modelo no OPFS sem travar a tela
- **Canvas 2D** (pré-composição, cartão, efeitos) e **WebGL** (shader de pintura Kuwahara)
- **SVG** (ilustrações das aves, ícone, cenário animado)

**APIs do navegador**
- **MediaDevices / getUserMedia** (câmera), **FaceDetector** (Shape Detection API, quando existe)
- **Web Share API** (compartilhar arquivos), **Vibration API** (feedback ao responder)
- **Fetch** com **HTTP Range** (pausar e retomar downloads), **AbortController**

**Bibliotecas e recursos (todos dentro do repositório, funcionam offline)**
- `onnxruntime-web` (MIT): `vendor/ort/`
- `qrcode-generator` (MIT), de Kazuhiko Arase: `vendor/qrcode.mjs`
- Fontes **Plus Jakarta Sans** e **Playfair Display** (SIL OFL), via Fontsource: `fonts/`

**Ferramentas de desenvolvimento**
- **Node.js** + **Playwright/Chromium** para gerar os ícones PNG e a thumbnail social (`scripts/generate-icons.mjs`)
- **sharp** (libvips) para converter as fotos das aves em WebP (`scripts/fetch-bird-images.mjs`)
- **GitHub Actions** para baixar e embutir as fotos (`.github/workflows/fetch-bird-images.yml`)
- **GitHub Pages** para hospedagem estática

**Fontes de dados**
- APIs da **Wikipédia/Wikimedia Commons** e do **iNaturalist** (fotos com licença livre)
- Pesquisa em Wikiaves, Wikipédia, BirdLife DataZone/IUCN Red List e ICMBio

## Arquitetura e estrutura de pastas

```
index.html                   telas do app, meta tags PWA e Open Graph
manifest.json                configuração de instalação (standalone, portrait, ícones, atalhos)
sw.js                        service worker: cache offline
favicon.svg                  ícone vetorial (metade pessoa, metade arara)
icons/  og-thumbnail-v3.jpg     ícones PNG e imagem social, gerados a partir do SVG
assets/birds/*.webp          fotos embutidas das aves (licenças livres)
assets/beija-flor.webp       beija-flor animado do fundo (convertido do GIF enviado pela autora)
assets/badge-cc-by-nc-sa.svg selo da licença usado no rodapé
LICENSE.md                   licença CC BY-NC-SA 4.0 (texto oficial inserido pelo workflow license-text.yml)
.github/workflows/license-text.yml  insere o texto legal oficial da licença no LICENSE.md
fonts/  vendor/              fontes e bibliotecas locais
src/
  main.js                    controlador da SPA (rotas por hash, telas, eventos)
  styles/main.css            design system "Nature-Tech" (céu, copas, plumagem)
  db/
    birdsDatabase.js         catálogo enriquecido + operações IndexedDB
    birdImages.js            créditos das fotos embutidas (gerado pelo script)
    imageResolver.js         fotos: embutidas → cache → Wikimedia → SVG
    data/amazoniaPantanal.js         25 espécies (arquivo .md 1)
    data/mataAtlanticaCerrado.js     25 espécies (arquivo .md 2)
    data/gruposEcologicos.js         27 espécies (arquivo .md 3) + 4 adicionais
    data/memes.js            manchete-meme, green flag e red flag de cada ave
  quiz/quizEngine.js         perguntas do quiz geral, vetores, matching e análise geral
  quiz/categories.js         categorias (trabalho, amor, família, amigos, redes) e vereditos-meme
  ai/
    webgpuEngine.js          hardware, OPFS, sessões ONNX, pipeline Img2Img, orquestração
    clipTokenizer.js         tokenizador CLIP
    artFallback.js           Fusão Artística Híbrida (WebGL/Canvas)
    opfsWriter.worker.js     worker que grava os downloads no OPFS
  ui/
    cardGenerator.js         cartão compartilhável com QR Code
    birdArt.js               ilustrações SVG das aves
    icons.js                 ícones SVG da interface (substituem emojis)
scripts/
  generate-icons.mjs         gera os PNGs a partir do favicon.svg
  fetch-bird-images.mjs      baixa, converte e credita as fotos das aves
.github/workflows/           automação do download das fotos
```

Todo o código está comentado em português brasileiro: cada arquivo abre com um bloco explicando o papel dele, e as funções têm comentários JSDoc.

## IA local: WebGPU + SD-Turbo

1. **Detecção:** `navigator.gpu` → `requestAdapter()` → checagem de `shader-f16`, `maxBufferSize`, memória e quota.
2. **Download para o OPFS** (tela IA Offline): os arquivos do repositório público [`schmuell/sd-turbo-ort-web`](https://huggingface.co/schmuell/sd-turbo-ort-web) (~2,6 GB) são gravados por um Web Worker, com progresso por arquivo, velocidade, pausa e retomada via HTTP Range.
3. **Pré-composição** em `<canvas>` oculto de 512×512: a ave ao fundo e o rosto no centro com máscara radial suave. Vira tensor `NCHW [1,3,512,512]` em `[-1, 1]`.
4. **Img2Img:** VAE Encoder → latente × 0,18215 → ruído conforme `denoising_strength` → UNet (1 a 4 passos, Euler Ancestral, timesteps "trailing") → VAE Decoder → canvas.
5. **Memória:** cada tensor é liberado com `dispose()`. Em celulares, as sessões são liberadas entre as etapas.
6. **Fallback:** se faltar WebGPU, se o modelo não estiver baixado ou se a GPU falhar, o app usa a **Fusão Artística Híbrida** e avisa a pessoa. O app nunca quebra.

> O modelo de IA é opcional. Sem ele, o app continua completo, com a fusão híbrida.

## O quiz e o cálculo de afinidade

- **5 eixos (0–10):** Sociabilidade (introspectivo ↔ comunitário), Energia/Ritmo (contemplativo ↔ intenso), Exploração (enraizado ↔ aventureiro), Estratégia (analítico ↔ intuitivo) e Expressividade (discreto ↔ vibrante).
- Cada resposta soma pesos de −2 a +2. O total é normalizado para 0–10, usando o máximo possível das perguntas da categoria respondida.
- Todas as categorias usam os mesmos 5 eixos, então qualquer quiz cai no mesmo catálogo de 81 aves e dá para comparar "você no trabalho" com "você no amor".
- **Veredito da categoria:** pega os 2 eixos mais marcantes (mais longe de 5) e mostra a frase-meme daquele polo no contexto escolhido.
- **Ranking:** distância euclidiana com um ajuste por similaridade de cosseno (vetores centrados em 5).
- **% de afinidade:** curva gaussiana sobre a distância, com um bônus de cosseno.
- **Análise geral** (2+ resultados): média dos vetores, ave-síntese e amplitude de cada eixo. Amplitude ≥ 5 dá "bipolaridade aviária", ≥ 3 dá "modo migratório", e abaixo disso, "coerência de pombo-correio". Quando os extremos vêm de categorias diferentes, o texto cita os contextos ("No trabalho você é X, no amor vira Y") e aparece um **Raio-X por contexto** com a ave de cada categoria.

## Banco de aves

- **81 espécies:** 25 da Amazônia e do Pantanal, 25 da Mata Atlântica e do Cerrado, 27 por grupos ecológicos e 4 adicionais (ararinha-azul, carcará, tico-tico e guará).
- A seção "Aquáticas, Marinhas e Não Voadoras" do terceiro arquivo veio sem tabela. Suas 7 espécies foram completadas por pesquisa.
- Cada ave tem: nome popular e científico, bioma, tamanho, peso, dieta, habitat, comportamento (vida social, vocalização, forrageamento, ninho, papel ecológico), curiosidades, simbolismo cultural, status de conservação, vetor de personalidade, arquétipo, 3 traços, meme, flags, prompt de IA em inglês, paleta de cores e foto/ilustração.
- Os status de conservação podem mudar com reavaliações da IUCN/ICMBio.

## Rodar localmente

```bash
git clone https://github.com/MeusEstudos/ModoAve.git
cd ModoAve
python3 -m http.server 8000     # ou: npx serve .
# abra http://localhost:8000
```

Service worker, câmera e WebGPU exigem `localhost` ou HTTPS.

**Regenerar ícones:** `node scripts/generate-icons.mjs` (precisa de Playwright).
**Atualizar fotos das aves:** `npm i sharp && node scripts/fetch-bird-images.mjs`, ou rode o workflow "Embutir fotos das aves" no GitHub Actions.

## Publicação (GitHub Pages)

O site é estático e publicado do branch `main` (raiz) pelo GitHub Pages. O arquivo `.nojekyll` garante que tudo seja servido como está. Para publicar uma nova versão, basta enviar ao `main`. Ao mudar arquivos do app, aumente `VERSION` em `sw.js` para os aparelhos atualizarem o cache.

## Compatibilidade

| Navegador | App + Fusão Híbrida | SD-Turbo (WebGPU) |
|---|---|---|
| Chrome/Edge (desktop e Android recentes) | Sim | Sim, com GPU compatível e memória suficiente |
| Safari (iOS/macOS) | Sim | Parcial: depende da versão com WebGPU; senão usa o fallback |
| Firefox | Sim | Parcial: WebGPU ainda limitado; usa o fallback |

## Guia de manutenção manual

Não há etapa de build: cada arquivo é servido como está. Depois de qualquer mudança, teste localmente (seção "Rodar localmente"), **aumente `VERSION` em `sw.js`** e envie ao `main`.

| Quero… | Onde mexer | Observações |
|---|---|---|
| Corrigir texto de uma ave | `src/db/data/*.js` | Campos curtos: `n` (nome), `sci`, `bioma`, `tam`, `peso`, `dieta`, `habitat`, `social`, `voz`, `forrageio`, `ninho`, `papel`, `curiosidades`, `simbolismo`, `status`, `arq` (arquétipo), `tracos`, `essencia`, `sombra`, `cores`, `visual`, `cenario`, `forma` |
| Ajustar o vetor de uma ave | campo `v: [soc, energia, exploração, estratégia, expressividade]` | Valores de 0 a 10. Evite duas aves com o mesmo vetor |
| Mudar meme, green flag ou red flag | `src/db/data/memes.js` | Chave = `id` da ave |
| Adicionar uma ave | `src/db/data/*.js` + `memes.js` | Crie o registro com um `id` único, adicione o meme e aumente `CATALOG_VERSION` em `birdsDatabase.js` para o IndexedDB ser atualizado. Para a foto, rode o workflow "Embutir fotos das aves" (ou `node scripts/fetch-bird-images.mjs`) |
| Trocar a foto de uma ave | `assets/birds/<id>.webp` + `src/db/birdImages.js` | Use só fotos com licença livre e atualize autor/licença/link em `birdImages.js`. No script, o mapa `OVERRIDES` força uma busca específica |
| Mudar perguntas do quiz geral | `QUESTIONS` em `src/quiz/quizEngine.js` | Cada resposta tem `w: [5 pesos de −2 a +2]`, na ordem dos eixos |
| Criar ou editar uma categoria | `CATEGORIES` em `src/quiz/categories.js` | Campos: `id`, `label`, `icon` (nome em `src/ui/icons.js`), `blurb`, `eyebrow`, `cardLabel`, `prefix`, `questions`, `poles` (frase-meme do lado baixo e alto de cada eixo) |
| Mudar textos da análise geral | `analyzeCollection` em `src/quiz/quizEngine.js` | Limites: amplitude ≥ 5 (bipolar), ≥ 3 (migratório) |
| Novo ícone | `PATHS` em `src/ui/icons.js` | Traço SVG em grade 24×24, `currentColor`. No HTML use `<i data-icon="nome"></i>`; no JS, `ic('nome')` |
| Cores, fontes e espaçamentos | variáveis no topo de `src/styles/main.css` | Há um bloco para o modo escuro |
| Trocar o beija-flor do fundo | `assets/beija-flor.webp` + `.scene__hummer` em `main.css` | WebP animado com transparência, ~180 px de largura. Mantenha o arquivo abaixo de ~300 KB |
| Mudar o ícone do app | `favicon.svg` e depois `node scripts/generate-icons.mjs` | O script regera `icons/*.png` e a imagem de prévia. Se a imagem de prévia mudar, troque o nome do arquivo (ex.: `-v4`) em `index.html`, `manifest.json`, `sw.js` e aqui, para furar o cache das redes sociais |
| Rodapé e licença | `<footer class="app-footer">` em `index.html` | O selo é o arquivo local `assets/badge-cc-by-nc-sa.svg` (funciona offline e não faz pedido a terceiros) |
| Endereço do site mudou (repositório renomeado) | `APP_URL` em `src/ui/cardGenerator.js` e as meta tags `og:*`/`twitter:*` em `index.html` | O QR Code e o texto de compartilhamento usam `APP_URL` |
| Novo local de armazenamento | `renderDataReport` em `src/main.js`, a tela "Seus dados" em `index.html` e a tabela de privacidade deste README | Mantenha a transparência: tudo o que for salvo precisa aparecer nos três lugares |

**Chaves de armazenamento** (não mude sem migrar os dados): IndexedDB `modo-ave` (`birds`, `results`, `meta`), localStorage `modo-ave.model-state.v1` e `modo-ave.quiz-progress.v1`, OPFS `modo-ave-sd-turbo/`, caches `modo-ave-shell-<VERSION>`, `modo-ave-bird-images-v1` e `modo-ave-ai-runtime-v1`.

**Checklist antes de publicar:** fazer um quiz completo; pausar e retomar um quiz; gerar a arte com uma foto; salvar dois resultados e ver a análise geral; abrir "Seus dados"; recarregar sem internet (aba Network › Offline) para conferir o modo offline; olhar no celular (ou em 390 px de largura) e no modo escuro.

## Créditos de terceiros

Estes componentes continuam sob as licenças dos seus autores (não são cobertos pela CC BY-NC-SA do projeto):

- **Fotos das aves:** Wikimedia Commons e iNaturalist, só com licenças livres (CC BY, CC BY-SA, CC0 ou domínio público). Autor, licença e link da fonte de cada foto aparecem no app (tela IA Offline › Créditos) e em `src/db/birdImages.js`.
- **Modelo SD-Turbo:** © Stability AI, sob a licença da Stability AI (uso não comercial e Community License). Leia os termos antes de qualquer uso comercial.
- **Bibliotecas:** ONNX Runtime Web (MIT, Microsoft), qrcode-generator (MIT, Kazuhiko Arase).
- **Fontes:** Plus Jakarta Sans e Playfair Display (SIL Open Font License).
- **Dados:** listas originais da autora do projeto, enriquecidas com Wikiaves, Wikipédia, BirdLife International/IUCN e ICMBio.
- **Beija-flor animado:** GIF fornecido pela autora do projeto, convertido para WebP animado.

## Licença

Copyright © 2026 Marina Micas Jardim | marinamicas

Este projeto está licenciado sob a Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0).

- **Compartilhar e adaptar:** você pode copiar, redistribuir e criar modificações a partir deste código.
- **Dar os devidos créditos:** atribua a autoria a Marina Micas Jardim | marinamicas, indique se houve alterações e inclua um link para https://github.com/MeusEstudos/ModoAve.
- **Uso não comercial:** não é permitido usar este material ou suas modificações para fins comerciais.
- **Compartilha igual:** modificações devem ser distribuídas sob esta mesma licença.

Consulte o arquivo [LICENSE](./LICENSE.md) ou o [texto oficial da licença](https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode).
