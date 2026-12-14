import { useState, type ReactNode } from 'react';
import { registerMessages, rich, t, type MessageKey } from '../i18n';
import guideMessages from '../i18n/messages/guide';
import Modal, { CloseButton } from './Modal';
import Icon, { type IconName } from './Icons';

// The guide's text lives in i18n/messages/guide.ts; this file is its structure. The text ships with this
// chunk, so it is registered here, before the first render.
registerMessages(guideMessages);

const P = ({ k }: { k: MessageKey }) => <p>{rich(k)}</p>;
const H = ({ k }: { k: MessageKey }) => <h3>{t(k)}</h3>;
const Li = ({ k }: { k: MessageKey }) => <li>{rich(k)}</li>;
const Note = ({ k }: { k: MessageKey }) => <p className="guide__note">{rich(k)}</p>;

/** One syntax example: the text to type (`code`, literal) and what it does (`k`). */
function Ex({ code, k }: { code: string; k: MessageKey }) {
  return (
    <div className="guide__ex">
      <code>{code}</code>
      <span>{rich(k)}</span>
    </div>
  );
}

const Table = ({ children }: { children: ReactNode }) => <div className="guide__table">{children}</div>;

interface Section {
  id: string;
  group: MessageKey;
  title: MessageKey;
  icon: IconName;
  body: ReactNode;
}

