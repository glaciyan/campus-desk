import { t } from '../../i18n';
import { linkHref, linkTitle, moodleHref, openUrl } from '../../lib/links';
import Icon from '../../components/Icons';
import { scoreFields } from '../score';
import type { SearchItem, SearchSource } from '../types';
import CoursePill from '../../components/CoursePill';

/**
 * Quick links and Moodle courses. With an empty query this is the launcher:
 * everything usable in the active semester, unscored.
 */
export const linksSource: SearchSource = {
  id: 'links',
  get chip() {
    return t('chip.open');
  },
  title: ({ words }) => (words.length ? t('src.links') : t('src.quickLinks')),
  search({ words, links, semesters, activeSemesterId, courseById }) {
    const semesterById = new Map(semesters.map((s) => [s.id, s]));
    const launcher = words.length === 0;
    const moodle: SearchItem[] = [];
    const other: SearchItem[] = [];

    for (const semester of semesters) {
      const current = semester.id === activeSemesterId;
      for (const course of semester.courses) {
        const href = moodleHref(course);
        if (!href || (launcher && !current)) continue;
        const score = launcher
          ? 0
          : scoreFields(words, [
              { text: course.name, weight: 3 },
              { text: (course.tags ?? '').replace(/[,\s]+/g, ' '), weight: 2.5 },
              { text: course.moodleId ?? '', weight: 2 },
              { text: 'moodle', weight: 0.5 },
              { text: semester.name, weight: 0.5 },
            ]);
        if (score === null) continue;
        moodle.push({
          key: `moodle-${course.id}`,
          score: current ? score : score / 2,
          icon: <Icon name="book" size={15} />,
          iconClass: 'finder__icon--moodle',
          title: course.name,
          subtitle: t('src.moodle', { id: course.moodleId ?? '' }),
          meta: <span className="finder__tag">{semester.name}</span>,
          onSelect: () => openUrl(href),
        });
      }
    }

    for (const link of links) {
      const href = linkHref(link);
      if (!href) continue;
      const course = courseById.get(link.courseId);
      const semester = link.semesterId ? semesterById.get(link.semesterId) : undefined;
      const current = !link.semesterId || link.semesterId === activeSemesterId;
      if (launcher && !current) continue;
      const title = linkTitle(link, course);
      const score = launcher
        ? 0
        : scoreFields(words, [
            { text: title, weight: 3 },
            { text: link.tags.replace(/[,\s]+/g, ' '), weight: 2.5 },
            { text: course?.name ?? '', weight: 1.5 },
            { text: link.url, weight: 1 },
            { text: semester?.name ?? '', weight: 0.5 },
          ]);
      if (score === null) continue;
      other.push({
        key: `link-${link.id}`,
        score: current ? score : score / 2,
        icon: <Icon name={link.semesterId ? 'link' : 'globe'} size={15} />,
        iconClass: 'finder__icon--link',
        title,
        subtitle: href.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''),
        meta: (
          <>
            {course && (
              <CoursePill color={course.color} className="finder__course">
                {course.name}
              </CoursePill>
            )}
            {semester && <span className="finder__tag">{semester.name}</span>}
            {!link.semesterId && <span className="finder__tag">{t('src.global')}</span>}
          </>
        ),
        onSelect: () => openUrl(href),
      });
    }

    const items = [...moodle, ...other];
    return launcher ? items.slice(0, 12) : items.sort((a, b) => b.score - a.score).slice(0, 8);
  },
};
