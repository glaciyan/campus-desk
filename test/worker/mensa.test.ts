/**
 * GET /api/mensa: the Seezeit feed is fetched through the runtime's fetch
 * (stubbed here), parsed in the Worker and cached in D1.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { MensaMenu } from '../../shared/mensa';
import { callJson, env } from './helpers';

/** Epoch seconds of midnight in Berlin (UTC+1 in winter). */
const berlinMidnight = (iso: string) => Date.parse(`${iso}T00:00:00+01:00`) / 1000;

const FEED = `<?xml version="1.0" encoding="utf-8"?>
<speiseplan locationId="mensa_htwg">
  <tag timestamp="${berlinMidnight('2026-12-15')}">
    <item>
      <category>Seezeit-Teller</category>
      <title>Spaghetti Bolognese (1,3) mit Parmesan (9a)</title>
      <icons>45,46</icons>
      <kennzeichnungen>1,3,G</kennzeichnungen>
      <preis1>3,90</preis1>
      <preis2>5.4</preis2>
      <preis3></preis3>
    </item>
    <item>
      <category>Salat</category>
      <title><![CDATA[Gr&uuml;ner Salat]]></title>
      <icons>24</icons>
      <preis1>1</preis1>
    </item>
  </tag>
  <tag timestamp="${berlinMidnight('2026-12-14')}">
    <item>
      <category>hin&amp;weg</category>
      <title>K&auml;sesp&auml;tzle &amp; R&ouml;stzwiebeln (2)</title>
      <icons>51</icons>
      <preis1>4,20</preis1>
    </item>
    <item>
      <category>Wild</category>
      <title>Hirschgulasch</title>
      <icons>52</icons>
    </item>
    <item>
      <category>Leer</category>
      <title> (1) </title>
    </item>
  </tag>
</speiseplan>`;

const feedResponse = (body: string, status = 200) => new Response(body, { status, headers: { 'Content-Type': 'text/xml' } });

let upstream: Mock<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>;

beforeEach(async () => {
  // D1 is shared by the tests of a file: start every test with an empty cache.
  await env.DB.prepare('DELETE FROM mensa_feeds').run();
  upstream = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => feedResponse(FEED));
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => upstream(input, init));
});

afterEach(() => {
  vi.restoreAllMocks();
});

const getMenu = (mensa?: string) =>
  callJson<MensaMenu & { error?: string }>(`/api/mensa${mensa ? `?mensa=${mensa}` : ''}`);

describe('GET /api/mensa', () => {
  it('fetches, parses and sorts the feed', async () => {
    const before = Date.now();
    const { status, body, res } = await getMenu();
    expect(status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('private, max-age=300');

    expect(upstream).toHaveBeenCalledTimes(1);
    expect(String(upstream.mock.calls[0][0])).toContain('/mensa_htwg/speiseplan.xml');

    expect(body.stale).toBe(false);
    expect(body.fetchedAt).toBeGreaterThanOrEqual(before);
    expect(body.days.map((d) => d.date)).toEqual(['2026-12-14', '2026-12-15']);

    const [monday, tuesday] = body.days;
    expect(monday.dishes).toEqual([
      {
        category: 'hin&weg',
        side: false,
        title: 'Käsespätzle & Röstzwiebeln',
        diet: ['vegetarian'],
        codes: ['2'],
        prices: [420, null, null],
      },
      { category: 'Wild', side: false, title: 'Hirschgulasch', diet: ['game'], codes: [], prices: [null, null, null] },
      // The dish with no title left after its codes is dropped.
    ]);
    expect(tuesday.dishes).toEqual([
      {
        category: 'Seezeit-Teller',
        side: false,
        title: 'Spaghetti Bolognese mit Parmesan',
        diet: ['pork', 'beef'],
        codes: ['1', '3', '9a', 'G'],
        prices: [390, 540, null],
      },
      { category: 'Salat', side: true, title: 'Grüner Salat', diet: ['vegan'], codes: [], prices: [100, null, null] },
    ]);
  });

  it('serves the cached copy for a day without fetching again', async () => {
    const first = await getMenu();
    upstream.mockClear();
    const second = await getMenu();
    expect(upstream).not.toHaveBeenCalled();
    expect(second.body).toEqual(first.body);
  });

  it('keeps one cache row per canteen', async () => {
    await getMenu('htwg');
    await getMenu('giessberg');
    expect(upstream).toHaveBeenCalledTimes(2);
    expect(String(upstream.mock.calls[1][0])).toContain('/mensa_giessberg/');
    const { results } = await env.DB.prepare('SELECT mensa FROM mensa_feeds ORDER BY mensa').all<{ mensa: string }>();
    expect(results.map((r) => r.mensa)).toEqual(['giessberg', 'htwg']);
  });

  it('refuses unknown canteens', async () => {
    expect(await getMenu('mars')).toMatchObject({ status: 400, body: { error: 'invalid_mensa' } });
    expect(upstream).not.toHaveBeenCalled();
  });

  it('502s when the feed is down and nothing is cached', async () => {
    upstream.mockImplementation(async () => feedResponse('down', 503));
    expect(await getMenu()).toMatchObject({ status: 502, body: { error: 'mensa_unavailable' } });
  });

  it('serves the last good copy as stale when a refresh fails', async () => {
    const good = await getMenu();
    // A day later the feed breaks.
    await env.DB.prepare('UPDATE mensa_feeds SET fetched_at = fetched_at - ?, attempted_at = 0').bind(25 * 60 * 60 * 1000).run();
    upstream.mockImplementation(async () => feedResponse('<speiseplan></speiseplan>'));

    const stale = await getMenu();
    expect(stale.status).toBe(200);
    expect(stale.body.stale).toBe(true);
    expect(stale.body.days).toEqual(good.body.days);
    expect(upstream).toHaveBeenCalledTimes(2);

    // The failed attempt is not retried within ten minutes.
    await getMenu();
    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it('never caches a document that is not a speiseplan', async () => {
    upstream.mockImplementation(async () => feedResponse('<html>maintenance</html>'));
    expect((await getMenu()).status).toBe(502);
    const row = await env.DB.prepare("SELECT payload FROM mensa_feeds WHERE mensa = 'htwg'").first<{ payload: string | null }>();
    expect(row?.payload).toBeNull();
  });

  it('re-parses a copy cached by an older parser', async () => {
    await env.DB.prepare(
      "INSERT INTO mensa_feeds (mensa, payload, fetched_at, attempted_at) VALUES ('htwg', ?, ?, 0)"
    )
      .bind(JSON.stringify({ v: 1, days: [] }), Date.now())
      .run();
    const { body } = await getMenu();
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(body.days).toHaveLength(2);
  });
});
