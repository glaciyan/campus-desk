import type { ReactNode } from 'react';
import type { Course, Link, Semester, Task } from '../types';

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
  /** Runs on click / Enter; the bar clears the query and closes afterwards. */
  onSelect: () => void;
}

/** What the app lets a search result do. */
export interface SearchActions {
  openTask: (task: Task) => void;
  selectCourse: (courseId: string) => void;
  openMensa: (date: string) => void;
  createTask: (task: { title: string; courseId: string; deadline: string }) => void;
}

export interface SearchContext {
  /** The raw query, for sources with their own syntax. */
  query: string;
  /** Lower-cased words of the query. Empty means the bar was just opened. */
  tokens: string[];
  links: Link[];
  semesters: Semester[];
  activeSemesterId: string;
  /** Tasks of the active semester (plus course-less ones). */
  tasks: Task[];
  courseById: Map<string, Course>;
  actions: SearchActions;
}

export interface SearchSource<Data = undefined> {
  id: string;
  /** Group heading. */
  title: (ctx: SearchContext) => string;
  /**
   * Optional hook for data the source loads itself. `active` is true while
   * the search panel is open, so sources can fetch lazily.
   */
  useData?: (active: boolean) => Data;
  /** Returns this source's items, sorted and already limited. */
  search: (ctx: SearchContext, data: Data) => SearchItem[];
}
