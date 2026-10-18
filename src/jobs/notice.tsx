import Icon, { type IconName } from '../components/Icons';
import { t } from '../i18n';
import { ISLAND } from './colors';
import { startJob, type JobKind } from './store';
import { IslandButton, IslandButtons, IslandMessage } from './ui';

/**
 * A short message that pops the island open (`notify`), then ends by itself.
 * Its buttons call into the app, so a notice is ephemeral: it is never saved
 * for a reload.
 */

export interface NoticeAction {
  id: string;
  label: string;
  icon: IconName;
  run: () => void;
}

interface NoticeState {
  icon: IconName;
  /** Small coloured line in the expanded island ("Task created"). */
  heading: string;
  /** The line under it (the task title). */
  message: string;
  /** Right lobe once folded ("Added"). */
  short: string;
  color: string;
  expiresAt: number;
  actions: NoticeAction[];
  /** An X button that ends it at once (it also goes by itself, and on a click outside or Esc). */
  dismiss: boolean;
}

export const noticeJob: JobKind<NoticeState> = {
  id: 'notice',
  view: (s) => ({
    glyph: (
      <span className="island__badge">
        <Icon name={s.icon} size={14} />
      </span>
    ),
    text: s.short,
    textColor: s.color,
    color: s.color,
    label: `${s.heading}: ${s.message}`,
    expiresAt: s.expiresAt,
  }),
  /** The message on the left, its actions and a dismiss button on the right. */
  Expanded: ({ state: s, job }) => (
    <>
      <IslandMessage heading={s.heading} message={s.message} />
      <IslandButtons>
        {s.actions.map((a, i) => (
          <IslandButton
            key={a.id}
            label={a.label}
            primary={i === 0}
            onClick={() => {
              a.run();
              job.end();
            }}
          >
            <Icon name={a.icon} size={22} />
          </IslandButton>
        ))}
        {s.dismiss && (
          <IslandButton label={t('island.dismiss')} onClick={job.end}>
            <Icon name="x" size={22} />
          </IslandButton>
        )}
      </IslandButtons>
    </>
  ),
};

export interface Notice {
  heading: string;
  message: string;
  icon?: IconName;
  short?: string;
  color?: string;
  actions?: NoticeAction[];
  /** How long it stays (default 5 s). */
  ms?: number;
  /** Show an X button (default true). */
  dismiss?: boolean;
}

/** Pops the island open with a message. */
export function notify({ heading, message, icon = 'check', short = t('notice.new'), color = ISLAND.green, actions = [], ms = 5000, dismiss = true }: Notice) {
  return startJob(
    noticeJob,
    { icon, heading, message, short, color, actions, dismiss, expiresAt: Date.now() + ms },
    { show: 'expanded', ephemeral: true }
  );
}
