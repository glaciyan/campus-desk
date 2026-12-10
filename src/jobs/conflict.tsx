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
  /** overlap: titles of what both sides edited. */
  names: string[];
}

const message = ({ reason, names }: ConflictState) =>
  reason !== 'overlap' || names.length === 0
    ? t(`conflict.${reason}.message`)
    : names.length === 1
      ? t('conflict.overlap.one', { name: names[0] })
      : t('conflict.overlap.many', { name: names[0], count: names.length - 1 });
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
      <div className="island__choice">
        <IslandMessage heading={t('conflict.heading')} message={message(s)} />
        <IslandButtons>
          {s.canLoadTheirs && (
            <IslandButton label={t('conflict.loadTheirs')} labelled onClick={() => app.resolveConflict('theirs')}>
              <Icon name="refresh" size={18} />
            </IslandButton>
          )}
          <IslandButton label={t('conflict.keepMine')} labelled primary onClick={() => app.resolveConflict('mine')}>
            <Icon name="check" size={18} />
          </IslandButton>
        </IslandButtons>
      </div>
    );
  },
};
