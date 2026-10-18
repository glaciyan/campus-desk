import Icon, { type IconName } from '../../components/Icons';
import { STATUSES, STATUS_LABELS, type View } from '../../types';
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

const sortColumn = (status: (typeof STATUSES)[number]): Command => ({
  key: `sort-${status}`,
  title: `Sort ${STATUS_LABELS[status]} by deadline`,
  subtitle: 'Soonest first, undated last',
  chip: 'sort',
  icon: 'sort',
  words: `sort order deadline column ${STATUS_LABELS[status].toLowerCase()} ${status}`,
  run: (ctx) => ctx.actions.sortColumn(status),
});

const COMMANDS: Command[] = [
  view('kanban', 'Kanban board', 'kanban', 'kanban board columns'),
  view('calendar', 'Calendar', 'calendar-view', 'calendar month'),
  view('mensa', 'Mensa', 'mensa', 'mensa canteen menu'),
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
  ...STATUSES.map(sortColumn),
  {
    key: 'archive-done',
    title: 'Archive done tasks',
    subtitle: 'Move every Done task to Old',
    chip: 'archive',
    icon: 'archive',
    words: 'archive done old move clear',
    run: (ctx) => ctx.actions.archiveDone(),
    hidden: (ctx) => !ctx.tasks.some((t) => t.status === 'done'),
  },
  {
    key: 'send-to-backlog',
    title: 'Send later tasks to the Backlog',
    subtitle: 'Undated To do tasks and ones due in over 2 weeks',
    chip: 'move',
    icon: 'to-backlog',
    words: 'backlog later declutter undated todo send move',
    run: (ctx) => ctx.actions.sendToBacklog(),
  },
  {
    key: 'delete-archived',
    title: 'Delete all archived tasks',
    subtitle: 'Empties Old (Undo in the island)',
    chip: 'delete',
    icon: 'trash',
    words: 'delete archive archived old empty clear remove',
    run: (ctx) => ctx.actions.deleteArchived(),
    hidden: (ctx) => !ctx.tasks.some((t) => t.status === 'old'),
  },
  {
    key: 'export',
    title: 'Export all tasks',
    subtitle: 'Download them as text you can import again',
    chip: 'download',
    icon: 'archive',
    words: 'export download backup tasks save',
    run: (ctx) => ctx.actions.exportTasks(),
  },
  {
    key: 'settings',
    title: 'Open settings',
    subtitle: 'Semesters, courses, links, import',
    chip: 'open',
    icon: 'sliders',
    words: 'settings preferences semesters courses links import volume',
    run: (ctx) => ctx.actions.openSettings(),
  },
  {
    key: 'account',
    title: 'Open account',
    subtitle: 'Password, sign out, delete the account',
    chip: 'open',
    icon: 'user',
    words: 'account security password profile',
    run: (ctx) => ctx.actions.openAccount(),
  },
  {
    key: 'history',
    title: 'Open version history',
    subtitle: 'Restore an older version',
    chip: 'open',
    icon: 'history',
    words: 'history versions restore older backup',
    run: (ctx) => ctx.actions.openHistory?.(),
    hidden: (ctx) => !ctx.actions.openHistory,
  },
  {
    key: 'sign-out',
    title: 'Sign out',
    subtitle: 'Remove this account from the device',
    chip: 'sign out',
    icon: 'lock',
    words: 'sign out signout leave remove device',
    run: (ctx) => ctx.actions.signOut(),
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
