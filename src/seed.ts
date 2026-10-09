import type { AppData, Course, Semester, Task } from './types';

export const COURSE_COLORS = [
  '#f97316',
  '#3b82f6',
  '#a855f7',
  '#10b981',
  '#eab308',
  '#ec4899',
  '#06b6d4',
];

export function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36)}`;
}

export function nextCourseColor(courses: Course[]): string {
  const used = new Set(courses.map((c) => c.color));
  return (
    COURSE_COLORS.find((c) => !used.has(c)) ??
    COURSE_COLORS[courses.length % COURSE_COLORS.length]
  );
}

export function seed(): AppData {
  const winter: Semester = {
    id: 'sem_ws2526',
    name: 'Winter 2025/26',
    courses: [
      { id: 'c_anal', name: 'Analysis', color: COURSE_COLORS[0] },
      { id: 'c_prog', name: 'Programming', color: COURSE_COLORS[1] },
      { id: 'c_db', name: 'Databases', color: COURSE_COLORS[2] },
    ],
  };
  const summer: Semester = {
    id: 'sem_ss25',
    name: 'Summer 2025',
    courses: [
      { id: 'c_tcs', name: 'Theoretical CS', color: COURSE_COLORS[3] },
      { id: 'c_stat', name: 'Statistics', color: COURSE_COLORS[4] },
    ],
  };

  const day = (offset: number): string => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  };

  const tasks: Task[] = [
    { id: 't1', title: 'Problem set 4', description: 'Exercises 1-7, chapter 4', deadline: day(-2), status: 'todo', courseId: 'c_anal', createdAt: 1 },
    { id: 't2', title: 'Implement B-tree', description: 'Insert and delete with rebalancing', deadline: day(1), status: 'in_progress', courseId: 'c_db', createdAt: 2 },
    { id: 't3', title: 'Read chapter 5', description: 'OOP and design patterns', deadline: day(6), status: 'todo', courseId: 'c_prog', createdAt: 3 },
    { id: 't4', title: 'Prepare tutorial', description: 'Slides for week 7', deadline: day(12), status: 'todo', courseId: 'c_prog', createdAt: 4 },
    { id: 't5', title: 'ER model assignment', description: 'Library database schema', deadline: '', status: 'done', courseId: 'c_db', createdAt: 5 },
    { id: 't6', title: 'Set theory recap', description: 'Proof techniques', deadline: day(-6), status: 'done', courseId: 'c_tcs', createdAt: 6 },
  ];

  return { tasks, semesters: [winter, summer], activeSemesterId: winter.id };
}
