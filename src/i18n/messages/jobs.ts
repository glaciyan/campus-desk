import { defineMessages } from '../define';

/** The island (src/jobs): timers, focus, notices, undo, sync and conflicts. */
export default defineMessages(
  {
    'island.open': 'Open: {label}',
    'island.show': 'Show: {label}',
    'island.dismiss': 'Dismiss',

    'timer.default': 'Timer',
    'timer.named': 'Timer “{label}”',
    'timer.done': 'Done',
    'timer.paused': 'Paused',
    'timer.doneLabel': '{name}, done',
    'timer.leftLabel': '{name}, {clock} left',
    'timer.pausedLeftLabel': '{name}, paused, {clock} left',
    'timer.restart': 'Restart timer',
    'timer.resume': 'Resume timer',
    'timer.pause': 'Pause timer',
    'timer.stop': 'Stop timer',

    'focus.work': 'Focus',
    'focus.break': 'Break',
    'focus.leftLabel': '{phase}, {clock} left',
    'focus.pausedLeftLabel': '{phase}, paused, {clock} left',
    'focus.pausedHeading': '{phase} · paused',
    'focus.resume': 'Resume',
    'focus.pause': 'Pause',
    'focus.markDone': 'Mark the task done',
    'focus.stop': 'Stop focus',

    'notice.added': 'Added',
    'notice.taskCreated': 'Task created',
    'notice.taskCreatedLabel': 'Task created: {title}',
    'notice.taskAddedTo': 'Task added to {course}',
    'notice.openTask': 'Open task',
    'notice.new': 'New',

    // The lobes beside the search bar hold about 9 characters (--island-text), so these are short.
    'undo.undo': 'Undo',
    'undo.short': 'Undo',

    'sync.offline': 'Offline',
    'sync.unsaved': 'Unsaved',
    'sync.notSynced': 'Not synced',
    'sync.label': { one: '{state}: {count} change waiting', other: '{state}: {count} changes waiting' },
    'sync.changes': { one: '{count} change', other: '{count} changes' },
    'sync.someChanges': 'Some changes',
    'sync.savedLocal': '{changes} saved on this device only',
    'sync.now': 'Sync now',

    'conflict.short': 'Conflict',
    'conflict.heading': 'Sync conflict',
    'conflict.label': 'Sync conflict: {detail}',
    'conflict.overlap.message': 'Edited on another device too',
    'conflict.overlap.one': '“{name}” was also edited on another device',
    'conflict.overlap.many': { one: '“{name}” and {count} more were also edited on another device', other: '“{name}” and {count} more were also edited on another device' },
    'conflict.overlap.detail':
      'Some of your changes clash with changes made on another device. Your local edits are kept until you choose.',
    'conflict.rollback.message': 'Server copy is older or different',
    'conflict.rollback.detail':
      'The server holds an older or different version than this device last saw (restored from a backup, or tampered with). Your local copy is kept until you choose.',
    'conflict.integrity.message': 'Server copy failed its check',
    'conflict.integrity.detail':
      'Data on the server failed its integrity check and was ignored. Your local copy is kept; you can overwrite the server with it.',
    'conflict.loadTheirs': 'Use the synced version',
    'conflict.keepMine': 'Keep this device’s version',
  },
  {
    'island.open': 'Öffnen: {label}',
    'island.show': 'Anzeigen: {label}',
    'island.dismiss': 'Ausblenden',

    'timer.default': 'Timer',
    'timer.named': 'Timer „{label}“',
    'timer.done': 'Fertig',
    'timer.paused': 'Pausiert',
    'timer.doneLabel': '{name}, abgelaufen',
    'timer.leftLabel': '{name}, noch {clock}',
    'timer.pausedLeftLabel': '{name}, pausiert, noch {clock}',
    'timer.restart': 'Timer neu starten',
    'timer.resume': 'Timer fortsetzen',
    'timer.pause': 'Timer pausieren',
    'timer.stop': 'Timer stoppen',

    'focus.work': 'Fokus',
    'focus.break': 'Pause',
    'focus.leftLabel': '{phase}, noch {clock}',
    'focus.pausedLeftLabel': '{phase}, pausiert, noch {clock}',
    'focus.pausedHeading': '{phase} · pausiert',
    'focus.resume': 'Fortsetzen',
    'focus.pause': 'Pausieren',
    'focus.markDone': 'Aufgabe als erledigt markieren',
    'focus.stop': 'Fokus beenden',

    'notice.added': 'Neu',
    'notice.taskCreated': 'Aufgabe erstellt',
    'notice.taskCreatedLabel': 'Aufgabe erstellt: {title}',
    'notice.taskAddedTo': 'Aufgabe zu {course} hinzugefügt',
    'notice.openTask': 'Aufgabe öffnen',
    'notice.new': 'Neu',

    'undo.undo': 'Rückgängig',
    'undo.short': 'Zurück',

    'sync.offline': 'Offline',
    'sync.unsaved': 'Lokal',
    'sync.notSynced': 'Nicht synchronisiert',
    'sync.label': { one: '{state}: {count} Änderung wartet', other: '{state}: {count} Änderungen warten' },
    'sync.changes': { one: '{count} Änderung', other: '{count} Änderungen' },
    'sync.someChanges': 'Einige Änderungen',
    'sync.savedLocal': '{changes} nur auf diesem Gerät gespeichert',
    'sync.now': 'Jetzt synchronisieren',

    'conflict.short': 'Konflikt',
    'conflict.heading': 'Synchronisierungskonflikt',
    'conflict.label': 'Synchronisierungskonflikt: {detail}',
    'conflict.overlap.message': 'Auch auf einem anderen Gerät bearbeitet',
    'conflict.overlap.one': '„{name}“ wurde auch auf einem anderen Gerät bearbeitet',
    'conflict.overlap.many': { one: '„{name}“ und {count} weiteres wurden auch auf einem anderen Gerät bearbeitet', other: '„{name}“ und {count} weitere wurden auch auf einem anderen Gerät bearbeitet' },
    'conflict.overlap.detail':
      'Einige deiner Änderungen kollidieren mit Änderungen von einem anderen Gerät. Deine lokalen Änderungen bleiben erhalten, bis du dich entscheidest.',
    'conflict.rollback.message': 'Serverkopie ist älter oder anders',
    'conflict.rollback.detail':
      'Der Server hat eine ältere oder andere Version, als dieses Gerät zuletzt gesehen hat (aus einem Backup wiederhergestellt oder manipuliert). Deine lokale Kopie bleibt erhalten, bis du dich entscheidest.',
    'conflict.integrity.message': 'Serverkopie hat die Prüfung nicht bestanden',
    'conflict.integrity.detail':
      'Daten auf dem Server haben die Integritätsprüfung nicht bestanden und wurden ignoriert. Deine lokale Kopie bleibt erhalten; du kannst den Server damit überschreiben.',
    'conflict.loadTheirs': 'Synchronisierte Version verwenden',
    'conflict.keepMine': 'Version dieses Geräts behalten',
  }
);
