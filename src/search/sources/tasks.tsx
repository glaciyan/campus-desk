import { t } from '../../i18n';
import { STATUS_LABELS } from '../../types';
import { scoreFields } from '../score';
import { statusDot } from '../commands/shared';
import { isCountQuery } from './counts';
import type { SearchSource } from '../types';
import CoursePill from '../../components/CoursePill';

export const tasksSource: SearchSource = {
  id: 'tasks',
  get chip() {
    return t('chip.edit');
  },
  title: () => t('src.tasks'),
  search(ctx) {
    const { words, tasks, courseById, actions } = ctx;
    if (words.length === 0 || isCountQuery(ctx)) return [];
    return tasks
      .flatMap((task) => {
        const course = courseById.get(task.courseId);
        const score = scoreFields(words, [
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
          icon: statusDot(task),
          title: task.title,
          subtitle: task.deadline ? t('src.taskSub', { status: STATUS_LABELS[task.status], date: task.deadline }) : STATUS_LABELS[task.status],
          meta: course && (
            <CoursePill color={course.color} className="finder__course">
              {course.name}
            </CoursePill>
          ),
          onSelect: () => actions.openTask(task),
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);
  },
};
