import { focusJob } from './focus';
import { noticeJob } from './notice';
import { overdueJob } from './overdue';
import type { Job, JobKind } from './store';
import { syncJob } from './sync';
import { taskNoticeJob } from './taskNotice';
import { timerJob } from './timer';
import { undoJob } from './undo';

export * from './store';
export { notify, type Notice, type NoticeAction } from './notice';
export { notifyTaskCreated } from './taskNotice';
export { BREAK_COLOR, FOCUS_PURPLE, focusJob, focusState, type FocusState } from './focus';
export { nudgeDeadlines } from './overdue';
export { syncJob, type SyncState } from './sync';
export { notifyUndo, type UndoNotice } from './undo';
export { TimerGlyph, timerJob, timerState, type TimerState } from './timer';

/** Every kind of background job the island can show. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const KINDS: JobKind<any>[] = [timerJob, focusJob, noticeJob, taskNoticeJob, undoJob, syncJob, overdueJob];

const BY_ID = new Map(KINDS.map((k) => [k.id, k]));

/** The job's kind, or null for one saved by a version that had other kinds. */
export const kindOf = (job: Job): JobKind<unknown> | null => BY_ID.get(job.kind) ?? null;
