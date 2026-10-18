import Icon from '../../components/Icons';
import { TimerGlyph } from '../../jobs';
import { t } from '../../i18n';
import { clockTime, formatClock, formatDuration, parseDurationMs } from '../../lib/duration';
import type { Command, Param } from '../types';
import { makeParam, runSlots } from './slots';

/**
 * `[timer] [duration] ⇥ [label]` (also countdown)
 *
 * Starts a countdown in the search bar's island. Several can run: the newest
 * is in the island, the others float beside the bar as squares. The duration slot takes
 * `25`, `25 min`, `1h30`, `90s` or `25:00` (a bare number is minutes); the
 * optional label defaults to the pinned course. Enter starts it with what the
 * preview shows: the open slot's text resolves to its top suggestion.
 */

const PARAMS: Param[] = [makeParam('duration', 'duration', 'param.duration'), makeParam('label', 'text', 'param.label', true)];

export const timerCommand: Command = {
  id: 'timer',
  aliases: ['timer', 'countdown', 'wecker'],
  get title() {
    return t('cmd.timer.title');
  },
  get usage() {
    return t('cmd.timer.usage');
  },
  icon: 'timer',
  params: PARAMS,
  run: (ctx, at) =>
    runSlots(ctx, at, {
      params: PARAMS,
      title: t('cmd.timer.group'),
      dedupeTop: true,
      preview(get, problem) {
        const ms = parseDurationMs(get('duration')?.label ?? '');
        const label = (get('label')?.label ?? ctx.scope?.name ?? '').replace(/\s+/g, ' ').trim();
        if (ms === null) {
          return problem ? { key: 'none', score: 0, icon: <Icon name="timer" size={15} />, title: `${problem[0].toUpperCase()}${problem.slice(1)}` } : null;
        }
        const now = Date.now();
        return {
          key: 'start',
          score: 1,
          icon: <Icon name="timer" size={15} />,
          title: label ? t('cmd.timer.startLabel', { duration: formatDuration(ms), label }) : t('cmd.timer.start', { duration: formatDuration(ms) }),
          preview: (
            <span className="finder__preview">
              <span className="finder__preview-label">
                {label
                  ? t('cmd.timer.previewLabel', { label, duration: formatDuration(ms), time: clockTime(now + ms) })
                  : t('cmd.timer.preview', { duration: formatDuration(ms), time: clockTime(now + ms) })}
              </span>
              <span className="island-preview">
                <TimerGlyph fraction={1} paused={false} />
                {formatClock(ms).padStart(5, '0')}
              </span>
            </span>
          ),
          chip: t('chip.start'),
          onSelect: () => ctx.actions.startTimer(ms, label),
        };
      },
      suggestion(c) {
        const ms = parseDurationMs(c.pill.label) ?? 0;
        return { icon: <Icon name="timer" size={15} />, title: c.pill.label, subtitle: t('cmd.timer.ends', { time: clockTime(Date.now() + ms) }) };
      },
      suggestionTitle: (_, others) => (others ? t('cmd.timer.otherLengths') : t('cmd.timer.duration')),
    }),
};
