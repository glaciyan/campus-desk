import Icon from '../../components/Icons';
import { t } from '../../i18n';
import { COMMANDS } from '../commands';
import { commandPill, normalize, pill, text } from '../tokens';
import type { SearchItem, SearchSource } from '../types';

/**
 * Commands with arguments while their name is still being typed (`ta` ->
 * task). Choosing one (Tab or Enter), or typing the full name and a space,
 * turns it into the command pill.
 */
export const verbsSource: SearchSource = {
  id: 'verbs',
  get chip() {
    return t('chip.command');
  },
  title: () => t('src.commands'),
  search({ query, lead }) {
    const q = query.trim().toLowerCase();
    if (!q || /\s/.test(q)) return [];
    return COMMANDS.flatMap((command): SearchItem[] => {
      const alias = command.aliases.find((a) => (q.length >= 2 ? a.startsWith(q) : a === q));
      if (!alias) return [];
      return [
        {
          key: command.id,
          score: alias === q ? 2 : 1,
          icon: <Icon name={command.icon} size={15} />,
          iconClass: 'finder__icon--command',
          barIcon: command.icon,
          title: alias,
          subtitle: t('src.verbSub', { title: command.title, alias, usage: command.usage }),
          fill: normalize([...lead, text(lead.length ? ' ' : ''), pill(commandPill(command.id, alias)), text(' ')]),
        },
      ];
    }).sort((a, b) => b.score - a.score);
  },
};
