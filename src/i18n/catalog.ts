import type { Lang } from './index';
import type { Msg } from './define';
import common from './messages/common';
import gate from './messages/gate';
import help from './messages/help';
import jobs from './messages/jobs';
import mensa from './messages/mensa';
import notes from './messages/notes';
import prompt from './messages/prompt';
import search from './messages/search';
import seed from './messages/seed';
import settings from './messages/settings';
import sheet from './messages/sheet';
import shell from './messages/shell';
// Types only: these texts ship in the chunks that show them (see registerMessages).
import type guide from './messages/guide';
import type phone from './messages/phone';

/** Every area's messages, merged. A new `messages/<area>.ts` is added to both objects. */
const EN = { ...common.en, ...gate.en, ...help.en, ...jobs.en, ...mensa.en, ...notes.en, ...prompt.en, ...search.en, ...seed.en, ...settings.en, ...sheet.en, ...shell.en };
const DE = { ...common.de, ...gate.de, ...help.de, ...jobs.de, ...mensa.de, ...notes.de, ...prompt.de, ...search.de, ...seed.de, ...settings.de, ...sheet.de, ...shell.de };

export type MessageKey = keyof typeof EN | keyof typeof guide.en | keyof typeof phone.en;

export const CATALOGS: Record<Lang, Record<string, Msg>> = { en: EN, de: DE };

/**
 * Adds an area that is loaded on demand. Its module calls this when it is
 * imported, before anything renders its text, so a key of a lazy area is only
 * ever read after its chunk has run.
 */
export function registerMessages(area: { en: Record<string, Msg>; de: Record<string, Msg> }) {
  Object.assign(CATALOGS.en, area.en);
  Object.assign(CATALOGS.de, area.de);
}
