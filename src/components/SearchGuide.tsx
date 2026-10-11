import { useEffect, useState, type ReactNode } from 'react';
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
            <strong>Result groups.</strong> Actions come first (create, update), then links, courses, commands, tasks and
            the Mensa. Move with <kbd>↑</kbd> <kbd>↓</kbd>, run with <kbd>Enter</kbd>.
          </li>
          <li>
            <strong>Gray suggestion.</strong> Faint text after your cursor is a completion. <kbd>Tab</kbd> accepts it.
          </li>
          <li>
            <strong>Gray tag after your text.</strong> It tells you what <kbd>Enter</kbd> will do for the highlighted row
            (<code>— open</code>, <code>— create</code>), or shows a quick answer (<code>= 14</code>, <code>3 tasks</code>).
          </li>
          <li>
            <strong>Chips.</strong> Courses, tasks, dates and statuses you choose become tags inside the text. See{' '}
            <em>Chips and suggestions</em>.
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
          <Ex code="Enter">Run the highlighted row. Rows that need more input (a course, a task) fill it in instead and keep the bar open.</Ex>
          <Ex code="Tab  ·  →">Accept the gray suggestion (→ only when the cursor is at the end). With no gray suggestion, Tab picks the highlighted suggestion row, for example a task card, and turns it into a chip.</Ex>
          <Ex code="Backspace">Deletes a chip as one unit. On an empty bar it removes the course scope chip.</Ex>
          <Ex code="Esc">Clears the text; press again to drop the course scope chip; press again to close.</Ex>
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
        <p>A course of the active semester. Enter filters the board by it.</p>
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
    title: 'Chips and suggestions',
    icon: 'plus',
    body: (
      <>
        <p>
          A <strong>chip</strong> is a piece of the query that stands for an object. It looks like the same thing on a
          card or column, and it is exact: it can never silently resolve to the wrong course or task.
        </p>
        <div className="guide__table">
          <Ex code="[Databases]">
            <strong>Course</strong>, in the course's color. Required wherever a command takes a course.
          </Ex>
          <Ex code="[Read chapter 5]">
            <strong>Task</strong>, colored by its course. Required for <code>done</code>, <code>move</code> and friends.
          </Ex>
          <Ex code="[Fri 16 Oct]">
            <strong>Date</strong>, gray. Optional: a typed date works too, the chip just shows how it was read.
          </Ex>
          <Ex code="[● Doing Today]">
            <strong>Status</strong>, gray with the column's colored dot. Optional like dates.
          </Ex>
        </div>
        <h3>Making a chip</h3>
        <ul>
          <li>
            Type the start of a name; when a gray suggestion appears, press <kbd>Tab</kbd>. The text becomes a chip.
          </li>
          <li>
            Or pick a suggestion row such as <em>Course: Databases</em> or a task card; the row fills the chip in.
          </li>
          <li>
            A typed date such as <code>16 oct</code> gets a <em>Date</em> row below the create row that turns it into a
            chip.
          </li>
        </ul>
        <h3>Rules</h3>
        <ul>
          <li>One chip per kind in a query. Choosing a second date replaces the first.</li>
          <li>
            A chip lasts while its text is in the bar. Edit or delete the text and the chip is gone; Backspace next to it
            deletes it whole.
          </li>
          <li>Chips are cleared after a command runs.</li>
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
          Type <code>@</code> and a course name, then choose the course. It becomes a chip at the start of the bar and
          everything is limited to that course until you remove it.
        </p>
        <div className="guide__table">
          <Ex code="@data">Suggests courses; Enter pins one.</Ex>
          <Ex code="[Databases] tutorial">Only tasks, links and the Moodle entry of that course.</Ex>
          <Ex code="[Databases] task Finish sheet, friday">New tasks go into the pinned course without naming it.</Ex>
        </div>
        <Note>
          Commands and the Mensa are hidden while a course is pinned, since they have nothing course specific. Remove the
          chip (Backspace on an empty bar, or the clear button) to pin another one.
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
          <code>task Title, course date status</code>: the title, a comma, and the optional parts in any order.{' '}
          <code>new task</code> and <code>todo</code> work as the start word too.
        </p>
        <div className="guide__table">
          <Ex code="task Read chapter 5">A task with no course and no deadline.</Ex>
          <Ex code="task Read chapter 5, friday">With a deadline.</Ex>
          <Ex code="task Problem set, [Analysis] tomorrow doing">Course chip, deadline and status together.</Ex>
          <Ex code="task Buy milk, eggs">The comma is part of the title because nothing after it is a date, status or course.</Ex>
        </div>
        <h3>The comma</h3>
        <p>
          The <em>last</em> comma ends the title, so titles may contain commas. If nothing after it is understood, it all
          stays in the title.
        </p>
        <h3>Course</h3>
        <p>
          Typing words that could be a course (<code>db</code>, <code>ana</code>) shows <em>Course:</em> rows; choose one to
          continue. The task cannot be created until the course is a chip, or you remove those words. Courses come from
          the active semester only.
        </p>
        <h3>Date</h3>
        <p>
          <code>today</code>, <code>tomorrow</code>, weekday names (the <em>next</em> one, never today), <code>next friday</code> (the one in next week), <code>next week</code> (Monday), <code>in 3 days</code>, <code>in 2 weeks</code>, <code>in a month</code>,{' '}
          <code>2026-10-20</code>, <code>24.10.</code>, <code>16 oct</code>, <code>oct 16th</code>, or just a day number such as <code>16</code> (this month's 16th, or next month's once it has passed; quick-add only). German day and month
          names work as well (<code>morgen</code>, <code>montag</code>, <code>okt</code>).
        </p>
        <h3>Status</h3>
        <p>
          <code>todo</code>, <code>doing</code> (or <code>wip</code>, <code>active</code>), <code>done</code>, <code>old</code>.
          The default is <em>To do</em>. The preview card shows exactly what will be created.
        </p>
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
          <Ex code="done tutorial">Also <code>finish</code>, <code>complete</code>.</Ex>
          <Ex code="doing tutorial">Also <code>start</code>. Moves the task to <em>Doing Today</em>.</Ex>
          <Ex code="reopen tutorial">Done and archived tasks only; moves them back to <em>To do</em>.</Ex>
        </div>
        <p>
          Typing a name only shows task cards. Choose one: it becomes a chip (<code>done [Prepare tutorial]</code>) and a
          single result row appears. <kbd>Enter</kbd> applies it. Marking a task done celebrates as usual.
        </p>
        <h3>Deadline</h3>
        <div className="guide__table">
          <Ex code="move tutorial to friday">Also <code>postpone</code>, <code>reschedule</code>. Any date from the adding section.</Ex>
          <Ex code="postpone tutorial by 2 days">Shifts the current deadline (or today if there is none). Also <code>1 week</code>, <code>3d</code>.</Ex>
        </div>
        <p>
          After choosing the task, type the date or pick the gray date suggestion. The row shows the change
          (<code>due Oct 12 → due Oct 16</code>) before you press Enter.
        </p>
        <Note>
          Because the task is a chip, two tasks with the same name are never mixed up: the cards show course, status
          and deadline so you can tell them apart. Archived tasks are excluded from <code>move</code>.
        </Note>
      </>
    ),
  },
  {
    id: 'commands',
    group: 'Actions',
    title: 'Commands',
    icon: 'sliders',
    body: (
      <>
        <div className="guide__table">
          <Ex code="kanban · table · calendar · mensa">Switch the view. The current view is hidden.</Ex>
          <Ex code="dark · light">Switch the theme. Hidden when it is already active.</Ex>
          <Ex code="lock">Clears the vault key from this device; your password is needed next time.</Ex>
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
          <Ex code="open · todo · doing · done · old">By status. <em>Open</em> is to do plus doing.</Ex>
        </div>
        <p>It counts the active semester, or only the pinned course when a course chip is set.</p>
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
          <li>Chips and the course scope are cleared after a command runs, so every command starts fresh.</li>
          <li>If a suggestion is not offered, the word probably does not match anything: check spelling, or press <kbd>?</kbd> for examples.</li>
          <li>Dates in chips are shown in English (<code>Fri 16 Oct</code>); you can still type German words.</li>
        </ul>
        <h3>Not supported</h3>
        <ul>
          <li>Chips are not created automatically while you type; use Tab or a suggestion row.</li>
          <li>Switching the pinned course needs the chip removed first.</li>
          <li>Deleting tasks and editing descriptions are not available from the bar; open the task for that.</li>
        </ul>
      </>
    ),
  },
];

/** The full search documentation, opened from the `?` help in the search bar. */
export default function SearchGuide({ onClose }: { onClose: () => void }) {
  const [active, setActive] = useState('overview');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const section = SECTIONS.find((s) => s.id === active) ?? SECTIONS[0];
  const groups = [...new Set(SECTIONS.map((s) => s.group))];

  return (
    <div className="modal__backdrop" onMouseDown={onClose}>
      <div className="modal modal--wide linkman" onMouseDown={(e) => e.stopPropagation()}>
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
            <button type="button" className="modal__close" onClick={onClose} aria-label="Close">
              <Icon name="x" size={18} />
            </button>
          </header>
          <div className="guide">{section.body}</div>
        </section>
      </div>
    </div>
  );
}
