import CoursePill from '../../components/CoursePill';
import Icon from '../../components/Icons';
import { t } from '../../i18n';
import { isUntitled, noteDay } from '../../lib/notes';
import { matchAll } from '../match';
import { scoreFields } from '../score';
import type { SearchSource } from '../types';

/** Every word, typos allowed; a loose abbreviation ("dtbs") counts as little. */
function scoreTitle(title: string, query: string, words: string[]): number | null {
  return matchAll(title, query) ?? (scoreFields(words, [{ text: title, weight: 1 }]) === null ? null : 10);
}

/** Notes by title only (untitled ones never show); the `notes` command also searches what they say. */
export const notesSource: SearchSource = {
  id: 'notes',
  get enterLabel() {
    return t('enter.open');
  },
  title: () => t('view.notes'),
  search({ query, words, notes, courseById, actions }) {
    if (words.length === 0) return [];
    return notes
      .flatMap((note) => {
        const score = isUntitled(note) ? null : scoreTitle(note.title, query, words);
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
