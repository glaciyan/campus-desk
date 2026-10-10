import { CardView } from '../../components/TaskCard';
import Icon from '../../components/Icons';
import { createTask } from '../../lib/tasks';
import { parseQuickTask } from '../quickTask';
import type { Ghost, InlinePin, SearchItem, SearchSource } from '../types';

/** `task Title, course date` creates a task; see quickTask.ts for the syntax. */
const DATE_WORDS = ['today', 'tomorrow', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export const newTaskSource: SearchSource = {
  id: 'new-task',
  chip: 'create',
  ghosts({ query, semesters, activeSemesterId }) {
    const m = /^(new\s+task|task|todo)\s+/i.exec(query);
    if (!m) return [{ text: 'task ', rank: 2 }];
    // After the comma: complete the course (or a date word) being typed.
    const comma = query.lastIndexOf(',');
    if (comma < 0) return [];
    const courses = semesters.find((s) => s.id === activeSemesterId)?.courses ?? [];
    const names: { name: string; inline?: InlinePin }[] = [
      ...courses.map((c) => ({ name: c.name, inline: { kind: 'course' as const, id: c.id, title: c.name, color: c.color } })),
      ...DATE_WORDS.map((name) => ({ name })),
    ];
    const tail = query.slice(comma + 1).trimStart();
    const out: Ghost[] = [];
    // Try the whole tail ("Theo" -> "Theoretical CS"), then just its last word.
    for (const frag of new Set([tail, tail.split(/\s+/).pop() ?? ''])) {
      if (!frag) continue;
      for (const { name, inline } of names) {
        if (name.length > frag.length && name.toLowerCase().startsWith(frag.toLowerCase())) {
          out.push({ text: query.slice(0, query.length - frag.length) + name, inline });
        }
      }
    }
    return out;
  },
  title: () => 'Create',
  search({ query, semesters, activeSemesterId, actions, pinnedCourse, inlineCourse }) {
    const courses = semesters.find((s) => s.id === activeSemesterId)?.courses ?? [];
    const task = parseQuickTask(query, courses, pinnedCourse, inlineCourse);
    if (!task) return [];

    // Course text that is not a chip yet: choosing one is required to go on.
    if (task.suggestions.length > 0) {
      const before = query.slice(0, query.lastIndexOf(',') + 1);
      return task.suggestions.map((course, i) => ({
        key: `set-${course.id}`,
        score: task.suggestions.length - i,
        icon: <span className="finder__dot finder__dot--lg" style={{ background: course.color }} />,
        title: `Course: ${course.name}`,
        subtitle: `Choose the course for “${task.title}”`,
        complete: `${before} ${course.name}${task.dateText ? ` ${task.dateText}` : ''} `,
        inline: { kind: 'course' as const, id: course.id, title: course.name, color: course.color },
        chip: 'choose',
        onSelect: () => {},
      }));
    }

    const note = task.unmatched ? `no course matches “${task.unmatched}”` : task.course ? '' : 'no course';
    const item: SearchItem = {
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
    };
    return [item];
  },
};
