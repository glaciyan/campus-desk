import { useMemo } from 'react';
import { commandsSource } from './sources/commands';
import { calculatorSource } from './sources/calculator';
import { coursesSource } from './sources/courses';
import { linksSource } from './sources/links';
import { newTaskSource } from './sources/newTask';
import { mensaSource } from './sources/mensa';
import { taskActionsSource } from './sources/taskActions';
import { tasksSource } from './sources/tasks';
import type { Ghost, SearchContext, SearchItem, SearchSource } from './types';

export type { Ghost, SearchActions, SearchAppState, SearchContext, SearchItem, SearchSource } from './types';

/**
 * Groups appear in this order. The quick-add action comes first, then links come first (top priority), then courses,
 * tasks and the Mensa.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SOURCES: SearchSource<any>[] = [
  calculatorSource,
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
  /** Inline quick answer, or null. */
  answer: string | null;
}

/** First ghost (lowest rank, then source order) that strictly extends the query. */
function pickGhost(candidates: Ghost[], query: string): string {
  const q = query.toLowerCase();
  let best: Ghost | null = null;
  for (const g of candidates) {
    if (g.text.length <= query.length || !g.text.toLowerCase().startsWith(q)) continue;
    if (!best || (g.rank ?? 1) < (best.rank ?? 1)) best = g;
  }
  return best?.text ?? '';
}

export function tokenize(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/**
 * Runs every source. `active` (panel open) lets sources load data lazily.
 * SOURCES is a constant, so the hooks inside it run in a stable order.
 */
export function useSearch(ctx: Omit<SearchContext, 'tokens' | 'query'>, query: string, active: boolean): SearchResult {
  const data = SOURCES.map((s) => s.useData?.(active));
  const { links, semesters, activeSemesterId, tasks, courseById, actions, app, pinnedTaskId } = ctx;
  return useMemo(() => {
    const full: SearchContext = {
      query,
      tokens: tokenize(query),
      links,
      semesters,
      activeSemesterId,
      tasks,
      courseById,
      actions,
      app,
      pinnedTaskId,
    };
    const groups = SOURCES.map((source, i) => ({
      id: source.id,
      title: source.title(full),
      items: source.search(full, data[i]).map((item) => ({ ...item, id: `${source.id}:${item.key}` })),
    })).filter((g) => g.items.length > 0);
    const answer = SOURCES.reduce<string | null>((found, source) => found ?? source.answer?.(full) ?? null, null);
    const ghost = answer || !query.trim() ? '' : pickGhost(SOURCES.flatMap((source) => source.ghosts?.(full) ?? []), query);
    return { groups, ghost, answer };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, links, semesters, activeSemesterId, tasks, courseById, actions, app, pinnedTaskId, ...data]);
}
