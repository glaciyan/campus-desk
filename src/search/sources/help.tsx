import Icon from '../../components/Icons';
import { t } from '../../i18n';
import { commandPill, input, pill, text, textPill, type Token } from '../tokens';
import type { SearchSource } from '../types';

/**
 * `?` (or `help`) lists what the search bar can do. Every topic shows an
 * example; choosing it types the example into the bar so it can be tried.
 * While help is open it is the only source (see HELP_QUERY in index.ts).
 */

interface Topic {
  title: string;
  /** What it does, one sentence. */
  text: string;
  /** Typed into the bar when chosen. */
  example: string;
  /** What choosing the example puts in the bar, when it needs pills (default: the example as text). */
  tokens?: Token[];
  /** Extra words that find this topic (English and German). */
  keywords: string;
}

/** The topics in the UI language; their text is in i18n/messages/guide.ts. */
const topics = (): Topic[] => {
  const word = (id: 'task' | 'done' | 'move' | 'note' | 'notes' | 'timer' | 'focus') => t(`help.word.${id}`);
  const topic = (id: 'find' | 'commands' | 'add' | 'status' | 'move' | 'note' | 'notes' | 'timer' | 'focus' | 'scope' | 'pills' | 'calc' | 'dates' | 'counts' | 'app' | 'keys', tokens?: Token[]): Topic => ({
    title: t(`help.${id}.title`),
    text: t(`help.${id}.text`),
    example: t(`help.${id}.example`),
    keywords: t(`help.${id}.keywords`),
    tokens,
  });
  const tutorial = t('help.sample.tutorial');
  return [
    topic('find'),
    topic('commands'),
    topic('add', [pill(commandPill('task', word('task'))), pill(textPill('title', t('help.sample.chapter'))), input('course', t('param.course'), 'db')]),
    topic('status', [pill(commandPill('done', word('done'))), input('task', t('param.task'), tutorial)]),
    topic('move', [pill(commandPill('move', word('move'))), input('task', t('param.task'), tutorial)]),
    topic('note', [pill(commandPill('note', word('note'))), input('course', t('param.course'), t('help.note.sample'))]),
    topic('notes', [pill(commandPill('notes', word('notes'))), input('text', t('param.noteText'), t('help.notes.sample'))]),
    topic('timer', [pill(commandPill('timer', word('timer'))), input('duration', t('param.duration'), '25')]),
    topic('focus', [pill(commandPill('focus', word('focus'))), input('task', t('param.task'), tutorial)]),
    topic('scope'),
    topic('pills', [pill(commandPill('task', word('task'))), pill(textPill('title', 'abc')), input('date', t('param.date'), t('help.pills.sample'))]),
    topic('calc'),
    topic('dates'),
    topic('counts'),
    topic('app'),
    topic('keys'),
  ];
};

export const HELP_QUERY = /^\s*(?:\?|help\b|hilfe\b)/i;

export const helpSource: SearchSource = {
  id: 'help',
  get chip() {
    return t('chip.try');
  },
  title: () => t('src.help'),
  search({ query, actions }) {
    if (!HELP_QUERY.test(query)) return [];
    const tokens = query.replace(HELP_QUERY, '').toLowerCase().split(/\s+/).filter(Boolean);
    const guide = {
      key: 'guide',
      score: 1000,
      icon: <Icon name="book" size={15} />,
      title: t('help.guide'),
      preview: (
        <span className="finder__help">
          <span className="finder__title">{t('help.guide')}</span>
          <span className="finder__sub finder__sub--wrap">{t('help.guideText')}</span>
        </span>
      ),
      chip: t('chip.open'),
      onSelect: () => actions.openGuide(),
    };
    const found = topics().flatMap((topic, i) => {
      // Plain substring matching: fuzzy letter matching would pull in unrelated topics.
      const haystack = `${topic.title} ${topic.keywords} ${topic.text}`.toLowerCase();
      const score = tokens.every((t) => haystack.includes(t))
        ? 1 + tokens.filter((t) => topic.title.toLowerCase().includes(t)).length
        : null;
      if (score === null) return [];
      return {
        key: topic.title,
        score: score - i * 0.001,
        icon: <Icon name="help" size={15} />,
        title: topic.title,
        preview: (
          <span className="finder__help">
            <span className="finder__title">{topic.title}</span>
            <span className="finder__sub finder__sub--wrap">{topic.text}</span>
            {topic.example && <code className="finder__example">{topic.example}</code>}
          </span>
        ),
        // Typing the example into the bar lets the user try it right away.
        fill: topic.tokens ?? (topic.example ? [text(topic.example)] : undefined),
        chip: topic.example ? t('chip.try') : undefined,
      };
    }).sort((a, b) => b.score - a.score);
    return [guide, ...found];
  },
};
