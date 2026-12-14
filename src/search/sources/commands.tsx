import { MENSAS, type MensaId } from '../../../shared/mensa';
import Icon, { type IconName } from '../../components/Icons';
import { t } from '../../i18n';
import { getMensaChoice } from '../../lib/mensa';
import { getPalette, type Palette } from '../../lib/useTheme';
import type { View } from '../../types';
import type { SearchContext, SearchSource } from '../types';

/** Navigation and app commands: `table`, `calendar`, `dark`, `warm`, `lock`, … */

interface Command {
  key: string;
  title: string;
  subtitle: string;
  icon: IconName;
  /**
   * What the command is called, in English and German. Each query word must
   * start one of these or a word of the shown title. Names only: no words for
   * what it does or touches (`lock` is not found by "vault").
   */
  names: string;
  run: (ctx: SearchContext) => void;
  /** Outcome chip shown while selected. */
  chip: string;
  /** Hide when it would do nothing (already in that view / theme). */
  hidden?: (ctx: SearchContext) => boolean;
}

const view = (id: View, title: () => string, icon: IconName, names: string): Command => ({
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
  names,
  run: (ctx) => ctx.actions.setView(id),
  hidden: (ctx) => ctx.app.view === id,
});

const canteen = (id: MensaId, label: string, names: string): Command => ({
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
  names: `${names} mensa canteen kantine`,
  run: (ctx) => ctx.actions.openMensa(null, id),
  hidden: (ctx) => ctx.app.view === 'mensa' && getMensaChoice() === id,
});

const palette = (id: Palette, title: () => string, names: string): Command => ({
  key: `palette-${id}`,
  get title() {
    return title();
  },
  get subtitle() {
    return t('app.appearance');
  },
  get chip() {
    return t('chip.switch');
  },
  icon: 'palette',
  names: `${names} colors palette farben`,
  run: (ctx) => ctx.actions.setPalette(id),
  hidden: () => getPalette() === id,
});

const COMMANDS: Command[] = [
  view('kanban', () => t('app.showKanban'), 'kanban', 'kanban board tafel'),
  view('calendar', () => t('app.showView', { view: t('view.calendar') }), 'calendar-view', 'calendar kalender'),
  view('notes', () => t('app.showView', { view: t('view.notes') }), 'note', 'notes notizen'),
  view('mensa', () => t('app.showView', { view: t('view.mensa') }), 'mensa', 'mensa canteen kantine'),
  ...MENSAS.map((m) => canteen(m.id, m.label, m.id === 'giessberg' ? 'giessberg gießberg' : 'htwg')),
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
    names: 'dark theme dunkel design',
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
    names: 'light theme hell design',
    run: (ctx) => ctx.actions.toggleTheme(),
    hidden: (ctx) => ctx.app.theme === 'light',
  },
  {
    key: 'sidebar-hide',
    get title() {
      return t('app.sidebarHide');
    },
    get subtitle() {
      return t('app.layout');
    },
    get chip() {
      return t('chip.switch');
    },
    icon: 'chevrons-left',
    names: 'sidebar hide collapse seitenleiste ausblenden einklappen',
    run: (ctx) => ctx.actions.toggleSidebar(),
    hidden: (ctx) => ctx.app.sidebarCollapsed || !ctx.app.sidebarToggles,
  },
  {
    key: 'sidebar-show',
    get title() {
      return t('app.sidebarShow');
    },
    get subtitle() {
      return t('app.layout');
    },
    get chip() {
      return t('chip.switch');
    },
    icon: 'chevrons-right',
    names: 'sidebar show expand seitenleiste einblenden ausklappen',
    run: (ctx) => ctx.actions.toggleSidebar(),
    hidden: (ctx) => !ctx.app.sidebarCollapsed || !ctx.app.sidebarToggles,
  },
  palette('warm', () => t('app.warm'), 'warm'),
  palette('cool', () => t('app.cool'), 'cool cold kühl kalt'),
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
    names: 'lock sperren',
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
        const keys = [...c.names.split(' '), ...c.title.toLowerCase().split(/[^\p{L}\p{N}]+/u)].filter(Boolean);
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
