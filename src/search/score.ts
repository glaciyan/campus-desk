/** Fuzzy scoring shared by the search sources, quick-add and task import. */

import type { Course } from '../types';

export interface Field {
  text: string;
  weight: number;
}

/** 0 = no match. Exact > prefix > word start > substring > loose subsequence. */
export function scoreText(text: string, token: string): number {
  if (!text) return 0;
  const t = text.toLowerCase();
  if (t === token) return 100;
  if (t.startsWith(token)) return 80;
  const at = t.indexOf(token);
  if (at > 0) return /[^a-z0-9]/.test(t[at - 1]) ? 60 : 40;
  if (token.length >= 3) {
    let from = 0;
    for (const ch of token) {
      from = t.indexOf(ch, from) + 1;
      if (from === 0) return 0;
    }
    return 12;
  }
  return 0;
}

/** Every token must hit some field; the best field per token counts. */
export function scoreFields(tokens: string[], fields: Field[]): number | null {
  let total = 0;
  for (const token of tokens) {
    let best = 0;
    for (const f of fields) best = Math.max(best, scoreText(f.text, token) * f.weight);
    if (best === 0) return null;
    total += best;
  }
  return total;
}

/**
 * How well `query` abbreviates a course name; 0 = no match. Exact 100 >
 * prefix 80 > word start 70 > initials 65 > substring 50 > loose subsequence 30
 * ("db" -> "DataBases").
 */
export function scoreCourseName(name: string, query: string): number {
  const n = name.toLowerCase();
  const raw = query.toLowerCase().trim();
  const q = raw.replace(/\s+/g, '');
  if (!q) return 0;
  const compact = n.replace(/\s+/g, '');
  if (compact === q) return 100;
  if (compact.startsWith(q)) return 80;
  const words = n.split(/[^a-z0-9äöüß]+/).filter(Boolean);
  if (words.some((w) => w.startsWith(raw))) return 70;
  if (words.map((w) => w[0]).join('').startsWith(q)) return 65;
  if (compact.includes(q)) return 50;
  if (q.length >= 2 && compact[0] === q[0]) {
    let from = 0;
    for (const ch of q) {
      from = compact.indexOf(ch, from) + 1;
      if (from === 0) return 0;
    }
    return 30;
  }
  return 0;
}

/** Courses scoring at least `minScore` for `query`, best first. */
export function rankCourses(courses: Course[], query: string, minScore = 1): { course: Course; score: number }[] {
  return courses
    .map((course) => ({ course, score: scoreCourseName(course.name, query) }))
    .filter((r) => r.score >= minScore)
    .sort((a, b) => b.score - a.score);
}

/** Best course for an abbreviation, or null if none scores at least `minScore`. */
export function bestCourse(courses: Course[], query: string, minScore = 1): Course | null {
  return rankCourses(courses, query, minScore)[0]?.course ?? null;
}
