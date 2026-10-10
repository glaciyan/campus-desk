import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Course, Link, Semester, Task } from '../types';
import { STATUS_LABELS } from '../types';
import { linkHref, openUrl } from '../lib/links';
import { search, type SearchResult } from '../lib/search';
import { useMensa } from '../lib/mensa';
import { isRemoteConfigured } from '../lib/remote';
import { DIET_EMOJI } from './DietIcon';
import Icon from './Icons';

interface Props {
  links: Link[];
  semesters: Semester[];
  activeSemesterId: string;
  tasks: Task[];
  courseById: Map<string, Course>;
  onOpenTask: (task: Task) => void;
  onSelectCourse: (courseId: string) => void;
  onOpenSettings: () => void;
  onOpenMensa: (date: string) => void;
}

const GROUP_TITLES = { links: 'Links', courses: 'Courses', tasks: 'Tasks', mensa: 'Mensa' } as const;

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

/**
 * Finder-style action bar: quick links first, then courses, then tasks.
 * Cmd/Ctrl+K or "/" focuses it from anywhere.
 */
export default function SearchBar({
  links,
  semesters,
  activeSemesterId,
  tasks,
  courseById,
  onOpenTask,
  onSelectCourse,
  onOpenSettings,
  onOpenMensa,
}: Props) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // The menu loads the first time the bar is used, not on every page load.
  const { result: mensa } = useMensa(open && isRemoteConfigured());
  const mensaDays = mensa.state === 'ready' ? mensa.menu.days : undefined;

  const groups = useMemo(
    () => search({ query, links, semesters, activeSemesterId, tasks, courseById, mensaDays }),
    [query, links, semesters, activeSemesterId, tasks, courseById, mensaDays]
  );
  const flat = useMemo(
    () => [...groups.links, ...groups.courses, ...groups.tasks, ...groups.mensa],
    [groups]
  );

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

  const run = (result: SearchResult | undefined) => {
    if (!result) return;
    if (result.kind === 'link') {
      const href = linkHref(result.link);
      if (!href) return;
      openUrl(href);
    } else if (result.kind === 'moodle') {
      openUrl(result.href);
    } else if (result.kind === 'mensa') {
      onOpenMensa(result.date);
    } else if (result.kind === 'course') {
      onSelectCourse(result.course.id);
    } else {
      onOpenTask(result.task);
    }
    setQuery('');
    close();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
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
      else close();
    }
  };

  useEffect(() => {
    rootRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [cursor, flat]);

  let index = -1;
  const renderGroup = (key: keyof typeof GROUP_TITLES) => {
    const items = groups[key];
    if (items.length === 0) return null;
    return (
      <div className="finder__group" key={key}>
        <p className="finder__group-title">{query || key !== 'links' ? GROUP_TITLES[key] : 'Quick links'}</p>
        {items.map((r) => {
          index += 1;
          const i = index;
          return (
            <button
              type="button"
              key={
                r.kind === 'task'
                  ? r.task.id
                  : r.kind === 'link'
                    ? r.link.id
                    : r.kind === 'mensa'
                      ? `mensa-${r.key}`
                      : `${r.kind}-${r.course.id}`
              }
              data-active={i === cursor}
              className={`finder__item${i === cursor ? ' finder__item--active' : ''}`}
              onMouseMove={() => setCursor(i)}
              onClick={() => run(r)}
            >
              <ResultRow result={r} />
            </button>
          );
        })}
      </div>
    );
  };

  const hasLinks = links.some((l) => linkHref(l)) || semesters.some((s) => s.courses.some((c) => c.moodleId));

  return (
    <div className="finder" ref={rootRef}>
      <label className={`finder__bar${open ? ' finder__bar--open' : ''}`}>
        <Icon name="search" size={17} />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search links, courses, tasks and Mensa"
          aria-label="Search"
          role="combobox"
          aria-expanded={open}
          autoComplete="off"
          spellCheck={false}
        />
        {query ? (
          <button
            type="button"
            className="search__clear"
            onClick={() => {
              setQuery('');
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
            {renderGroup('links')}
            {renderGroup('courses')}
            {renderGroup('tasks')}
            {renderGroup('mensa')}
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
              <kbd>↓</kbd> navigate <kbd>↵</kbd> open <kbd>esc</kbd> close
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

function ResultRow({ result }: { result: SearchResult }) {
  if (result.kind === 'moodle') {
    const { course, semester } = result;
    return (
      <>
        <span className="finder__icon finder__icon--moodle">
          <Icon name="book" size={15} />
        </span>
        <span className="finder__main">
          <span className="finder__title">{course.name}</span>
          <span className="finder__sub">Moodle · {course.moodleId}</span>
        </span>
        <span className="finder__meta">
          <span className="finder__tag">{semester.name}</span>
        </span>
        <Icon name="corner-down-left" size={13} />
      </>
    );
  }
  if (result.kind === 'link') {
    const { link, course, semester } = result;
    const sub = (linkHref(link) ?? '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    return (
      <>
        <span className="finder__icon finder__icon--link">
          <Icon name={link.semesterId ? 'link' : 'globe'} size={15} />
        </span>
        <span className="finder__main">
          <span className="finder__title">{result.title}</span>
          <span className="finder__sub">{sub}</span>
        </span>
        <span className="finder__meta">
          {course && (
            <span
              className="card__course finder__course"
              style={{ '--course-color': course.color } as CSSProperties}
            >
              {course.name}
            </span>
          )}
          {semester && <span className="finder__tag">{semester.name}</span>}
          {!link.semesterId && <span className="finder__tag">Global</span>}
        </span>
        <Icon name="corner-down-left" size={13} />
      </>
    );
  }
  if (result.kind === 'mensa') {
    const { dish, date } = result;
    const day = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
      timeZone: 'UTC',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
    const price = dish.prices[0];
    return (
      <>
        <span className="finder__icon">
          {dish.diet.length > 0 ? DIET_EMOJI[dish.diet[0]] : <Icon name="mensa" size={15} />}
        </span>
        <span className="finder__main">
          <span className="finder__title">{dish.title}</span>
          <span className="finder__sub">
            {dish.category} · {day}
          </span>
        </span>
        {price !== null && (
          <span className="finder__meta">
            <span className="finder__tag">{(price / 100).toFixed(2).replace('.', ',')} €</span>
          </span>
        )}
        <Icon name="corner-down-left" size={13} />
      </>
    );
  }
  if (result.kind === 'course') {
    return (
      <>
        <span className="finder__icon">
          <span className="finder__dot finder__dot--lg" style={{ background: result.course.color }} />
        </span>
        <span className="finder__main">
          <span className="finder__title">{result.course.name}</span>
          <span className="finder__sub">Filter the board by this course</span>
        </span>
        <Icon name="corner-down-left" size={13} />
      </>
    );
  }
  const { task, course } = result;
  return (
    <>
      <span className="finder__icon">
        <span className="finder__dot finder__dot--lg" style={{ background: `var(--status-${task.status})` }} />
      </span>
      <span className="finder__main">
        <span className="finder__title">{task.title}</span>
        <span className="finder__sub">
          {STATUS_LABELS[task.status]}
          {task.deadline && ` · due ${task.deadline}`}
        </span>
      </span>
      {course && (
        <span className="finder__meta">
          <span
              className="card__course finder__course"
              style={{ '--course-color': course.color } as CSSProperties}
            >
              {course.name}
            </span>
        </span>
      )}
      <Icon name="corner-down-left" size={13} />
    </>
  );
}
