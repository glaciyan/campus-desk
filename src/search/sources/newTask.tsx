import { CardView } from '../../components/TaskCard';
import Icon from '../../components/Icons';
import { createTask } from '../../lib/tasks';
import { parseQuickTask } from '../quickTask';
import type { SearchSource } from '../types';

/** `task Title, course date` creates a task; see quickTask.ts for the syntax. */
const DATE_WORDS = ['today', 'tomorrow', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export const newTaskSource: SearchSource = {
  id: 'new-task',
  ghosts({ query, semesters, activeSemesterId }) {
    const m = /^(new\s+task|task|todo)\s+/i.exec(query);
    if (!m) return [{ text: 'task ', rank: 2 }];
    // After the comma: complete the course (or a date word) being typed.
    const comma = query.lastIndexOf(',');
    if (comma < 0) return [];
    const courses = semesters.find((s) => s.id === activeSemesterId)?.courses ?? [];
    const names = [...courses.map((c) => c.name), ...DATE_WORDS];
    const tail = query.slice(comma + 1).trimStart();
    const out: { text: string }[] = [];
    // Try the whole tail ("Theo" -> "Theoretical CS"), then just its last word.
    for (const frag of new Set([tail, tail.split(/\s+/).pop() ?? ''])) {
      if (!frag) continue;
      for (const name of names) {
        if (name.length > frag.length && name.toLowerCase().startsWith(frag.toLowerCase())) {
          out.push({ text: query.slice(0, query.length - frag.length) + name });
        }
      }
    }
    return out;
  },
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
              task={createTask({
                id: 'preview',
                title: task.title,
                deadline: task.deadline,
                courseId: task.course?.id ?? '',
              })}
            />
          </span>
        ),
        onSelect: () =>
          actions.createTask({ title: task.title, courseId: task.course?.id ?? '', deadline: task.deadline }),
      },
    ];
  },
};
