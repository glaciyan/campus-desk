import type { CSSProperties } from 'react';
import { linkHref, linkTitle, moodleHref, openUrl } from '../../lib/links';
import Icon from '../../components/Icons';
import { scoreFields } from '../score';
import type { SearchItem, SearchSource } from '../types';

/**
 * Quick links and Moodle courses. With an empty query this is the launcher:
 * everything usable in the active semester, unscored.
 */
export const linksSource: SearchSource = {
  id: 'links',
  chip: 'open',
  title: ({ tokens }) => (tokens.length ? 'Links' : 'Quick links'),
  search({ tokens, links, semesters, activeSemesterId, courseById }) {
    const semesterById = new Map(semesters.map((s) => [s.id, s]));
    const launcher = tokens.length === 0;
    const moodle: SearchItem[] = [];
    const other: SearchItem[] = [];

    for (const semester of semesters) {
      const current = semester.id === activeSemesterId;
      for (const course of semester.courses) {
        const href = moodleHref(course);
        if (!href || (launcher && !current)) continue;
        const score = launcher
          ? 0
          : scoreFields(tokens, [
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
          subtitle: `Moodle · ${course.moodleId}`,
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
        : scoreFields(tokens, [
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
              <span
                className="card__course finder__course"
                style={{ '--course-color': course.color } as CSSProperties}
              >
                {course.name}
              </span>
            )}
            {semester && <span className="finder__tag">{semester.name}</span>}
            {!link.semesterId && <span className="finder__tag">Global</span>}
          </>
        ),
        onSelect: () => openUrl(href),
      });
    }

    const items = [...moodle, ...other];
    return launcher ? items.slice(0, 12) : items.sort((a, b) => b.score - a.score).slice(0, 8);
  },
  ghosts({ links }) {
    return links.filter((l) => l.title.trim()).map((l) => ({ text: l.title.trim() }));
  },
};
