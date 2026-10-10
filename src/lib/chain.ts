import type { AppData } from '../types';
import type { ChainHead, VaultEntry } from '../../shared/protocol';
import { IntegrityError, openEntry, type VaultKeys } from './crypto';
import { applyDeltas, type VaultDelta } from './sync';

/**
 * The server presented a chain that does not extend what this device already
 * saw: it is shorter (rolled back), or forked from our head. Either the
 * server was restored from a backup, or it is lying.
 */
export class ChainBreakError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ChainBreakError';
  }
}

/**
 * Verifies and decrypts a run of entries: an optional snapshot followed by
 * deltas, each linking to the previous entry's hash. Starts from `from`
 * (the head this device has, with `base` its state) unless a snapshot
 * restarts the state. Returns the resulting state and head.
 */
export async function openChain(
  keys: VaultKeys,
  userId: string,
  from: ChainHead,
  base: AppData | null,
  snapshot: VaultEntry | null,
  deltas: VaultEntry[],
  claimedHead?: ChainHead
): Promise<{ state: AppData; head: ChainHead }> {
  let state = base;
  let head = from;
  if (snapshot) {
    if (snapshot.kind !== 'snapshot') throw new IntegrityError('expected a snapshot');
    if (snapshot.seq <= from.seq) {
      throw new ChainBreakError(`snapshot ${snapshot.seq} is not newer than seq ${from.seq}`);
    }
    state = await openEntry<AppData>(keys, userId, snapshot);
    head = { seq: snapshot.seq, hash: snapshot.hash };
  }
  if (!state) throw new ChainBreakError('no base state to apply deltas to');

  const changes: VaultDelta[] = [];
  for (const entry of deltas) {
    if (entry.seq !== head.seq + 1 || entry.prevHash !== head.hash) {
      throw new ChainBreakError(`entry ${entry.seq} does not extend seq ${head.seq}`);
    }
    if (entry.kind === 'snapshot') {
      state = applyDeltas(state, changes.splice(0));
      state = await openEntry<AppData>(keys, userId, entry);
    } else {
      changes.push(await openEntry<VaultDelta>(keys, userId, entry));
    }
    head = { seq: entry.seq, hash: entry.hash };
  }
  if (claimedHead && (claimedHead.seq !== head.seq || claimedHead.hash !== head.hash)) {
    throw new ChainBreakError(`server head ${claimedHead.seq} does not match its entries`);
  }
  return { state: applyDeltas(state, changes), head };
}
