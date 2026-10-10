export type Status = 'todo' | 'in_progress' | 'done' | 'old';

export type Course = {
  id: string;
  name: string;
  color: string;
};

export type Semester = {
  id: string;
  name: string;
  courses: Course[];
};

export type Task = {
  id: string;
  title: string;
  description: string;
  deadline: string; // '' if none, format yyyy-mm-dd
  status: Status;
  courseId: string;
  createdAt: number;
};

export type AppData = {
  tasks: Task[];
  semesters: Semester[];
  activeSemesterId: string;
};

export const STATUSES: Status[] = ['todo', 'in_progress', 'done', 'old'];

export const STATUS_LABELS: Record<Status, string> = {
  todo: 'To do',
  in_progress: 'Doing Today',
  done: 'Done',
  old: 'Old',
};

export const STATUS_COLORS: Record<Status, string> = {
  todo: '#9a9aa5',
  in_progress: '#d97706',
  done: '#067647',
  old: '#8b8b98',
};

export type View = 'kanban' | 'table' | 'calendar';
