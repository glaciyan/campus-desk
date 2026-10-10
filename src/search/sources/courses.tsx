import { scoreFields } from '../score';
import type { SearchSource } from '../types';

/** Filters the board by a course of the active semester. */
export const coursesSource: SearchSource = {
  id: 'courses',
  chip: 'filter',
  title: () => 'Courses',
  search({ tokens, semesters, activeSemesterId, actions }) {
    if (tokens.length === 0) return [];
    const active = semesters.find((s) => s.id === activeSemesterId);
    return (active?.courses ?? [])
      .flatMap((course) => {
        const score = scoreFields(tokens, [{ text: course.name, weight: 3 }]);
        if (score === null) return [];
        return {
          key: course.id,
          score,
          icon: <span className="finder__dot finder__dot--lg" style={{ background: course.color }} />,
          title: course.name,
          subtitle: 'Filter the board by this course',
          onSelect: () => actions.selectCourse(course.id),
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);
  },
  ghosts({ semesters, activeSemesterId }) {
    const active = semesters.find((s) => s.id === activeSemesterId);
    return (active?.courses ?? []).map((c) => ({ text: c.name }));
  },
};
