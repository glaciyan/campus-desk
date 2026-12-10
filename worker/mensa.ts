/**
 * GET /api/mensa?mensa=<id> (default htwg): caching proxy for the Seezeit
 * feeds of the canteens in shared/mensa.ts. Each feed is fetched at most once
 * per 24 h (failed attempts are retried at most every 10 min), parsed here and
 * stored as JSON in D1, one row per canteen. The Cache API is not used
 * because it does not work on workers.dev. When the feed is broken the last
 * good copy is served with `stale: true`; an empty or malformed feed never
 * replaces a good copy.
 */
import {
  DIET_CODES,
  isMensaId,
  type DietKey,
  type MensaDay,
  type MensaDish,
  type MensaId,
  type MensaMenu,
} from '../shared/mensa';
import { HttpError, json, type Env } from './http';

const FEED_URLS: Record<MensaId, string> = {
  htwg: 'http://www.max-manager.de/daten-extern/seezeit/xml/mensa_htwg/speiseplan.xml',
  giessberg: 'http://www.max-manager.de/daten-extern/seezeit/xml/mensa_giessberg/speiseplan.xml',
};
const TTL_MS = 24 * 60 * 60 * 1000;
const RETRY_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8000;
const MAX_FEED_BYTES = 2 * 1024 * 1024;
/**
 * Version of what parseFeed() stores. The cache holds parsed dishes (diet
 * keys, codes), so a parser change (e.g. a new DIET_CODES entry) only shows
 * once the cached copy is re-parsed: bump this with every such change and
 * older copies count as expired (still served as the stale fallback).
 */
const PARSE_VERSION = 2;

interface CacheRow {
  payload: string | null;
  fetched_at: number;
  attempted_at: number;
}

export async function getMensa(request: Request, env: Env): Promise<Response> {
  const requested = new URL(request.url).searchParams.get('mensa') ?? 'htwg';
  if (!isMensaId(requested)) throw new HttpError(400, 'invalid_mensa');
  const mensa: MensaId = requested;
  const now = Date.now();
  await env.DB.prepare('INSERT OR IGNORE INTO mensa_feeds (mensa) VALUES (?1)').bind(mensa).run();
  const row = await env.DB.prepare(
    'SELECT payload, fetched_at, attempted_at FROM mensa_feeds WHERE mensa = ?1'
  )
    .bind(mensa)
    .first<CacheRow>();
  const cached = row?.payload ? (JSON.parse(row.payload) as { v?: number; days: MensaDay[] }) : null;
  const fetchedAt = row?.fetched_at ?? 0;
  const current = cached?.v === PARSE_VERSION;

  if (cached && current && now - fetchedAt < TTL_MS) return reply(cached.days, fetchedAt, false);

  // Claim the refresh so concurrent requests do not all hit the feed.
  const claim = await env.DB.prepare(
    'UPDATE mensa_feeds SET attempted_at = ?1 WHERE mensa = ?3 AND attempted_at <= ?2'
  )
    .bind(now, now - RETRY_MS, mensa)
    .run();
  if (claim.meta?.changes === 1) {
    try {
      const days = parseFeed(await downloadFeed(mensa));
      await env.DB.prepare(
        'UPDATE mensa_feeds SET payload = ?1, fetched_at = ?2 WHERE mensa = ?3'
      )
        .bind(JSON.stringify({ v: PARSE_VERSION, days }), now, mensa)
        .run();
      return reply(days, now, false);
    } catch (err) {
      console.error(`mensa feed ${mensa} unavailable:`, err);
    }
  }
  if (cached) return reply(cached.days, fetchedAt, true);
  throw new HttpError(502, 'mensa_unavailable');
}

function reply(days: MensaDay[], fetchedAt: number, stale: boolean): Response {
  const body: MensaMenu = { days, fetchedAt, stale };
  const res = json(body);
  res.headers.set('Cache-Control', 'private, max-age=300');
  return res;
}