/** Built on each render, so the text follows the UI language. */
const sections = (): Section[] => [
  {
    id: 'overview',
    group: 'guide.group.basics',
    title: 'guide.overview.title',
    icon: 'search',
    body: (
      <>
        <P k="guide.overview.intro" />
        <H k="guide.overview.openingH" />
        <P k="guide.overview.opening" />
        <H k="guide.overview.whatH" />
        <ul>
          <Li k="guide.overview.li1" />
          <Li k="guide.overview.li2" />
          <Li k="guide.overview.li3" />
          <Li k="guide.overview.li4" />
        </ul>
        <P k="guide.overview.help" />
      </>
    ),
  },
  {
    id: 'keys',
    group: 'guide.group.basics',
    title: 'guide.keys.title',
    icon: 'sliders',
    body: (
      <Table>
        <Ex code="/  ·  Ctrl/Cmd+K" k="guide.keys.slash" />
        <Ex code="↑  ↓" k="guide.keys.arrows" />
        <Ex code="Enter" k="guide.keys.enter" />
        <Ex code={t('guide.keys.clickCode')} k="guide.keys.click" />
        <Ex code="Tab  ·  →" k="guide.keys.tab" />
        <Ex code={t('guide.keys.backspaceCode')} k="guide.keys.backspace" />
        <Ex code="Esc" k="guide.keys.esc" />
      </Table>
    ),
  },
  {
    id: 'finding',
    group: 'guide.group.search',
    title: 'guide.find.title',
    icon: 'globe',
    body: (
      <>
        <P k="guide.find.intro" />
        <H k="guide.find.linksH" />
        <P k="guide.find.links" />
        <H k="guide.find.coursesH" />
        <P k="guide.find.courses" />
        <H k="guide.find.tasksH" />
        <P k="guide.find.tasks" />
        <H k="guide.find.notesH" />
        <P k="guide.find.notes" />
        <H k="guide.find.mensaH" />
        <P k="guide.find.mensa" />
        <Table>
          <Ex code="mensa" k="guide.find.mensa1" />
          <Ex code={t('guide.find.mensa2c')} k="guide.find.mensa2" />
          <Ex code="mensa vegan" k="guide.find.mensa3" />
          <Ex code={t('guide.find.mensa4c')} k="guide.find.mensa4" />
        </Table>
        <P k="guide.find.mensaChoice" />
        <Note k="guide.find.mensaNote" />
      </>
    ),
  },
  {
    id: 'chips',
    group: 'guide.group.search',
    title: 'guide.pills.title',
    icon: 'plus',
    body: (
      <>
        <P k="guide.pills.p1" />
        <P k="guide.pills.p2" />
        <P k="guide.pills.p3" />
        <Table>
          <Ex code={t('guide.pills.cmdC')} k="guide.pills.cmd" />
          <Ex code={t('guide.pills.textC')} k="guide.pills.text" />
          <Ex code={t('guide.pills.courseC')} k="guide.pills.course" />
          <Ex code={t('guide.pills.taskC')} k="guide.pills.task" />
          <Ex code={t('guide.pills.dateC')} k="guide.pills.date" />
        </Table>
        <H k="guide.pills.typedH" />
        <ul>
          <Li k="guide.pills.li1" />
          <Li k="guide.pills.li2" />
          <Li k="guide.pills.li3" />
          <Li k="guide.pills.li4" />
        </ul>
      </>
    ),
  },
  {
    id: 'scope',
    group: 'guide.group.search',
    title: 'guide.scope.title',
    icon: 'book',
    body: (
      <>
        <P k="guide.scope.p" />
        <Table>
          <Ex code={t('guide.scope.ex1c')} k="guide.scope.ex1" />
          <Ex code={t('guide.scope.ex2c')} k="guide.scope.ex2" />
          <Ex code={t('guide.scope.ex3c')} k="guide.scope.ex3" />
        </Table>
        <Note k="guide.scope.note" />
      </>
    ),
  },
  {
    id: 'add',
    group: 'guide.group.actions',
    title: 'guide.add.title',
    icon: 'plus',
    body: (
      <>
        <P k="guide.add.intro" />
        <Table>
          <Ex code={t('guide.add.ex1c')} k="guide.add.ex1" />
          <Ex code={t('guide.add.ex2c')} k="guide.add.ex2" />
          <Ex code={t('guide.add.ex3c')} k="guide.add.ex3" />
          <Ex code={t('guide.add.ex4c')} k="guide.add.ex4" />
        </Table>
        <H k="guide.add.titleH" />
        <P k="guide.add.titleP" />
        <H k="guide.add.courseH" />
        <P k="guide.add.courseP" />
        <H k="guide.add.dateH" />
        <P k="guide.add.dateP" />
        <P k="guide.add.preview" />
      </>
    ),
  },
  {
    id: 'update',
    group: 'guide.group.actions',
    title: 'guide.update.title',
    icon: 'check',
    body: (
      <>
        <H k="guide.update.statusH" />
        <Table>
          <Ex code={t('guide.update.doneC')} k="guide.update.done" />
          <Ex code={t('guide.update.doingC')} k="guide.update.doing" />
          <Ex code={t('guide.update.reopenC')} k="guide.update.reopen" />
          <Ex code={t('guide.update.backlogC')} k="guide.update.backlog" />
        </Table>
        <P k="guide.update.statusP" />
        <H k="guide.update.deadlineH" />
        <Table>
          <Ex code={t('guide.update.moveC')} k="guide.update.move" />
          <Ex code={t('guide.update.byC')} k="guide.update.by" />
        </Table>
        <P k="guide.update.deadlineP" />
        <Note k="guide.update.note" />
      </>
    ),
  },
  {
    id: 'notes',
    group: 'guide.group.actions',
    title: 'guide.notes.title',
    icon: 'note',
    body: (
      <>
        <H k="guide.notes.writeH" />
        <Table>
          <Ex code={t('guide.notes.ex1c')} k="guide.notes.ex1" />
          <Ex code={t('guide.notes.ex2c')} k="guide.notes.ex2" />
          <Ex code={t('guide.notes.ex3c')} k="guide.notes.ex3" />
          <Ex code={t('guide.notes.ex4c')} k="guide.notes.ex4" />
          <Ex code={t('guide.notes.ex5c')} k="guide.notes.ex5" />
        </Table>
        <P k="guide.notes.writeP" />
        <H k="guide.notes.searchH" />
        <Table>
          <Ex code={t('guide.notes.ex6c')} k="guide.notes.ex6" />
          <Ex code={t('guide.notes.ex7c')} k="guide.notes.ex7" />
          <Ex code={t('guide.notes.ex8c')} k="guide.notes.ex8" />
        </Table>
        <P k="guide.notes.searchP" />
        <Note k="guide.notes.note" />
      </>
    ),
  },
  {
    id: 'timer',
    group: 'guide.group.actions',
    title: 'guide.timer.title',
    icon: 'timer',
    body: (
      <>
        <Table>
          <Ex code="timer 25" k="guide.timer.ex1" />
          <Ex code={t('guide.timer.ex2c')} k="guide.timer.ex2" />
        </Table>
        <P k="guide.timer.p" />
        <Note k="guide.timer.note" />
        <H k="guide.timer.focusH" />
        <Table>
          <Ex code={t('guide.timer.focus1c')} k="guide.timer.focus1" />
          <Ex code={t('guide.timer.focus2c')} k="guide.timer.focus2" />
        </Table>
        <P k="guide.timer.focusP" />
        <Note k="guide.timer.island" />
      </>
    ),
  },
  {
    id: 'commands',
    group: 'guide.group.actions',
    title: 'guide.app.title',
    icon: 'sliders',
    body: (
      <>
        <Table>
          <Ex code={t('guide.app.viewC')} k="guide.app.view" />
          <Ex code={t('guide.app.themeC')} k="guide.app.theme" />
          <Ex code={t('guide.app.sidebarC')} k="guide.app.sidebar" />
          <Ex code={t('guide.app.lockC')} k="guide.app.lock" />
        </Table>
        <P k="guide.app.p" />
      </>
    ),
  },
  {
    id: 'calculator',
    group: 'guide.group.quick',
    title: 'guide.calc.title',
    icon: 'calculator',
    body: (
      <>
        <P k="guide.calc.p" />
        <Table>
          <Ex code="2*(3+4)" k="guide.calc.ex1" />
          <Ex code="200*15%" k="guide.calc.ex2" />
          <Ex code="sqrt(16)+1" k="guide.calc.ex3" />
          <Ex code="pi*2" k="guide.calc.ex4" />
        </Table>
        <Note k="guide.calc.note" />
      </>
    ),
  },
  {
    id: 'dates',
    group: 'guide.group.quick',
    title: 'guide.dates.title',
    icon: 'calendar',
    body: (
      <>
        <Table>
          <Ex code={t('guide.dates.ex1c')} k="guide.dates.ex1" />
          <Ex code={t('guide.dates.ex2c')} k="guide.dates.ex2" />
          <Ex code={t('guide.dates.ex3c')} k="guide.dates.ex3" />
          <Ex code={t('guide.dates.ex4c')} k="guide.dates.ex4" />
        </Table>
        <Note k="guide.dates.note" />
      </>
    ),
  },
  {
    id: 'counts',
    group: 'guide.group.quick',
    title: 'guide.counts.title',
    icon: 'check',
    body: (
      <>
        <P k="guide.counts.p1" />
        <Table>
          <Ex code={t('guide.counts.ex1c')} k="guide.counts.ex1" />
          <Ex code={t('guide.counts.ex2c')} k="guide.counts.ex2" />
          <Ex code={t('guide.counts.ex3c')} k="guide.counts.ex3" />
          <Ex code={t('guide.counts.ex4c')} k="guide.counts.ex4" />
        </Table>
        <P k="guide.counts.p2" />
      </>
    ),
  },
  {
    id: 'tips',
    group: 'guide.group.help',
    title: 'guide.tips.title',
    icon: 'help',
    body: (
      <>
        <ul>
          <Li k="guide.tips.li1" />
          <Li k="guide.tips.li2" />
          <Li k="guide.tips.li3" />
          <Li k="guide.tips.li4" />
          <Li k="guide.tips.li5" />
        </ul>
        <H k="guide.tips.unsupportedH" />
        <ul>
          <Li k="guide.tips.n1" />
          <Li k="guide.tips.n2" />
          <Li k="guide.tips.n3" />
          <Li k="guide.tips.n4" />
        </ul>
      </>
    ),
  },
];

