import Icon from '../../components/Icons';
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
    title: 'Commands',
    text: 'Type a command and a space: task, done, doing, reopen, backlog, move, delete, timer, focus. The word becomes a pill and its first argument opens as a box with the cursor in it; Tab (or a click on a suggestion) fills it and opens the next one.',
    example: 'task ',
    keywords: 'command pill verb slot argument',
  },
  {
    title: 'Add a task',
    text: 'task, the title, Tab, then optionally the course and the date (Tab on an empty box skips it). New tasks start as To do. Enter creates it right away with what the preview shows.',
    example: 'task Read chapter 5 ⇥ db ⇥ friday',
    tokens: [pill(commandPill('task', 'task')), pill(textPill('title', 'Read chapter 5')), input('course', 'course', 'db')],
    keywords: 'new create add quick todo',
  },
  {
    title: 'Mark a task done',
    text: 'done, doing, reopen (or pull) or backlog (or later), then part of the task name in the box. The best match is previewed; Enter applies it, other matches are listed below.',
    example: 'done tutorial',
    tokens: [pill(commandPill('done', 'done')), input('task', 'task', 'tutorial')],
    keywords: 'finish complete start status update doing reopen pull backlog later someday',
  },
  {
    title: 'Delete a task',
    text: 'delete (or remove, trash), then part of the task name. Enter deletes the best match; the island shows Undo.',
    example: 'delete tutorial',
    tokens: [pill(commandPill('delete', 'delete')), input('task', 'task', 'tutorial')],
    keywords: 'remove trash erase undo',
  },
  {
    title: 'Move a deadline',
    text: 'move (or postpone, reschedule), the task, Tab, then a date or an amount like “by 2 days”.',
    example: 'move tutorial ⇥ friday',
    tokens: [pill(commandPill('move', 'move')), input('task', 'task', 'tutorial')],
    keywords: 'reschedule postpone deadline date later',
  },
  {
    title: 'Start a timer',
    text: 'timer (or countdown) and a length: 25, 25 min, 1h30, 90s or 25:00 (a bare number is minutes), optionally Tab and a label. It runs in the island that grows out of the search bar; click the ring or the time to open it, with pause and stop.',
    example: 'timer 25',
    tokens: [pill(commandPill('timer', 'timer')), input('duration', 'duration', '25')],
    keywords: 'timer countdown pomodoro stopwatch alarm minutes island background',
  },
  {
    title: 'Focus on a task',
    text: 'focus (or pomodoro), the task, optionally Tab and a work time, Tab and a pause time (25 and 5 min by default). The island counts down the work in the course colour, then the pause in a calm green, and repeats until you stop it; it chimes at every switch (rising into work, falling into the pause). The task sits under the clock with a button to mark it done. A To do task moves to Doing.',
    example: 'focus tutorial',
    tokens: [pill(commandPill('focus', 'focus')), input('task', 'task', 'tutorial')],
    keywords: 'focus pomodoro session concentrate work timer island',
  },
  {
    title: 'Limit to one course',
    text: '@ plus a course name puts it as a pill at the start. Results are then only from that course, and new tasks go into it.',
    example: '@data',
    keywords: 'scope filter course pill chip at',
  },
  {
    title: 'Pills',
    text: 'What you type in a box is resolved to its top suggestion when you press Enter. Tab turns it into a pill first; Backspace on an empty box opens the previous pill again.',
    example: 'task abc ⇥ ⇥ fri',
    tokens: [pill(commandPill('task', 'task')), pill(textPill('title', 'abc')), input('date', 'date', 'fri')],
    keywords: 'tab complete autocomplete suggestion date status course ghost chip pill',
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
    text: 'overdue, today, this week, open, todo, doing, backlog, done or old show how many tasks match and list them.',
    example: 'overdue',
    keywords: 'count how many overdue deadline',
  },
  {
    title: 'App commands',
    text: 'Switch view with kanban, calendar or mensa. Also dark, light, lock, sign out, settings, account, history, export, sort, archive and delete archived: everything the buttons do.',
    example: 'calendar',
    keywords: 'view theme dark light lock calendar kanban settings account history export sort archive sign out delete',
  },
  {
    title: 'Keys',
    text: '/ or Ctrl/Cmd+K focuses the bar. Enter runs the highlighted row, Tab accepts the gray completion, Esc clears and closes.',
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
        fill: topic.tokens ?? (topic.example ? [text(topic.example)] : undefined),
        chip: topic.example ? 'try' : undefined,
      };
    }).sort((a, b) => b.score - a.score);
    return [guide, ...topics];
  },
};
