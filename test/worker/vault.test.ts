/**
 * The vault chain end to end: entries sealed and signed by the browser's
 * crypto, checked and stored by the Worker in D1, read back and opened again.
 */
import { describe, expect, it } from 'vitest';
import { openEntry, sealEntry } from '../../src/lib/crypto';
import { GENESIS_HASH, type ChainHead, type VaultEntry } from '../../shared/protocol';
import fixture from '../fixtures/vault-v2.json';
import { call, callJson, EMPTY, env, push, signUp, type TestAccount } from './helpers';

interface StateBody {
  head: ChainHead;
  latestSnapshot: { seq: number; createdAt: number };
  snapshot: VaultEntry | null;
  deltas: VaultEntry[];
}

/** Pushes a snapshot and then `deltas` deltas; returns the head after each push. */
async function buildChain(account: TestAccount, deltas: number): Promise<ChainHead[]> {
  const heads: ChainHead[] = [];
  let head = EMPTY;
  for (let i = 0; i <= deltas; i++) {
    const kind = i === 0 ? 'snapshot' : 'delta';
    const { status, body } = await push(account, head, kind, { n: i });
    expect(status, JSON.stringify(body)).toBe(200);
    head = body.head as ChainHead;
    heads.push(head);
  }
  return heads;
}

describe('PUT /api/vault', () => {
  it('stores a signed entry and returns the hash the client computed', async () => {
    const account = await signUp();
    const { status, body, sentHash } = await push(account, EMPTY, 'snapshot', { tasks: [] });
    expect(status).toBe(200);
    expect(body).toEqual({ head: { seq: 1, hash: sentHash } });
  });

  it('round-trips the payload through D1 and the browser crypto', async () => {
    const account = await signUp();
    const payload = { tasks: [{ id: 't1', title: 'Übungsblatt 3 ✓', description: 'a'.repeat(5000) }] };
    await push(account, EMPTY, 'snapshot', payload);

    const { status, body } = await callJson<StateBody>('/api/vault?since=0', { cookie: account.cookie });
    expect(status).toBe(200);
    expect(body.snapshot).not.toBeNull();
    expect(await openEntry(account.keys, account.userId, body.snapshot!)).toEqual(payload);
  });

  it('starts a chain only with a snapshot', async () => {
    const account = await signUp();
    const { status, body } = await push(account, EMPTY, 'delta', {});
    expect(status).toBe(400);
    expect(body).toEqual({ error: 'snapshot_required' });
  });

  it('rejects a signature from another key', async () => {
    const account = await signUp();
    const intruder = await signUp();
    const forged = await sealEntry(intruder.keys, account.userId, 1, 'snapshot', GENESIS_HASH, { evil: true });
    const { hash: _hash, ...signed } = forged;
    const { status, body } = await callJson('/api/vault', { method: 'PUT', body: signed, cookie: account.cookie });
    expect(status).toBe(400);
    expect(body).toEqual({ error: 'bad_signature' });
  });

  it('rejects an entry signed for another account', async () => {
    const account = await signUp();
    // Right key, but the signed header names a different user id.
    const entry = await sealEntry(account.keys, 'someone-else', 1, 'snapshot', GENESIS_HASH, {});
    const { hash: _hash, ...signed } = entry;
    const { status, body } = await callJson('/api/vault', { method: 'PUT', body: signed, cookie: account.cookie });
    expect(status).toBe(400);
    expect(body).toEqual({ error: 'bad_signature' });
  });

  it('rejects a tampered ciphertext', async () => {
    const account = await signUp();
    const entry = await sealEntry(account.keys, account.userId, 1, 'snapshot', GENESIS_HASH, { a: 1 });
    const { hash: _hash, ...signed } = entry;
    const flipped = (signed.ciphertext[0] === 'A' ? 'B' : 'A') + signed.ciphertext.slice(1);
    const { body } = await callJson('/api/vault', {
      method: 'PUT',
      body: { ...signed, ciphertext: flipped },
      cookie: account.cookie,
    });
    expect(body).toEqual({ error: 'bad_signature' });
  });

  it('validates the entry shape', async () => {
    const account = await signUp();
    const entry = await sealEntry(account.keys, account.userId, 1, 'snapshot', GENESIS_HASH, {});
    const { hash: _hash, ...signed } = entry;
    const bad = [
      { seq: 0 },
      { seq: 1.5 },
      { kind: 'full' },
      { prevHash: 'nope' },
      { iv: 'AAAA' },
      { ciphertext: '' },
      { ciphertext: 'not base64' },
      { sig: 'AAAA' },
    ];
    for (const patch of bad) {
      const { status, body } = await callJson('/api/vault', {
        method: 'PUT',
        body: { ...signed, ...patch },
        cookie: account.cookie,
      });
      expect({ patch, status, body }).toEqual({ patch, status: 400, body: { error: 'invalid_payload' } });
    }
  });

  it('needs a session', async () => {
    const res = await call('/api/vault', { method: 'PUT', body: {} });
    expect(res.status).toBe(401);
  });

  it('answers a stale write with 409 and what the client missed', async () => {
    const account = await signUp();
    const heads = await buildChain(account, 2); // seq 1 snapshot, 2-3 deltas

    // A second device still at seq 1 writes seq 2.
    const { status, body } = await push(account, heads[0], 'delta', { late: true });
    expect(status).toBe(409);
    const conflict = body as unknown as StateBody & { error: string };
    expect(conflict.error).toBe('conflict');
    expect(conflict.head).toEqual(heads[2]);
    expect(conflict.snapshot).toBeNull(); // the device already has seq 1
    expect(conflict.deltas.map((d) => d.seq)).toEqual([2, 3]);
    expect(await openEntry(account.keys, account.userId, conflict.deltas[1])).toEqual({ n: 2 });
  });

  it('answers a write ahead of the chain with 409', async () => {
    const account = await signUp();
    const heads = await buildChain(account, 0);
    const { status, body } = await push(account, { seq: 5, hash: heads[0].hash }, 'delta', {});
    expect(status).toBe(409);
    expect(body.head).toEqual(heads[0]);
  });

  it('answers 409 with the genesis head on an empty vault', async () => {
    const account = await signUp();
    const { status, body } = await push(account, { seq: 3, hash: GENESIS_HASH }, 'snapshot', {});
    expect(status).toBe(409);
    expect(body).toEqual({ error: 'conflict', head: { seq: 0, hash: GENESIS_HASH } });
  });

  it('keeps accounts apart', async () => {
    const alice = await signUp();
    const bob = await signUp();
    await buildChain(alice, 1);
    expect((await call('/api/vault', { cookie: bob.cookie })).status).toBe(404);
    const { body } = await push(bob, EMPTY, 'snapshot', { bob: true });
    expect((body.head as ChainHead).seq).toBe(1);
    const aliceState = await callJson<StateBody>('/api/vault', { cookie: alice.cookie });
    expect(aliceState.body.head.seq).toBe(2);
  });
});

