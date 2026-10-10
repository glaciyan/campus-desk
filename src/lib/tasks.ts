import type { Task } from '../types';
import { uid } from '../seed';

/** A new todo task; every place that creates tasks goes through here. */
export function createTask(fields: Partial<Task> & Pick<Task, 'title'>): Task {
  return {
    id: uid('t'),
    description: '',
    deadline: '',
    status: 'todo',
    courseId: '',
    createdAt: Date.now(),
    ...fields,
  };
}
