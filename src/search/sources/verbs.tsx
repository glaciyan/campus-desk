import Icon from '../../components/Icons';
import { t } from '../../i18n';
import { autoPill, COMMANDS, findCommand } from '../commands';
import { commandPill, normalize, pill, text, type Token } from '../tokens';
import type { Command, SearchContext, SearchItem, SearchSource } from '../types';

/**
 * Commands with arguments while their name is still being typed (`ta` ->
 * task). Choosing one (Tab or Enter), or typing the full name and a space,
 * turns it into the command pill. A `runsBare` command typed in full runs on
 * Enter, so it also comes first.
 */
/** The row a command runs while nothing is filled in; undefined unless `runsBare`. */
function bareRun(command: Command, ctx: SearchContext, pillTokens: Token[]): SearchItem | undefined {
  if (!command.runsBare) return undefined;
  const tokens = autoPill(pillTokens);
  return command.run({ ...ctx, tokens }, findCommand(tokens)).groups[0]?.items[0];
}

const typedWord = (query: string) => query.trim().toLowerCase();

export const verbsSource: SearchSource = {
  id: 'verbs',
  get chip() {
    return t('chip.command');
  },
  title: () => t('src.commands'),
  leads: ({ query }) => COMMANDS.some((c) => c.runsBare && c.aliases.includes(typedWord(query))),
  search(ctx) {
    const { lead } = ctx;
    const q = typedWord(ctx.query);
    if (!q || /\s/.test(q)) return [];
    return COMMANDS.flatMap((command): SearchItem[] => {
      const alias = command.aliases.find((a) => (q.length >= 2 ? a.startsWith(q) : a === q));
      if (!alias) return [];
      const fill = normalize([...lead, text(lead.length ? ' ' : ''), pill(commandPill(command.id, alias)), text(' ')]);
      const bare = alias === q ? bareRun(command, ctx, fill) : undefined;
      return [
        {
          key: command.id,
          score: alias === q ? 2 : 1,
          icon: <Icon name={command.icon} size={15} />,
          iconClass: 'finder__icon--command',
          barIcon: command.icon,
          title: alias,
          subtitle: t('src.verbSub', { title: command.title, alias, usage: command.usage }),
          fill,
          ...(bare?.onSelect && { onSelect: bare.onSelect, chip: bare.chip, clickFills: true }),
        },
      ];
    }).sort((a, b) => b.score - a.score);
  },
};
