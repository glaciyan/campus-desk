import Icon from '../../components/Icons';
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
  /** Extra words that find this topic. */
  keywords: string;
}

const TOPICS: Topic[] = [
  {
    title: 'Find things',
    text: 'Type to search links, Moodle courses, courses, tasks and the Mensa menu. Arrow keys move, Enter opens.',
    example: 'database',
    keywords: 'search links moodle courses tasks mensa open',
  },
  {
    title: 'Add a task',
    text: 'task Title, course, date, status. The comma ends the title; the rest is optional and in any order.',
    example: 'task Read chapter 5, db friday doing',
    keywords: 'new create add quick todo',
  },
  {
    title: 'Mark a task done',
    text: 'done, doing or reopen, then the task. Choose the task from the list: it becomes a chip, then Enter applies it.',
    example: 'done tutorial',
    keywords: 'finish complete start status update doing reopen',
  },
  {
    title: 'Move a deadline',
    text: 'move (or postpone, reschedule), pick the task, then a date or an amount like “by 2 days”.',
    example: 'move tutorial to friday',
    keywords: 'reschedule postpone deadline date later',
  },
  {
    title: 'Limit to one course',
    text: '@ plus a course name pins it as a chip. Results are then only from that course, and new tasks go into it.',
    example: '@data',
    keywords: 'scope filter course chip at',
  },
  {
    title: 'Chips',
    text: 'Courses, tasks, dates and statuses are chosen as chips: press Tab on the gray suggestion, or pick a row. Backspace removes a chip.',
    example: 'task abc, fri',
    keywords: 'tab complete autocomplete suggestion date status course ghost',
  },
  {
    title: 'Calculator',
    text: 'Type a calculation and the result appears next to it. Enter copies it.',
    example: '2*(3+4)',
    keywords: 'math calculate sqrt percent',
  },
  {
    title: 'Date math',
    text: 'days until a date, days since, or a date plus or minus some days or weeks.',
    example: 'days until 24 dec',
    keywords: 'date days weeks until since countdown',
  },
  {
    title: 'Task counts',
    text: 'overdue, today, this week, open, todo, doing, done or old show how many tasks match and list them.',
    example: 'overdue',
    keywords: 'count how many overdue deadline',
  },
  {
    title: 'Commands',
    text: 'Switch view with kanban, table, calendar or mensa. Also dark, light and lock.',
    example: 'table',
    keywords: 'view theme dark light lock calendar kanban',
  },
  {
    title: 'Keys',
    text: '/ or Ctrl/Cmd+K focuses the bar. Tab accepts a suggestion, Enter runs, Esc clears and closes.',
    example: '',
    keywords: 'keyboard shortcut keys tab enter escape',
  },
];

export const HELP_QUERY = /^\s*(?:\?|help\b)/i;

export const helpSource: SearchSource = {
  id: 'help',
  chip: 'try',
  title: () => 'How search works',
  search({ query, actions }) {
    if (!HELP_QUERY.test(query)) return [];
    const tokens = query.replace(HELP_QUERY, '').toLowerCase().split(/\s+/).filter(Boolean);
    const guide = {
      key: 'guide',
      score: 1000,
      icon: <Icon name="book" size={15} />,
      title: 'Read the full guide',
      preview: (
        <span className="finder__help">
          <span className="finder__title">Read the full guide</span>
          <span className="finder__sub finder__sub--wrap">
            Complete documentation: every command, chip type and syntax, with examples.
          </span>
        </span>
      ),
      chip: 'open',
      onSelect: () => actions.openGuide(),
    };
    const topics = TOPICS.flatMap((topic, i) => {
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
        complete: topic.example || query,
        chip: topic.example ? 'try' : undefined,
        onSelect: () => {},
      };
    }).sort((a, b) => b.score - a.score);
    return [guide, ...topics];
  },
  ghosts: ({ query }) => (query.trim() && 'help'.startsWith(query.trim().toLowerCase()) ? [{ text: 'help', rank: 2 }] : []),
};
