import { scoreFields } from '../score';
import { coursePill, pill, text } from '../tokens';
import type { SearchSource } from '../types';

/** A course of the active semester; choosing it pins it as the scope (like `@course`). */
export const coursesSource: SearchSource = {
  id: 'courses',
  chip: 'scope',
  hideWhenScoped: true,
  title: () => 'Courses',
  search({ words, semesters, activeSemesterId }) {
    if (words.length === 0) return [];
    const active = semesters.find((s) => s.id === activeSemesterId);
    return (active?.courses ?? [])
      .flatMap((course) => {
        const score = scoreFields(words, [{ text: course.name, weight: 3 }]);
        if (score === null) return [];
        return {
          key: course.id,
          score,
          icon: <span className="finder__dot finder__dot--lg" style={{ background: course.color }} />,
          title: course.name,
          subtitle: 'Search and add tasks within this course',
          fill: [pill(coursePill(course)), text(' ')],
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);
  },
};