describe('GET /api/vault', () => {
  it('404s for an empty vault', async () => {
    const account = await signUp();
    expect(await callJson('/api/vault', { cookie: account.cookie })).toMatchObject({
      status: 404,
      body: { error: 'not_found' },
    });
  });

  it('returns the latest snapshot and the deltas after it', async () => {
    const account = await signUp();
    const heads = await buildChain(account, 2);
    const snap = await push(account, heads[2], 'snapshot', { n: 'snap2' }); // seq 4
    await push(account, snap.body.head as ChainHead, 'delta', { n: 5 });

    const { body } = await callJson<StateBody>('/api/vault?since=0', { cookie: account.cookie });
    expect(body.head.seq).toBe(5);
    expect(body.latestSnapshot.seq).toBe(4);
    expect(body.snapshot?.seq).toBe(4);
    expect(body.snapshot?.kind).toBe('snapshot');
    expect(body.deltas.map((d) => d.seq)).toEqual([5]);
    expect(await openEntry(account.keys, account.userId, body.snapshot!)).toEqual({ n: 'snap2' });
  });

  it('sends only what is new after `since`', async () => {
    const account = await signUp();
    const heads = await buildChain(account, 3);

    const behind = await callJson<StateBody>('/api/vault?since=2', { cookie: account.cookie });
    expect(behind.body.snapshot).toBeNull();
    expect(behind.body.deltas.map((d) => d.seq)).toEqual([3, 4]);
    expect(behind.body.deltas.every((d) => d.prevHash && d.hash && d.sig && d.iv && d.ciphertext)).toBe(true);
    expect(behind.body.deltas[0].prevHash).toBe(heads[1].hash);

    const current = await callJson<StateBody>('/api/vault?since=4', { cookie: account.cookie });
    expect(current.body.head).toEqual(heads[3]);
    expect(current.body.deltas).toEqual([]);
  });

  it('validates `since`', async () => {
    const account = await signUp();
    for (const since of ['-1', '1.5', 'abc']) {
      const { status, body } = await callJson(`/api/vault?since=${since}`, { cookie: account.cookie });
      expect(status).toBe(400);
      expect(body).toEqual({ error: 'invalid_since' });
    }
  });

  it('every served entry links to the one before it', async () => {
    const account = await signUp();
    await buildChain(account, 4);
    const { body } = await callJson<StateBody>('/api/vault?since=0', { cookie: account.cookie });
    let head: ChainHead = EMPTY;
    for (const entry of [body.snapshot!, ...body.deltas]) {
      expect(entry.seq).toBe(head.seq + 1);
      expect(entry.prevHash).toBe(head.hash);
      await openEntry(account.keys, account.userId, entry); // signature, hash and AAD all check out
      head = { seq: entry.seq, hash: entry.hash };
    }
    expect(head).toEqual(body.head);
  });
});

