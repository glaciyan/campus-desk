import { getLang } from '../i18n';
import { inDays, parseDateAt, relativeUnits } from '../lib/dateParse';
import { durationUnits, formatDuration, parseDurationMs } from '../lib/duration';
import type { Course, Task } from '../types';
import { bestCourse, rankCourses, scoreFields } from './score';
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

/** Weekday names and the words around dates in the UI language, for completions (parsing accepts both languages). */
const WORDS = {
  en: {
    weekdays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
    today: 'today',
    tomorrow: 'tomorrow',
    week: 'week',
  },
  de: {
    weekdays: ['montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag', 'sonntag'],
    today: 'heute',
    tomorrow: 'morgen',
    week: 'woche',
  },
};
const vocab = () => WORDS[getLang()];
const dateWords = () => [vocab().today, vocab().tomorrow, ...vocab().weekdays];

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
  // A date pill's own label ("Wed 14 Oct", "Mi., 14. Okt.") reads back without its weekday.
  const t = text.trim().replace(/^(?:mon|tue|wed|thu|fri|sat|sun|mo|di|mi|do|fr|sa|so)\.?,?\s+(?=\d)/i, '');
  if (!t) return [];
  const parts = t.split(/[\s,]+/);
  const full = parseDateAt(parts, 0, true);
  const out: Candidate[] = [];
  if (full && full.used === parts.length) out.push({ pill: datePill(full.date), completion: t });

  const rel = /^in\s+(\d+)(?:\s+([a-zäöüß]*))?$/i.exec(t);
  if (rel) {
    for (const unit of relativeUnits(Number(rel[1]))) {
      const hit = parseDateAt(['in', rel[1], unit], 0);
      if (hit && unit.startsWith((rel[2] ?? '').toLowerCase())) out.push({ pill: datePill(hit.date), completion: `in ${rel[1]} ${unit}` });
    }
  }
  const dir = /^(next|this|nächsten|nächster|nächste|diesen|kommenden)\s+([a-zäöü]*)$/i.exec(t);
  if (dir) {
    for (const word of [...vocab().weekdays, vocab().week]) {
      const hit = word.startsWith(dir[2].toLowerCase()) ? parseDateAt([dir[1], word], 0) : null;
      if (hit) out.push({ pill: datePill(hit.date), completion: `${dir[1]} ${word}` });
    }
  }
  if (parts.length === 1 && /^[a-zäöü]{2,}$/i.test(t)) {
    for (const word of dateWords()) {
      const hit = startsWithCI(word, t) ? parseDateAt([word], 0) : null;
      if (hit) out.push({ pill: datePill(hit.date), completion: word });
    }
  }
  return uniqueDates(out);
}

/** Quick picks when nothing is typed yet: today, tomorrow and the next weekdays. */
export function datePicks(): Candidate[] {
  const out: Candidate[] = [
    { pill: datePill(inDays(0)), completion: vocab().today },
    { pill: datePill(inDays(1)), completion: vocab().tomorrow },
  ];
  for (let n = 2; n <= 6; n++) {
    const iso = inDays(n);
    out.push({ pill: datePill(iso), completion: vocab().weekdays[(new Date(`${iso}T00:00:00`).getDay() + 6) % 7] });
  }
  return out;
}

/** A course match sure enough to be taken unasked (see scoreCourseName; the import uses the same limit). */
const STRONG_COURSE = 65;

/** Courses `text` abbreviates, best first (`db` -> Databases, `tcs` -> Theoretical CS). */
export function courseCandidates(courses: Course[], text: string, limit = 4): Candidate[] {
  const ranked = text.trim() ? rankCourses(courses, text, 30) : courses.map((course) => ({ course, score: 1 }));
  return ranked.slice(0, limit).map(({ course }) => ({
    pill: coursePill(course),
    completion: startsWithCI(course.name, text.trim()) ? course.name : '',
  }));
}

/**
 * A fragment that is a course, a title or both (the `note` command's first
 * slot). `@` names a course: the best-matching leading words are the course,
 * what follows the title (`@databases Lecture 3`). Without `@` the whole
 * fragment must match a course strongly (its start, a word start or its
 * initials), else all of it is the title. `fragment` is what names the course
 * ('' = none, also when `@` matches nothing: see `unknown`).
 */
export function splitCourse(courses: Course[], value: string): { course: Course | null; fragment: string; title: string; unknown: boolean } {
  const typed = value.trim();
  if (!typed.startsWith('@')) {
    const course = bestCourse(courses, typed, STRONG_COURSE);
    return course ? { course, fragment: typed, title: '', unknown: false } : { course: null, fragment: '', title: typed, unknown: false };
  }
  const words = typed.slice(1).trim().split(/\s+/).filter(Boolean);
  let best: { course: Course; score: number; used: number } | null = null;
  for (let used = 1; used <= words.length; used++) {
    const [top] = rankCourses(courses, words.slice(0, used).join(' '), 30);
    if (top && top.score >= (best?.score ?? 0)) best = { ...top, used };
  }
  if (!best) return { course: null, fragment: words.join(' '), title: '', unknown: words.length > 0 };
  // "lin alg" abbreviates "Linear Algebra" word by word: each further word that starts the next one is still the course.
  const names = best.course.name.toLowerCase().split(/\s+/);
  const starts = (i: number) => !!words[i] && !!names[i]?.startsWith(words[i].toLowerCase());
  if (words.slice(0, best.used).every((_, i) => starts(i))) while (starts(best.used)) best.used++;
  return { course: best.course, fragment: words.slice(0, best.used).join(' '), title: words.slice(best.used).join(' '), unknown: false };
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
    for (const unit of durationUnits()) {
      const ms = Number(m[1]) * unit.ms;
      if (!unit.word.startsWith(m[2].toLowerCase()) || ms === full || parseDurationMs(`${m[1]} ${unit.word}`) === null) continue;
      out.push(candidate(ms, `${m[1]} ${unit.word}`));
    }
  }
  return out;
}

/** "2 days", "by 1 week", "um 2 Tage", "3d" -> number of days; null if it is no duration. */
export function parseDuration(value: string): number | null {
  const m = /^(?:by\s+|um\s+)?(\d+)\s*(d|days?|tage?n?|w|weeks?|wochen?)$/i.exec(value.trim());
  return m ? Number(m[1]) * (m[2][0].toLowerCase() === 'w' ? 7 : 1) : null;
}

/** The rest of `completion` after the typed `fragment`, for the gray ghost; '' if it doesn't extend it. */
export function ghostRest(fragment: string, completion: string): string {
  if (!fragment || !completion || completion.length <= fragment.length || !startsWithCI(completion, fragment)) return '';
  return completion.slice(fragment.length);
}
