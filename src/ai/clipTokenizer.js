/**
 * Tokenizador CLIP (BPE em nível de bytes) — implementação leve e sem dependências.
 * Lê `vocab.json`, `merges.txt` e `special_tokens_map.json` do SD-Turbo (armazenados no OPFS)
 * e gera os `input_ids` [1, 77] esperados pelo Text Encoder.
 */
function bytesToUnicode() {
  const bs = [];
  for (let i = 33; i <= 126; i++) bs.push(i);
  for (let i = 161; i <= 172; i++) bs.push(i);
  for (let i = 174; i <= 255; i++) bs.push(i);
  const cs = bs.slice();
  let n = 0;
  for (let b = 0; b < 256; b++) {
    if (!bs.includes(b)) { bs.push(b); cs.push(256 + n); n++; }
  }
  const map = {};
  bs.forEach((b, i) => { map[b] = String.fromCharCode(cs[i]); });
  return map;
}

const PAT = /<\|startoftext\|>|<\|endoftext\|>|'s|'t|'re|'ve|'m|'ll|'d|[\p{L}]+|[\p{N}]|[^\s\p{L}\p{N}]+/gu;

export class ClipTokenizer {
  /**
   * @param {Record<string, number>} vocab
   * @param {string} mergesText
   * @param {object} special conteúdo de special_tokens_map.json
   */
  constructor(vocab, mergesText, special = {}) {
    this.encoder = vocab;
    const lines = mergesText.split('\n').filter((l) => l && !l.startsWith('#version'));
    this.ranks = new Map(lines.map((l, i) => [l.trim(), i]));
    this.byteEncoder = bytesToUnicode();
    this.cache = new Map();
    this.textEncoder = new TextEncoder();
    const tok = (t) => (typeof t === 'string' ? t : t?.content);
    this.bos = vocab[tok(special.bos_token) || '<|startoftext|>'] ?? 49406;
    this.eos = vocab[tok(special.eos_token) || '<|endoftext|>'] ?? 49407;
    const padTok = tok(special.pad_token);
    this.pad = padTok != null && vocab[padTok] != null ? vocab[padTok] : this.eos;
    this.maxLength = 77;
  }

  /** Aplica as fusões BPE a uma palavra, da mais prioritária para a menos. */
  bpe(token) {
    if (this.cache.has(token)) return this.cache.get(token);
    let word = [...token.slice(0, -1), token.slice(-1) + '</w>'];
    if (word.length === 1) { this.cache.set(token, word); return word; }
    for (;;) {
      let best = null, bestRank = Infinity;
      for (let i = 0; i < word.length - 1; i++) {
        const r = this.ranks.get(word[i] + ' ' + word[i + 1]);
        if (r !== undefined && r < bestRank) { bestRank = r; best = i; }
      }
      if (best === null) break;
      const a = word[best], b = word[best + 1];
      const merged = [];
      for (let i = 0; i < word.length;) {
        if (i < word.length - 1 && word[i] === a && word[i + 1] === b) { merged.push(a + b); i += 2; }
        else { merged.push(word[i]); i++; }
      }
      word = merged;
      if (word.length === 1) break;
    }
    this.cache.set(token, word);
    return word;
  }

  /** Converte texto em ids de tokens (sem BOS/EOS). */
  encode(text) {
    const clean = text.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
    const ids = [];
    for (const m of clean.matchAll(PAT)) {
      const bytes = this.textEncoder.encode(m[0]);
      const token = Array.from(bytes, (b) => this.byteEncoder[b]).join('');
      for (const piece of this.bpe(token)) {
        const id = this.encoder[piece];
        if (id !== undefined) ids.push(id);
      }
    }
    return ids;
  }

  /** Retorna Int32Array [77] com BOS … EOS + padding. */
  tokenize(text) {
    const body = this.encode(text).slice(0, this.maxLength - 2);
    const ids = new Int32Array(this.maxLength).fill(this.pad);
    ids[0] = this.bos;
    body.forEach((id, i) => { ids[i + 1] = id; });
    ids[body.length + 1] = this.eos;
    return ids;
  }
}
