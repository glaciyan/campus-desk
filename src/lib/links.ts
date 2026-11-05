import type { Course, Link } from '../types';

/** Course page of the university Moodle; plain Moodle entries only store the id. */
const MOODLE_COURSE_URL = 'https://moodle.htwg-konstanz.de/moodle/course/view.php?id=';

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

/** Room for a short URL, and what is left after the host when the host is long. */
const SHORT_URL_MAX = 44;
const SHORT_URL_MIN_TAIL = 26;
const SHORT_URL_MAX_SUFFIX = 24;

const TRACKING_PARAM = /^(utm_\w+|fbclid|gclid|mc_eid|ref|ref_src|source|usp|si|igshid|feature)$/i;
/** Pages named after their folder's default; the folder says more. */
const ENTRY_PAGE = /^(index|default|home|view)\.\w+$/i;
const FILE_NAME = /\.[a-z0-9]{1,5}$/i;
const SCRIPT_PAGE = /\.(php|aspx?|jsp|cgi|html?)$/i;
const GAP = '…';

/** Percent-decoded for reading; invisible and bidi characters stay encoded so they can't reorder the text. */
function readable(text: string): string {
  try {
    const decoded = decodeURIComponent(text);
    return /\p{C}/u.test(decoded) ? text : decoded;
  } catch {
    return text;
  }
}

/** A generated id rather than a word: long, with letters and digits mixed throughout. */
function isOpaqueId(segment: string): boolean {
  return /^[\w-]{16,}$/.test(segment) && (segment.match(/[a-z]\d|\d[a-z]/gi)?.length ?? 0) >= 3;
}

/** Cuts the middle, so a file keeps its extension. */
function cutMiddle(text: string, max: number): string {
  const chars = [...text];
  if (chars.length <= max) return text;
  const end = Math.min(8, Math.floor(max / 2));
  return `${chars.slice(0, max - end - 1).join('')}${GAP}${chars.slice(-end).join('')}`;
}

/**
 * A URL for reading, with what identifies it: the whole host (it says where the
 * link goes, so it is never cut), then the path from its specific end, as far as
 * it fits. Tracking parameters, generated ids and entry pages are dropped; a
 * query or #anchor stays only when the name fits with it. Display only: the link
 * itself keeps the full address.
 */
export function shortUrl(href: string): string {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }

  const host = url.host.replace(/^www\./i, '');
  const segments = url.pathname.split('/').filter(Boolean).map(readable);
  const page = segments.at(-1) ?? '';
  // A file names itself; on anything else, the query may be what identifies the page.
  const isFile = FILE_NAME.test(page) && !SCRIPT_PAGE.test(page);
  if (ENTRY_PAGE.test(page)) segments.pop();

  const param = isFile
    ? undefined
    : url.search
        .slice(1)
        .split('&')
        .find((part) => part && !TRACKING_PARAM.test(part.split('=')[0]));
  const query = param ? `?${readable(param.replace(/\+/g, ' '))}` : '';
  const hash = readable(url.hash);

  const room = Math.max(SHORT_URL_MIN_TAIL, SHORT_URL_MAX - host.length);
  const suffixRoom = Math.min(SHORT_URL_MAX_SUFFIX, room - (segments.at(-1)?.length ?? 0) - 1);
  let suffix = '';
  if (query.length <= suffixRoom) suffix = query;
  if (/^#[^/=?&]+$/.test(hash) && suffix.length + hash.length <= suffixRoom) suffix += hash;

  const pieces: string[] = [];
  const addGap = () => {
    if (pieces[0] !== GAP) pieces.unshift(GAP);
  };
  let left = room - suffix.length;
  for (let i = segments.length - 1; i >= 0; i--) {
    const segment = segments[i];
    if (i === segments.length - 1) {
      const name = cutMiddle(segment, isOpaqueId(segment) ? 12 : left - 1);
      pieces.unshift(name);
      left -= name.length + 1;
    } else if (isOpaqueId(segment)) {
      addGap();
    } else if (segment.length + 1 > left) {
      addGap();
      break;
    } else {
      pieces.unshift(segment);
      left -= segment.length + 1;
    }
  }
  // A date or counter right after a gap says nothing on its own.
  while (pieces[0] === GAP && pieces.length > 2 && /^\d+$/.test(pieces[1])) pieces.splice(1, 1);

  return `${host}${pieces.length ? `/${pieces.join('/')}` : ''}${suffix}`;
}
