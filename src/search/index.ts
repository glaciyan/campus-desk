import { useMemo } from 'react';
import { commandsSource } from './sources/commands';
import { dateMathSource } from './sources/dateMath';
import { findChip } from './chips';
import { calculatorSource } from './sources/calculator';
import { countsSource } from './sources/counts';
import { coursePinSource } from './sources/coursePin';
import { coursesSource } from './sources/courses';
import { helpSource, HELP_QUERY } from './sources/help';
import { linksSource } from './sources/links';
import { newTaskSource } from './sources/newTask';
import { mensaSource } from './sources/mensa';
import { taskActionsSource } from './sources/taskActions';
import { tasksSource } from './sources/tasks';
import type { Ghost, InlinePin, SearchContext, SearchItem, SearchSource } from './types';

export type { CoursePin, Ghost, InlinePin, SearchActions, SearchAppState, SearchContext, SearchItem, SearchSource } from './types';

/**
 * Groups appear in this order. The quick-add action comes first, then links come first (top priority), then courses,
 * tasks and the Mensa.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SOURCES: SearchSource<any>[] = [
  helpSource,
  calculatorSource,
  dateMathSource,
  countsSource,
  coursePinSource,
  newTaskSource,
  taskActionsSource,
  linksSource,
  coursesSource,
  commandsSource,
  tasksSource,
  mensaSource,
];

export interface SearchGroup {
  id: string;
  title: string;
  items: (SearchItem & { id: string })[];
}

export interface SearchResult {
  groups: SearchGroup[];
  /** Best completion of the query ('' if none). */
  ghost: string;
  /** Set when accepting the ghost should turn a name into an inline chip. */
  ghostInline: InlinePin | null;
  /** Query text after accepting the ghost (differs from `ghost` for date chips). */
  ghostInsert: string;
  /** Inline quick answer, or null. */
  answer: string | null;
}

/** First ghost (lowest rank, then source order) that strictly extends the query. */
function pickGhost(candidates: Ghost[], query: string): Ghost | null {
  const q = query.toLowerCase();
  let best: Ghost | null = null;
  for (const g of candidates) {
    if (g.text.length <= query.length || !g.text.toLowerCase().startsWith(q)) continue;
    if (!best || (g.rank ?? 1) < (best.rank ?? 1)) best = g;
  }
  return best;
}

export function tokenize(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/**
 * Runs every source. `active` (panel open) lets sources load data lazily.
 * SOURCES is a constant, so the hooks inside it run in a stable order.
 */
export type SearchInput = Omit<SearchContext, 'tokens' | 'query' | 'pinnedCourse' | 'inlineCourse' | 'inlineTask'> & {
  pinnedCourseId: string | null;
};

export function useSearch(ctx: SearchInput, query: string, active: boolean): SearchResult {
  const data = SOURCES.map((s) => s.useData?.(active));
  const { links, semesters, activeSemesterId, tasks, courseById, actions, app, pinnedCourseId, chips } = ctx;
  return useMemo(() => {
    const pinnedCourse = (pinnedCourseId && courseById.get(pinnedCourseId)) || null;
    // A course chip narrows what every source sees to that course.
    const full: SearchContext = {
      query,
      tokens: tokenize(query),
      links: pinnedCourse ? links.filter((l) => l.courseId === pinnedCourse.id) : links,
      semesters: pinnedCourse
        ? semesters.map((s) => ({ ...s, courses: s.courses.filter((c) => c.id === pinnedCourse.id) }))
        : semesters,
      activeSemesterId,
      tasks: pinnedCourse ? tasks.filter((t) => t.courseId === pinnedCourse.id) : tasks,
      courseById,
      actions,
      app,
      pinnedCourse,
      chips,
      inlineCourse: courseById.get(findChip(chips, 'course')?.id ?? '') ?? null,
      inlineTask: tasks.find((t) => t.id === findChip(chips, 'task')?.id) ?? null,
    };
    // `?` shows only the help topics; otherwise a course chip hides sources with nothing course-specific.
    const helping = HELP_QUERY.test(query);
    const active = SOURCES.map((source) => (helping ? source === helpSource : !(pinnedCourse && source.hideWhenScoped)));
    const groups = SOURCES.flatMap((source, i) =>
      active[i]
        ? [
            {
              id: source.id,
              title: source.title(full),
              items: source
                .search(full, data[i])
                .map((item) => ({ ...item, chip: item.chip ?? source.chip, id: `${source.id}:${item.key}` })),
            },
          ]
        : []
    ).filter((g) => g.items.length > 0);
    const answer = SOURCES.reduce<string | null>((found, source, i) => found ?? (active[i] ? source.answer?.(full) : null) ?? null, null);
    const picked =
      answer || !query.trim()
        ? null
        : pickGhost(SOURCES.flatMap((source, i) => (active[i] ? source.ghosts?.(full) ?? [] : [])), query);
    return { groups, ghost: picked?.text ?? '', ghostInline: picked?.inline ?? null, ghostInsert: picked?.insert ?? picked?.text ?? '', answer };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, links, semesters, activeSemesterId, tasks, courseById, actions, app, pinnedCourseId, chips, ...data]);
}
