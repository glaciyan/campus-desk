/**
 * A message is a string with `{name}` placeholders, or `{ one, other }` for a
 * count (the `count` parameter picks the form). Rich messages (`rich()`) may
 * contain `<b>`, `<em>`, `<code>` and `<kbd>`.
 */
export type Msg = string | { one: string; other: string };

/**
 * One area's messages in both languages. `de` must have exactly the keys of
 * `en`, so a missing translation fails `pnpm typecheck`.
 */
export const defineMessages = <K extends string>(en: Record<K, Msg>, de: Record<NoInfer<K>, Msg>) => ({ en, de });
