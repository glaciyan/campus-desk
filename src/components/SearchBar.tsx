import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Course, Link, Semester, Task } from '../types';
import { linkHref } from '../lib/links';
import { validChips } from '../search/chips';
import { useSearch, type CoursePin, type InlinePin, type SearchActions, type SearchAppState, type SearchItem } from '../search';
import Icon from './Icons';
import RichInput, { type RichInputHandle } from './RichInput';

interface Props {
  links: Link[];
  semesters: Semester[];
  activeSemesterId: string;
  tasks: Task[];
  courseById: Map<string, Course>;
  actions: SearchActions;
  app: SearchAppState;
  onOpenSettings: () => void;
}

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

/**
 * Finder-style action bar. What it lists comes from the search sources
 * in src/search; this component only renders groups and handles the keyboard.
 * Cmd/Ctrl+K or "/" focuses it from anywhere.
 */
export default function SearchBar({
  links,
  semesters,
  activeSemesterId,
  tasks,
  courseById,
  actions,
  app,
  onOpenSettings,
}: Props) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [coursePin, setCoursePin] = useState<CoursePin | null>(null);
  /** Objects chosen from suggestions, shown as chips while their text is still in the query. */
  const [chips, setChips] = useState<InlinePin[]>([]);
  const activeChips = useMemo(() => validChips(query, chips), [query, chips]);
  useEffect(() => {
    if (activeChips.length !== chips.length) setChips(activeChips);
  }, [activeChips, chips]);
  /** One chip per kind: a new date replaces the old one. */
  const addChip = (pin: InlinePin) => setChips((prev) => [...prev.filter((c) => c.kind !== pin.kind), pin]);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<RichInputHandle>(null);

  const { groups, ghost, ghostInline, ghostInsert, answer } = useSearch(
    {
      links,
      semesters,
      activeSemesterId,
      tasks,
      courseById,
      actions,
      app,
      pinnedCourseId: coursePin?.id ?? null,
      chips: activeChips,
    },
    query,
    open
  );
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  useEffect(() => setCursor(0), [query]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const shortcut = (e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey);
      if (shortcut || (e.key === '/' && !isTyping(e.target) && !e.metaKey && !e.ctrlKey)) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown, true);
    };
  }, []);

  const close = () => {
    setOpen(false);
    inputRef.current?.blur();
  };

  const run = (item: SearchItem | undefined) => {
    if (!item) return;
    if (item.complete !== undefined) {
      setQuery(item.complete);
      if (item.pinCourse) setCoursePin(item.pinCourse);
      if (item.inline) addChip(item.inline);
      inputRef.current?.focus();
      return;
    }
    item.onSelect();
    setQuery('');
    setCoursePin(null);
    setChips([]);
    close();
  };

  const ghostRest = ghost.slice(query.length);
  // What Enter would do, as a gray chip after the text (a calculation result takes precedence).
  const outcome = !answer && !ghostRest && query.trim() ? flat[cursor]?.chip : undefined;
  const tag = answer ? `= ${answer}` : outcome ? `— ${outcome}` : null;

  const onKeyDown = (e: React.KeyboardEvent) => {
    const atEnd = inputRef.current?.caretAtEnd() ?? false;
    if (ghost && (e.key === 'Tab' || (e.key === 'ArrowRight' && atEnd))) {
      e.preventDefault();
      if (ghostInline) {
        addChip(ghostInline);
        // Room after the chip for the next word.
        setQuery(`${ghostInsert} `);
      } else {
        setQuery(ghost);
      }
      return;
    }
    // No gray suggestion: Tab accepts the highlighted row if it is a completion
    // (a task or course to turn into a chip), like choosing it with Enter.
    const row = flat[cursor];
    if (e.key === 'Tab' && !e.shiftKey && !ghost && row?.complete !== undefined && row.complete !== query) {
      e.preventDefault();
      run(row);
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      if (flat.length === 0) return;
      setCursor((c) => (c + (e.key === 'ArrowDown' ? 1 : -1) + flat.length) % flat.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(flat[cursor]);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      if (query) setQuery('');
      else if (coursePin) setCoursePin(null);
      else close();
    } else if (e.key === 'Backspace' && !query && coursePin) {
      e.preventDefault();
      setCoursePin(null);
    }
  };

  useEffect(() => {
    rootRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [cursor, flat]);

  let index = -1;
  const renderGroup = (group: (typeof groups)[number]) => (
    <div className="finder__group" key={group.id}>
      <p className="finder__group-title">{group.title}</p>
      {group.items.map((item) => {
        index += 1;
        const i = index;
        return (
          <button
            type="button"
            key={item.id}
            data-active={i === cursor}
            className={`finder__item${i === cursor ? ' finder__item--active' : ''}`}
            onMouseMove={() => setCursor(i)}
            onClick={() => run(item)}
          >
            <span className={`finder__icon${item.iconClass ? ` ${item.iconClass}` : ''}`}>{item.icon}</span>
            <span className="finder__main">
              {item.preview ?? (
                <>
                  <span className="finder__title">{item.title}</span>
                  {item.subtitle && <span className="finder__sub">{item.subtitle}</span>}
                </>
              )}
            </span>
            {item.meta && <span className="finder__meta">{item.meta}</span>}
            <Icon name="corner-down-left" size={13} />
          </button>
        );
      })}
    </div>
  );

  const hasLinks = links.some((l) => linkHref(l)) || semesters.some((s) => s.courses.some((c) => c.moodleId));

  return (
    <div className="finder" ref={rootRef}>
      <div className={`finder__bar${open ? ' finder__bar--open' : ''}`} onClick={() => inputRef.current?.focus()}>
        <Icon name="search" size={17} />
        {coursePin && (
          <span className="finder__pin finder__pin--course" style={{ '--course-color': coursePin.color } as CSSProperties}>
            {coursePin.title}
          </span>
        )}
        <RichInput
          ref={inputRef}
          value={query}
          chips={activeChips}
          placeholder={
            coursePin ? 'Search this course, or task Title, date' : 'Search · @course to scope · task Title, course, date'
          }
          ghostRest={ghostRest}
          answer={tag}
          expanded={open}
          onChange={(value, domChips) => {
            setQuery(value);
            setChips(domChips);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        {query || coursePin ? (
          <button
            type="button"
            className="search__clear"
            onClick={() => {
              setQuery('');
                        setCoursePin(null);
              setChips([]);
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
          >
            <Icon name="x" size={14} />
          </button>
        ) : (
          <kbd className="finder__kbd">/</kbd>
        )}
      </div>

      {open && (
        <div className="finder__panel" onMouseDown={(e) => e.preventDefault()}>
          <div className="finder__results">
            {groups.map(renderGroup)}
            {flat.length === 0 && (
              <p className="finder__empty">
                {query
                  ? `Nothing matches “${query.trim()}”.`
                  : hasLinks
                    ? 'No links for this semester.'
                    : 'No links yet. Add Moodle ids and other pages in Settings, or type ? for help.'}
              </p>
            )}
          </div>
          <div className="finder__foot">
            <span className="finder__hints">
              <kbd>↑</kbd>
              <kbd>↓</kbd> navigate <kbd>↵</kbd> open {(ghost || (flat[cursor]?.complete !== undefined && flat[cursor].complete !== query)) && <><kbd>tab</kbd> complete </>}<kbd>esc</kbd> close
            </span>
            <span className="finder__foot-actions">
              <button
                type="button"
                className="btn btn--medium"
                onClick={() => {
                  setQuery('?');
                  setChips([]);
                  inputRef.current?.focus();
                }}
              >
                <Icon name="help" size={13} />
                Help
              </button>
              <button
                type="button"
                className="btn btn--medium"
                onClick={() => {
                  setOpen(false);
                  onOpenSettings();
                }}
              >
                <Icon name="sliders" size={13} />
                Settings
              </button>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
