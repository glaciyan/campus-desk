import { courseCandidates, ghostRest } from '../args';
import { pill, text } from '../tokens';
import type { SearchSource } from '../types';

/**
 * `@databases` offers courses; choosing one puts it as a pill at the start of
 * the bar. Everything typed afterwards is scoped to that course (see
 * SearchContext.scope), and `task Title` creates the task in it.
 */
export const coursePinSource: SearchSource = {
  id: 'course-pin',
  chip: 'scope',
  title: () => 'Scope to course',
  search({ query, courses }) {
    const m = /^@\s*(.*)$/.exec(query.trim());
    if (!m) return [];
    return courseCandidates(courses, m[1], 6).map((c, i) => ({
      key: c.pill.id,
      score: 6 - i,
      icon: <span className="finder__dot finder__dot--lg" style={{ background: c.pill.color }} />,
      title: c.pill.label,
      subtitle: 'Search and add tasks within this course',
      ghost: ghostRest(m[1], c.completion),
      fill: [pill(c.pill), text(' ')],
    }));
  },
};
