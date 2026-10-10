import { useEffect, useMemo, useRef, useState } from 'react';
import type { Course, Link, Semester, Task } from '../types';
import { linkHref } from '../lib/links';
import { useSearch, type SearchActions, type SearchAppState, type SearchItem } from '../search';
import Icon from './Icons';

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
  const [pin, setPin] = useState<{ id: string; title: string } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { groups, ghost, answer } = useSearch(
    {
      links,
      semesters,
      activeSemesterId,
      tasks,
      courseById,
      actions,
      app,
      pinnedTaskId: pin?.id ?? null,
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
      if (item.pinTask) setPin(item.pinTask);
      inputRef.current?.focus();
      return;
    }
    item.onSelect();
    setQuery('');
    setPin(null);
    close();
  };

  const ghostRest = ghost.slice(query.length);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const atEnd = inputRef.current?.selectionStart === query.length;
    if (ghost && (e.key === 'Tab' || (e.key === 'ArrowRight' && atEnd))) {
      e.preventDefault();
      setQuery(ghost);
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
      else if (pin) setPin(null);
      else close();
    } else if (e.key === 'Backspace' && !query && pin) {
      e.preventDefault();
      setPin(null);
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
      <label className={`finder__bar${open ? ' finder__bar--open' : ''}`}>
        <Icon name="search" size={17} />
        {pin && <span className="finder__pin">{pin.title}</span>}
        <span className="finder__field">
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder={pin ? 'to friday, by 2 days…' : 'Search, or add a task: task Title, course, date'}
            aria-label="Search"
            role="combobox"
            aria-expanded={open}
            autoComplete="off"
            spellCheck={false}
          />
          {(answer || ghostRest) && (
            <span className="finder__ghost" aria-hidden>
              <span className="finder__ghost-typed">{query}</span>
              {answer ? (
                <span className="finder__answer">= {answer}</span>
              ) : (
                <>
                  <span className="finder__ghost-rest">{ghostRest}</span>
                  <kbd className="finder__ghost-tab">tab</kbd>
                </>
              )}
            </span>
          )}
        </span>
        {query || pin ? (
          <button
            type="button"
            className="search__clear"
            onClick={() => {
              setQuery('');
              setPin(null);
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
          >
            <Icon name="x" size={14} />
          </button>
        ) : (
          <kbd className="finder__kbd">/</kbd>
        )}
      </label>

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
                    : 'No links yet. Add Moodle ids and other pages in Settings.'}
              </p>
            )}
          </div>
          <div className="finder__foot">
            <span className="finder__hints">
              <kbd>↑</kbd>
              <kbd>↓</kbd> navigate <kbd>↵</kbd> open {ghost && <><kbd>tab</kbd> complete </>}<kbd>esc</kbd> close
            </span>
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
          </div>
        </div>
      )}
    </div>
  );
}