async function downloadFeed(mensa: MensaId): Promise<string> {
  const res = await fetch(FEED_URLS[mensa], { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (res.status !== 200) throw new Error(`feed status ${res.status}`);
  const buf = await res.arrayBuffer();
  if (buf.byteLength === 0) throw new Error('feed is empty');
  if (buf.byteLength > MAX_FEED_BYTES) throw new Error('feed too large');
  return new TextDecoder('utf-8').decode(buf);
}

// ---------- parsing ----------

const CODE_GROUP = /\(\s*(\d{1,2}[a-z]?(?:\s*,\s*\d{1,2}[a-z]?)*)\s*\)/g;
const SIDE_CATEGORY = /^(Sättigung|Gemüse|Salat|Dessert)\b/i;
const BERLIN = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß',
  reg: '®', copy: '©', eacute: 'é', egrave: 'è', agrave: 'à', ecirc: 'ê',
  ntilde: 'ñ', ccedil: 'ç', deg: '°', euro: '€', ndash: '–', mdash: '—',
};

/** Decodes one level of XML/HTML entities. */
function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (match, body: string) => {
    if (body[0] === '#') {
      const code = body[1].toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[body] ?? match;
  });
}

/** Text of the first <name>…</name> in `xml`, entities decoded once; '' if absent or empty. */
function field(xml: string, name: string): string {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(xml);
  if (!m) return '';
  const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(m[1]);
  return cdata ? cdata[1] : decodeEntities(m[1]);
}

function splitCodes(text: string): string[] {
  return text.split(',').map((p) => p.trim()).filter(Boolean);
}

function parsePrice(text: string): number | null {
  const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || 0);
}

function berlinDate(epochSeconds: number): string | null {
  const parts: Record<string, string> = {};
  for (const p of BERLIN.formatToParts(new Date(epochSeconds * 1000))) parts[p.type] = p.value;
  if (parts.hour !== '00' || parts.minute !== '00' || parts.second !== '00') {
    console.warn('mensa: timestamp is not Berlin midnight:', epochSeconds);
  }
  return parts.year ? `${parts.year}-${parts.month}-${parts.day}` : null;
}

function parseDish(xml: string): MensaDish | null {
  const raw = decodeEntities(field(xml, 'title'));
  const codes: string[] = [];
  for (const m of raw.matchAll(CODE_GROUP)) {
    for (const code of splitCodes(m[1].replace(/\s+/g, ''))) if (!codes.includes(code)) codes.push(code);
  }
  const title = raw.replace(CODE_GROUP, '').replace(/\s+/g, ' ').trim();
  if (!title) return null;

  const diet: DietKey[] = [];
  const iconCodes = splitCodes(field(xml, 'icons'));
  for (const code of iconCodes) {
    const key = DIET_CODES[code];
    if (key && !diet.includes(key)) diet.push(key);
  }
  for (const code of splitCodes(field(xml, 'kennzeichnungen'))) {
    if (!codes.includes(code) && !iconCodes.includes(code)) codes.push(code);
  }
  const category = field(xml, 'category').trim();
  return {
    category,
    side: SIDE_CATEGORY.test(category),
    title,
    diet,
    codes,
    prices: [
      parsePrice(field(xml, 'preis1')),
      parsePrice(field(xml, 'preis2')),
      parsePrice(field(xml, 'preis3')),
    ],
  };
}

/** Throws when the feed holds no usable dish at all (never cache that). */
function parseFeed(xml: string): MensaDay[] {
  if (!/<speiseplan[\s>]/.test(xml)) throw new Error('not a speiseplan document');
  const byDate = new Map<string, MensaDish[]>();
  for (const m of xml.matchAll(/<tag\s([^>]*)>([\s\S]*?)<\/tag>/g)) {
    const stamp = /timestamp\s*=\s*['"](\d+)['"]/.exec(m[1]);
    const date = stamp ? berlinDate(Number(stamp[1])) : null;
    if (!date) continue;
    const dishes = byDate.get(date) ?? [];
    for (const item of m[2].matchAll(/<item[\s>][\s\S]*?<\/item>/g)) {
      const dish = parseDish(item[0]);
      if (dish) dishes.push(dish);
    }
    if (dishes.length) byDate.set(date, dishes);
  }
  if (byDate.size === 0) throw new Error('feed has no dishes');
  return [...byDate].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, dishes]) => ({ date, dishes }));
}
