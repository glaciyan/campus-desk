import { t } from '../../i18n';
import { scoreFields } from '../score';
import { coursePill, pill, text } from '../tokens';
import type { SearchSource } from '../types';
import Dot from '../../components/Dot';

/** A course of the active semester; choosing it pins it as the scope (like `@course`). */
export const coursesSource: SearchSource = {
  id: 'courses',
  get chip() {
    return t('chip.scope');
  },
  hideWhenScoped: true,
  title: () => t('src.courses'),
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
          icon: <Dot size="lg" color={course.color} />,
          title: course.name,
          subtitle: t('src.scopeSub'),
          fill: [pill(coursePill(course)), text(' ')],
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);
  },
};
