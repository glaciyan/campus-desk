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

export function findCourse(semester: Semester | undefined, name: string): Course | undefined {
  const wanted = name.trim().toLowerCase();
  return semester?.courses.find((c) => c.name.toLowerCase() === wanted);
}
