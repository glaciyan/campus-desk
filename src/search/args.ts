import { inDays, parseDateAt, relativeUnits } from '../lib/dateParse';
import { DURATION_UNITS, formatDuration, parseDurationMs } from '../lib/duration';
import type { Course, Task } from '../types';
import { rankCourses, scoreFields } from './score';
import { coursePill, datePill, taskPill, textPill, type Pill } from './tokens';

/**
 * What a typed argument fragment could mean. Commands show these as
 * suggestions; the first one is what Enter uses when the fragment is not a
 * pill yet, so the preview always shows exactly what will happen.
 */
export interface Candidate {
  pill: Pill;
  /** The text the fragment completes to (drives the gray ghost), '' if it doesn't extend it. */
  completion: string;
}

const WEEKDAY_NAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const DATE_WORDS = ['today', 'tomorrow', ...WEEKDAY_NAMES];

const startsWithCI = (whole: string, part: string) => whole.toLowerCase().startsWith(part.toLowerCase());

/** One candidate per date; the longest completion wins ("fri" -> "friday" for the ghost). */
function uniqueDates(list: Candidate[]): Candidate[] {
  const byDate = new Map<string, Candidate>();
  for (const c of list) {
    const seen = byDate.get(c.pill.id);
    if (!seen) byDate.set(c.pill.id, c);
    else if (c.completion.length > seen.completion.length) byDate.set(c.pill.id, { ...seen, completion: c.completion });
  }
  return [...byDate.values()];
}

/**
 * Dates `text` is or can still become: a full date (`friday`, `16 oct`, `in 3
 * days`, a lone day number `16`), or a prefix of one (`tomo`, `in 3 da`, `next fr`).
 */
export function dateCandidates(text: string): Candidate[] {
  // A date pill's own label ("Wed 14 Oct") reads back without its weekday.
  const t = text.trim().replace(/^(?:mon|tue|wed|thu|fri|sat|sun)\s+(?=\d)/i, '');
  if (!t) return [];
  const words = t.split(/[\s,]+/);
  const full = parseDateAt(words, 0, true);
  const out: Candidate[] = [];
  if (full && full.used === words.length) out.push({ pill: datePill(full.date), completion: t });

  const rel = /^in\s+(\d+)(?:\s+([a-zäöüß]*))?$/i.exec(t);
  if (rel) {
    for (const unit of relativeUnits(Number(rel[1]))) {
      const hit = parseDateAt(['in', rel[1], unit], 0);
      if (hit && unit.startsWith((rel[2] ?? '').toLowerCase())) out.push({ pill: datePill(hit.date), completion: `in ${rel[1]} ${unit}` });
    }
  }
  const dir = /^(next|this)\s+([a-z]*)$/i.exec(t);
  if (dir) {
    for (const word of [...WEEKDAY_NAMES, 'week']) {
      const hit = word.startsWith(dir[2].toLowerCase()) ? parseDateAt([dir[1], word], 0) : null;
      if (hit) out.push({ pill: datePill(hit.date), completion: `${dir[1]} ${word}` });
    }
  }
  if (words.length === 1 && /^[a-z]{2,}$/i.test(t)) {
    for (const word of DATE_WORDS) {
      const hit = startsWithCI(word, t) ? parseDateAt([word], 0) : null;
      if (hit) out.push({ pill: datePill(hit.date), completion: word });
    }
  }
  return uniqueDates(out);
}

/** Quick picks when nothing is typed yet: today, tomorrow and the next weekdays. */
export function datePicks(): Candidate[] {
  const out: Candidate[] = [
    { pill: datePill(inDays(0)), completion: 'today' },
    { pill: datePill(inDays(1)), completion: 'tomorrow' },
  ];
  for (let n = 2; n <= 6; n++) {
    const iso = inDays(n);
    out.push({ pill: datePill(iso), completion: WEEKDAY_NAMES[(new Date(`${iso}T00:00:00`).getDay() + 6) % 7] });
  }
  return out;
}

/** Courses `text` abbreviates, best first (`db` -> Databases, `tcs` -> Theoretical CS). */
export function courseCandidates(courses: Course[], text: string, limit = 4): Candidate[] {
  const ranked = text.trim() ? rankCourses(courses, text, 30) : courses.map((course) => ({ course, score: 1 }));
  return ranked.slice(0, limit).map(({ course }) => ({
    pill: coursePill(course),
    completion: startsWithCI(course.name, text.trim()) ? course.name : '',
  }));
}

/** Tasks matching `text` by title (and course), best first. */
export function taskCandidates(
  tasks: Task[],
  text: string,
  courseById: Map<string, Course>,
  accept: (t: Task) => boolean,
  limit = 5
): { task: Task; candidate: Candidate }[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const scored = words.length
    ? tasks.flatMap((task) => {
        if (!accept(task)) return [];
        const score = scoreFields(words, [
          { text: task.title, weight: 3 },
          { text: courseById.get(task.courseId)?.name ?? '', weight: 2 },
        ]);
        return score === null ? [] : [{ task, score }];
      })
    : tasks.filter(accept).map((task) => ({ task, score: -(Date.parse(task.deadline || '9999-12-31') || 0) }));
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ task }) => ({
      task,
      candidate: {
        pill: taskPill(task, courseById.get(task.courseId)?.color),
        completion: startsWithCI(task.title, text.trim()) ? task.title : '',
      },
    }));
}

const TIMER_PICKS = [5, 10, 15, 25, 45, 60];

/**
 * Lengths of time `text` is or can still become (`25` -> 25 min, 25 h, 25 sec;
 * `25 s` -> 25 sec), as text pills of `param` holding the canonical label.
 * Nothing typed: common timer lengths.
 */
export function durationCandidates(param: string, text: string): Candidate[] {
  const t = text.trim();
  const candidate = (ms: number, completion = ''): Candidate => ({ pill: textPill(param, formatDuration(ms)), completion });
  if (!t) return TIMER_PICKS.map((m) => candidate(m * 60_000, formatDuration(m * 60_000)));
  const out: Candidate[] = [];
  const full = parseDurationMs(t);
  if (full !== null) out.push(candidate(full, startsWithCI(formatDuration(full), t) ? formatDuration(full) : ''));
  // A number with a unit still being typed: every unit it can become.
  const m = /^(\d+)\s*([a-z]*)$/i.exec(t);
  if (m) {
    for (const unit of DURATION_UNITS) {
      const ms = Number(m[1]) * unit.ms;
      if (!unit.word.startsWith(m[2].toLowerCase()) || ms === full || parseDurationMs(`${m[1]} ${unit.word}`) === null) continue;
      out.push(candidate(ms, `${m[1]} ${unit.word}`));
    }
  }
  return out;
}

/** "2 days", "by 1 week", "3d" -> number of days; null if it is no duration. */
export function parseDuration(value: string): number | null {
  const m = /^(?:by\s+)?(\d+)\s*(d|days?|w|weeks?)$/i.exec(value.trim());
  return m ? Number(m[1]) * (m[2][0].toLowerCase() === 'w' ? 7 : 1) : null;
}

/** The rest of `completion` after the typed `fragment`, for the gray ghost; '' if it doesn't extend it. */
export function ghostRest(fragment: string, completion: string): string {
  if (!fragment || !completion || completion.length <= fragment.length || !startsWithCI(completion, fragment)) return '';
  return completion.slice(fragment.length);
}
