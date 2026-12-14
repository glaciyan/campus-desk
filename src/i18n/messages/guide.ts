import { defineMessages } from '../define';

/**
 * The search guide (components/SearchGuide.tsx). Rich messages use <b>, <em>,
 * <code> and <kbd>. Keep in sync with the README's "Search bar" section.
 *
 * Only the guide's own chunk imports this file (see `registerMessages`), so
 * it stays out of the main bundle.
 */
export default defineMessages(
  {
    'guide.title': 'Search guide',
    'guide.group.basics': 'Basics',
    'guide.group.search': 'Search',
    'guide.group.actions': 'Actions',
    'guide.group.quick': 'Quick answers',
    'guide.group.help': 'Help',

    'guide.overview.title': 'Overview',
    'guide.overview.intro':
      'The search bar at the top is the quickest way around the app. It finds links, courses, tasks, notes and Mensa dishes, and it can also <em>do</em> things: add and update tasks, write notes, switch views, calculate, count and lock the app.',
    'guide.overview.openingH': 'Opening it',
    'guide.overview.opening':
      'Press <kbd>/</kbd> or <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>K</kbd> from anywhere on the board, or click the bar (not while a dialog is open). With nothing typed it shows your quick links for the active semester.',
    'guide.overview.whatH': 'What you see while typing',
    'guide.overview.li1':
      '<b>Result groups.</b> Quick answers and commands come first, then app commands, links, courses, tasks, notes and the Mensa. Move with <kbd>↑</kbd> <kbd>↓</kbd>, run with <kbd>Enter</kbd>.',
    'guide.overview.li2':
      '<b>Gray completion.</b> Faint text after your cursor completes the highlighted row, like Spotlight. <kbd>Tab</kbd> accepts it.',
    'guide.overview.li3':
      "<b>Commands.</b> <code>task</code>, <code>done</code>, <code>move</code> … followed by a space become a pill, the search icon turns into the command's icon, and boxes take its arguments. See <em>Commands and pills</em>.",
    'guide.overview.li4':
      '<b>Gray tag after your text.</b> It tells you what <kbd>Enter</kbd> will do for the highlighted row (<code>— open</code>, <code>— create</code>), or shows a quick answer (<code>= 14</code>, <code>3 tasks</code>).',
    'guide.overview.help': 'Type <code>?</code> at any time for a short, clickable cheat sheet.',

    'guide.keys.title': 'Keyboard',
    'guide.keys.slash': 'Focus the search bar from anywhere (not while typing in another field for <kbd>/</kbd>).',
    'guide.keys.arrows': 'Move through the results.',
    'guide.keys.enter':
      'Run the highlighted row. A command runs right away: what you typed in the open box uses its top suggestion, exactly as the preview shows. Rows that only choose something (a command name, a task to pick) fill it in and keep the bar open. <code>note</code> and <code>notes</code> typed in full run at once, without a space.',
    'guide.keys.clickCode': 'Click',
    'guide.keys.click':
      "Runs the row — except a command's argument suggestions, which pick the pill (like Tab) so you can keep typing. The row's icon shows which: an arrow runs, a chevron picks.",
    'guide.keys.tab':
      'In a command: fill the open box with the highlighted suggestion (or the typed title) and open the next one; on an empty optional box, skip it. Elsewhere: accept the gray completion (→ only when the cursor is at the end).',
    'guide.keys.backspaceCode': 'Backspace',
    'guide.keys.backspace':
      'In an empty box: the previous pill opens as a box again, with its text; before the first box, the command turns back into its word.',
    'guide.keys.esc': 'Clears the bar (pills included); press again to close.',

    'guide.find.title': 'Finding things',
    'guide.find.intro':
      'Every word you type must match something in a result (typos and abbreviations are tolerated: it is a fuzzy match on word starts and letters). Words can be in any order.',
    'guide.find.linksH': 'Links and Moodle',
    'guide.find.links':
      'Courses with a Moodle id and every link you saved in Settings. Matches the title, tags (aliases), course, URL and semester. Links of other semesters rank lower; global links such as the canteen are always available. Enter opens the page in a new tab.',
    'guide.find.coursesH': 'Courses',
    'guide.find.courses': 'A course of the active semester. Enter or Tab pins it as the scope, like <code>@course</code>.',
    'guide.find.tasksH': 'Tasks',
    'guide.find.tasks': 'Matches title, course, status, description and deadline of tasks in the active semester. Enter opens the task.',
    'guide.find.notesH': 'Notes',
    'guide.find.notes':
      'Matches the title of notes in the active semester (untitled notes are not found this way). To search what they say, use <code>notes</code>; see <em>Notes</em>.',
    'guide.find.mensaH': 'Mensa',
    'guide.find.mensa':
      'Type <code>mensa</code> (or <code>canteen</code>) and add any of: a day, a diet, or free text. Without <code>mensa</code>, your words are matched against upcoming dishes.',
    'guide.find.mensa1': "The next day's main dishes.",
    'guide.find.mensa2c': 'mensa tomorrow',
    'guide.find.mensa2': 'Also <code>today</code>, <code>mon</code> … <code>fri</code>, or a day number.',
    'guide.find.mensa3': 'Diets: <code>veg</code>, <code>vegan</code>, <code>fish</code>, <code>meat</code>, <code>chicken</code>, <code>pork</code>, <code>beef</code>… (German works too).',
    'guide.find.mensa4c': 'mensa fri vegan curry',
    'guide.find.mensa4': 'Rules and free text combine.',
    'guide.find.mensaChoice':
      'Mensa searches use the canteen chosen on the Mensa page. Type <code>htwg</code> or <code>giessberg</code> to switch it.',
    'guide.find.mensaNote': 'The menu loads the first time the panel opens, so the first Mensa search can be empty for a moment.',

    'guide.pills.title': 'Commands and pills',
    'guide.pills.p1':
      'Type a command word and a space (or a comma): <code>task</code>, <code>done</code>, <code>doing</code>, <code>reopen</code>, <code>backlog</code>, <code>move</code>, <code>note</code>, <code>notes</code>, <code>timer</code>, <code>focus</code>. The word becomes a <b>command pill</b> and its first argument opens as a <b>box</b>: a tinted input with the cursor inside and a placeholder (<em>Title</em>, <em>course</em>, <em>task</em>) while empty. The bar then only shows that command: one preview row with what <kbd>Enter</kbd> will do, and suggestions for the open box. Dashed slots after it name the arguments still missing (faint ones are optional).',
    'guide.pills.p2':
      '<kbd>Tab</kbd> fills the box and opens the next one; Tab on an empty optional box skips it. <kbd>Backspace</kbd> in an empty box opens the previous pill again.',
    'guide.pills.p3': 'A <b>pill</b> is an argument chosen exactly. It looks like the same thing on a card or column:',
    'guide.pills.cmdC': '[task]',
    'guide.pills.cmd': '<b>Command</b>, a neutral outline. Backspace turns it back into text.',
    'guide.pills.textC': '[Read chapter 5]',
    'guide.pills.text': '<b>Free text</b> such as a task title, outlined.',
    'guide.pills.courseC': '[Databases]',
    'guide.pills.course': "<b>Course</b>, in the course's color.",
    'guide.pills.taskC': '[Read chapter 5]',
    'guide.pills.task': '<b>Task</b>, colored by its course.',
    'guide.pills.dateC': '[Fri 16 Oct]',
    'guide.pills.date': '<b>Date</b>, gray.',
    'guide.pills.typedH': 'Typed text or pills',
    'guide.pills.li1':
      "You don't have to fill every box with Tab: what you typed in the open box (<code>pro</code>, <code>tomo</code>, <code>tut</code>) resolves to its top suggestion, the preview shows the result, and <kbd>Enter</kbd> runs it. An empty box is never guessed.",
    'guide.pills.li2':
      '<kbd>Tab</kbd> turns what you typed into its pill (the gray completion in the box shows which one) and moves on.',
    'guide.pills.li3':
      'To use another suggestion than the top one, move to its row: <kbd>Enter</kbd> runs with it, <kbd>Tab</kbd> or a click makes it the pill.',
    'guide.pills.li4': 'Text that matches nothing (a course that does not exist) disables the preview row until you fix it.',

    'guide.scope.title': 'Limit to a course',
    'guide.scope.p':
      'Type <code>@</code> and a course name, then choose the course. It becomes a pill at the start of the bar and everything is limited to that course until you remove it.',
    'guide.scope.ex1c': '@data',
    'guide.scope.ex1': 'Suggests courses; Enter pins one.',
    'guide.scope.ex2c': '[Databases] tutorial',
    'guide.scope.ex2': 'Only tasks, notes, links and the Moodle entry of that course.',
    'guide.scope.ex3c': '[Databases] task Finish sheet, friday',
    'guide.scope.ex3': 'New tasks and notes go into the pinned course without naming it.',
    'guide.scope.note':
      'App commands and the Mensa are hidden while a course is pinned, since they have nothing course specific. Remove the pill (Backspace right after it, or the clear button) to pin another one.',

    'guide.add.title': 'Adding a task',
    'guide.add.intro':
      "<code>task</code> and a space open the title box. Type the title, <kbd>Tab</kbd>, then the course box opens, <kbd>Tab</kbd> again for the date box. Course and date are optional: Tab on an empty box skips it, Enter creates the task at any point. New tasks start as <em>To do</em>; a column's <em>Add task</em> button opens <code>task</code> here for that column instead, and a calendar day's with its date already filled in.",
    'guide.add.ex1c': 'task Read chapter 5',
    'guide.add.ex1': 'A task with no course and no deadline (Enter right away).',
    'guide.add.ex2c': 'task Read chapter 5 ⇥ ⇥ friday',
    'guide.add.ex2': 'With a deadline, no course (the empty course box is skipped).',
    'guide.add.ex3c': 'task test ⇥ Programming ⇥ tomo',
    'guide.add.ex3': 'The preview shows Programming, due tomorrow; Enter creates it.',
    'guide.add.ex4c': 'task test ⇥ pro',
    'guide.add.ex4': 'Enter right away: the course box resolves <code>pro</code> to Programming.',
    'guide.add.titleH': 'The title',
    'guide.add.titleP':
      'Everything in the title box is the title, commas included. To change it later, press Backspace in the empty boxes after it until it opens again.',
    'guide.add.courseH': 'Course',
    'guide.add.courseP':
      'The course box matches abbreviations (<code>db</code> → Databases, <code>tcs</code> → Theoretical CS); the best match is used and the others are listed. Courses come from the active semester only. With a pinned course there is no course box: the task goes into that course.',
    'guide.add.dateH': 'Date',
    'guide.add.dateP':
      "<code>today</code>, <code>tomorrow</code>, weekday names (the <em>next</em> one, never today), <code>next friday</code> (the one in next week), <code>next week</code> (Monday), <code>in 3 days</code>, <code>in 2 weeks</code>, <code>in a month</code>, <code>2026-10-20</code>, <code>24.10.</code>, <code>16 oct</code>, <code>oct 16th</code>, or just a day number such as <code>16</code> (this month's 16th, or next month's once it has passed; quick-add only). German day and month names work as well (<code>morgen</code>, <code>montag</code>, <code>okt</code>). The start of a word is enough while typing: <code>tomo</code> means tomorrow, <code>fr</code> Friday.",
    'guide.add.preview': 'The preview card shows exactly what will be created.',

    'guide.update.title': 'Changing tasks',
    'guide.update.statusH': 'Status',
    'guide.update.doneC': 'done tutorial',
    'guide.update.done': 'Also <code>finish</code>.',
    'guide.update.doingC': 'doing tutorial',
    'guide.update.doing': 'Also <code>start</code>. Moves the task to <em>Doing Today</em>.',
    'guide.update.reopenC': 'reopen tutorial',
    'guide.update.reopen': 'Also <code>pull</code>. Done, archived and Backlog tasks; moves them (back) to <em>To do</em>.',
    'guide.update.backlogC': 'backlog tutorial',
    'guide.update.backlog': 'Also <code>later</code>, <code>someday</code>. To do and Doing tasks; moves them to the <em>Backlog</em>.',
    'guide.update.statusP':
      'Type part of the name in the task box. The best match is previewed as a card; <kbd>Enter</kbd> applies it, and other matches are listed below. With the box empty, the list only picks a task (Enter fills it in, a second Enter applies it). Marking a task done celebrates as usual.',
    'guide.update.deadlineH': 'Deadline',
    'guide.update.moveC': 'move tutorial ⇥ friday',
    'guide.update.move': 'Also <code>postpone</code>, <code>reschedule</code>. Any date from the adding section.',
    'guide.update.byC': 'postpone tutorial ⇥ by 2 days',
    'guide.update.by': 'Shifts the current deadline (or today if there is none). Also <code>1 week</code>, <code>3d</code>.',
    'guide.update.deadlineP':
      'The task box comes first; Tab (or Enter, since nothing can run without a date yet) picks the task and opens the date box. The preview shows the change (<code>due Oct 12 → due Oct 16</code>) before you press Enter.',
    'guide.update.note':
      'With a task pill, two tasks with the same name are never mixed up: the cards show course, status and deadline so you can tell them apart. Done and archived tasks are excluded from <code>move</code>.',

    'guide.notes.title': 'Notes',
    'guide.notes.writeH': 'Writing',
    'guide.notes.ex1c': 'note',
    'guide.notes.ex1': '<kbd>Enter</kbd> opens a blank note right away.',
    'guide.notes.ex2c': 'note Lecture 3',
    'guide.notes.ex2': 'No course matches, so the text is the title.',
    'guide.notes.ex3c': 'note @databases Lecture 3',
    'guide.notes.ex3': 'Course and title in one go.',
    'guide.notes.ex4c': 'note data ⇥ Lecture 3',
    'guide.notes.ex4': 'The same with <kbd>Tab</kbd>.',
    'guide.notes.ex5c': '[Databases] note Lecture 3',
    'guide.notes.ex5': 'A pinned course is the course of the note.',
    'guide.notes.writeP':
      'Both boxes are optional and the course comes first. Text in the course box is taken as a course only if it clearly matches one (its start, the start of one of its words, or its initials); otherwise it is the title. After <code>@</code> any abbreviation counts and the words that follow are the title. The preview row shows which it is. The note opens with the cursor in its text.',
    'guide.notes.searchH': 'Searching',
    'guide.notes.ex6c': 'notes join',
    'guide.notes.ex6': 'Notes with <em>join</em> in the title or text, with a preview around the best match.',
    'guide.notes.ex7c': '[Databases] notes join',
    'guide.notes.ex7': 'Only in that course.',
    'guide.notes.ex8c': 'notes',
    'guide.notes.ex8': '<kbd>Enter</kbd> opens the Notes view; after a space, recent notes are listed too.',
    'guide.notes.searchP':
      'Words may come in any order, be misspelled a little (<em>normalisation</em> finds <em>normalization</em>) or be written without accents (<em>ubung</em> and <em>uebung</em> find <em>Übung</em>), and not every word has to occur. Notes that contain exactly what you typed come first. Enter opens the note at the best match; <kbd>Ctrl</kbd> <kbd>.</kbd> goes to the next one, <kbd>Ctrl</kbd> <kbd>,</kbd> back, until <kbd>Esc</kbd>.',
    'guide.notes.note': 'Notes in the Trash and of other semesters are not found.',

    'guide.timer.title': 'Timer',
    'guide.timer.ex1': 'Also <code>countdown</code>. A bare number is minutes.',
    'guide.timer.ex2c': 'timer 1h30 ⇥ Read paper',
    'guide.timer.ex2': 'With a label. Lengths: <code>25 min</code>, <code>90s</code>, <code>1h30</code>, <code>25:00</code>, up to 24 hours.',
    'guide.timer.p':
      'With the box empty, the list offers common lengths. Enter starts the timer, and the bar grows a black <b>island</b> out of both ends: a ring that empties on the left, the time left on the right. Click either to open the island below the bar, with pause/resume and stop and the time in large. A click outside, into the search, or <kbd>Esc</kbd> folds it back. When the timer runs out the island opens on <em>Done</em> and chimes again and again until you press dismiss or restart; after 10 seconds it goes away by itself. Until then a click outside, the search or <kbd>Esc</kbd> leave it open.',
    'guide.timer.note':
      'Several timers can run: the newest is in the island, the others float beside the bar as small squares; click one to bring it to the front. Timers live in this tab, survive a reload, and are never synced. Locking hides them until you unlock again. With a course pinned, the course name is the default label. A task created from the search bar also opens the island for a few seconds and shows the new card; click it to open the task.',
    'guide.timer.focusH': 'Focus',
    'guide.timer.focus1c': 'focus tutorial',
    'guide.timer.focus1': 'Also <code>pomodoro</code>. 25 minutes of work, then 5 of pause, on the best matching task.',
    'guide.timer.focus2c': 'focus tutorial ⇥ 50 ⇥ 10',
    'guide.timer.focus2': 'Work time, then pause time: any length the timer takes.',
    'guide.timer.focusP':
      "A focus session cycles between work and pause until you stop it. Work counts down in the course's colour, the pause in a calm green, and the island chimes at every switch. Opened, it shows the task under the clock (click it to open the task), a button to mark it done, and pause/resume. Starting a session moves a To do or Backlog task to Doing.",
    'guide.timer.island':
      'Deleting something (a task, the archive, a course, a semester, a link) or restoring an older version no longer asks first: the island shows what was done with an Undo button for a few seconds. Sync trouble (offline, or the server not taking changes) shows in the island too, with a button to try again, and once a day it lists overdue tasks and those due soon (the red and orange cards, Backlog ones included), with a button to move the overdue ones to tomorrow and one to pull the Backlog ones to To do.',

    'guide.app.title': 'App commands',
    'guide.app.viewC': 'kanban · calendar · notes · mensa',
    'guide.app.view': 'Switch the view. The current view is hidden.',
    'guide.app.themeC': 'dark · light · warm · cool',
    'guide.app.theme': 'Switch the theme or the colors. Hidden when it is already active.',
    'guide.app.sidebarC': 'sidebar',
    'guide.app.sidebar': 'Collapse the sidebar to its icon rail, or expand it again (also <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>B</kbd>, or a click on the rail).',
    'guide.app.lockC': 'lock',
    'guide.app.lock': 'Clears the vault key from this device; your password is needed next time.',
    'guide.app.p':
      "Each word you type must start one of the command's keywords, so <code>cal</code> or <code>tab</code> is enough. At least two characters are needed.",

    'guide.calc.title': 'Calculator',
    'guide.calc.p': 'A calculation shows its result right after your text as a gray tag. <kbd>Enter</kbd> copies the result.',
    'guide.calc.ex1': '→ <code>= 14</code>. Operators <code>+ − * / ^ %</code>, parentheses, <code>×</code> and <code>÷</code>.',
    'guide.calc.ex2': '→ <code>= 30</code>. A trailing <code>%</code> divides by 100.',
    'guide.calc.ex3': 'Functions: <code>sqrt abs round floor ceil sin cos tan ln log</code> (angles in radians).',
    'guide.calc.ex4': 'Constants <code>pi</code> and <code>e</code>. A decimal comma works (<code>3,5*2</code>).',
    'guide.calc.note': 'A plain number or ordinary text never produces an answer, so normal searches are not affected.',

    'guide.dates.title': 'Date math',
    'guide.dates.ex1c': 'days until 24 dec',
    'guide.dates.ex1': '→ <code>75 days</code>. Also <code>until</code>, <code>till</code>, <code>days to</code>.',
    'guide.dates.ex2c': 'days since 2026-01-01',
    'guide.dates.ex2': '→ <code>282 days ago</code>.',
    'guide.dates.ex3c': 'in 3 weeks',
    'guide.dates.ex3': '→ the date, e.g. <code>Sat 31 Oct</code>. Units: days, weeks, months.',
    'guide.dates.ex4c': 'friday + 2 weeks',
    'guide.dates.ex4': 'A date plus or minus an amount, e.g. <code>16 oct - 1 w</code>.',
    'guide.dates.note': 'A month counts as 30 days here. Dates without a year mean the next time they occur.',

    'guide.counts.title': 'Task counts',
    'guide.counts.p1':
      'Type one of these words alone to see how many tasks match, as a gray tag, with the tasks listed below (soonest deadline first). Enter opens a task.',
    'guide.counts.ex1c': 'overdue',
    'guide.counts.ex1': 'Open tasks whose deadline has passed.',
    'guide.counts.ex2c': 'today',
    'guide.counts.ex2': 'Open tasks due today.',
    'guide.counts.ex3c': 'this week',
    'guide.counts.ex3': 'Open tasks due within the next 7 days.',
    'guide.counts.ex4c': 'open · todo · doing · backlog · done · old',
    'guide.counts.ex4': 'By status. <em>Open</em> is to do, doing and backlog.',
    'guide.counts.p2': 'It counts the active semester, or only the pinned course when a course pill is set.',

    'guide.tips.title': 'Tips and limits',
    'guide.tips.li1': 'Everything done from the bar is a normal edit: it is saved automatically and appears in the version history.',
    'guide.tips.li2': 'Tasks are created in the active semester, and only courses of that semester can be chosen.',
    'guide.tips.li3': 'Pills and the course scope are cleared after a command runs, so every command starts fresh.',
    'guide.tips.li4': 'If a suggestion is not offered, the word probably does not match anything: check spelling, or press <kbd>?</kbd> for examples.',
    'guide.tips.li5':
      'Command words, dates and durations work in English and German whatever the interface language; date pills and suggestions follow the interface language (<code>Fri 16 Oct</code>).',
    'guide.tips.unsupportedH': 'Not supported',
    'guide.tips.n1': 'Only command words turn into pills by themselves; arguments become pills with Tab or a suggestion row (or are resolved when you press Enter).',
    'guide.tips.n2': 'Pasted text after a command goes into the open box as a whole (a pasted <code>task …</code> line becomes the title).',
    'guide.tips.n3': 'Typing <code>@course</code> again replaces the pinned course.',
    'guide.tips.n4': 'Deleting tasks or notes and editing descriptions are not available from the bar; open the task or note for that.',
  },
  {
    'guide.title': 'Suchanleitung',
    'guide.group.basics': 'Grundlagen',
    'guide.group.search': 'Suche',
    'guide.group.actions': 'Aktionen',
    'guide.group.quick': 'Schnelle Antworten',
    'guide.group.help': 'Hilfe',

    'guide.overview.title': 'Überblick',
    'guide.overview.intro':
      'Die Suchleiste oben ist der schnellste Weg durch die App. Sie findet Links, Kurse, Aufgaben, Notizen und Mensa-Gerichte und kann auch etwas <em>tun</em>: Aufgaben hinzufügen und ändern, Notizen schreiben, die Ansicht wechseln, rechnen, zählen und die App sperren.',
    'guide.overview.openingH': 'Öffnen',
    'guide.overview.opening':
      'Drücke <kbd>/</kbd> oder <kbd>Strg</kbd>/<kbd>Cmd</kbd> + <kbd>K</kbd> von überall auf dem Board aus oder klicke auf die Leiste (nicht bei geöffnetem Dialog). Ohne Eingabe zeigt sie deine Schnellzugriffe für das aktive Semester.',
    'guide.overview.whatH': 'Was du beim Tippen siehst',
    'guide.overview.li1':
      '<b>Ergebnisgruppen.</b> Schnelle Antworten und Befehle kommen zuerst, dann App-Befehle, Links, Kurse, Aufgaben, Notizen und die Mensa. Bewege dich mit <kbd>↑</kbd> <kbd>↓</kbd>, führe mit <kbd>Enter</kbd> aus.',
    'guide.overview.li2':
      '<b>Graue Vervollständigung.</b> Blasser Text hinter dem Cursor vervollständigt die markierte Zeile, wie bei Spotlight. <kbd>Tab</kbd> übernimmt ihn.',
    'guide.overview.li3':
      '<b>Befehle.</b> <code>aufgabe</code>, <code>erledigt</code>, <code>verschieben</code> … gefolgt von einem Leerzeichen werden zur Pille, das Suchsymbol wird zum Symbol des Befehls und Felder nehmen seine Argumente auf. Siehe <em>Befehle und Pillen</em>.',
    'guide.overview.li4':
      '<b>Graues Etikett nach deinem Text.</b> Es zeigt, was <kbd>Enter</kbd> für die markierte Zeile tut (<code>— öffnen</code>, <code>— erstellen</code>), oder eine schnelle Antwort (<code>= 14</code>, <code>3 Aufgaben</code>).',
    'guide.overview.help': 'Tippe jederzeit <code>?</code> für einen kurzen, anklickbaren Spickzettel.',

    'guide.keys.title': 'Tastatur',
    'guide.keys.slash': 'Fokussiert die Suchleiste von überall (<kbd>/</kbd> nicht, während du in ein anderes Feld tippst).',
    'guide.keys.arrows': 'Durch die Ergebnisse bewegen.',
    'guide.keys.enter':
      'Führt die markierte Zeile aus. Ein Befehl läuft sofort: Was du ins offene Feld getippt hast, nimmt den obersten Vorschlag, genau wie die Vorschau zeigt. Zeilen, die nur etwas auswählen (ein Befehlsname, eine Aufgabe), füllen es ein und lassen die Leiste offen. <code>notiz</code> und <code>notizen</code> laufen ausgeschrieben sofort, ohne Leerzeichen.',
    'guide.keys.clickCode': 'Klick',
    'guide.keys.click':
      'Führt die Zeile aus – außer bei den Argumentvorschlägen eines Befehls, die die Pille wählen (wie Tab), damit du weitertippen kannst. Das Symbol der Zeile zeigt es: Ein Pfeil führt aus, ein Winkel wählt.',
    'guide.keys.tab':
      'In einem Befehl: füllt das offene Feld mit dem markierten Vorschlag (oder dem getippten Titel) und öffnet das nächste; bei einem leeren optionalen Feld wird es übersprungen. Sonst: übernimmt die graue Vervollständigung (→ nur, wenn der Cursor am Ende steht).',
    'guide.keys.backspaceCode': 'Rücktaste',
    'guide.keys.backspace':
      'In einem leeren Feld: Die vorherige Pille öffnet sich wieder als Feld mit ihrem Text; vor dem ersten Feld wird der Befehl wieder zu seinem Wort.',
    'guide.keys.esc': 'Leert die Leiste (samt Pillen); ein zweites Mal schließt sie.',

    'guide.find.title': 'Dinge finden',
    'guide.find.intro':
      'Jedes Wort, das du tippst, muss zu etwas im Ergebnis passen (Tippfehler und Abkürzungen werden toleriert: Es ist eine unscharfe Suche nach Wortanfängen und Buchstaben). Die Reihenfolge der Wörter ist egal.',
    'guide.find.linksH': 'Links und Moodle',
    'guide.find.links':
      'Kurse mit einer Moodle-ID und jeder Link, den du in den Einstellungen gespeichert hast. Passt auf Titel, Tags (Aliase), Kurs, URL und Semester. Links anderer Semester ranken niedriger; globale Links wie die Mensa sind immer verfügbar. Enter öffnet die Seite in einem neuen Tab.',
    'guide.find.coursesH': 'Kurse',
    'guide.find.courses': 'Ein Kurs des aktiven Semesters. Enter oder Tab setzt ihn als Eingrenzung, wie <code>@kurs</code>.',
    'guide.find.tasksH': 'Aufgaben',
    'guide.find.tasks': 'Passt auf Titel, Kurs, Status, Beschreibung und Frist der Aufgaben im aktiven Semester. Enter öffnet die Aufgabe.',
    'guide.find.notesH': 'Notizen',
    'guide.find.notes':
      'Passt auf den Titel der Notizen im aktiven Semester (Notizen ohne Titel werden so nicht gefunden). Um ihren Text zu durchsuchen, nutze <code>notizen</code>; siehe <em>Notizen</em>.',
    'guide.find.mensaH': 'Mensa',
    'guide.find.mensa':
      'Tippe <code>mensa</code> (oder <code>canteen</code>) und füge Tag, Ernährungsform oder freien Text hinzu. Ohne <code>mensa</code> werden deine Wörter mit den kommenden Gerichten abgeglichen.',
    'guide.find.mensa1': 'Die Hauptgerichte des nächsten Tages.',
    'guide.find.mensa2c': 'mensa morgen',
    'guide.find.mensa2': 'Auch <code>heute</code>, <code>mo</code> … <code>fr</code> oder eine Tageszahl.',
    'guide.find.mensa3':
      'Ernährungsformen: <code>veg</code>, <code>vegan</code>, <code>fisch</code>, <code>fleisch</code>, <code>geflügel</code>, <code>schwein</code>, <code>rind</code>, <code>kalb</code> … (Englisch geht auch).',
    'guide.find.mensa4c': 'mensa fr vegan curry',
    'guide.find.mensa4': 'Regeln und freier Text lassen sich kombinieren.',
    'guide.find.mensaChoice':
      'Mensa-Suchen verwenden die auf der Mensa-Seite gewählte Mensa. Tippe <code>htwg</code> oder <code>giessberg</code>, um sie zu wechseln.',
    'guide.find.mensaNote': 'Der Speiseplan lädt beim ersten Öffnen des Panels, daher kann die erste Mensa-Suche kurz leer sein.',

    'guide.pills.title': 'Befehle und Pillen',
    'guide.pills.p1':
      'Tippe ein Befehlswort und ein Leerzeichen (oder ein Komma): <code>aufgabe</code>, <code>erledigt</code>, <code>starten</code>, <code>öffnen</code>, <code>später</code>, <code>verschieben</code>, <code>notiz</code>, <code>notizen</code>, <code>timer</code>, <code>fokus</code>. Das Wort wird zur <b>Befehlspille</b> und sein erstes Argument öffnet sich als <b>Feld</b>: eine getönte Eingabe mit dem Cursor darin und einem Platzhalter (<em>Titel</em>, <em>Kurs</em>, <em>Aufgabe</em>), solange sie leer ist. Die Leiste zeigt dann nur diesen Befehl: eine Vorschauzeile mit dem, was <kbd>Enter</kbd> tut, und Vorschläge für das offene Feld. Gestrichelte Felder dahinter nennen die noch fehlenden Argumente (blasse sind optional).',
    'guide.pills.p2':
      '<kbd>Tab</kbd> füllt das Feld und öffnet das nächste; Tab in einem leeren optionalen Feld überspringt es. <kbd>Rücktaste</kbd> in einem leeren Feld öffnet die vorherige Pille wieder.',
    'guide.pills.p3': 'Eine <b>Pille</b> ist ein genau gewähltes Argument. Sie sieht aus wie dasselbe auf einer Karte oder in einer Spalte:',
    'guide.pills.cmdC': '[aufgabe]',
    'guide.pills.cmd': '<b>Befehl</b>, ein neutraler Umriss. Die Rücktaste macht daraus wieder Text.',
    'guide.pills.textC': '[Kapitel 5 lesen]',
    'guide.pills.text': '<b>Freier Text</b> wie ein Aufgabentitel, mit Umriss.',
    'guide.pills.courseC': '[Datenbanken]',
    'guide.pills.course': '<b>Kurs</b>, in der Farbe des Kurses.',
    'guide.pills.taskC': '[Kapitel 5 lesen]',
    'guide.pills.task': '<b>Aufgabe</b>, in der Farbe ihres Kurses.',
    'guide.pills.dateC': '[Fr., 16. Okt.]',
    'guide.pills.date': '<b>Datum</b>, grau.',
    'guide.pills.typedH': 'Getippter Text oder Pillen',
    'guide.pills.li1':
      'Du musst nicht jedes Feld mit Tab füllen: Was du ins offene Feld getippt hast (<code>pro</code>, <code>mor</code>, <code>tut</code>), wird zum obersten Vorschlag aufgelöst, die Vorschau zeigt das Ergebnis und <kbd>Enter</kbd> führt es aus. Ein leeres Feld wird nie geraten.',
    'guide.pills.li2':
      '<kbd>Tab</kbd> macht aus dem Getippten seine Pille (die graue Vervollständigung im Feld zeigt, welche) und geht weiter.',
    'guide.pills.li3':
      'Um einen anderen als den obersten Vorschlag zu nutzen, gehe zu seiner Zeile: <kbd>Enter</kbd> führt damit aus, <kbd>Tab</kbd> oder ein Klick macht sie zur Pille.',
    'guide.pills.li4': 'Text, der zu nichts passt (ein Kurs, den es nicht gibt), deaktiviert die Vorschauzeile, bis du es korrigierst.',

    'guide.scope.title': 'Auf einen Kurs eingrenzen',
    'guide.scope.p':
      'Tippe <code>@</code> und einen Kursnamen und wähle den Kurs. Er wird zur Pille am Anfang der Leiste und alles ist auf diesen Kurs beschränkt, bis du sie entfernst.',
    'guide.scope.ex1c': '@daten',
    'guide.scope.ex1': 'Schlägt Kurse vor; Enter setzt einen.',
    'guide.scope.ex2c': '[Datenbanken] tutorium',
    'guide.scope.ex2': 'Nur Aufgaben, Notizen, Links und der Moodle-Eintrag dieses Kurses.',
    'guide.scope.ex3c': '[Datenbanken] aufgabe Blatt abgeben, freitag',
    'guide.scope.ex3': 'Neue Aufgaben und Notizen landen im gesetzten Kurs, ohne ihn zu nennen.',
    'guide.scope.note':
      'App-Befehle und die Mensa sind ausgeblendet, solange ein Kurs gesetzt ist, da sie nichts Kursspezifisches haben. Entferne die Pille (Rücktaste direkt danach oder der Leeren-Button), um einen anderen zu setzen.',

    'guide.add.title': 'Aufgabe hinzufügen',
    'guide.add.intro':
      '<code>aufgabe</code> und ein Leerzeichen öffnen das Titelfeld. Tippe den Titel, <kbd>Tab</kbd>, dann öffnet sich das Kursfeld, noch einmal <kbd>Tab</kbd> für das Datumsfeld. Kurs und Datum sind optional: Tab in einem leeren Feld überspringt es, Enter erstellt die Aufgabe jederzeit. Neue Aufgaben starten als <em>To-do</em>; der Button <em>Aufgabe hinzufügen</em> einer Spalte öffnet stattdessen <code>aufgabe</code> hier für diese Spalte, der eines Kalendertags mit bereits eingetragenem Datum.',
    'guide.add.ex1c': 'aufgabe Kapitel 5 lesen',
    'guide.add.ex1': 'Eine Aufgabe ohne Kurs und ohne Frist (gleich Enter).',
    'guide.add.ex2c': 'aufgabe Kapitel 5 lesen ⇥ ⇥ freitag',
    'guide.add.ex2': 'Mit Frist, ohne Kurs (das leere Kursfeld wird übersprungen).',
    'guide.add.ex3c': 'aufgabe Test ⇥ Programmierung ⇥ mor',
    'guide.add.ex3': 'Die Vorschau zeigt Programmierung, morgen fällig; Enter erstellt sie.',
    'guide.add.ex4c': 'aufgabe Test ⇥ pro',
    'guide.add.ex4': 'Gleich Enter: Das Kursfeld löst <code>pro</code> zu Programmierung auf.',
    'guide.add.titleH': 'Der Titel',
    'guide.add.titleP':
      'Alles im Titelfeld ist der Titel, Kommas inbegriffen. Um ihn später zu ändern, drücke die Rücktaste in den leeren Feldern dahinter, bis er sich wieder öffnet.',
    'guide.add.courseH': 'Kurs',
    'guide.add.courseP':
      'Das Kursfeld erkennt Abkürzungen (<code>db</code> → Datenbanken, <code>ti</code> → Theoretische Informatik); der beste Treffer wird verwendet, die anderen werden aufgelistet. Kurse stammen nur aus dem aktiven Semester. Bei einem gesetzten Kurs gibt es kein Kursfeld: Die Aufgabe kommt in diesen Kurs.',
    'guide.add.dateH': 'Datum',
    'guide.add.dateP':
      '<code>heute</code>, <code>morgen</code>, Wochentage (der <em>nächste</em>, nie heute), <code>nächsten Freitag</code> (der in der nächsten Woche), <code>nächste Woche</code> (Montag), <code>in 3 Tagen</code>, <code>in 2 Wochen</code>, <code>in einem Monat</code>, <code>2026-10-20</code>, <code>24.10.</code>, <code>16. Okt</code>, <code>Okt 16</code> oder nur eine Tageszahl wie <code>16</code> (der 16. dieses Monats oder des nächsten, wenn er vorbei ist; nur beim Schnellhinzufügen). Englische Tages- und Monatsnamen funktionieren genauso (<code>tomorrow</code>, <code>monday</code>, <code>oct</code>). Beim Tippen genügt der Wortanfang: <code>mor</code> bedeutet morgen, <code>fr</code> Freitag.',
    'guide.add.preview': 'Die Vorschaukarte zeigt genau, was erstellt wird.',

    'guide.update.title': 'Aufgaben ändern',
    'guide.update.statusH': 'Status',
    'guide.update.doneC': 'erledigt tutorium',
    'guide.update.done': 'Auch <code>fertig</code>.',
    'guide.update.doingC': 'starten tutorium',
    'guide.update.doing': 'Auch <code>anfangen</code>. Setzt die Aufgabe auf <em>Heute in Arbeit</em>.',
    'guide.update.reopenC': 'öffnen tutorium',
    'guide.update.reopen': 'Auch <code>holen</code>. Erledigte, archivierte und Backlog-Aufgaben; setzt sie (wieder) auf <em>To-do</em>.',
    'guide.update.backlogC': 'später tutorium',
    'guide.update.backlog': 'Auch <code>irgendwann</code>. To-do- und Heute-in-Arbeit-Aufgaben; verschiebt sie ins <em>Backlog</em>.',
    'guide.update.statusP':
      'Tippe einen Teil des Namens ins Aufgabenfeld. Der beste Treffer wird als Karte angezeigt; <kbd>Enter</kbd> wendet ihn an, weitere Treffer stehen darunter. Bei leerem Feld wählt die Liste nur eine Aufgabe (Enter füllt sie ein, ein zweites Enter wendet an). Eine Aufgabe als erledigt zu markieren wird wie gewohnt gefeiert.',
    'guide.update.deadlineH': 'Frist',
    'guide.update.moveC': 'verschieben tutorium ⇥ freitag',
    'guide.update.move': 'Auch <code>verlegen</code>. Jedes Datum aus dem Abschnitt zum Hinzufügen.',
    'guide.update.byC': 'verschieben tutorium ⇥ um 2 Tage',
    'guide.update.by': 'Verschiebt die aktuelle Frist (oder heute, falls es keine gibt). Auch <code>1 Woche</code>, <code>3d</code>.',
    'guide.update.deadlineP':
      'Zuerst kommt das Aufgabenfeld; Tab (oder Enter, da ohne Datum noch nichts laufen kann) wählt die Aufgabe und öffnet das Datumsfeld. Die Vorschau zeigt die Änderung (<code>fällig 12. Okt. → fällig 16. Okt.</code>), bevor du Enter drückst.',
    'guide.update.note':
      'Mit einer Aufgabenpille werden zwei Aufgaben mit gleichem Namen nie verwechselt: Die Karten zeigen Kurs, Status und Frist, damit du sie unterscheiden kannst. Erledigte und archivierte Aufgaben sind von <code>verschieben</code> ausgeschlossen.',

    'guide.notes.title': 'Notizen',
    'guide.notes.writeH': 'Schreiben',
    'guide.notes.ex1c': 'notiz',
    'guide.notes.ex1': '<kbd>Enter</kbd> öffnet sofort eine leere Notiz.',
    'guide.notes.ex2c': 'notiz Vorlesung 3',
    'guide.notes.ex2': 'Kein Kurs passt, also ist der Text der Titel.',
    'guide.notes.ex3c': 'notiz @datenbanken Vorlesung 3',
    'guide.notes.ex3': 'Kurs und Titel in einem Zug.',
    'guide.notes.ex4c': 'notiz daten ⇥ Vorlesung 3',
    'guide.notes.ex4': 'Dasselbe mit <kbd>Tab</kbd>.',
    'guide.notes.ex5c': '[Datenbanken] notiz Vorlesung 3',
    'guide.notes.ex5': 'Ein gesetzter Kurs ist der Kurs der Notiz.',
    'guide.notes.writeP':
      'Beide Felder sind optional, der Kurs kommt zuerst. Text im Kursfeld gilt nur als Kurs, wenn er eindeutig zu einem passt (sein Anfang, der Anfang eines seiner Wörter oder seine Initialen); sonst ist er der Titel. Nach <code>@</code> zählt jede Abkürzung und die Wörter danach sind der Titel. Die Vorschauzeile zeigt, was gilt. Die Notiz öffnet sich mit dem Cursor im Text.',
    'guide.notes.searchH': 'Suchen',
    'guide.notes.ex6c': 'notizen join',
    'guide.notes.ex6': 'Notizen mit <em>join</em> im Titel oder Text, mit einer Vorschau um den besten Treffer.',
    'guide.notes.ex7c': '[Datenbanken] notizen join',
    'guide.notes.ex7': 'Nur in diesem Kurs.',
    'guide.notes.ex8c': 'notizen',
    'guide.notes.ex8': '<kbd>Enter</kbd> öffnet die Notizen-Ansicht; nach einem Leerzeichen stehen auch die zuletzt bearbeiteten Notizen da.',
    'guide.notes.searchP':
      'Wörter dürfen in beliebiger Reihenfolge stehen, kleine Tippfehler haben (<em>Normalisirung</em> findet <em>Normalisierung</em>) oder ohne Umlaute geschrieben sein (<em>ubung</em> und <em>uebung</em> finden <em>Übung</em>), und nicht jedes Wort muss vorkommen. Notizen, die genau deinen Text enthalten, stehen zuerst. Enter öffnet die Notiz am besten Treffer; <kbd>Strg</kbd> <kbd>.</kbd> springt zum nächsten, <kbd>Strg</kbd> <kbd>,</kbd> zurück, bis <kbd>Esc</kbd>.',
    'guide.notes.note': 'Notizen im Papierkorb und aus anderen Semestern werden nicht gefunden.',

    'guide.timer.title': 'Timer',
    'guide.timer.ex1': 'Auch <code>countdown</code> oder <code>wecker</code>. Eine reine Zahl sind Minuten.',
    'guide.timer.ex2c': 'timer 1h30 ⇥ Paper lesen',
    'guide.timer.ex2': 'Mit Bezeichnung. Längen: <code>25 min</code>, <code>90s</code>, <code>1h30</code>, <code>25:00</code>, bis zu 24 Stunden.',
    'guide.timer.p':
      'Bei leerem Feld bietet die Liste gängige Längen an. Enter startet den Timer und aus beiden Enden der Leiste wächst eine schwarze <b>Insel</b>: links ein Ring, der sich leert, rechts die verbleibende Zeit. Klicke eines davon, um die Insel unter der Leiste zu öffnen, mit Pause/Fortsetzen, Stopp und der groß dargestellten Zeit. Ein Klick außerhalb, in die Suche oder <kbd>Esc</kbd> klappt sie wieder ein. Läuft der Timer ab, öffnet sich die Insel mit <em>Fertig</em> und signalisiert immer wieder, bis du auf Ausblenden oder Neustart drückst; nach 10 Sekunden verschwindet sie von selbst. Bis dahin lassen ein Klick außerhalb, die Suche oder <kbd>Esc</kbd> sie offen.',
    'guide.timer.note':
      'Mehrere Timer können laufen: Der neueste ist in der Insel, die anderen schweben als kleine Quadrate neben der Leiste; klicke eines, um es nach vorn zu holen. Timer leben in diesem Tab, überstehen ein Neuladen und werden nie synchronisiert. Beim Sperren sind sie verborgen, bis du wieder entsperrst. Bei gesetztem Kurs ist der Kursname die Standardbezeichnung. Eine über die Suchleiste erstellte Aufgabe öffnet die Insel ebenfalls für ein paar Sekunden und zeigt die neue Karte; klicke sie, um die Aufgabe zu öffnen.',
    'guide.timer.focusH': 'Fokus',
    'guide.timer.focus1c': 'fokus tutorium',
    'guide.timer.focus1': 'Auch <code>pomodoro</code>. 25 Minuten Arbeit, dann 5 Pause, an der am besten passenden Aufgabe.',
    'guide.timer.focus2c': 'fokus tutorium ⇥ 50 ⇥ 10',
    'guide.timer.focus2': 'Arbeitszeit, dann Pausenzeit: jede Länge, die der Timer versteht.',
    'guide.timer.focusP':
      'Eine Fokus-Sitzung wechselt zwischen Arbeit und Pause, bis du sie beendest. Die Arbeit zählt in der Kursfarbe herunter, die Pause in einem ruhigen Grün, und die Insel signalisiert jeden Wechsel. Geöffnet zeigt sie die Aufgabe unter der Uhr (klicke sie, um die Aufgabe zu öffnen), einen Button zum Erledigen und Pause/Fortsetzen. Beim Start einer Sitzung wechselt eine To-do- oder Backlog-Aufgabe auf „Heute in Arbeit“.',
    'guide.timer.island':
      'Beim Löschen von etwas (einer Aufgabe, des Archivs, eines Kurses, eines Semesters, eines Links) oder beim Wiederherstellen einer älteren Version wird nicht mehr vorher gefragt: Die Insel zeigt ein paar Sekunden lang, was getan wurde, mit einem Rückgängig-Button. Auch Synchronisierungsprobleme (offline oder der Server nimmt keine Änderungen an) erscheinen in der Insel, mit einem Button zum erneuten Versuch, und einmal am Tag listet sie überfällige und bald fällige Aufgaben auf (die roten und orangen Karten, Backlog-Aufgaben inklusive), mit einem Button, der die überfälligen auf morgen verschiebt, und einem, der die Backlog-Aufgaben nach To-do holt.',

    'guide.app.title': 'App-Befehle',
    'guide.app.viewC': 'kanban · kalender · notizen · mensa',
    'guide.app.view': 'Wechselt die Ansicht. Die aktuelle Ansicht ist ausgeblendet.',
    'guide.app.themeC': 'dunkel · hell · warm · kühl',
    'guide.app.theme': 'Wechselt Design oder Farben. Ausgeblendet, wenn es schon aktiv ist.',
    'guide.app.sidebarC': 'seitenleiste',
    'guide.app.sidebar': 'Klappt die Seitenleiste zur Symbolleiste ein oder wieder aus (auch <kbd>Strg</kbd>/<kbd>Cmd</kbd> + <kbd>B</kbd> oder ein Klick auf die Leiste).',
    'guide.app.lockC': 'sperren',
    'guide.app.lock': 'Entfernt den Tresorschlüssel von diesem Gerät; beim nächsten Mal wird dein Passwort benötigt.',
    'guide.app.p':
      'Jedes Wort, das du tippst, muss mit einem Stichwort des Befehls beginnen, daher genügt <code>kal</code> oder <code>tafel</code>. Es sind mindestens zwei Zeichen nötig.',

    'guide.calc.title': 'Rechner',
    'guide.calc.p': 'Eine Rechnung zeigt ihr Ergebnis direkt hinter deinem Text als graues Etikett. <kbd>Enter</kbd> kopiert das Ergebnis.',
    'guide.calc.ex1': '→ <code>= 14</code>. Operatoren <code>+ − * / ^ %</code>, Klammern, <code>×</code> und <code>÷</code>.',
    'guide.calc.ex2': '→ <code>= 30</code>. Ein angehängtes <code>%</code> teilt durch 100.',
    'guide.calc.ex3': 'Funktionen: <code>sqrt abs round floor ceil sin cos tan ln log</code> (Winkel im Bogenmaß).',
    'guide.calc.ex4': 'Konstanten <code>pi</code> und <code>e</code>. Ein Dezimalkomma geht (<code>3,5*2</code>).',
    'guide.calc.note': 'Eine bloße Zahl oder normaler Text ergibt nie eine Antwort, normale Suchen sind also nicht betroffen.',

    'guide.dates.title': 'Datumsrechnung',
    'guide.dates.ex1c': 'tage bis 24.12.',
    'guide.dates.ex1': '→ <code>75 Tage</code>. Auch nur <code>bis 24.12.</code>; Englisch geht ebenfalls (<code>days until</code>).',
    'guide.dates.ex2c': 'tage seit 2026-01-01',
    'guide.dates.ex2': '→ <code>vor 282 Tagen</code>.',
    'guide.dates.ex3c': 'in 3 wochen',
    'guide.dates.ex3': '→ das Datum, z. B. <code>Sa., 31. Okt.</code>. Einheiten: Tage, Wochen, Monate.',
    'guide.dates.ex4c': 'freitag + 2 wochen',
    'guide.dates.ex4': 'Ein Datum plus oder minus eine Menge, z. B. <code>16. okt - 1 w</code>.',
    'guide.dates.note': 'Ein Monat zählt hier 30 Tage. Daten ohne Jahr meinen das nächste Mal, wenn sie vorkommen.',

    'guide.counts.title': 'Aufgabenzähler',
    'guide.counts.p1':
      'Tippe eines dieser Wörter allein, um zu sehen, wie viele Aufgaben passen, als graues Etikett, mit den darunter aufgelisteten Aufgaben (früheste Frist zuerst). Enter öffnet eine Aufgabe.',
    'guide.counts.ex1c': 'überfällig',
    'guide.counts.ex1': 'Offene Aufgaben, deren Frist verstrichen ist.',
    'guide.counts.ex2c': 'heute',
    'guide.counts.ex2': 'Offene Aufgaben, die heute fällig sind.',
    'guide.counts.ex3c': 'diese woche',
    'guide.counts.ex3': 'Offene Aufgaben, die in den nächsten 7 Tagen fällig sind.',
    'guide.counts.ex4c': 'offen · todo · läuft · backlog · erledigt · archiv',
    'guide.counts.ex4': 'Nach Status. <em>Offen</em> sind To-do, in Arbeit und Backlog.',
    'guide.counts.p2': 'Gezählt wird das aktive Semester oder nur der gesetzte Kurs, wenn eine Kurspille gesetzt ist.',

    'guide.tips.title': 'Tipps und Grenzen',
    'guide.tips.li1': 'Alles, was du über die Leiste tust, ist eine normale Änderung: Sie wird automatisch gespeichert und erscheint im Versionsverlauf.',
    'guide.tips.li2': 'Aufgaben werden im aktiven Semester erstellt, und nur Kurse dieses Semesters können gewählt werden.',
    'guide.tips.li3': 'Pillen und die Kurseingrenzung werden nach einem Befehl geleert, jeder Befehl beginnt also frisch.',
    'guide.tips.li4': 'Wird ein Vorschlag nicht angeboten, passt das Wort wohl zu nichts: Prüfe die Schreibweise oder drücke <kbd>?</kbd> für Beispiele.',
    'guide.tips.li5':
      'Befehlswörter, Daten und Dauern funktionieren auf Englisch und Deutsch, egal welche Sprache die Oberfläche hat; Datumspillen und Vorschläge folgen der Sprache der Oberfläche (<code>Fr., 16. Okt.</code>).',
    'guide.tips.unsupportedH': 'Nicht unterstützt',
    'guide.tips.n1': 'Nur Befehlswörter werden von selbst zu Pillen; Argumente werden mit Tab oder einer Vorschlagszeile zu Pillen (oder beim Drücken von Enter aufgelöst).',
    'guide.tips.n2': 'Eingefügter Text nach einem Befehl landet als Ganzes im offenen Feld (eine eingefügte Zeile <code>aufgabe …</code> wird zum Titel).',
    'guide.tips.n3': 'Erneutes Tippen von <code>@kurs</code> ersetzt den gesetzten Kurs.',
    'guide.tips.n4': 'Aufgaben oder Notizen löschen und Beschreibungen bearbeiten ist über die Leiste nicht möglich; öffne dafür die Aufgabe oder Notiz.',
  }
);
