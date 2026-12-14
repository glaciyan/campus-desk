/**
 * The browser side of the vault: key derivation, key bundle, entry sealing
 * and chain verification (src/lib/crypto.ts, src/lib/chain.ts) with the
 * runtime's WebCrypto.
 *
 * test/fixtures/vault-v2.json was written by the code as of December 2026.
 * Every account created since depends on these bytes staying readable: a
 * change in key derivation, the bundle format or the entry format fails here
 * before it locks anyone out. Never regenerate that file to make a test pass.
 */
import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/vault-v2.json';
import { ChainBreakError, openChain } from '../../src/lib/chain';
import {
  deriveAccountSecrets,
  generateVaultKeys,
  IntegrityError,
  openEntry,
  openLocal,
  sealEntry,
  sealLocal,
  unwrapVaultKeys,
  wrapVaultKeys,
  WrongPasswordError,
  type VaultKeys,
} from '../../src/lib/crypto';
import type { AppData } from '../../src/types';
import { entryHash, GENESIS_HASH, type ChainHead, type VaultEntry } from '../../shared/protocol';

const ENTRIES = fixture.entries as VaultEntry[];

describe('accounts from December 2026', () => {
  it('derive the same auth key from the same password', async () => {
    const { authKey } = await deriveAccountSecrets(fixture.password, fixture.salt, fixture.iterations);
    expect(authKey).toBe(fixture.authKey);
  });

  it('unwrap their key bundle and open their entries', async () => {
    const { kek } = await deriveAccountSecrets(fixture.password, fixture.salt, fixture.iterations);
    const keys = await unwrapVaultKeys(kek, fixture.keyBundle);
    expect(keys.signPublicKey).toBe(fixture.signPublicKey);

    for (const entry of ENTRIES) expect(await entryHash(fixture.userId, entry)).toBe(entry.hash);
    const { state, head } = await openChain(keys, fixture.userId, { seq: 0, hash: GENESIS_HASH }, null, ENTRIES[0], ENTRIES.slice(1));
    expect(head).toEqual({ seq: 2, hash: ENTRIES[1].hash });
    expect(state.tasks).toEqual([{ ...fixture.payload.tasks[0], status: 'done' }]);
  });

  it('refuse a wrong password', async () => {
    const { kek } = await deriveAccountSecrets(`${fixture.password} `, fixture.salt, fixture.iterations);
    await expect(unwrapVaultKeys(kek, fixture.keyBundle)).rejects.toBeInstanceOf(WrongPasswordError);
  });
});

describe('vault keys', () => {
  it('derives independent auth keys for different salts', async () => {
    const a = await deriveAccountSecrets('same password', fixture.salt, 600_000);
    const b = await deriveAccountSecrets('same password', 'AAAAAAAAAAAAAAAAAAAAAA==', 600_000);
    expect(a.authKey).not.toBe(b.authKey);
    expect(a.authKey).toMatch(/^[A-Za-z0-9+/]{43}=$/);
  });

  it('wraps and unwraps fresh keys', async () => {
    const keys = await generateVaultKeys();
    const kek = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const other = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const bundle = await wrapVaultKeys(kek, keys);
    expect((await unwrapVaultKeys(kek, bundle)).signPublicKey).toBe(keys.signPublicKey);
    await expect(unwrapVaultKeys(other, bundle)).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('seals the local cache to one account', async () => {
    const keys = await generateVaultKeys();
    const sealed = await sealLocal(keys, 'user-a', { tasks: ['x'] });
    expect(await openLocal(keys, 'user-a', sealed)).toEqual({ tasks: ['x'] });
    await expect(openLocal(keys, 'user-b', sealed)).rejects.toThrow();
  });
});

const base = (title: string): AppData =>
  ({
    tasks: [{ id: 't1', title, description: '', deadline: '', status: 'todo', courseId: '', createdAt: 1 }],
    semesters: [{ id: 's1', name: 'Winter', courses: [] }],
    activeSemesterId: 's1',
  }) as AppData;

/** A chain of a snapshot and two deltas, as a device would push it. */
async function chain(keys: VaultKeys, userId: string) {
  const entries: VaultEntry[] = [];
  let head: ChainHead = { seq: 0, hash: GENESIS_HASH };
  const payloads = [
    base('Draft'),
    { tasks: { updated: [{ ...base('Final').tasks[0] }] } },
    { tasks: { added: [{ ...base('Second').tasks[0], id: 't2' }] }, taskOrder: ['t1', 't2'] },
  ];
  for (const [i, payload] of payloads.entries()) {
    const entry = await sealEntry(keys, userId, head.seq + 1, i === 0 ? 'snapshot' : 'delta', head.hash, payload);
    entries.push({ ...entry, createdAt: Date.now() });
    head = { seq: entry.seq, hash: entry.hash };
  }
  return { entries, head };
}

describe('chain verification', () => {
  it('applies a verified chain', async () => {
    const keys = await generateVaultKeys();
    const { entries, head } = await chain(keys, 'u1');
    const result = await openChain(keys, 'u1', { seq: 0, hash: GENESIS_HASH }, null, entries[0], entries.slice(1), head);
    expect(result.head).toEqual(head);
    expect(result.state.tasks.map((t) => [t.id, t.title])).toEqual([
      ['t1', 'Final'],
      ['t2', 'Second'],
    ]);
  });

  it('continues from a known head without the snapshot', async () => {
    const keys = await generateVaultKeys();
    const { entries } = await chain(keys, 'u1');
    const known = await openEntry<AppData>(keys, 'u1', entries[0]);
    const result = await openChain(keys, 'u1', { seq: 1, hash: entries[0].hash }, known, null, entries.slice(1));
    expect(result.head.seq).toBe(3);
  });

  it('refuses entries that do not extend the head (rollback or fork)', async () => {
    const keys = await generateVaultKeys();
    const { entries } = await chain(keys, 'u1');
    const known = base('Draft');
    await expect(openChain(keys, 'u1', { seq: 1, hash: 'something-else' }, known, null, entries.slice(1))).rejects.toBeInstanceOf(
      ChainBreakError
    );
    await expect(openChain(keys, 'u1', { seq: 3, hash: entries[2].hash }, known, entries[0], [])).rejects.toBeInstanceOf(
      ChainBreakError
    );
  });

  it('refuses a server head that its entries do not reach', async () => {
    const keys = await generateVaultKeys();
    const { entries } = await chain(keys, 'u1');
    await expect(
      openChain(keys, 'u1', { seq: 0, hash: GENESIS_HASH }, null, entries[0], entries.slice(1, 2), { seq: 3, hash: entries[2].hash })
    ).rejects.toBeInstanceOf(ChainBreakError);
  });

  it('detects tampering, foreign keys and moved entries', async () => {
    const keys = await generateVaultKeys();
    const stranger = await generateVaultKeys();
    const { entries } = await chain(keys, 'u1');
    const [snapshot] = entries;

    await expect(openEntry(stranger, 'u1', snapshot)).rejects.toBeInstanceOf(IntegrityError);
    await expect(openEntry(keys, 'u2', snapshot)).rejects.toBeInstanceOf(IntegrityError);
    await expect(openEntry(keys, 'u1', { ...snapshot, hash: entries[1].hash })).rejects.toThrow(/hash mismatch/);
    const flipped = (snapshot.ciphertext[0] === 'A' ? 'B' : 'A') + snapshot.ciphertext.slice(1);
    await expect(openEntry(keys, 'u1', { ...snapshot, ciphertext: flipped })).rejects.toThrow(/bad signature/);
  });
});
