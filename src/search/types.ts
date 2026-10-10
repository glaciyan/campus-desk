import type { ReactNode } from 'react';
import type { Course, Link, Semester, Task, View } from '../types';

/**
 * Search is a list of sources (see ./index.ts). Each source turns the query
 * into ready-to-render items; the search bar knows nothing about links,
 * tasks or the Mensa. To add a source: write one file in ./sources and add it
 * to SOURCES.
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
  /** Short outcome label ("open", "create") shown as a gray chip in the bar while this row is selected. */
  chip?: string;
  /** Runs on click / Enter; the bar clears the query and closes afterwards. */
  onSelect: () => void;
  /** Autocomplete: instead of running, Enter replaces the query with this text and keeps the bar open. */
  complete?: string;
  /** With `complete`: pins a course as a scope chip (see SearchContext.pinnedCourse). */
  pinCourse?: CoursePin;
  /** With `complete`: the completed text spells out this entity; it becomes an inline chip. */
  inline?: InlinePin;
}

/**
 * An entity argument inside the query (`task abc, [Databases] tomorrow`,
 * `done [Prepare tutorial]`). Arguments of these kinds only count once they
 * are chips, so a typed name never silently resolves to the wrong course/task.
 */
export interface InlinePin {
  kind: 'course' | 'task' | 'date' | 'status';
  id: string;
  /** The text the chip stands for (its course name / task title). */
  title: string;
  color: string;
}

/** A course chosen as a chip: everything else in the query is scoped to it. */
export interface CoursePin {
  id: string;
  title: string;
  color: string;
}

/** What the app lets a search result do. */
export interface SearchActions {
  openTask: (task: Task) => void;
  selectCourse: (courseId: string) => void;
  openMensa: (date: string) => void;
  createTask: (task: Pick<Task, 'title' | 'courseId' | 'deadline'> & Partial<Pick<Task, 'status'>>) => void;
  /** Patches one task (status, deadline, …); celebrates when it becomes done. */
  updateTask: (id: string, patch: Partial<Omit<Task, 'id'>>) => void;
  setView: (view: View) => void;
  toggleTheme: () => void;
  openGuide: () => void;
  lock: () => void;
}

/** App state the command sources need to decide what to offer. */
export interface SearchAppState {
  view: View;
  theme: 'light' | 'dark';
}

export interface SearchContext {
  /** The raw query, for sources with their own syntax. */
  query: string;
  /**
   * Course chip, or null. While set, useSearch already narrows `tasks`, `links`
   * and `semesters` to this course, so sources need no scope logic of their own;
   * only sources that create things (quick-add) use it as the default course.
   */
  pinnedCourse: Course | null;
  /** Chips inside the query text, resolved to the real objects (null if absent). */
  chips: InlinePin[];
  inlineCourse: Course | null;
  inlineTask: Task | null;
  /** Lower-cased words of the query. Empty means the bar was just opened. */
  tokens: string[];
  links: Link[];
  semesters: Semester[];
  activeSemesterId: string;
  /** Tasks of the active semester (plus course-less ones). */
  tasks: Task[];
  courseById: Map<string, Course>;
  actions: SearchActions;
  app: SearchAppState;
}

/** Text the whole query could be completed to (shown as gray ghost text, Tab accepts). */
export interface Ghost {
  text: string;
  /** What the query becomes when accepted, if not `text` (a date chip shows "Fri 16 Oct" for the typed "friday"). */
  insert?: string;
  /** The completion spells out this entity; accepting it turns the name into an inline chip. */
  inline?: InlinePin;
  /** Lower wins; verbs use 2 so names and titles are suggested first. Default 1. */
  rank?: number;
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
  /** Completions of the query, each the full replacement text (must start with the query). */
  ghosts?: (ctx: SearchContext) => Ghost[];
  /** Hide this source while a course chip is set (it has nothing course-specific to offer). */
  hideWhenScoped?: boolean;
  /** A quick answer shown inline after the query (e.g. a calculation result). */
  answer?: (ctx: SearchContext) => string | null;
}
