import type { CSSProperties } from 'react';
import { STATUS_LABELS } from '../../types';
import { scoreFields } from '../score';
import { isCountQuery } from './counts';
import type { SearchSource } from '../types';

export const tasksSource: SearchSource = {
  id: 'tasks',
  chip: 'edit',
  title: () => 'Tasks',
  search(ctx) {
    const { tokens, tasks, courseById, actions } = ctx;
    if (tokens.length === 0 || isCountQuery(ctx)) return [];
    return tasks
      .flatMap((task) => {
        const course = courseById.get(task.courseId);
        const score = scoreFields(tokens, [
          { text: task.title, weight: 3 },
          { text: course?.name ?? '', weight: 2 },
          { text: STATUS_LABELS[task.status], weight: 1.5 },
          { text: task.description, weight: 1 },
          { text: task.deadline, weight: 1 },
        ]);
        if (score === null) return [];
        return {
          key: task.id,
          score,
          icon: <span className="finder__dot finder__dot--lg" style={{ background: `var(--status-${task.status})` }} />,
          title: task.title,
          subtitle: `${STATUS_LABELS[task.status]}${task.deadline ? ` · due ${task.deadline}` : ''}`,
          meta: course && (
            <span
              className="card__course finder__course"
              style={{ '--course-color': course.color } as CSSProperties}
            >
              {course.name}
            </span>
          ),
          onSelect: () => actions.openTask(task),
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);
  },
  ghosts({ tasks }) {
    return tasks.map((t) => ({ text: t.title }));
  },
};
