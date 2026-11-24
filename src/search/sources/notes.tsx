import CoursePill from '../../components/CoursePill';
import Icon from '../../components/Icons';
import { t } from '../../i18n';
import { isUntitled, noteDay } from '../../lib/notes';
import { scoreFields } from '../score';
import type { SearchSource } from '../types';

/** Notes by title only (untitled ones never show); the `notes` command also searches what they say. */
export const notesSource: SearchSource = {
  id: 'notes',
  get chip() {
    return t('chip.open');
  },
  title: () => t('view.notes'),
  search({ words, notes, courseById, actions }) {
    if (words.length === 0) return [];
    return notes
      .flatMap((note) => {
        const score = isUntitled(note) ? null : scoreFields(words, [{ text: note.title, weight: 3 }]);
        if (score === null) return [];
        const course = courseById.get(note.courseId);
        return {
          key: note.id,
          score,
          icon: <Icon name="note" size={15} />,
          title: note.title.trim(),
          subtitle: t('src.noteSub', { day: noteDay(note.updatedAt) }),
          meta: course && (
            <CoursePill color={course.color} className="finder__course">
              {course.name}
            </CoursePill>
          ),
          onSelect: () => actions.openNote(note.id),
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
  },
};
