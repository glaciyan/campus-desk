import { createElement, Fragment, useSyncExternalStore, type ReactNode } from 'react';
import { storageGet, storageSet } from '../lib/storage';
import { CATALOGS, type MessageKey } from './catalog';

export { registerMessages } from './catalog';

/**
 * UI language. English is the source language; German is complete too. The
 * choice is per device (localStorage, like the theme) and defaults to the
 * browser's language. What you *type* is not tied to it: dates, durations and
 * search commands accept English and German in either language.
 *
 * `t()` reads the current language, so it works anywhere (components, jobs,
 * search sources). App subscribes with `useLang()`, which re-renders the whole
 * tree on a switch; anything that caches a translated string (useMemo, state)
 * must depend on `useLang()` itself.
 */

export type Lang = 'en' | 'de';
export type { MessageKey };

export const LANGS: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'de', label: 'Deutsch' },
];

const LANG_KEY = 'study-kanban.lang';

const isLang = (value: unknown): value is Lang => value === 'en' || value === 'de';

function initialLang(): Lang {
  const saved = storageGet(LANG_KEY);
  if (isLang(saved)) return saved;
  for (const tag of navigator.languages ?? [navigator.language]) {
    const base = tag.toLowerCase().split('-')[0];
    if (isLang(base)) return base;
  }
  return 'en';
}

let current: Lang = initialLang();
document.documentElement.lang = current;
const listeners = new Set<() => void>();

export const getLang = (): Lang => current;

export function setLang(lang: Lang) {
  if (lang === current) return;
  current = lang;
  storageSet(LANG_KEY, lang);
  document.documentElement.lang = lang;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The current language; the component re-renders when it changes. */
export const useLang = (): Lang => useSyncExternalStore(subscribe, getLang);

/**
 * The BCP 47 locale for dates and numbers. English keeps the day-month order
 * the app always had (`en-GB`) unless `browser` asks for the browser's own.
 */
export const locale = (browser = false): string | undefined => (current === 'de' ? 'de-DE' : browser ? undefined : 'en-GB');

type Params = Record<string, string | number>;

const pluralRules = new Map<Lang, Intl.PluralRules>();

function template(key: MessageKey, params?: Params): string {
  const msg = CATALOGS[current][key] ?? CATALOGS.en[key] ?? key;
  if (typeof msg === 'string') return msg;
  let rules = pluralRules.get(current);
  if (!rules) pluralRules.set(current, (rules = new Intl.PluralRules(current)));
  return rules.select(Number(params?.count)) === 'one' ? msg.one : msg.other;
}

const fill = (text: string, params?: Params) =>
  params ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole)) : text;

/** The message in the current language, `{name}` replaced from `params`. */
export const t = (key: MessageKey, params?: Params): string => fill(template(key, params), params);

/**
 * A parameter name as it reads inside a sentence: English placeholders are
 * lower case there ("no course matches …"), German nouns keep their capital.
 */
export const inText = (word: string): string => (current === 'de' ? word : word.toLowerCase());

const TAGS = { b: 'strong', em: 'em', code: 'code', kbd: 'kbd' } as const;
const TAG_RE = /<(b|em|code|kbd)>([\s\S]*?)<\/\1>/g;

function parse(source: string, params?: Params): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of source.matchAll(TAG_RE)) {
    if (m.index > last) out.push(fill(source.slice(last, m.index), params));
    out.push(createElement(TAGS[m[1] as keyof typeof TAGS], { key: m.index }, ...parse(m[2], params)));
    last = m.index + m[0].length;
  }
  if (last < source.length) out.push(fill(source.slice(last), params));
  return out;
}

/**
 * Like `t()`, for messages with `<b>`, `<em>`, `<code>` and `<kbd>`. Tags come
 * from the message only; `params` are always plain text, never markup.
 */
export const rich = (key: MessageKey, params?: Params): ReactNode => createElement(Fragment, null, ...parse(template(key, params), params));
