# Modo Ave 🪶

**Descubra qual ave habita em você.** PWA offline-first de entretenimento e descoberta da avifauna: um quiz de personalidade de 10 perguntas aponta a sua ave entre **77 espécies**, gera um relatório baseado em comportamento real e cria uma **arte fundindo sua selfie com a ave usando IA generativa local** (WebGPU + SD-Turbo), sem servidores.

🔗 **App:** https://meusestudos.github.io/Modo-Ave/

## Jornada
1. Quiz situacional (10 perguntas, 5 eixos: Sociabilidade, Energia/Ritmo, Exploração, Estratégia, Expressividade).
2. Matching por Distância Euclidiana + Similaridade de Cosseno → ave principal com % de afinidade e 2 secundárias.
3. Selfie (câmera com guia oval ou upload; enquadramento automático com `FaceDetector` quando disponível).
4. Fusão artística local:
   - **SD-Turbo Img2Img na GPU** (ONNX Runtime Web/WebGPU): pré-composição 512×512 → VAE Encoder → ruído controlado (`denoising_strength` 0,35–0,75) → UNet 1–4 passos (Euler Ancestral) → VAE Decoder.
   - **Fallback automático** (sem WebGPU, sem modelo ou se a GPU falhar): Fusão Artística Híbrida em WebGL/Canvas 2D (dupla exposição, transferência de paleta da plumagem, textura de penas e filtro pictórico Kuwahara).
5. Relatório de personalidade + **cartão compartilhável** (Stories 1080×1920 e Feed 1080×1080) com QR Code gerado localmente.
6. **Diário de Aves**: resultados e artes salvos no IndexedDB, 100% offline. Compartilhamento via Web Share API ou download PNG.

## IA offline
Na tela **IA Offline** o usuário vê o hardware detectado (WebGPU, shader-f16, limites de buffer, memória, quota) e baixa uma única vez o SD-Turbo fp16 (~2,6 GB, repositório público [`schmuell/sd-turbo-ort-web`](https://huggingface.co/schmuell/sd-turbo-ort-web)) para o **OPFS**, com progresso por arquivo, velocidade, pausar/retomar (HTTP Range) e limpeza do cache. O runtime ONNX (WASM) fica no repositório e é cacheado sob demanda.

## Estrutura
```
index.html                 meta tags PWA/Open Graph, telas
manifest.json  sw.js       instalação e cache offline do app shell
favicon.svg  icons/  og-thumbnail.png
src/main.js                controlador (rotas por hash)
src/db/birdsDatabase.js    catálogo enriquecido + operações IndexedDB
src/db/data/*.js           77 espécies (3 arquivos .md de origem)
src/db/imageResolver.js    fotos livres do Wikimedia Commons (créditos) + cache offline
src/ai/webgpuEngine.js     hardware, OPFS, tokenizer, pipeline Img2Img, fallback
src/ai/clipTokenizer.js    tokenizador CLIP BPE
src/ai/artFallback.js      Fusão Artística Híbrida (WebGL/Canvas)
src/quiz/quizEngine.js     perguntas, vetores e matching
src/ui/cardGenerator.js    cartão artístico com QR Code
src/ui/birdArt.js          ilustrações SVG das aves (fallback offline)
src/styles/main.css        design system "Nature-Tech"
scripts/generate-icons.mjs gera os PNGs a partir do favicon.svg (Playwright)
```
Sem etapa de build: são módulos ES estáticos, publicados direto no GitHub Pages. Para rodar localmente: `python3 -m http.server` e abrir `http://localhost:8000`.

## Dados e créditos
- Espécies: 3 listas fornecidas pela autora (Amazônia/Pantanal, Mata Atlântica/Cerrado e grupos ecológicos). A seção "Aquáticas, Marinhas e Não Voadoras" do terceiro arquivo veio sem tabela; as 7 espécies foram completadas via pesquisa.
- Enriquecimento: Wikiaves, Wikipédia, BirdLife DataZone/IUCN Red List e ICMBio. Status de conservação podem mudar com reavaliações.
- Fotos: Wikimedia Commons (apenas licenças livres; autor e licença exibidos no app).
- Bibliotecas: ONNX Runtime Web (MIT), qrcode-generator (MIT), fontes Plus Jakarta Sans e Playfair Display (OFL).
- Modelo: SD-Turbo © Stability AI (licença Stability AI Community/Non-Commercial Research).
