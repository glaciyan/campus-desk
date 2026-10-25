import { defineMessages } from '../define';

/** Dragging cards and chips: the screen reader's live announcements and the hidden instructions. */
export default defineMessages(
  {
    'dnd.instructions':
      'To move it, press Space, then use the arrow keys. Press Space or Enter to drop it, or Escape to cancel. Press Enter to open it.',
    'dnd.instructionsCalendar':
      'To move it, press Space. Arrow keys move it by a day or a week, Page Up and Page Down by a month, Delete onto “No deadline”. Press Space or Enter to drop it, or Escape to cancel.',
    'dnd.roleTask': 'movable task',
    'dnd.picked': 'Picked up “{title}”.',
    'dnd.pickedColumn': 'Picked up “{title}” in {status}, position {position} of {count}.',
    'dnd.overColumn': '“{title}” is in {status}, position {position} of {count}.',
    'dnd.droppedColumn': '“{title}” moved to {status}, position {position} of {count}.',
    'dnd.overDay': '“{title}” is over {date}.',
    'dnd.droppedDay': '“{title}” is now due {date}.',
    'dnd.overNoDeadline': '“{title}” is over “No deadline”.',
    'dnd.droppedNoDeadline': '“{title}” has no deadline now.',
    'dnd.overMonth': '“{title}” is over {month}.',
    'dnd.overNone': '“{title}” is not over a place to drop it.',
    'dnd.cancelled': 'Moving “{title}” was cancelled. It is back where it was.',
    'dnd.noDeadline': 'No deadline',
    'dnd.noDeadlineHint': 'Drop here to remove the deadline',
    'dnd.movedTo': 'Moved to {status}',
    'dnd.dueOn': 'Now due {date}',
    'dnd.deadlineRemoved': 'Deadline removed',
  },
  {
    'dnd.instructions':
      'Zum Verschieben Leertaste drücken, dann die Pfeiltasten benutzen. Mit Leertaste oder Enter ablegen, mit Escape abbrechen. Enter öffnet die Aufgabe.',
    'dnd.instructionsCalendar':
      'Zum Verschieben Leertaste drücken. Die Pfeiltasten verschieben um einen Tag oder eine Woche, Bild auf und Bild ab um einen Monat, Entf auf „Keine Frist“. Mit Leertaste oder Enter ablegen, mit Escape abbrechen.',
    'dnd.roleTask': 'verschiebbare Aufgabe',
    'dnd.picked': '„{title}“ aufgenommen.',
    'dnd.pickedColumn': '„{title}“ in {status} aufgenommen, Position {position} von {count}.',
    'dnd.overColumn': '„{title}“ ist in {status}, Position {position} von {count}.',
    'dnd.droppedColumn': '„{title}“ nach {status} verschoben, Position {position} von {count}.',
    'dnd.overDay': '„{title}“ ist über {date}.',
    'dnd.droppedDay': '„{title}“ ist jetzt am {date} fällig.',
    'dnd.overNoDeadline': '„{title}“ ist über „Keine Frist“.',
    'dnd.droppedNoDeadline': '„{title}“ hat jetzt keine Frist.',
    'dnd.overMonth': '„{title}“ ist über {month}.',
    'dnd.overNone': '„{title}“ ist über keiner Ablage.',
    'dnd.cancelled': 'Verschieben von „{title}“ abgebrochen. Die Aufgabe ist wieder an ihrem Platz.',
    'dnd.noDeadline': 'Keine Frist',
    'dnd.noDeadlineHint': 'Hier ablegen, um die Frist zu entfernen',
    'dnd.movedTo': 'Nach {status} verschoben',
    'dnd.dueOn': 'Jetzt am {date} fällig',
    'dnd.deadlineRemoved': 'Frist entfernt',
  }
);
