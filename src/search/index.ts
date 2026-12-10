import { useEffect, useMemo } from 'react';
import { commandById, findCommand, scopeOf } from './commands';
import { calculatorSource } from './sources/calculator';
import { commandsSource } from './sources/commands';
import { countsSource } from './sources/counts';
import { coursePinSource } from './sources/coursePin';
import { coursesSource } from './sources/courses';
import { dateMathSource } from './sources/dateMath';
import { noteFields } from './commands/notes';
import { warm } from './match';
import { helpSource, HELP_QUERY } from './sources/help';
import { linksSource } from './sources/links';
import { mensaSource } from './sources/mensa';
import { t, useLang } from '../i18n';
import { notesSource } from './sources/notes';
import { tasksSource } from './sources/tasks';
import { verbsSource } from './sources/verbs';
import { normalize, text, type Token } from './tokens';
import type { IconName } from '../components/Icons';
import type { HintPart, SearchContext, SearchGroup, SearchItem, SearchSource } from './types';

export type { HintPart, SearchActions, SearchAppState, SearchContext, SearchItem, SearchSource } from './types';
export { autoPill, backspaceAtEnd } from './commands';

/** Forgets a source's data type: its `useData` result only ever goes back to its own `search`. */
const erased = <D>(source: SearchSource<D>) => source as SearchSource<unknown>;

/**
 * Groups appear in this order (unless one `leads`).
 */
const SOURCES: SearchSource<unknown>[] = [
  erased(linksSource),
  erased(helpSource),
  erased(calculatorSource),
  erased(dateMathSource),
  // Commands before counts: `done` / `doing` are both, and the command is the better match.
  erased(verbsSource),
  erased(countsSource),
  erased(coursePinSource),
  erased(commandsSource),
  erased(coursesSource),
  erased(tasksSource),
  erased(notesSource),
  erased(mensaSource),
];

export type ResultItem = SearchItem & { id: string };

interface ResultGroup extends SearchGroup {
  items: ResultItem[];
}

interface SearchResult {
  groups: ResultGroup[];
  /** Placeholders for the arguments still missing (command), or a plain hint. */
  hint: HintPart[];
  /** Inline quick answer, or null. */
  answer: string | null;
  /** The active command's icon, shown in place of the search icon; null while searching (rows may bring their own, `barIcon`). */
  icon: IconName | null;
}

export function tokenize(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/** Spotlight-style completion: a row whose title extends the typed text offers the rest as ghost; Tab types it. */
function withTitleGhost(item: SearchItem, query: string, lead: Token[]): SearchItem {
  if (item.ghost !== undefined || !query || /\s$/.test(query)) return item;
  if (item.title.length <= query.length || !item.title.toLowerCase().startsWith(query.toLowerCase())) return item;
  return {
    ...item,
    ghost: item.title.slice(query.length),
    fill: item.fill ?? normalize([...lead, text(lead.length ? ' ' : ''), text(item.title)]),
  };
}

type SearchInput = Omit<SearchContext, 'tokens' | 'query' | 'words' | 'scope' | 'lead' | 'courses'>;

/**
 * Runs the command in the query, or every source. `active` (panel open) lets
 * sources load data lazily. SOURCES is a constant, so the hooks inside it run
 * in a stable order.
 */
export function useSearch(input: SearchInput, tokens: Token[], active: boolean): SearchResult {
  // Rows hold translated text, so a language switch computes them again.
  const lang = useLang();
  const data = SOURCES.map((s) => s.useData?.(active));
  const { links, semesters, activeSemesterId, tasks, notes, courseById, actions, app, newTaskStatus } = input;
  // Reads the notes while the bar is open, so the first `notes` search is instant.
  useEffect(() => (active ? warm(notes, noteFields) : undefined), [active, notes]);
  return useMemo(() => {
    const { scope: scopePill, rest } = scopeOf(tokens);
    const scope = (scopePill && courseById.get(scopePill.id)) || null;
    const lead = tokens.slice(0, rest);
    const query = tokens
      .slice(rest)
      .map((t) => (t.type === 'pill' ? '' : t.text))
      .join('')
      .trimStart();
    // A scope pill narrows what every source and command sees to that course.
    const ctx: SearchContext = {
      tokens,
      query,
      words: tokenize(query),
      scope,
      lead,
      links: scope ? links.filter((l) => l.courseId === scope.id) : links,
      semesters: scope ? semesters.map((s) => ({ ...s, courses: s.courses.filter((c) => c.id === scope.id) })) : semesters,
      activeSemesterId,
      courses: semesters.find((s) => s.id === activeSemesterId)?.courses ?? [],
      tasks: scope ? tasks.filter((t) => t.courseId === scope.id) : tasks,
      notes: scope ? notes.filter((n) => n.courseId === scope.id) : notes,
      courseById,
      actions,
      app,
      newTaskStatus,
    };
    const withIds = (group: SearchGroup, map: (item: SearchItem) => SearchItem = (i) => i): ResultGroup => ({
      ...group,
      items: group.items.map((item) => ({ ...map(item), id: `${group.id}:${item.key}` })),
    });

    const at = findCommand(tokens);
    const command = at >= 0 ? commandById((tokens[at] as { pill: { id: string } }).pill.id) : null;
    if (command) {
      const result = command.run(ctx, at);
      const groups = result.groups.filter((g) => g.items.length > 0).map((g) => withIds(g));
      return { groups, hint: result.hint, answer: null, icon: command.icon };
    }

    // `?` shows only the help topics; otherwise a scope hides sources with nothing course-specific.
    const helping = HELP_QUERY.test(query);
    const live = SOURCES.map((source) => (helping ? source === helpSource : !(scope && source.hideWhenScoped)));
    const answer = SOURCES.reduce<string | null>((found, source, i) => found ?? (live[i] ? source.answer?.(ctx) : null) ?? null, null);
    const leads = SOURCES.find((source) => source.leads?.(ctx))?.id;
    const groups = SOURCES.flatMap((source, i) =>
      live[i]
        ? [
            withIds({ id: source.id, title: source.title(ctx), items: source.search(ctx, data[i]) }, (item) => {
              const labelled = { ...item, enterLabel: item.enterLabel ?? source.enterLabel };
              return answer ? labelled : withTitleGhost(labelled, query, lead);
            }),
          ]
        : []
    )
      .filter((g) => g.items.length > 0)
      .sort((a, b) => Number(b.id === leads) - Number(a.id === leads));
    const hint: HintPart[] = scope && !query.trim() ? [{ label: t('search.scopeHint', { course: scope.name }), plain: true }] : [];
    return { groups, hint, answer, icon: null };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, tokens, links, semesters, activeSemesterId, tasks, notes, courseById, actions, app, newTaskStatus, ...data]);
}
