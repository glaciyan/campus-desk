import { MENSAS, type MensaId } from '../../../shared/mensa';
import Icon, { type IconName } from '../../components/Icons';
import { getMensaChoice } from '../../lib/mensa';
import type { View } from '../../types';
import type { SearchContext, SearchSource } from '../types';

/** Navigation and app commands: `table`, `calendar`, `dark`, `lock`, … */

interface Command {
  key: string;
  title: string;
  subtitle: string;
  icon: IconName;
  /** Words that find this command; each query word must start one of them. */
  words: string;
  run: (ctx: SearchContext) => void;
  /** Outcome chip shown while selected. */
  chip: string;
  /** Hide when it would do nothing (already in that view / theme). */
  hidden?: (ctx: SearchContext) => boolean;
}

const view = (id: View, title: string, icon: IconName, words: string): Command => ({
  key: `view-${id}`,
  title: `Show ${title}`,
  subtitle: 'Switch view',
  chip: 'open',
  icon,
  words: `${words} view show open`,
  run: (ctx) => ctx.actions.setView(id),
  hidden: (ctx) => ctx.app.view === id,
});

const canteen = (id: MensaId, label: string, words: string): Command => ({
  key: `mensa-${id}`,
  title: `Show the ${label} Mensa`,
  subtitle: 'Switch canteen',
  chip: 'open',
  icon: 'mensa',
  words: `${words} mensa canteen menu show open`,
  run: (ctx) => ctx.actions.openMensa(null, id),
  hidden: (ctx) => ctx.app.view === 'mensa' && getMensaChoice() === id,
});

const COMMANDS: Command[] = [
  view('kanban', 'Kanban board', 'kanban', 'kanban board columns'),
  view('calendar', 'Calendar', 'calendar-view', 'calendar month'),
  view('mensa', 'Mensa', 'mensa', 'mensa canteen menu'),
  ...MENSAS.map((m) => canteen(m.id, m.label, m.id === 'giessberg' ? 'giessberg gießberg uni' : 'htwg konstanz')),
  {
    key: 'theme-dark',
    title: 'Switch to dark theme',
    subtitle: 'Appearance',
    chip: 'switch',
    icon: 'moon',
    words: 'dark night theme appearance',
    run: (ctx) => ctx.actions.toggleTheme(),
    hidden: (ctx) => ctx.app.theme === 'dark',
  },
  {
    key: 'theme-light',
    title: 'Switch to light theme',
    subtitle: 'Appearance',
    chip: 'switch',
    icon: 'sun',
    words: 'light day theme appearance',
    run: (ctx) => ctx.actions.toggleTheme(),
    hidden: (ctx) => ctx.app.theme === 'light',
  },
  {
    key: 'lock',
    title: 'Lock',
    subtitle: 'Clear the vault key from this device',
    chip: 'lock',
    icon: 'lock',
    words: 'lock vault logout security',
    run: (ctx) => ctx.actions.lock(),
  },
];

export const commandsSource: SearchSource = {
  id: 'commands',
  hideWhenScoped: true,
  title: () => 'Commands',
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
