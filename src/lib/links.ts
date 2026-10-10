import type { Course, Link, Semester } from '../types';

/** Course page of the university Moodle; plain Moodle entries only store the id. */
export const MOODLE_COURSE_URL = 'https://moodle.htwg-konstanz.de/moodle/course/view.php?id=';

/**
 * Turns user input into a safe http(s) URL, or null. A missing scheme is
 * assumed to be https; anything else (javascript:, data:, ...) is rejected
 * because these URLs end up in window.open.
 */
export function normalizeUrl(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(candidate);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

export function isMoodleId(input: string): boolean {
  return /^\d{1,9}$/.test(input.trim());
}

export function moodleHref(course: Course): string | null {
  return course.moodleId && isMoodleId(course.moodleId)
    ? `${MOODLE_COURSE_URL}${course.moodleId.trim()}`
    : null;
}

/** Where the link points, or null while it is incomplete/invalid. */
export function linkHref(link: Link): string | null {
  return normalizeUrl(link.url);
}

/** Display name: the title, falling back to the linked course. */
export function linkTitle(link: Link, course?: Course): string {
  return link.title.trim() || course?.name || link.url;
}

export function openUrl(href: string): void {
  window.open(href, '_blank', 'noopener,noreferrer');
}

export interface ImportedLink {
  title: string;
  moodleId: string;
  url: string;
  tags: string;
}

/**
 * Parses the JSON served by moodle-worker:
 * `[{ name, meta: { moodleId?: number, link?: string, tags?: string[] } }]`.
 */
export function parseLinkImport(text: string): { items: ImportedLink[]; error: string | null } {
  if (!text.trim()) return { items: [], error: null };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { items: [], error: 'Not valid JSON.' };
  }
  if (!Array.isArray(json)) return { items: [], error: 'Expected a JSON array.' };
  const items: ImportedLink[] = [];
  for (const [i, entry] of json.entries()) {
    const e = entry as { name?: unknown; meta?: { moodleId?: unknown; link?: unknown; tags?: unknown } };
    const meta = e?.meta;
    const moodleId = typeof meta?.moodleId === 'number' ? String(meta.moodleId) : '';
    const url = typeof meta?.link === 'string' ? meta.link : '';
    if (typeof e?.name !== 'string' || (!isMoodleId(moodleId) && !normalizeUrl(url))) {
      return { items: [], error: `Entry ${i + 1} needs a name and a moodleId or link.` };
    }
    const tags = Array.isArray(meta?.tags) ? meta.tags.filter((t) => typeof t === 'string').join(' ') : '';
    items.push({ title: e.name, moodleId, url: moodleId ? '' : url, tags });
  }
  return { items, error: null };
}

export function findCourse(semester: Semester | undefined, name: string): Course | undefined {
  const wanted = name.trim().toLowerCase();
  return semester?.courses.find((c) => c.name.toLowerCase() === wanted);
}
