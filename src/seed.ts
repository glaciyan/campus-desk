import { t } from './i18n';
import type { AppData, Course, Semester, Task } from './types';

/** Course colors in pick order (nextCourseColor, the demo courses): the first
 * picks stay clear of the hues that already mean something on a card (orange
 * Doing Today, amber/red deadlines, green Done). */
export const COURSE_COLORS = [
  '#3b82f6', // blue
  '#a855f7', // violet
  '#ec4899', // pink
  '#06b6d4', // cyan
  '#6366f1', // indigo
  '#f97316', // orange
  '#10b981', // green
  '#eab308', // amber
  '#14b8a6', // teal
  '#ef4444', // red
  '#84cc16', // lime
  '#d946ef', // fuchsia
  '#0ea5e9', // sky
  '#f43f5e', // rose
  '#a16207', // brown
  '#64748b', // slate
];

export function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36)}`;
}

/** First palette color no course uses yet; once all are taken, the least-used one. */
export function nextCourseColor(courses: Course[]): string {
  const counts = new Map<string, number>();
  for (const c of courses) {
    const key = c.color.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let best = COURSE_COLORS[0];
  let bestCount = Infinity;
  for (const color of COURSE_COLORS) {
    const n = counts.get(color) ?? 0;
    if (n < bestCount) {
      best = color;
      bestCount = n;
    }
  }
  return best;
}

export function seed(): AppData {
  const winter: Semester = {
    id: 'sem_ws2526',
    name: t('seed.winter'),
    courses: [
      { id: 'c_anal', name: t('seed.analysis'), color: COURSE_COLORS[0] },
      { id: 'c_prog', name: t('seed.programming'), color: COURSE_COLORS[1] },
      { id: 'c_db', name: t('seed.databases'), color: COURSE_COLORS[2] },
    ],
  };
  const summer: Semester = {
    id: 'sem_ss25',
    name: t('seed.summer'),
    courses: [
      { id: 'c_tcs', name: t('seed.tcs'), color: COURSE_COLORS[3] },
      { id: 'c_stat', name: t('seed.statistics'), color: COURSE_COLORS[4] },
    ],
  };

  const day = (offset: number): string => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  };

  const tasks: Task[] = [
    { id: 't1', title: t('seed.t1.title'), description: t('seed.t1.desc'), deadline: day(-2), status: 'todo', courseId: 'c_anal', createdAt: 1 },
    { id: 't2', title: t('seed.t2.title'), description: t('seed.t2.desc'), deadline: day(1), status: 'in_progress', courseId: 'c_db', createdAt: 2 },
    { id: 't3', title: t('seed.t3.title'), description: t('seed.t3.desc'), deadline: day(6), status: 'todo', courseId: 'c_prog', createdAt: 3 },
    { id: 't4', title: t('seed.t4.title'), description: t('seed.t4.desc'), deadline: day(12), status: 'todo', courseId: 'c_prog', createdAt: 4 },
    { id: 't5', title: t('seed.t5.title'), description: t('seed.t5.desc'), deadline: '', status: 'done', courseId: 'c_db', createdAt: 5 },
    { id: 't7', title: t('seed.t7.title'), description: t('seed.t7.desc'), deadline: '', status: 'backlog', courseId: 'c_anal', createdAt: 7 },
    { id: 't6', title: t('seed.t6.title'), description: t('seed.t6.desc'), deadline: day(-6), status: 'done', courseId: 'c_tcs', createdAt: 6 },
  ];

  return { tasks, semesters: [winter, summer], activeSemesterId: winter.id };
}
