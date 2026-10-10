import Icon from '../../components/Icons';
import { rankCourses } from '../score';
import type { SearchSource } from '../types';

/**
 * `@databases` offers courses; choosing one pins it as a chip in the bar.
 * Everything typed afterwards is scoped to that course (see SearchContext.pinnedCourse),
 * and `task Title` creates the task in it.
 */
export const coursePinSource: SearchSource = {
  id: 'course-pin',
  chip: 'choose',
  title: () => 'Scope to course',
  search({ query, semesters, activeSemesterId }) {
    const m = /^@\s*(.*)$/.exec(query.trim());
    if (!m) return [];
    const courses = semesters.find((s) => s.id === activeSemesterId)?.courses ?? [];
    const ranked = m[1] ? rankCourses(courses, m[1], 30) : courses.map((course) => ({ course, score: 1 }));
    return ranked.slice(0, 6).map(({ course, score }) => ({
      key: course.id,
      score,
      icon: <span className="finder__dot finder__dot--lg" style={{ background: course.color }} />,
      title: course.name,
      subtitle: 'Search and add tasks within this course',
      meta: <Icon name="corner-down-left" size={13} />,
      complete: '',
      pinCourse: { id: course.id, title: course.name, color: course.color },
      onSelect: () => {},
    }));
  },
  ghosts({ query, semesters, activeSemesterId }) {
    if (!query.startsWith('@')) return [];
    const courses = semesters.find((s) => s.id === activeSemesterId)?.courses ?? [];
    return courses.map((c) => ({ text: `@${c.name}` }));
  },
};
