import { CardView } from '../../components/TaskCard';
import Icon from '../../components/Icons';
import { parseQuickTask } from '../quickTask';
import type { SearchSource } from '../types';

/** `task Title, course date` creates a task; see quickTask.ts for the syntax. */
export const newTaskSource: SearchSource = {
  id: 'new-task',
  title: () => 'Create',
  search({ query, semesters, activeSemesterId, actions }) {
    const courses = semesters.find((s) => s.id === activeSemesterId)?.courses ?? [];
    const task = parseQuickTask(query, courses);
    if (!task) return [];
    const note = task.unmatched ? `no course matches “${task.unmatched}”` : task.course ? '' : 'no course';
    return [
      {
        key: 'create',
        score: 1,
        icon: <Icon name="plus" size={15} />,
        title: `Create task “${task.title}”`,
        preview: (
          <span className="finder__preview">
            <span className="finder__preview-label">
              New task · To do{note && <> · {note}</>}
            </span>
            <CardView
              course={task.course ?? undefined}
              task={{
                id: 'preview',
                title: task.title,
                description: '',
                deadline: task.deadline,
                status: 'todo',
                courseId: task.course?.id ?? '',
                createdAt: 0,
              }}
            />
          </span>
        ),
        onSelect: () =>
          actions.createTask({ title: task.title, courseId: task.course?.id ?? '', deadline: task.deadline }),
      },
    ];
  },
};
