import { defineMessages } from '../define';

/** Words every part of the app shares: statuses, views, counts, deadlines. */
export default defineMessages(
  {
    'status.backlog': 'Backlog',
    'status.todo': 'To do',
    'status.in_progress': 'Doing Today',
    'status.done': 'Done',
    'status.old': 'Old',

    'view.kanban': 'Kanban',
    'view.calendar': 'Calendar',
    'view.mensa': 'Mensa',

    'count.tasks': { one: '{count} task', other: '{count} tasks' },
    'count.matches': { one: '{count} match', other: '{count} matches' },
    'count.courses': { one: '{count} course', other: '{count} courses' },
    'count.notes': { one: '{count} note', other: '{count} notes' },
    'count.days': { one: '{count} day', other: '{count} days' },
    'count.daysAgo': { one: '{count} day ago', other: '{count} days ago' },

    'deadline.today': 'due today',
    'deadline.tomorrow': 'due tomorrow',
    'deadline.in': { one: 'in {count} day', other: 'in {count} days' },
    'deadline.overdue': { one: '{count} day overdue', other: '{count} days overdue' },
    'deadline.short.overdue': 'overdue',
    'deadline.short.today': 'today',
    'deadline.short.tomorrow': 'tomorrow',
    'deadline.noDeadline': 'no deadline',
    'deadline.due': 'due {date}',

    'common.close': 'Close',
    'common.today': 'Today',
    'common.clear': 'Clear',
    'common.select': 'Select',
  },
  {
    'status.backlog': 'Backlog',
    'status.todo': 'To-do',
    'status.in_progress': 'Doing Today',
    'status.done': 'Fertig',
    'status.old': 'Archiv',

    'view.kanban': 'Kanban',
    'view.calendar': 'Kalender',
    'view.mensa': 'Mensa',

    'count.tasks': { one: '{count} Aufgabe', other: '{count} Aufgaben' },
    'count.matches': { one: '{count} Treffer', other: '{count} Treffer' },
    'count.courses': { one: '{count} Kurs', other: '{count} Kurse' },
    'count.notes': { one: '{count} Notiz', other: '{count} Notizen' },
    'count.days': { one: '{count} Tag', other: '{count} Tage' },
    'count.daysAgo': { one: 'vor {count} Tag', other: 'vor {count} Tagen' },

    'deadline.today': 'heute fällig',
    'deadline.tomorrow': 'morgen fällig',
    'deadline.in': { one: 'in {count} Tag', other: 'in {count} Tagen' },
    'deadline.overdue': { one: '{count} Tag überfällig', other: '{count} Tage überfällig' },
    'deadline.short.overdue': 'überfällig',
    'deadline.short.today': 'heute',
    'deadline.short.tomorrow': 'morgen',
    'deadline.noDeadline': 'keine Frist',
    'deadline.due': 'fällig {date}',

    'common.close': 'Schließen',
    'common.today': 'Heute',
    'common.clear': 'Leeren',
    'common.select': 'Auswählen',
  }
);
