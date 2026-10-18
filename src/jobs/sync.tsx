import Icon from '../components/Icons';
import { t } from '../i18n';
import { ISLAND } from './colors';
import { useJobApp, type JobKind } from './store';
import { IslandButton, IslandMessage } from './ui';

/**
 * Sync trouble: edits are saved on this device but the server has not taken
 * them (offline, or a failed push). It announces itself (expanded for a few
 * seconds), then stays while that lasts at a low priority: alone it keeps the
 * island, behind a timer it becomes a square. It ends once a push goes
 * through. Workspace starts and ends it from App's sync status.
 */

export interface SyncState {
  /** Entities changed since the last push. */
  pending: number;
  offline: boolean;
}

export const syncJob: JobKind<SyncState> = {
  id: 'sync',
  view: (s) => ({
    glyph: <Icon name="cloud-off" size={20} />,
    text: s.offline ? t('sync.offline') : t('sync.unsaved'),
    textColor: ISLAND.amber,
    color: ISLAND.amber,
    label: t('sync.label', { state: s.offline ? t('sync.offline') : t('sync.notSynced'), count: s.pending }),
    priority: -1,
  }),
  Expanded: function SyncExpanded({ state: s }) {
    const app = useJobApp();
    const changes = s.pending ? t('sync.changes', { count: s.pending }) : t('sync.someChanges');
    return (
      <div className="island__task-row island__task-row--wide">
        <IslandMessage
          heading={s.offline ? t('sync.offline') : t('sync.notSynced')}
          message={t('sync.savedLocal', { changes })}
        />
        <IslandButton label={t('sync.now')} primary onClick={app.retrySync}>
          <Icon name="refresh" size={22} />
        </IslandButton>
      </div>
    );
  },
};
