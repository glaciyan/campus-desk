import type { MensaDay, MensaDish } from '../../shared/mensa';
import type { Course, Link, Semester, Task } from '../types';
import { STATUS_LABELS } from '../types';
import { linkHref, linkTitle, moodleHref } from './links';
import { searchMensa } from './mensaSearch';
import { scoreFields } from './searchScore';

export type SearchResult =
  | { kind: 'link'; link: Link; title: string; course?: Course; semester?: Semester; score: number }
  | { kind: 'moodle'; course: Course; semester: Semester; href: string; score: number }
  | { kind: 'course'; course: Course; score: number }
  | { kind: 'task'; task: Task; course?: Course; score: number }
  | { kind: 'mensa'; dish: MensaDish; date: string; key: string; score: number };

export interface SearchInput {
  query: string;
  links: Link[];
  semesters: Semester[];
  activeSemesterId: string;
  /** Tasks of the active semester (plus course-less ones). */
  tasks: Task[];
  courseById: Map<string, Course>;
  /** All Mensa days in the feed; omitted until the menu has been loaded. */
  mensaDays?: MensaDay[];
}

export interface SearchGroups {
  links: SearchResult[];
  courses: SearchResult[];
  tasks: SearchResult[];
  mensa: SearchResult[];
}

const LIMITS = { links: 8, courses: 4, tasks: 8, mensa: 5, mensaDay: 12 };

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
    return { links: quickLinks.slice(0, 12), courses: [], tasks: [], mensa: [] };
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

  const mensa = searchMensa(tokens, input.mensaDays ?? []);

  const byScore = (a: SearchResult, b: SearchResult) => b.score - a.score;
  return {
    links: quickLinks.sort(byScore).slice(0, LIMITS.links),
    courses: courseResults.sort(byScore).slice(0, LIMITS.courses),
    tasks: taskResults.sort(byScore).slice(0, LIMITS.tasks),
    mensa: mensa.hits.slice(0, mensa.listing ? LIMITS.mensaDay : LIMITS.mensa).map((hit) => ({
      kind: 'mensa' as const,
      ...hit,
    })),
  };
}
