import { MENSAS, type MensaId } from '../../../shared/mensa';
import Icon, { type IconName } from '../../components/Icons';
import { t } from '../../i18n';
import { getMensaChoice } from '../../lib/mensa';
import type { View } from '../../types';
import type { SearchContext, SearchSource } from '../types';

/** Navigation and app commands: `table`, `calendar`, `dark`, `lock`, … */

interface Command {
  key: string;
  title: string;
  subtitle: string;
  icon: IconName;
  /** Words that find this command (English and German); each query word must start one of them. */
  words: string;
  run: (ctx: SearchContext) => void;
  /** Outcome chip shown while selected. */
  chip: string;
  /** Hide when it would do nothing (already in that view / theme). */
  hidden?: (ctx: SearchContext) => boolean;
}

const view = (id: View, title: () => string, icon: IconName, words: string): Command => ({
  key: `view-${id}`,
  get title() {
    return title();
  },
  get subtitle() {
    return t('app.switchView');
  },
  get chip() {
    return t('chip.open');
  },
  icon,
  words: `${words} view show open ansicht zeigen anzeigen öffnen`,
  run: (ctx) => ctx.actions.setView(id),
  hidden: (ctx) => ctx.app.view === id,
});

const canteen = (id: MensaId, label: string, words: string): Command => ({
  key: `mensa-${id}`,
  get title() {
    return t('app.showCanteen', { canteen: label });
  },
  get subtitle() {
    return t('app.switchCanteen');
  },
  get chip() {
    return t('chip.open');
  },
  icon: 'mensa',
  words: `${words} mensa canteen menu show open speiseplan kantine zeigen anzeigen öffnen`,
  run: (ctx) => ctx.actions.openMensa(null, id),
  hidden: (ctx) => ctx.app.view === 'mensa' && getMensaChoice() === id,
});

const COMMANDS: Command[] = [
  view('kanban', () => t('app.showKanban'), 'kanban', 'kanban board columns tafel spalten'),
  view('calendar', () => t('app.showView', { view: t('view.calendar') }), 'calendar-view', 'calendar month kalender monat'),
  view('notes', () => t('app.showView', { view: t('view.notes') }), 'note', 'notes notizen'),
  view('mensa', () => t('app.showView', { view: t('view.mensa') }), 'mensa', 'mensa canteen menu speiseplan kantine'),
  ...MENSAS.map((m) => canteen(m.id, m.label, m.id === 'giessberg' ? 'giessberg gießberg uni' : 'htwg konstanz')),
  {
    key: 'theme-dark',
    get title() {
      return t('app.dark');
    },
    get subtitle() {
      return t('app.appearance');
    },
    get chip() {
      return t('chip.switch');
    },
    icon: 'moon',
    words: 'dark night theme appearance dunkel nacht design darstellung',
    run: (ctx) => ctx.actions.toggleTheme(),
    hidden: (ctx) => ctx.app.theme === 'dark',
  },
  {
    key: 'theme-light',
    get title() {
      return t('app.light');
    },
    get subtitle() {
      return t('app.appearance');
    },
    get chip() {
      return t('chip.switch');
    },
    icon: 'sun',
    words: 'light day theme appearance hell design darstellung',
    run: (ctx) => ctx.actions.toggleTheme(),
    hidden: (ctx) => ctx.app.theme === 'light',
  },
  {
    key: 'lock',
    get title() {
      return t('app.lock');
    },
    get subtitle() {
      return t('app.lockSub');
    },
    get chip() {
      return t('chip.lock');
    },
    icon: 'lock',
    words: 'lock vault logout security sperren sperre tresor abmelden sicherheit',
    run: (ctx) => ctx.actions.lock(),
  },
];

export const commandsSource: SearchSource = {
  id: 'commands',
  hideWhenScoped: true,
  title: () => t('src.commands'),
  search(ctx) {
    const { words } = ctx;
    if (words.length === 0 || ctx.query.trim().length < 2) return [];
    return COMMANDS.filter((c) => !c.hidden?.(ctx))
      .filter((c) => {
        const keys = c.words.split(' ');
        return words.every((t) => keys.some((w) => w.startsWith(t)));
      })
      .map((c) => ({
        key: c.key,
        score: 1,
        icon: <Icon name={c.icon} size={15} />,
        iconClass: 'finder__icon--command',
        barIcon: c.icon,
        title: c.title,
        subtitle: c.subtitle,
        chip: c.chip,
        onSelect: () => c.run(ctx),
      }));
  },
};
