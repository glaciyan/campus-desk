/**
 * Forgiving text search: typos, accents, any word order, missing words. Knows
 * nothing about notes. `rank` orders items; `findHits` / `bestHit` say what to
 * mark and where to land, with the same rules.
 */

export interface Hit {
  from: number;
  to: number;
}

interface Field {
  text: string;
  weight: number;
}

/** How well a typed word fits a word of the text, in percent; from EXACT up it is spelled right. */
const WHOLE = 100;
const PREFIX = 95;
const INFIX = 85;
const EXACT = INFIX;
const TYPO = 60;

/** The share of the query's weight an item must cover, unless nothing does. */
const MIN_COVERAGE = 0.4;
/** Closeness is read off the text, so only the best few get it. */
const CLOSENESS_CANDIDATES = 8;
const CLOSENESS_BONUS = 0.1;
/** Hits this many characters apart count as one passage. */
const PASSAGE = 200;

/* ---------- words ---------- */

const WORD = /[\p{L}\p{N}\p{M}]+(?:['’‐-][\p{L}\p{N}\p{M}]+)*/gu;
const JOINER = /['’‐-]/;
const JOINERS = /['’‐-]/g;
const PART = /[^'’‐-]+/g;
const UMLAUT = /[äöü]/;
// eslint-disable-next-line no-control-regex
const ASCII = /^[\x00-\x7f]*$/;

/** `ü` is spelled `u` in `plain` and `ue` in `spelled`, so a word is found by either. */
interface Form {
  plain: string;
  spelled: string;
}

const strip = (s: string) => s.replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '');

function form(word: string): Form {
  const lower = word.toLowerCase().replace(JOINERS, '');
  if (ASCII.test(lower)) return { plain: lower, spelled: lower };
  const nfc = lower.normalize('NFC');
  const plain = strip(nfc);
  return { plain, spelled: UMLAUT.test(nfc) ? strip(nfc.replace(/[äöü]/g, (c) => `${strip(c)}e`)) : plain };
}

/** Distinct words; a hyphenated one counts whole and in parts. */
function distinctWords(text: string): Set<string> {
  const words = new Set<string>();
  for (const word of text.toLowerCase().match(WORD) ?? []) {
    words.add(word);
    if (JOINER.test(word)) for (const part of word.match(PART) ?? []) words.add(part);
  }
  return words;
}

interface QueryWord extends Form {
  /** Mistakes allowed. */
  slips: number;
}

function queryWords(query: string): QueryWord[] {
  const words = new Map<string, QueryWord>();
  for (const word of query.match(WORD) ?? []) {
    const f = form(word);
    const n = f.plain.length;
    // A digit is never a typo: 2024 must not find 2025.
    words.set(f.plain, { ...f, slips: /\p{N}/u.test(word) || n < 4 ? 0 : n < 8 ? 1 : 2 });
  }
  return [...words.values()];
}

/* ---------- one word against another ---------- */

function exactGrade(word: string, q: string): number {
  const at = word.indexOf(q);
  if (at < 0) return 0;
  return at > 0 ? INFIX : word.length === q.length ? WHOLE : PREFIX;
}

/** Reused: this runs for every word of every note. */
const rowsBuffer: number[][] = [[], [], []];

/** Whether `q` is within `max` slips (wrong, missing, extra, swapped letter) of `word` or of a prefix of it. */
function closeTo(word: string, q: string, max: number): boolean {
  if (word.length < q.length - max) return false;
  const swapped = word[0] === q[1] && word[1] === q[0];
  if (word[0] !== q[0] && !swapped) return false;
  const cols = Math.min(word.length, q.length + max);
  let [before, prev, row] = rowsBuffer;
  for (let j = 0; j <= cols; j++) prev[j] = j;
  for (let i = 1; i <= q.length; i++) {
    row[0] = i;
    let least = i;
    for (let j = 1; j <= cols; j++) {
      let cost = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (q[i - 1] === word[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && q[i - 1] === word[j - 2] && q[i - 2] === word[j - 1]) cost = Math.min(cost, before[j - 2] + 1);
      row[j] = cost;
      if (cost < least) least = cost;
    }
    // A swap can still reach back one row, so leave a slip of room.
    if (least > max + 1) return false;
    [before, prev, row] = [prev, row, before];
  }
  for (let j = 0; j <= cols; j++) if (prev[j] <= max) return true;
  return false;
}

function grade(word: Form, q: QueryWord): number {
  let best = exactGrade(word.plain, q.plain);
  if (best < WHOLE && (word.spelled !== word.plain || q.spelled !== q.plain)) best = Math.max(best, exactGrade(word.spelled, q.spelled));
  if (best > 0 || q.slips === 0) return best;
  return closeTo(word.plain, q.plain, q.slips) || (word.spelled !== word.plain && closeTo(word.spelled, q.spelled, q.slips)) ? TYPO : 0;
}

/* ---------- hits in one text ---------- */

/** Case-insensitive, as typed. A regex rather than `toLowerCase()`, which can change lengths (İ) and shift offsets. */
function literalHits(text: string, query: string): Hit[] {
  const q = query.trim();
  if (!q) return [];
  const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'), 'giu');
  return Array.from(text.matchAll(re), (m) => ({ from: m.index, to: m.index + m[0].length }));
}

/** The stretch of `raw` that `q` spells exactly, as offsets in `raw`. */
function exactRange(raw: string, word: Form, q: QueryWord): Hit {
  const usePlain = exactGrade(word.plain, q.plain) > 0;
  const needle = usePlain ? q.plain : q.spelled;
  const start = (usePlain ? word.plain : word.spelled).indexOf(needle);
  const end = start + needle.length;
  let folded = 0;
  let from = -1;
  let to = raw.length;
  for (let i = 0; i < raw.length; ) {
    // A letter together with its combining marks.
    let next = i + String.fromCodePoint(raw.codePointAt(i)!).length;
    while (next < raw.length && /\p{M}/u.test(raw[next])) next++;
    const f = form(raw.slice(i, next));
    folded += (usePlain ? f.plain : f.spelled).length;
    if (from < 0 && folded > start) from = i;
    if (folded >= end) {
      to = next;
      break;
    }
    i = next;
  }
  return { from: Math.max(0, from), to };
}

/** Grades of a word already worked out, per query word. */
type KnownGrades = (raw: string) => number[] | undefined;

interface WordHit extends Hit {
  word: number;
  grade: number;
}

/** Every hit of every query word, in text order; a word spelled right somewhere drops its weaker hits. */
function wordHits(text: string, words: QueryWord[], known?: KnownGrades): WordHit[] {
  const hits: WordHit[] = [];
  const best = words.map(() => 0);
  const seen = new Map<string, number[]>();
  const visit = (raw: string, at: number) => {
    let grades = seen.get(raw);
    if (!grades) {
      grades = known?.(raw);
      if (!grades) {
        const f = form(raw);
        grades = words.map((q) => grade(f, q));
      }
      seen.set(raw, grades);
    }
    for (let i = 0; i < words.length; i++) {
      const g = grades[i];
      if (g === 0) continue;
      best[i] = Math.max(best[i], g);
      const range = g >= EXACT ? exactRange(raw, form(raw), words[i]) : { from: 0, to: raw.length };
      hits.push({ from: at + range.from, to: at + range.to, word: i, grade: g });
    }
  };
  for (const m of text.matchAll(WORD)) {
    visit(m[0], m.index);
    if (JOINER.test(m[0])) for (const part of m[0].matchAll(PART)) visit(part[0], m.index + part.index);
  }
  return hits
    .filter((h) => {
      if (best[h.word] >= EXACT && h.grade < EXACT) return false;
      // Short words sit inside half the others ("in"): marked there only if they stand nowhere alone.
      return !(words[h.word].plain.length <= 3 && words.length > 1 && best[h.word] > INFIX && h.grade === INFIX);
    })
    .sort((a, b) => a.from - b.from || a.to - b.to);
}

/** What to mark in `text`: sorted, never overlapping. */
export function findHits(text: string, query: string): Hit[] {
  const merged: Hit[] = [];
  const all: Hit[] = [...literalHits(text, query), ...wordHits(text, queryWords(query))].sort((a, b) => a.from - b.from);
  for (const { from, to } of all) {
    const last = merged[merged.length - 1];
    if (last && from < last.to) last.to = Math.max(last.to, to);
    else if (to > from) merged.push({ from, to });
  }
  return merged;
}

/** The densest passage: where it starts and how well it covers the words (0 to 1). */
function bestPassage(text: string, words: QueryWord[], known?: KnownGrades): { at: number; density: number } | null {
  const hits = wordHits(text, words, known);
  if (hits.length === 0) return null;
  const counts = words.map((_, i) => hits.reduce((n, h) => n + Number(h.word === i), 0));
  // A word all over the text says little about where to land.
  const weights = counts.map((n) => (n ? 1 / Math.sqrt(n) : 0));
  const total = weights.reduce((a, b) => a + b, 0);
  let best = { at: hits[0].from, density: -1 };
  for (let i = 0; i < hits.length; i++) {
    const grades = new Map<number, number>();
    let covered = 0;
    let density = 0;
    for (let j = i; j < hits.length && hits[j].to - hits[i].from <= PASSAGE; j++) {
      const had = grades.get(hits[j].word) ?? 0;
      if (hits[j].grade <= had) continue;
      grades.set(hits[j].word, hits[j].grade);
      covered += ((hits[j].grade - had) / WHOLE) * weights[hits[j].word];
      density = Math.max(density, (covered / total) * (1 - 0.2 * ((hits[j].to - hits[i].from) / PASSAGE)));
      if (grades.size === words.length && hits[j].grade === WHOLE) break;
    }
    if (density > best.density + 1e-9) best = { at: hits[i].from, density };
  }
  return best;
}

const WORD_CHAR = /[\p{L}\p{N}\p{M}]/u;

/** Not cut out of a longer word at either end. */
const standsAlone = (text: string, { from, to }: Hit) =>
  !(WORD_CHAR.test(text[from]) && WORD_CHAR.test(text[from - 1] ?? '')) && !(WORD_CHAR.test(text[to - 1]) && WORD_CHAR.test(text[to] ?? ''));

/**
 * Where to land in `text`: the query as typed, if it stands alone; else a
 * single word's best spelled hit, or the densest passage of several.
 */
export function bestHit(text: string, query: string): number | undefined {
  const literal = literalHits(text, query);
  const alone = literal.find((hit) => standsAlone(text, hit));
  if (alone) return alone.from;
  const words = queryWords(query);
  if (words.length > 1) return bestPassage(text, words)?.at ?? literal[0]?.from;
  const hits = wordHits(text, words);
  const top = Math.max(...hits.map((h) => h.grade));
  return (hits.find((h) => h.grade === top) ?? literal[0])?.from;
}

/** 0 to 100 if every word of `query` is in `text` (typos allowed), else null. */
export function matchAll(text: string, query: string): number | null {
  const words = queryWords(query);
  if (words.length === 0) return null;
  const forms = [...distinctWords(text)].map(form);
  let sum = 0;
  for (const q of words) {
    const best = forms.reduce((b, f) => Math.max(b, grade(f, q)), 0);
    if (best === 0) return null;
    sum += best;
  }
  return sum / words.length;
}

/* ---------- ranking many items ---------- */

/** Every distinct word of the items, and what recent query words make of each. */
interface Vocab {
  index: Map<string, number>;
  forms: Form[];
  graded: Map<string, Graded>;
  /** Words when it was built; edits leave stale ones behind. */
  built: number;
}

interface Graded {
  byWord: number[];
  /** The best grade in each field. */
  byDoc: WeakMap<Doc, number[]>;
}

interface Doc {
  vocab: Vocab;
  fields: { lower: string; weight: number; ids: Int32Array }[];
}

/**
 * An edited item is a new object, so only it is read again. The vocabulary
 * hangs on the docs: nothing readable outlives the items (locking the vault).
 */
const docs = new WeakMap<object, Doc>();

const MAX_GRADED = 24;
const WARM_SLICE_MS = 5;

function readDoc(fields: Field[], vocab: Vocab): Doc {
  return {
    vocab,
    fields: fields.map(({ text, weight }) => {
      const lower = text.toLowerCase();
      const ids: number[] = [];
      const seen = new Set<number>();
      const add = (word: string) => {
        let id = vocab.index.get(word);
        if (id === undefined) {
          id = vocab.forms.length;
          vocab.index.set(word, id);
          vocab.forms.push(form(word));
        }
        if (!seen.has(id)) {
          seen.add(id);
          ids.push(id);
        }
      };
      for (const word of lower.match(WORD) ?? []) {
        add(word);
        if (JOINER.test(word)) for (const part of word.match(PART) ?? []) add(part);
      }
      return { lower, weight, ids: Int32Array.from(ids) };
    }),
  };
}

function vocabFor(items: object[]): Vocab {
  for (const item of items) {
    const vocab = docs.get(item)?.vocab;
    if (vocab && vocab.forms.length <= 2 * vocab.built + 1000) return vocab;
    if (vocab) break;
  }
  return { index: new Map(), forms: [], graded: new Map(), built: Infinity };
}

function docFor<T extends object>(item: T, fieldsOf: (item: T) => Field[], vocab: Vocab): Doc {
  let doc = docs.get(item);
  if (doc?.vocab !== vocab) {
    doc = readDoc(fieldsOf(item), vocab);
    docs.set(item, doc);
  }
  return doc;
}

function readDocs<T extends object>(items: T[], fieldsOf: (item: T) => Field[]): { vocab: Vocab; read: Doc[] } {
  const vocab = vocabFor(items);
  const read = items.map((item) => docFor(item, fieldsOf, vocab));
  if (vocab.built === Infinity) vocab.built = vocab.forms.length;
  return { vocab, read };
}

/** Reads the items in short slices, so the first `rank` finds them ready. Returns how to stop. */
export function warm<T extends object>(items: T[], fieldsOf: (item: T) => Field[]): () => void {
  let next = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slice = () => {
    const vocab = vocabFor(items);
    const until = performance.now() + WARM_SLICE_MS;
    while (next < items.length && performance.now() < until) docFor(items[next++], fieldsOf, vocab);
    timer = next < items.length ? setTimeout(slice, 0) : undefined;
  };
  timer = setTimeout(slice, 0);
  return () => clearTimeout(timer);
}

function gradesOf(vocab: Vocab, q: QueryWord): Graded {
  const key = `${q.plain} ${q.spelled} ${q.slips}`;
  let graded = vocab.graded.get(key);
  if (!graded) {
    graded = { byWord: [], byDoc: new WeakMap() };
    if (vocab.graded.size >= MAX_GRADED) vocab.graded.delete(vocab.graded.keys().next().value!);
    vocab.graded.set(key, graded);
  }
  for (let i = graded.byWord.length; i < vocab.forms.length; i++) graded.byWord.push(grade(vocab.forms[i], q));
  return graded;
}

function docGrades({ byWord, byDoc }: Graded, doc: Doc): number[] {
  let best = byDoc.get(doc);
  if (!best) {
    best = doc.fields.map(({ ids }) => {
      let top = 0;
      for (let i = 0; i < ids.length && top < WHOLE; i++) if (byWord[ids[i]] > top) top = byWord[ids[i]];
      return top;
    });
    byDoc.set(doc, best);
  }
  return best;
}

/**
 * The items matching `query`, best first: the query as typed, then every word
 * spelled right, then by score (rare words weigh more). `tie` orders equals.
 * The fields of an item must depend on nothing but the item.
 */
export function rank<T extends object>(items: T[], fieldsOf: (item: T) => Field[], query: string, tie: (a: T, b: T) => number): T[] {
  const literal = query.trim().toLowerCase();
  if (items.length === 0 || !literal) return [];
  const { vocab, read } = readDocs(items, fieldsOf);
  const words = queryWords(query);
  const found = words.map(() => 0);

  const rows = items.map((item, n) => {
    const doc = read[n];
    const { fields } = doc;
    return {
      item,
      literal: fields.reduce((best, f) => (f.lower.includes(literal) ? Math.max(best, f.weight) : best), 0),
      /** Per word: the best grade, and the best grade times field weight. */
      grades: words.map(() => 0),
      values: words.map(() => 0),
      doc,
      tier: 0,
      coverage: 0,
      score: 0,
    };
  });
  words.forEach((q, w) => {
    const graded = gradesOf(vocab, q);
    for (const row of rows) {
      docGrades(graded, row.doc).forEach((best, f) => {
        row.grades[w] = Math.max(row.grades[w], best);
        row.values[w] = Math.max(row.values[w], best * row.doc.fields[f].weight);
      });
      if (row.grades[w] > 0) found[w]++;
    }
  });

  // A word in nearly every item says nearly nothing; one found nowhere can't tell items apart.
  const weights = found.map((n) => (n ? Math.log((items.length + 1) / n) : 0));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  for (const row of rows) {
    words.forEach((_, w) => {
      if (row.grades[w] === 0) return;
      row.coverage += weights[w] / total;
      row.score += (weights[w] / total) * (row.values[w] / WHOLE);
    });
    row.tier = row.literal ? 2 : words.length && row.grades.every((g) => g >= EXACT) ? 1 : 0;
  }
  const order = (a: (typeof rows)[number], b: (typeof rows)[number]) =>
    b.tier - a.tier || b.literal - a.literal || b.score - a.score || tie(a.item, b.item);

  const matching = rows.filter((r) => r.tier > 0 || r.coverage > 0);
  const strong = matching.filter((r) => r.tier > 0 || r.coverage >= MIN_COVERAGE);
  const sorted = (strong.length ? strong : matching).sort(order);
  if (words.length > 1) {
    const byWord = words.map((q) => gradesOf(vocab, q).byWord);
    const known = (raw: string) => {
      const id = vocab.index.get(raw.toLowerCase());
      return id === undefined ? undefined : byWord.map((grades) => grades[id]);
    };
    const top = sorted.slice(0, CLOSENESS_CANDIDATES);
    for (const row of top) {
      const density = Math.max(...fieldsOf(row.item).map((f) => bestPassage(f.text, words, known)?.density ?? 0));
      row.score += CLOSENESS_BONUS * density;
    }
    sorted.splice(0, top.length, ...top.sort(order));
  }
  return sorted.map((r) => r.item);
}