describe('history', () => {
  it('lists entries newest first and pages with `before`', async () => {
    const account = await signUp();
    await buildChain(account, 4);
    const { status, body } = await callJson<{
      entries: { seq: number; kind: string; size: number; createdAt: number; entry: VaultEntry | null }[];
      oldestSeq: number;
    }>('/api/vault/history?limit=3', { cookie: account.cookie });
    expect(status).toBe(200);
    expect(body.oldestSeq).toBe(1);
    expect(body.entries.map((e) => e.seq)).toEqual([5, 4, 3]);
    expect(body.entries[0].entry?.seq).toBe(5);
    expect(body.entries[0].size).toBe(body.entries[0].entry?.ciphertext.length);

    const next = await callJson<{ entries: { seq: number; kind: string }[] }>('/api/vault/history?before=3', {
      cookie: account.cookie,
    });
    expect(next.body.entries.map((e) => [e.seq, e.kind])).toEqual([
      [2, 'delta'],
      [1, 'snapshot'],
    ]);
  });

  it('rebuilds the state at any retained seq', async () => {
    const account = await signUp();
    await buildChain(account, 3);
    const { status, body } = await callJson<{ snapshot: VaultEntry; deltas: VaultEntry[] }>('/api/vault/at?seq=3', {
      cookie: account.cookie,
    });
    expect(status).toBe(200);
    expect(body.snapshot.seq).toBe(1);
    expect(body.deltas.map((d) => d.seq)).toEqual([2, 3]);
    expect(await openEntry(account.keys, account.userId, body.deltas[1])).toEqual({ n: 2 });

    expect((await callJson('/api/vault/at?seq=9', { cookie: account.cookie })).body).toEqual({ error: 'not_found' });
    expect((await callJson('/api/vault/at?seq=0', { cookie: account.cookie })).body).toEqual({ error: 'invalid_seq' });
  });
});

describe('pruning', () => {
  it('drops history behind the oldest retained snapshot once more than ten are kept', async () => {
    const account = await signUp();
    // Twelve snapshots, each followed by a delta, all older than the 30-day retention.
    let head = EMPTY;
    for (let i = 0; i < 12; i++) {
      for (const kind of ['snapshot', 'delta'] as const) {
        const { body } = await push(account, head, kind, { i, kind });
        head = body.head as ChainHead;
      }
    }
    const old = Date.now() - 60 * 24 * 60 * 60 * 1000;
    await env.DB.prepare('UPDATE vault_entries SET created_at = ? WHERE user_id = ?').bind(old, account.userId).run();

    // The next snapshot (the 13th) triggers the prune; the newest ten snapshots stay.
    await push(account, head, 'snapshot', { final: true });
    const { results } = await env.DB.prepare('SELECT seq, kind FROM vault_entries WHERE user_id = ? ORDER BY seq')
      .bind(account.userId)
      .all<{ seq: number; kind: string }>();
    const snapshots = results.filter((r) => r.kind === 'snapshot').map((r) => r.seq);
    expect(snapshots).toHaveLength(10);
    expect(results[0]).toEqual({ seq: snapshots[0], kind: 'snapshot' });
    expect(results.at(-1)!.seq).toBe(25);

    const { body } = await callJson<{ oldestSeq: number }>('/api/vault/history', { cookie: account.cookie });
    expect(body.oldestSeq).toBe(snapshots[0]);
    expect((await callJson(`/api/vault/at?seq=${snapshots[0] - 1}`, { cookie: account.cookie })).body).toEqual({
      error: 'not_retained',
    });
  });
});

describe('entries signed by the client of December 2026', () => {
  it('are still accepted and served unchanged', async () => {
    // An account with the fixture's user id and public key (test/fixtures/vault-v2.json).
    const account = await signUp();
    await env.DB.batch([
      env.DB.prepare('PRAGMA defer_foreign_keys = on'),
      env.DB.prepare('UPDATE users SET id = ?, sign_public_key = ? WHERE id = ?').bind(
        fixture.userId,
        fixture.signPublicKey,
        account.userId
      ),
      env.DB.prepare('UPDATE sessions SET user_id = ? WHERE user_id = ?').bind(fixture.userId, account.userId),
    ]);

    for (const { hash, createdAt: _createdAt, ...signed } of fixture.entries) {
      const { status, body } = await callJson('/api/vault', { method: 'PUT', body: signed, cookie: account.cookie });
      expect(status, JSON.stringify(body)).toBe(200);
      expect(body).toEqual({ head: { seq: signed.seq, hash } });
    }
    const { body } = await callJson<StateBody>('/api/vault?since=0', { cookie: account.cookie });
    const served = [body.snapshot!, ...body.deltas].map(({ createdAt: _c, ...entry }) => entry);
    expect(served).toEqual(fixture.entries.map(({ createdAt: _c, ...entry }) => entry));
  });
});
