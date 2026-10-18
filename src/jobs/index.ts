import { conflictJob } from './conflict';
import { focusJob } from './focus';
import { noticeJob } from './notice';
import { overdueJob } from './overdue';
import type { Job, JobKind } from './store';
import { syncJob } from './sync';
import { taskNoticeJob } from './taskNotice';
import { timerJob } from './timer';
import { undoJob } from './undo';

export * from './store';
export { ISLAND } from './colors';
export { conflictJob, type ConflictReason } from './conflict';
export { notify, type Notice, type NoticeAction } from './notice';
export { notifyTaskCreated } from './taskNotice';
export { BREAK_COLOR, FOCUS_PURPLE, focusJob, focusState, type FocusState } from './focus';
export { useDeadlineNudge } from './overdue';
export { syncJob, type SyncState } from './sync';
export { notifyUndo, type UndoNotice } from './undo';
export { TimerGlyph, timerJob, timerState, type TimerState } from './timer';

/**
 * Forgets a kind's state type. Safe because a job's state only ever reaches the
 * kind that started it (`kindOf` looks it up by the job's `kind` id).
 */
const erased = <S>(kind: JobKind<S>) => kind as JobKind<unknown>;

/** Every kind of background job the island can show. */
const KINDS = [erased(timerJob), erased(focusJob), erased(noticeJob), erased(taskNoticeJob), erased(undoJob), erased(syncJob), erased(overdueJob), erased(conflictJob)];

const BY_ID = new Map(KINDS.map((k) => [k.id, k]));

/** The job's kind, or null for one saved by a version that had other kinds. */
export const kindOf = (job: Job): JobKind<unknown> | null => BY_ID.get(job.kind) ?? null;
