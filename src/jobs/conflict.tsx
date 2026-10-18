import Icon from '../components/Icons';
import { ISLAND } from './colors';
import { useJobApp, type JobKind } from './store';
import { IslandButton, IslandButtons, IslandMessage } from './ui';

/**
 * The vault could not be merged with the server's copy, so autosave and pulls
 * are paused until the user picks a side (App's `conflict`, started and ended
 * by Workspace). It opens the island at once, then stays the front job (folded:
 * "Conflict" in the lobes) until it is settled.
 *
 * - overlap: both sides edited the same entities
 * - rollback: the server chain does not extend what this device saw (restored from a backup, wiped, or tampered with)
 * - integrity: server entries failed signature/decryption checks
 */

export type ConflictReason = 'overlap' | 'rollback' | 'integrity';

interface ConflictState {
  reason: ConflictReason;
  /** The server's version could be loaded (not after a failed integrity check). */
  canLoadTheirs: boolean;
}

const TEXT: Record<ConflictReason, { message: string; detail: string }> = {
  overlap: {
    message: 'Edits clash with another device',
    detail: 'Some of your changes clash with changes made on another device. Your local edits are kept until you choose.',
  },
  rollback: {
    message: 'Server copy is older or different',
    detail:
      'The server holds an older or different version than this device last saw (restored from a backup, or tampered with). Your local copy is kept until you choose.',
  },
  integrity: {
    message: 'Server copy failed its check',
    detail:
      'Data on the server failed its integrity check and was ignored. Your local copy is kept; you can overwrite the server with it.',
  },
};

export const conflictJob: JobKind<ConflictState> = {
  id: 'conflict',
  view: (s) => ({
    glyph: <Icon name="alert" size={20} />,
    text: 'Conflict',
    textColor: ISLAND.amber,
    color: ISLAND.amber,
    label: `Sync conflict: ${TEXT[s.reason].detail}`,
    priority: 1,
  }),
  Expanded: function ConflictExpanded({ state: s }) {
    const app = useJobApp();
    return (
      <>
        <IslandMessage heading="Sync conflict" message={TEXT[s.reason].message} />
        <IslandButtons>
          {s.canLoadTheirs && (
            <IslandButton label="Load server version" onClick={() => app.resolveConflict('theirs')}>
              <Icon name="refresh" size={22} />
            </IslandButton>
          )}
          <IslandButton label={s.reason === 'overlap' ? 'Keep my changes' : 'Keep my copy'} primary onClick={() => app.resolveConflict('mine')}>
            <Icon name="check" size={22} />
          </IslandButton>
        </IslandButtons>
      </>
    );
  },
};
