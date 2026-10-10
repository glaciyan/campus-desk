/** Fuzzy scoring shared by every search source (see search.ts, mensaSearch.ts). */

export interface Field {
  text: string;
  weight: number;
}

/** 0 = no match. Exact > prefix > word start > substring > loose subsequence. */
export function scoreText(text: string, token: string): number {
  if (!text) return 0;
  const t = text.toLowerCase();
  if (t === token) return 100;
  if (t.startsWith(token)) return 80;
  const at = t.indexOf(token);
  if (at > 0) return /[^a-z0-9]/.test(t[at - 1]) ? 60 : 40;
  if (token.length >= 3) {
    let from = 0;
    for (const ch of token) {
      from = t.indexOf(ch, from) + 1;
      if (from === 0) return 0;
    }
    return 12;
  }
  return 0;
}

/** Every token must hit some field; the best field per token counts. */
export function scoreFields(tokens: string[], fields: Field[]): number | null {
  let total = 0;
  for (const token of tokens) {
    let best = 0;
    for (const f of fields) best = Math.max(best, scoreText(f.text, token) * f.weight);
    if (best === 0) return null;
    total += best;
  }
  return total;
}
