import { defineMessages } from '../define';

/** The task sheet, its checklist, the pickers and the calendar. */
export default defineMessages(
  {
    'sheet.noCourse': 'No course',
    'sheet.addCourse': '+ Course',
    'sheet.course': 'Course',
    'sheet.status': 'Status',
    'sheet.delete': 'Delete task',
    'sheet.title': 'Title',
    'sheet.description': 'Description',
    'sheet.descriptionHint': 'Add details (Markdown supported)',
    'sheet.deadline': 'Deadline',
    'sheet.addDeadline': 'Add a deadline',

    'subtasks.title': 'Subtasks',
    'subtasks.add': 'Add a subtask',
    'subtasks.one': 'Subtask',
    'subtasks.done': 'Done · {count}',
    'subtasks.delete': 'Delete “{title}”',

    'datepicker.weekdays': 'Mo,Tu,We,Th,Fr,Sa,Su',
    'datepicker.pick': 'Pick a date',
    'datepicker.clear': 'Clear date',
    'datepicker.prev': 'Previous month',
    'datepicker.next': 'Next month',

    'color.change': 'Change course color',
    'color.choose': 'Choose color {color}',

    'volume.muteChimes': 'Mute chimes',
    'volume.unmute': 'Unmute',
    'volume.mute': 'Mute',
    'volume.label': 'Chime volume',
    'volume.off': 'Off',

    'calendar.yesterday': 'yesterday',
    'calendar.dueFuture': { one: '{count} task due {when}', other: '{count} tasks due {when}' },
    'calendar.duePast': { one: '{count} task was due {when}', other: '{count} tasks were due {when}' },
    'calendar.prev': 'Previous month',
    'calendar.next': 'Next month',
    'calendar.empty': 'No tasks due on this day.',
    'calendar.dayLabel': '{date}, {tasks}',
    'calendar.addOn': 'Add task on {date}',
    'calendar.add': 'Add task',
    'calendar.more': '+{count} more',
  },
  {
    'sheet.noCourse': 'Kein Kurs',
    'sheet.addCourse': '+ Kurs',
    'sheet.course': 'Kurs',
    'sheet.status': 'Status',
    'sheet.delete': 'Aufgabe löschen',
    'sheet.title': 'Titel',
    'sheet.description': 'Beschreibung',
    'sheet.descriptionHint': 'Details hinzufügen (Markdown wird unterstützt)',
    'sheet.deadline': 'Frist',
    'sheet.addDeadline': 'Frist hinzufügen',

    'subtasks.title': 'Teilaufgaben',
    'subtasks.add': 'Teilaufgabe hinzufügen',
    'subtasks.one': 'Teilaufgabe',
    'subtasks.done': 'Erledigt · {count}',
    'subtasks.delete': '„{title}“ löschen',

    'datepicker.weekdays': 'Mo,Di,Mi,Do,Fr,Sa,So',
    'datepicker.pick': 'Datum wählen',
    'datepicker.clear': 'Datum entfernen',
    'datepicker.prev': 'Vorheriger Monat',
    'datepicker.next': 'Nächster Monat',

    'color.change': 'Kursfarbe ändern',
    'color.choose': 'Farbe {color} wählen',

    'volume.muteChimes': 'Signaltöne stummschalten',
    'volume.unmute': 'Ton einschalten',
    'volume.mute': 'Stummschalten',
    'volume.label': 'Lautstärke der Signaltöne',
    'volume.off': 'Aus',

    'calendar.yesterday': 'gestern',
    'calendar.dueFuture': { one: '{count} Aufgabe {when} fällig', other: '{count} Aufgaben {when} fällig' },
    'calendar.duePast': { one: '{count} Aufgabe war {when} fällig', other: '{count} Aufgaben waren {when} fällig' },
    'calendar.prev': 'Vorheriger Monat',
    'calendar.next': 'Nächster Monat',
    'calendar.empty': 'An diesem Tag ist nichts fällig.',
    'calendar.dayLabel': '{date}, {tasks}',
    'calendar.addOn': 'Aufgabe am {date} hinzufügen',
    'calendar.add': 'Aufgabe hinzufügen',
    'calendar.more': '+{count} weitere',
  }
);
