import { noticeJob } from './notice';
import { taskNoticeJob } from './taskNotice';
import type { Job, JobKind } from './store';
import { timerJob } from './timer';

export * from './store';
export { notify, type Notice, type NoticeAction } from './notice';
export { notifyTaskCreated } from './taskNotice';
export { TimerGlyph, timerJob, timerState, type TimerState } from './timer';

/** Every kind of background job the island can show. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const KINDS: JobKind<any>[] = [timerJob, noticeJob, taskNoticeJob];

const BY_ID = new Map(KINDS.map((k) => [k.id, k]));

/** The job's kind, or null for one saved by a version that had other kinds. */
export const kindOf = (job: Job): JobKind<unknown> | null => BY_ID.get(job.kind) ?? null;
