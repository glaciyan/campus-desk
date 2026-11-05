import type { ReactNode } from 'react';

/**
 * Minimal inline markdown renderer for task descriptions: **bold**,
 * *italic*, `code`, [label](https://url) and bare https:// URLs (shortened for
 * display; the full address is the tooltip). URLs may hold balanced parentheses.
 * Text is rendered as React nodes only, so no HTML injection is possible. Link
 * clicks are stopped from bubbling so they don't open or edit the task.
 */

const TOKEN_RE =
  /\[([^\]]+)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)\)|(https?:\/\/(?:[^\s()<>]|\([^\s()<>]*\))+)|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|`([^`\n]+)`/g;

const SHORT_URL_LENGTH = 40;

/** A bare URL as shown: no scheme or www, cut after SHORT_URL_LENGTH characters. */
export function shortUrl(href: string): string {
  const url = href.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  return url.length > SHORT_URL_LENGTH ? `${url.slice(0, SHORT_URL_LENGTH)}…` : url;
}

function Link({ href, title, children }: { href: string; title?: string; children: ReactNode }) {
  return (
    <a href={href} title={title} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
      {children}
    </a>
  );
}

function renderInline(line: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  let counter = 0;
  TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOKEN_RE.exec(line)) !== null) {
    if (match.index > last) nodes.push(line.slice(last, match.index));
    const key = `${keyPrefix}-${counter++}`;

    if (match[1] !== undefined && match[2] !== undefined) {
      nodes.push(
        <Link key={key} href={match[2]}>
          {match[1]}
        </Link>
      );
    } else if (match[3] !== undefined) {
      // Keep trailing sentence punctuation out of the URL.
      const trailing = match[3].match(/[.,;:!?]+$/)?.[0] ?? '';
      const href = match[3].slice(0, match[3].length - trailing.length);
      nodes.push(
        <Link key={key} href={href} title={href}>
          {shortUrl(href)}
        </Link>
      );
      if (trailing) nodes.push(trailing);
    } else if (match[4] !== undefined) {
      nodes.push(<strong key={key}>{match[4]}</strong>);
    } else if (match[5] !== undefined) {
      nodes.push(<em key={key}>{match[5]}</em>);
    } else if (match[6] !== undefined) {
      nodes.push(<code key={key}>{match[6]}</code>);
    }

    last = match.index + match[0].length;
  }
  if (last < line.length) nodes.push(line.slice(last));
  return nodes;
}

/** `compact` drops blank lines: a clamped card would otherwise spend (and end) a line on nothing. */
export default function Markdown({ text, compact }: { text: string; compact?: boolean }) {
  const all = text.split(/\r?\n/);
  const lines = compact ? all.filter((line) => line.trim()) : all;
  return (
    <>
      {lines.map((line, index) => (
        <span key={index}>
          {index > 0 && <br />}
          {renderInline(line, String(index))}
        </span>
      ))}
    </>
  );
}
