import { t } from './i18n';
import type { AppData, Course, Semester, Task } from './types';

/** Course colors in pick order (nextCourseColor, the demo courses): 16 hues
 * 22.5 degrees apart at one OKLCH lightness (0.665, chroma 0.15; hues near yellow up to
 * 0.10 lighter so they don't turn olive). The first picks are hues no status
 * or deadline uses (orange Doing Today, gold/red deadlines, green Done).
 * The CSS redraws any course color at the theme's lightness (index.css,
 * --course-*), so colors saved from an older palette still match. */
export const COURSE_COLORS = [
  '#9880e7', // violet  292.5
  '#00ab96', // teal    180
  '#cd6cb4', // pink    337.5
  '#00a3cd', // sky     225
  '#708cef', // indigo  270
  '#dd713c', // orange  45
  '#74b749', // green   135
  '#d7ab00', // gold    90
  '#00a8b2', // cyan    202.5
  '#e16968', // red     22.5
  '#b3ba00', // lime    112.5
  '#b674d2', // fuchsia 315
  '#3799ea', // blue    247.5
  '#db6890', // rose    0
  '#1dae6e', // emerald 157.5
  '#e38d00', // amber   67.5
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
