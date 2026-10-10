import type { Course, Link, Semester, Task } from '../types';
import { STATUS_LABELS } from '../types';
import { linkHref, linkTitle, moodleHref } from './links';

export type SearchResult =
  | { kind: 'link'; link: Link; title: string; course?: Course; semester?: Semester; score: number }
  | { kind: 'moodle'; course: Course; semester: Semester; href: string; score: number }
  | { kind: 'course'; course: Course; score: number }
  | { kind: 'task'; task: Task; course?: Course; score: number };

interface Field {
  text: string;
  weight: number;
}

/** 0 = no match. Exact > prefix > word start > substring > loose subsequence. */
function scoreText(text: string, token: string): number {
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
function scoreFields(tokens: string[], fields: Field[]): number | null {
  let total = 0;
  for (const token of tokens) {
    let best = 0;
    for (const f of fields) best = Math.max(best, scoreText(f.text, token) * f.weight);
    if (best === 0) return null;
    total += best;
  }
  return total;
}

export interface SearchInput {
  query: string;
  links: Link[];
  semesters: Semester[];
  activeSemesterId: string;
  /** Tasks of the active semester (plus course-less ones). */
  tasks: Task[];
  courseById: Map<string, Course>;
}

export interface SearchGroups {
  links: SearchResult[];
  courses: SearchResult[];
  tasks: SearchResult[];
}

const LIMITS = { links: 8, courses: 4, tasks: 8 };

/**
 * Links come first (top priority), then courses, then tasks. Links of the
 * active semester and global links outrank those of other semesters. An empty
 * query lists the usable links as a launcher.
 */
export function search(input: SearchInput): SearchGroups {
  const { links, semesters, activeSemesterId, tasks, courseById } = input;
  const tokens = input.query.toLowerCase().split(/\s+/).filter(Boolean);
  const semesterById = new Map(semesters.map((s) => [s.id, s]));
  const active = semesterById.get(activeSemesterId);

  const linkResults: SearchResult[] = [];
  const moodleResults: SearchResult[] = [];
  for (const semester of semesters) {
    const current = semester.id === activeSemesterId;
    for (const course of semester.courses) {
      const href = moodleHref(course);
      if (!href) continue;
      if (tokens.length === 0) {
        if (current) moodleResults.push({ kind: 'moodle', course, semester, href, score: 0 });
        continue;
      }
      const score = scoreFields(tokens, [
        { text: course.name, weight: 3 },
        { text: (course.tags ?? '').replace(/[,\s]+/g, ' '), weight: 2.5 },
        { text: course.moodleId ?? '', weight: 2 },
        { text: 'moodle', weight: 0.5 },
        { text: semester.name, weight: 0.5 },
      ]);
      if (score !== null) {
        moodleResults.push({ kind: 'moodle', course, semester, href, score: current ? score : score / 2 });
      }
    }
  }
  for (const link of links) {
    if (!linkHref(link)) continue;
    const course = courseById.get(link.courseId);
    const semester = link.semesterId ? semesterById.get(link.semesterId) : undefined;
    const current = !link.semesterId || link.semesterId === activeSemesterId;
    const title = linkTitle(link, course);
    if (tokens.length === 0) {
      if (current) linkResults.push({ kind: 'link', link, title, course, semester, score: 0 });
      continue;
    }
    const score = scoreFields(tokens, [
      { text: title, weight: 3 },
      { text: link.tags.replace(/[,\s]+/g, ' '), weight: 2.5 },
      { text: course?.name ?? '', weight: 1.5 },
      { text: link.url, weight: 1 },
      { text: semester?.name ?? '', weight: 0.5 },
    ]);
    if (score !== null) {
      linkResults.push({ kind: 'link', link, title, course, semester, score: current ? score : score / 2 });
    }
  }
  const quickLinks = [...moodleResults, ...linkResults];

  if (tokens.length === 0) {
    return { links: quickLinks.slice(0, 12), courses: [], tasks: [] };
  }

  const courseResults: SearchResult[] = [];
  for (const course of active?.courses ?? []) {
    const score = scoreFields(tokens, [{ text: course.name, weight: 3 }]);
    if (score !== null) courseResults.push({ kind: 'course', course, score });
  }

  const taskResults: SearchResult[] = [];
  for (const task of tasks) {
    const course = courseById.get(task.courseId);
    const score = scoreFields(tokens, [
      { text: task.title, weight: 3 },
      { text: course?.name ?? '', weight: 2 },
      { text: STATUS_LABELS[task.status], weight: 1.5 },
      { text: task.description, weight: 1 },
      { text: task.deadline, weight: 1 },
    ]);
    if (score !== null) taskResults.push({ kind: 'task', task, course, score });
  }

  const byScore = (a: SearchResult, b: SearchResult) => b.score - a.score;
  return {
    links: quickLinks.sort(byScore).slice(0, LIMITS.links),
    courses: courseResults.sort(byScore).slice(0, LIMITS.courses),
    tasks: taskResults.sort(byScore).slice(0, LIMITS.tasks),
  };
}
