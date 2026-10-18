import { useState, type ReactNode } from 'react';
import Modal, { CloseButton } from './Modal';
import Icon, { type IconName } from './Icons';

/** One syntax example: the text to type and what it does. */
function Ex({ code, children }: { code: string; children: ReactNode }) {
  return (
    <div className="guide__ex">
      <code>{code}</code>
      <span>{children}</span>
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="guide__note">{children}</p>;
}

interface Section {
  id: string;
  group: string;
  title: string;
  icon: IconName;
  body: ReactNode;
}

const SECTIONS: Section[] = [
  {
    id: 'overview',
    group: 'Basics',
    title: 'Overview',
    icon: 'search',
    body: (
      <>
        <p>
          The search bar at the top is the quickest way around the app. It finds links, courses, tasks and Mensa dishes,
          and it can also <em>do</em> things: add and update tasks, switch views, calculate, count and lock the app.
        </p>
        <h3>Opening it</h3>
        <p>
          Press <kbd>/</kbd> or <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>K</kbd> from anywhere, or click the bar. With nothing
          typed it shows your quick links for the active semester.
        </p>
        <h3>What you see while typing</h3>
        <ul>
          <li>
            <strong>Result groups.</strong> Quick answers and commands come first, then app commands, links, courses, tasks
            and the Mensa. Move with <kbd>↑</kbd> <kbd>↓</kbd>, run with <kbd>Enter</kbd>.
          </li>
          <li>
            <strong>Gray completion.</strong> Faint text after your cursor completes the highlighted row, like Spotlight.{' '}
            <kbd>Tab</kbd> accepts it.
          </li>
          <li>
            <strong>Commands.</strong> <code>task</code>, <code>done</code>, <code>move</code> … followed by a space become a
            pill, the search icon turns into the command's icon, and boxes take its arguments. See{' '}
            <em>Commands and pills</em>.
          </li>
          <li>
            <strong>Gray tag after your text.</strong> It tells you what <kbd>Enter</kbd> will do for the highlighted row
            (<code>— open</code>, <code>— create</code>), or shows a quick answer (<code>= 14</code>, <code>3 tasks</code>).
          </li>
        </ul>
        <p>Type <code>?</code> at any time for a short, clickable cheat sheet.</p>
      </>
    ),
  },
  {
    id: 'keys',
    group: 'Basics',
    title: 'Keyboard',
    icon: 'sliders',
    body: (
      <>
        <div className="guide__table">
          <Ex code="/  ·  Ctrl/Cmd+K">Focus the search bar from anywhere (not while typing in another field for <kbd>/</kbd>).</Ex>
          <Ex code="↑  ↓">Move through the results.</Ex>
          <Ex code="Enter">Run the highlighted row. A command runs right away: what you typed in the open box uses its top suggestion, exactly as the preview shows. Rows that only choose something (a command name, a task to pick) fill it in and keep the bar open.</Ex>
          <Ex code="Click">Runs the row — except a command's argument suggestions, which pick the pill (like Tab) so you can keep typing. The row's icon shows which: an arrow runs, a chevron picks.</Ex>
          <Ex code="Tab  ·  →">In a command: fill the open box with the highlighted suggestion (or the typed title) and open the next one; on an empty optional box, skip it. Elsewhere: accept the gray completion (→ only when the cursor is at the end).</Ex>
          <Ex code="Backspace">In an empty box: the previous pill opens as a box again, with its text; before the first box, the command turns back into its word.</Ex>
          <Ex code="Esc">Clears the bar (pills included); press again to close.</Ex>
        </div>
      </>
    ),
  },
  {
    id: 'finding',
    group: 'Search',
    title: 'Finding things',
    icon: 'globe',
    body: (
      <>
        <p>
          Every word you type must match something in a result (typos and abbreviations are tolerated: it is a fuzzy match
          on word starts and letters). Words can be in any order.
        </p>
        <h3>Links and Moodle</h3>
        <p>
          Courses with a Moodle id and every link you saved in Settings. Matches the title, tags (aliases), course, URL and
          semester. Links of other semesters rank lower; global links such as the canteen are always available. Enter opens
          the page in a new tab.
        </p>
        <h3>Courses</h3>
        <p>A course of the active semester. Enter or Tab pins it as the scope, like <code>@course</code>.</p>
        <h3>Tasks</h3>
        <p>
          Matches title, course, status, description and deadline of tasks in the active semester. Enter opens the task.
        </p>
        <h3>Mensa</h3>
        <p>
          Type <code>mensa</code> (or <code>canteen</code>) and add any of: a day, a diet, or free text. Without{' '}
          <code>mensa</code>, your words are matched against upcoming dishes.
        </p>
        <div className="guide__table">
          <Ex code="mensa">The next day's main dishes.</Ex>
          <Ex code="mensa tomorrow">Also <code>today</code>, <code>mon</code> … <code>fri</code>, or a day number.</Ex>
          <Ex code="mensa vegan">Diets: <code>veg</code>, <code>vegan</code>, <code>fish</code>, <code>meat</code>, <code>chicken</code>, <code>pork</code>, <code>beef</code>… (German works too).</Ex>
          <Ex code="mensa fri vegan curry">Rules and free text combine.</Ex>
        </div>
        <Note>The menu loads the first time the panel opens, so the first Mensa search can be empty for a moment.</Note>
      </>
    ),
  },
  {
    id: 'chips',
    group: 'Search',
    title: 'Commands and pills',
    icon: 'plus',
    body: (
      <>
        <p>
          Type a command word and a space (or a comma): <code>task</code>, <code>done</code>, <code>doing</code>,{' '}
          <code>reopen</code>, <code>backlog</code>, <code>move</code>, <code>delete</code>, <code>timer</code>, <code>focus</code>. The word becomes a <strong>command pill</strong> and its first argument
          opens as a <strong>box</strong>: a tinted input with the cursor inside and a placeholder (<em>Title</em>,{' '}
          <em>course</em>, <em>task</em>) while empty. The bar then only shows that command: one preview row with what{' '}
          <kbd>Enter</kbd> will do, and suggestions for the open box. Dashed slots after it name the arguments still
          missing (faint ones are optional).
        </p>
        <p>
          <kbd>Tab</kbd> fills the box and opens the next one; Tab on an empty optional box skips it. <kbd>Backspace</kbd>{' '}
          in an empty box opens the previous pill again.
        </p>
        <p>
          A <strong>pill</strong> is an argument chosen exactly. It looks like the same thing on a card or column:
        </p>
        <div className="guide__table">
          <Ex code="[task]">
            <strong>Command</strong>, a neutral outline. Backspace turns it back into text.
          </Ex>
          <Ex code="[Read chapter 5]">
            <strong>Free text</strong> such as a task title, outlined.
          </Ex>
          <Ex code="[Databases]">
            <strong>Course</strong>, in the course's color.
          </Ex>
          <Ex code="[Read chapter 5]">
            <strong>Task</strong>, colored by its course.
          </Ex>
          <Ex code="[Fri 16 Oct]">
            <strong>Date</strong>, gray.
          </Ex>
        </div>
        <h3>Typed text or pills</h3>
        <ul>
          <li>
            You don't have to fill every box with Tab: what you typed in the open box (<code>pro</code>,{' '}
            <code>tomo</code>, <code>tut</code>) resolves to its top suggestion, the preview shows the result, and{' '}
            <kbd>Enter</kbd> runs it. An empty box is never guessed.
          </li>
          <li>
            <kbd>Tab</kbd> turns what you typed into its pill (the gray completion in the box shows which one) and moves
            on.
          </li>
          <li>
            To use another suggestion than the top one, move to its row: <kbd>Enter</kbd> runs with it, <kbd>Tab</kbd> or a
            click makes it the pill.
          </li>
          <li>Text that matches nothing (a course that does not exist) disables the preview row until you fix it.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'scope',
    group: 'Search',
    title: 'Limit to a course',
    icon: 'book',
    body: (
      <>
        <p>
          Type <code>@</code> and a course name, then choose the course. It becomes a pill at the start of the bar and
          everything is limited to that course until you remove it.
        </p>
        <div className="guide__table">
          <Ex code="@data">Suggests courses; Enter pins one.</Ex>
          <Ex code="[Databases] tutorial">Only tasks, links and the Moodle entry of that course.</Ex>
          <Ex code="[Databases] task Finish sheet, friday">New tasks go into the pinned course without naming it.</Ex>
        </div>
        <Note>
          App commands and the Mensa are hidden while a course is pinned, since they have nothing course specific. Remove
          the pill (Backspace right after it, or the clear button) to pin another one.
        </Note>
      </>
    ),
  },
  {
    id: 'add',
    group: 'Actions',
    title: 'Adding a task',
    icon: 'plus',
    body: (
      <>
        <p>
          <code>task</code> and a space open the title box. Type the title, <kbd>Tab</kbd>, then the course box opens,{' '}
          <kbd>Tab</kbd> again for the date box. Course and date are optional: Tab on an empty box skips it, Enter creates
          the task at any point. New tasks start as <em>To do</em>; a column's <em>Add task</em> button opens{' '}
          <code>task</code> here for that column instead, and a calendar day's with its date already filled in.
        </p>
        <div className="guide__table">
          <Ex code="task Read chapter 5">A task with no course and no deadline (Enter right away).</Ex>
          <Ex code="task Read chapter 5 ⇥ ⇥ friday">With a deadline, no course (the empty course box is skipped).</Ex>
          <Ex code="task test ⇥ Programming ⇥ tomo">The preview shows Programming, due tomorrow; Enter creates it.</Ex>
          <Ex code="task test ⇥ pro">Enter right away: the course box resolves <code>pro</code> to Programming.</Ex>
        </div>
        <h3>The title</h3>
        <p>
          Everything in the title box is the title, commas included. To change it later, press Backspace in the empty
          boxes after it until it opens again.
        </p>
        <h3>Course</h3>
        <p>
          The course box matches abbreviations (<code>db</code> → Databases, <code>tcs</code> → Theoretical CS); the best
          match is used and the others are listed. Courses come from the active semester only. With a pinned course
          there is no course box: the task goes into that course.
        </p>
        <h3>Date</h3>
        <p>
          <code>today</code>, <code>tomorrow</code>, weekday names (the <em>next</em> one, never today), <code>next friday</code> (the one in next week), <code>next week</code> (Monday), <code>in 3 days</code>, <code>in 2 weeks</code>, <code>in a month</code>,{' '}
          <code>2026-10-20</code>, <code>24.10.</code>, <code>16 oct</code>, <code>oct 16th</code>, or just a day number such as <code>16</code> (this month's 16th, or next month's once it has passed; quick-add only). German day and month
          names work as well (<code>morgen</code>, <code>montag</code>, <code>okt</code>). The start of a word is enough while
          typing: <code>tomo</code> means tomorrow, <code>fr</code> Friday.
        </p>
        <p>The preview card shows exactly what will be created.</p>
      </>
    ),
  },
  {
    id: 'update',
    group: 'Actions',
    title: 'Changing tasks',
    icon: 'check',
    body: (
      <>
        <h3>Status</h3>
        <div className="guide__table">
          <Ex code="done tutorial">Also <code>finish</code>.</Ex>
          <Ex code="doing tutorial">Also <code>start</code>. Moves the task to <em>Doing Today</em>.</Ex>
          <Ex code="reopen tutorial">
            Also <code>pull</code>. Done, archived and Backlog tasks; moves them (back) to <em>To do</em>.
          </Ex>
          <Ex code="backlog tutorial">
            Also <code>later</code>, <code>someday</code>. To do and Doing tasks; moves them to the <em>Backlog</em>.
          </Ex>
        </div>
        <p>
          Type part of the name in the task box. The best match is previewed as a card; <kbd>Enter</kbd> applies it, and
          other matches are listed below. With the box empty, the list only picks a task (Enter fills it in, a second
          Enter applies it). Marking a task done celebrates as usual.
        </p>
        <h3>Delete</h3>
        <div className="guide__table">
          <Ex code="delete tutorial">Also <code>remove</code>, <code>trash</code>. Deletes the best matching task; the island offers Undo.</Ex>
        </div>
        <h3>Deadline</h3>
        <div className="guide__table">
          <Ex code="move tutorial ⇥ friday">Also <code>postpone</code>, <code>reschedule</code>. Any date from the adding section.</Ex>
          <Ex code="postpone tutorial ⇥ by 2 days">Shifts the current deadline (or today if there is none). Also <code>1 week</code>, <code>3d</code>.</Ex>
        </div>
        <p>
          The task box comes first; Tab (or Enter, since nothing can run without a date yet) picks the task and opens
          the date box. The preview shows the change (<code>due Oct 12 → due Oct 16</code>) before you press Enter.
        </p>
        <Note>
          With a task pill, two tasks with the same name are never mixed up: the cards show course, status and deadline
          so you can tell them apart. Done and archived tasks are excluded from <code>move</code>.
        </Note>
      </>
    ),
  },
  {
    id: 'timer',
    group: 'Actions',
    title: 'Timer',
    icon: 'timer',
    body: (
      <>
        <div className="guide__table">
          <Ex code="timer 25">Also <code>countdown</code>. A bare number is minutes.</Ex>
          <Ex code="timer 1h30 ⇥ Read paper">With a label. Lengths: <code>25 min</code>, <code>90s</code>, <code>1h30</code>, <code>25:00</code>, up to 24 hours.</Ex>
        </div>
        <p>
          With the box empty, the list offers common lengths. Enter starts the timer, and the bar grows a black{' '}
          <strong>island</strong> out of both ends: a ring that empties on the left, the time left on the right. Click
          either to open the island below the bar, with pause/resume and stop and the time in large. A click outside, into
          the search, or <kbd>Esc</kbd> folds it back. When the timer runs out the island opens on <em>Done</em> and
          chimes again and again until you press dismiss or restart; after 10 seconds it goes away by itself. Until then a
          click outside, the search or <kbd>Esc</kbd> leave it open.
        </p>
        <Note>
          Several timers can run: the newest is in the island, the others float beside the bar as small squares; click one
          to bring it to the front. Timers live in this tab, survive a reload, and are never synced. Locking hides them
          until you unlock again. With a course pinned, the course name is the default label. A task created from the
          search bar also opens the island for a few seconds and shows the new card; click it to open the task.
        </Note>
        <h3>Focus</h3>
        <div className="guide__table">
          <Ex code="focus tutorial">Also <code>pomodoro</code>. 25 minutes of work, then 5 of pause, on the best matching task.</Ex>
          <Ex code="focus tutorial ⇥ 50 ⇥ 10">Work time, then pause time: any length the timer takes.</Ex>
        </div>
        <p>
          A focus session cycles between work and pause until you stop it. Work counts down in the course's colour, the
          pause in a calm green, and the island chimes at every switch. Opened, it shows the task under the clock (click
          it to open the task), a button to mark it done, and pause/resume. Starting a session moves a To do or Backlog task to Doing.
        </p>
        <Note>
          Deleting something (a task, the archive, a course, a semester, a link) or restoring an older version no longer
          asks first: the island shows what was done with an Undo button for a few seconds. Sync trouble (offline, or the
          server not taking changes) shows in the island too, with a button to try again, and once a day it lists overdue
          tasks and those due soon (the red and orange cards, Backlog ones included), with a button to move the overdue ones to tomorrow and one to pull the Backlog ones to To do.
        </Note>
      </>
    ),
  },
  {
    id: 'commands',
    group: 'Actions',
    title: 'App commands',
    icon: 'sliders',
    body: (
      <>
        <div className="guide__table">
          <Ex code="kanban · calendar · mensa">Switch the view. The current view is hidden.</Ex>
          <Ex code="dark · light">Switch the theme. Hidden when it is already active.</Ex>
          <Ex code="lock">Clears the vault key from this device; your password is needed next time.</Ex>
          <Ex code="sign out">Removes this account from the device (asks first if edits have not reached the server).</Ex>
          <Ex code="settings · account · history">Open the settings, the account dialog or the version history (not offered in local-only builds).</Ex>
          <Ex code="export">Downloads every task as text you can import again.</Ex>
          <Ex code="sort todo">Sorts a column by deadline: one row per column.</Ex>
          <Ex code="archive">Moves every Done task to Old. Hidden when there is none.</Ex>
          <Ex code="send later tasks to backlog">Undated To do tasks and ones due in over 2 weeks go to the Backlog.</Ex>
          <Ex code="delete archived">Deletes every archived task (Undo in the island). Hidden when there is none.</Ex>
        </div>
        <p>
          Each word you type must start one of the command's keywords, so <code>cal</code> or <code>tab</code> is enough.
          At least two characters are needed.
        </p>
      </>
    ),
  },
  {
    id: 'calculator',
    group: 'Quick answers',
    title: 'Calculator',
    icon: 'calculator',
    body: (
      <>
        <p>
          A calculation shows its result right after your text as a gray tag. <kbd>Enter</kbd> copies the result.
        </p>
        <div className="guide__table">
          <Ex code="2*(3+4)">→ <code>= 14</code>. Operators <code>+ − * / ^ %</code>, parentheses, <code>×</code> and <code>÷</code>.</Ex>
          <Ex code="200*15%">→ <code>= 30</code>. A trailing <code>%</code> divides by 100.</Ex>
          <Ex code="sqrt(16)+1">Functions: <code>sqrt abs round floor ceil sin cos tan ln log</code> (angles in radians).</Ex>
          <Ex code="pi*2">Constants <code>pi</code> and <code>e</code>. A decimal comma works (<code>3,5*2</code>).</Ex>
        </div>
        <Note>A plain number or ordinary text never produces an answer, so normal searches are not affected.</Note>
      </>
    ),
  },
  {
    id: 'dates',
    group: 'Quick answers',
    title: 'Date math',
    icon: 'calendar',
    body: (
      <>
        <div className="guide__table">
          <Ex code="days until 24 dec">→ <code>75 days</code>. Also <code>until</code>, <code>till</code>, <code>days to</code>.</Ex>
          <Ex code="days since 2026-01-01">→ <code>282 days ago</code>.</Ex>
          <Ex code="in 3 weeks">→ the date, e.g. <code>Sat 31 Oct</code>. Units: days, weeks, months.</Ex>
          <Ex code="friday + 2 weeks">A date plus or minus an amount, e.g. <code>16 oct - 1 w</code>.</Ex>
        </div>
        <Note>A month counts as 30 days here. Dates without a year mean the next time they occur.</Note>
      </>
    ),
  },
  {
    id: 'counts',
    group: 'Quick answers',
    title: 'Task counts',
    icon: 'check',
    body: (
      <>
        <p>
          Type one of these words alone to see how many tasks match, as a gray tag, with the tasks listed below (soonest
          deadline first). Enter opens a task.
        </p>
        <div className="guide__table">
          <Ex code="overdue">Open tasks whose deadline has passed.</Ex>
          <Ex code="today">Open tasks due today.</Ex>
          <Ex code="this week">Open tasks due within the next 7 days.</Ex>
          <Ex code="open · todo · doing · backlog · done · old">By status. <em>Open</em> is to do, doing and backlog.</Ex>
        </div>
        <p>It counts the active semester, or only the pinned course when a course pill is set.</p>
      </>
    ),
  },
  {
    id: 'tips',
    group: 'Help',
    title: 'Tips and limits',
    icon: 'help',
    body: (
      <>
        <ul>
          <li>
            Everything done from the bar is a normal edit: it is saved automatically and appears in the version history.
          </li>
          <li>Tasks are created in the active semester, and only courses of that semester can be chosen.</li>
          <li>Pills and the course scope are cleared after a command runs, so every command starts fresh.</li>
          <li>If a suggestion is not offered, the word probably does not match anything: check spelling, or press <kbd>?</kbd> for examples.</li>
          <li>Date pills are shown in English (<code>Fri 16 Oct</code>); you can still type German words.</li>
        </ul>
        <h3>Not supported</h3>
        <ul>
          <li>Only command words turn into pills by themselves; arguments become pills with Tab or a suggestion row (or are resolved when you press Enter).</li>
          <li>Pasted text after a command goes into the open box as a whole (a pasted <code>task …</code> line becomes the title).</li>
          <li>Typing <code>@course</code> again replaces the pinned course.</li>
          <li>Deleting tasks and editing descriptions are not available from the bar; open the task for that.</li>
        </ul>
      </>
    ),
  },
];

/** The full search documentation, opened from the `?` help in the search bar. */
export default function SearchGuide({ onClose }: { onClose: () => void }) {
  const [active, setActive] = useState('overview');

  const section = SECTIONS.find((s) => s.id === active) ?? SECTIONS[0];
  const groups = [...new Set(SECTIONS.map((s) => s.group))];

  return (
    <Modal onClose={onClose} label="Search guide" className="modal--wide linkman">
      <aside className="linkman__side">
        <h2 className="linkman__title">Search guide</h2>
        {groups.map((group) => (
          <div key={group}>
            <p className="linkman__group-title">{group}</p>
            <div className="linkman__group">
              {SECTIONS.filter((s) => s.group === group).map((s) => (
                <button
                  type="button"
                  key={s.id}
                  className={`nav-item${s.id === section.id ? ' nav-item--active' : ''}`}
                  onClick={() => setActive(s.id)}
                >
                  <span className="linkman__nav-icon linkman__nav-icon--general">
                    <Icon name={s.icon} size={13} />
                  </span>
                  <span className="linkman__nav-label">{s.title}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </aside>

      <section className="linkman__detail">
        <header className="linkman__head">
          <h2>{section.title}</h2>
          <CloseButton onClose={onClose} />
        </header>
        <div className="guide">{section.body}</div>
      </section>
    </Modal>
  );
}
