import type { ReactNode } from 'react';
import type { IconName } from '../components/Icons';
import type { Course, Link, Semester, Status, Task, View } from '../types';
import type { Token } from './tokens';

/**
 * The query is a list of tokens (./tokens.ts). Without a command pill, every
 * search source turns the query into rows (./sources). With one, the command
 * owns the whole result (./commands): a preview row that Enter runs plus
 * suggestions for the argument being typed. The search bar only renders.
 */

/** One row in the result list. */
export interface SearchItem {
  /** Unique within its source. */
  key: string;
  /** Higher first; only compared within one source. */
  score: number;
  icon: ReactNode;
  /** Extra class on the icon tile (e.g. a brand colour). */
  iconClass?: string;
  title: string;
  subtitle?: string;
  /** Rendered instead of title/subtitle when a plain text row is not enough. */
  preview?: ReactNode;
  /** Right-aligned tags (course pill, price, semester). */
  meta?: ReactNode;
  /** Short outcome label ("open", "create") shown as a gray tag in the bar while this row is selected. */
  chip?: string;
  /** Enter: runs and closes the bar (a click too, unless `clickFills` applies). */
  onSelect?: () => void;
  /** Tab (and Enter when there is no onSelect): the query becomes these tokens and the bar stays open. */
  fill?: Token[];
  /** A mouse click applies `fill` instead of running (a command's argument suggestions: clicking picks the pill). */
  clickFills?: boolean;
  /** Gray text after the query while this row is highlighted: what Tab completes. */
  ghost?: string;
  /**
   * A command row's own icon: while the row is highlighted (the best match by
   * default) it replaces the search icon in the bar, before the command is a pill.
   */
  barIcon?: IconName;
  /** Shown but not runnable yet (e.g. a course that matches nothing). */
  disabled?: boolean;
  /** What Tab does, for the footer ("complete" by default). */
  tabLabel?: string;
}

/** What the app lets a search result do. */
export interface SearchActions {
  openTask: (task: Task) => void;
  openMensa: (date: string) => void;
  createTask: (task: Pick<Task, 'title' | 'courseId' | 'deadline'> & Partial<Pick<Task, 'status'>>) => void;
  /** Patches one task (status, deadline, …); celebrates when it becomes done. */
  updateTask: (id: string, patch: Partial<Omit<Task, 'id'>>) => void;
  setView: (view: View) => void;
  toggleTheme: () => void;
  openGuide: () => void;
  lock: () => void;
  /** Deletes a task (the island offers Undo). */
  deleteTask: (id: string) => void;
  /** Moves every Done task of the active semester to Old (Undo). */
  archiveDone: () => void;
  /** Sends undated To do tasks and ones due after two weeks to the Backlog (Undo). */
  sendToBacklog: () => void;
  /** Deletes every archived task of the active semester (Undo). */
  deleteArchived: () => void;
  /** Sorts one column by deadline. */
  sortColumn: (status: Status) => void;
  /** Downloads every task as import-compatible text. */
  exportTasks: () => void;
  openSettings: () => void;
  openAccount: () => void;
  /** Absent in local-only builds, which keep no version history. */
  openHistory?: () => void;
  signOut: () => void;
  /** Starts a countdown in the search bar's island (src/jobs); several can run. */
  startTimer: (ms: number, label: string) => void;
  /** Starts a focus session on a task (moves it from To do to Doing). */
  startFocus: (taskId: string, work: number, pause: number) => void;
}

/** App state the command sources need to decide what to offer. */
export interface SearchAppState {
  view: View;
  theme: 'light' | 'dark';
}

export interface SearchContext {
  /** The whole query. */
  tokens: Token[];
  /** Typed text after the scope pill (pills left out), for sources with their own syntax. */
  query: string;
  /** Lower-cased words of `query`. Empty means the bar was just opened. */
  words: string[];
  /**
   * A course pill at the very start scopes the query. While set, useSearch
   * already narrows `tasks`, `links` and `semesters` to it, so sources need no
   * scope logic; commands that create things use it as the default course.
   */
  scope: Course | null;
  /** Pills before the typed text (the scope pill), for rows that rewrite the text. */
  lead: Token[];
  links: Link[];
  semesters: Semester[];
  activeSemesterId: string;
  /** Courses of the active semester (unscoped). */
  courses: Course[];
  /** Tasks of the active semester (plus course-less ones). */
  tasks: Task[];
  courseById: Map<string, Course>;
  actions: SearchActions;
  app: SearchAppState;
  /** Where `task` puts a new task (a column's "Add task" sets it), else To do. */
  newTaskStatus?: Status;
}

export interface SearchSource<Data = undefined> {
  id: string;
  /** Default `chip` for this source's items. */
  chip?: string;
  /** Group heading. */
  title: (ctx: SearchContext) => string;
  /**
   * Optional hook for data the source loads itself. `active` is true while
   * the search panel is open, so sources can fetch lazily.
   */
  useData?: (active: boolean) => Data;
  /** Returns this source's items, sorted and already limited. */
  search: (ctx: SearchContext, data: Data) => SearchItem[];
  /** Hide this source while a course scope is set (it has nothing course-specific to offer). */
  hideWhenScoped?: boolean;
  /** A quick answer shown inline after the query (e.g. a calculation result). */
  answer?: (ctx: SearchContext) => string | null;
}

/** A placeholder for an argument still missing, drawn after the text (`‹course›`). */
export interface HintPart {
  label: string;
  /** Text before the placeholder (", "). */
  lead?: string;
  optional?: boolean;
  /** Plain gray text instead of a placeholder box. */
  plain?: boolean;
}

export interface SearchGroup {
  id: string;
  title: string;
  items: SearchItem[];
}

/** What a command shows for the current query. */
export interface CommandResult {
  /** The preview / run row first, then suggestions for the argument being typed. */
  groups: SearchGroup[];
  hint: HintPart[];
}

/** One argument of a command, filled through its slot (see commands/slots.ts). */
export interface Param {
  name: string;
  /**
   * text: free text (committed as a text pill); when: a date or a duration like "by 2 days";
   * duration: a length of time like "25 min" (a text pill holding the canonical label).
   */
  kind: 'text' | 'course' | 'date' | 'task' | 'when' | 'duration';
  /** Shown in the empty slot ("Title", "course"). */
  placeholder: string;
  optional?: boolean;
}

/**
 * A command with arguments, entered as a pill: typing one of its aliases
 * followed by a space or comma turns the word into the pill, and its first
 * slot opens.
 */
export interface Command {
  id: string;
  aliases: string[];
  /** "Create a task" */
  title: string;
  /** "Title ⇥ course ⇥ date" — shown on the command's row before it is a pill. */
  usage: string;
  icon: IconName;
  /** In slot order. */
  params: Param[];
  /** `at` is the index of the command pill in `ctx.tokens`. */
  run: (ctx: SearchContext, at: number) => CommandResult;
}
