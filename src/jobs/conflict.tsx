import Icon from '../components/Icons';
import { t } from '../i18n';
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

const message = (reason: ConflictReason) => t(`conflict.${reason}.message`);
const detail = (reason: ConflictReason) => t(`conflict.${reason}.detail`);

export const conflictJob: JobKind<ConflictState> = {
  id: 'conflict',
  view: (s) => ({
    glyph: <Icon name="alert" size={20} />,
    text: t('conflict.short'),
    textColor: ISLAND.amber,
    color: ISLAND.amber,
    label: t('conflict.label', { detail: detail(s.reason) }),
    priority: 1,
  }),
  Expanded: function ConflictExpanded({ state: s }) {
    const app = useJobApp();
    return (
      <>
        <IslandMessage heading={t('conflict.heading')} message={message(s.reason)} />
        <IslandButtons>
          {s.canLoadTheirs && (
            <IslandButton label={t('conflict.loadTheirs')} onClick={() => app.resolveConflict('theirs')}>
              <Icon name="refresh" size={22} />
            </IslandButton>
          )}
          <IslandButton label={s.reason === 'overlap' ? t('conflict.keepChanges') : t('conflict.keepCopy')} primary onClick={() => app.resolveConflict('mine')}>
            <Icon name="check" size={22} />
          </IslandButton>
        </IslandButtons>
      </>
    );
  },
};
