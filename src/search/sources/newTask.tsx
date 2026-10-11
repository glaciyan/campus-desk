import { CardView } from '../../components/TaskCard';
import Icon from '../../components/Icons';
import { createTask } from '../../lib/tasks';
import { STATUS_LABELS } from '../../types';
import { dateChip, dateGhosts, findChip, statusGhosts, typingKind } from '../chips';
import { parseQuickTask } from '../quickTask';
import type { Ghost, SearchItem, SearchSource } from '../types';

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** `task Title, course date status` creates a task; see quickTask.ts for the syntax. */
export const newTaskSource: SearchSource = {
  id: 'new-task',
  chip: 'create',
  ghosts({ query, semesters, activeSemesterId }) {
    const m = /^(new\s+task|task|todo)\s+/i.exec(query);
    if (!m) return [{ text: 'task ', rank: 2 }];
    // After the comma: complete the course, date word or status being typed.
    const comma = query.lastIndexOf(',');
    if (comma < 0) return [];
    const courses = semesters.find((s) => s.id === activeSemesterId)?.courses ?? [];
    const tail = query.slice(comma + 1).trimStart();
    // Mid-date ("in 3 da"): the object is known, so only date completions apply.
    if (typingKind(query) === 'date') return dateGhosts(query);
    const out: Ghost[] = [];
    // Courses may have several words: try the whole tail ("Theo" -> "Theoretical CS").
    for (const c of courses) {
      if (tail && c.name.length > tail.length && c.name.toLowerCase().startsWith(tail.toLowerCase())) {
        out.push({
          text: query.slice(0, query.length - tail.length) + c.name,
          inline: { kind: 'course', id: c.id, title: c.name, color: c.color },
        });
      }
    }
    const lastWord = query.split(/[\s,]+/).pop() ?? '';
    for (const c of courses) {
      if (lastWord && c.name.length > lastWord.length && c.name.toLowerCase().startsWith(lastWord.toLowerCase())) {
        out.push({
          text: query.slice(0, query.length - lastWord.length) + c.name,
          inline: { kind: 'course', id: c.id, title: c.name, color: c.color },
        });
      }
    }
    return [...out, ...dateGhosts(query), ...statusGhosts(query)];
  },
  title: () => 'Create',
  search({ query, semesters, activeSemesterId, actions, pinnedCourse, chips }) {
    const courses = semesters.find((s) => s.id === activeSemesterId)?.courses ?? [];
    const task = parseQuickTask(query, courses, pinnedCourse, chips);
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
    const status = task.status ?? 'todo';
    const items: SearchItem[] = [
      {
        key: 'create',
        score: 2,
        icon: <Icon name="plus" size={15} />,
        title: `Create task “${task.title}”`,
        preview: (
          <span className="finder__preview">
            <span className="finder__preview-label">
              New task · {STATUS_LABELS[status]}
              {note && <> · {note}</>}
            </span>
            <CardView
              course={task.course ?? undefined}
              task={createTask({
                id: 'preview',
                title: task.title,
                deadline: task.deadline,
                status,
                courseId: task.course?.id ?? '',
              })}
            />
          </span>
        ),
        onSelect: () =>
          actions.createTask({
            title: task.title,
            courseId: task.course?.id ?? '',
            deadline: task.deadline,
            status,
          }),
      },
    ];

    // A typed date can be turned into a chip, which shows how it was read.
    if (task.deadline && task.dateText && !findChip(chips, 'date')) {
      const pin = dateChip(task.deadline);
      const words = task.dateText.split(' ').map(escapeRe).join('[\\s,]+');
      const swapped = query.replace(new RegExp(`${words}(?![\\s\\S]*${words})`, 'i'), pin.title);
      items.push({
        key: 'date-chip',
        score: 1,
        icon: <Icon name="calendar" size={15} />,
        title: `Date: ${pin.title}`,
        subtitle: `Show “${task.dateText}” as a date chip`,
        complete: `${swapped} `,
        inline: pin,
        chip: 'choose',
        onSelect: () => {},
      });
    }
    return items;
  },
};