/** The full search documentation, opened from the `?` help in the search bar. */
export default function SearchGuide({ onClose }: { onClose: () => void }) {
  const [active, setActive] = useState('overview');

  const all = sections();
  const section = all.find((s) => s.id === active) ?? all[0];
  const groups = [...new Set(all.map((s) => s.group))];

  return (
    <Modal onClose={onClose} label={t('guide.title')} className="modal--wide linkman">
      <aside className="linkman__side">
        <h2 className="linkman__title">{t('guide.title')}</h2>
        {groups.map((group) => (
          <div key={group}>
            <p className="linkman__group-title">{t(group)}</p>
            <div className="linkman__group">
              {all
                .filter((s) => s.group === group)
                .map((s) => (
                  <button
                    type="button"
                    key={s.id}
                    className={`nav-item${s.id === section.id ? ' nav-item--active' : ''}`}
                    onClick={() => setActive(s.id)}
                  >
                    <span className="linkman__nav-icon linkman__nav-icon--general">
                      <Icon name={s.icon} size={13} />
                    </span>
                    <span className="linkman__nav-label">{t(s.title)}</span>
                  </button>
                ))}
            </div>
          </div>
        ))}
      </aside>

      <section className="linkman__detail">
        <header className="linkman__head">
          <h2>{t(section.title)}</h2>
          <CloseButton onClose={onClose} />
        </header>
        <div className="guide">{section.body}</div>
      </section>
    </Modal>
  );
}
