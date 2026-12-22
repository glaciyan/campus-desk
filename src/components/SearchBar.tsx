import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../i18n';
import type { Course, Link, Note, Semester, Status, Task } from '../types';
import { linkHref } from '../lib/links';
import { autoPill, backspaceAtEnd, useSearch, type ResultItem, type SearchActions, type SearchAppState } from '../search';
import { normalize, signature, text, type Token } from '../search/tokens';
import { onSearchPrefill } from '../search/prefill';
import Icon from './Icons';
import Island from './Island';
import { foldIsland, useExpandedJob } from '../jobs';
import RichInput, { type RichInputHandle } from './RichInput';
import { dialogOpen, useDialogOpen } from '../lib/layers';
import { useOutsideClick } from '../lib/useOutsideClick';
import IconButton from './IconButton';

interface Props {
  links: Link[];
  semesters: Semester[];
  activeSemesterId: string;
  tasks: Task[];
  /** The active semester's notes outside the Trash. */
  notes: Note[];
  courseById: Map<string, Course>;
  actions: SearchActions;
  app: SearchAppState;
  onOpenSettings: () => void;
  /** On the phone: a button does what Tab does, the bar wraps, and nothing hints at keys. */
  touch?: boolean;
}

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

/**
 * Spotlight-style action bar. What it lists comes from src/search; this
 * component only renders and handles the keyboard:
 *
 * - Enter runs the highlighted row (a command fills in its unpicked arguments
 *   from their top suggestion, as its preview shows); a row that only
 *   completes something fills it in instead.
 * - Tab accepts the gray completion of the highlighted row (a pill, or text).
 *
 * Cmd/Ctrl+K or "/" focuses it from anywhere.
 */
export default function SearchBar({ links, semesters, activeSemesterId, tasks, notes, courseById, actions, app, onOpenSettings, touch = false }: Props) {
  const [tokens, setRawTokens] = useState<Token[]>([]);
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  // A column's "Add task" opens `task` here with that column as the status.
  const [newTaskStatus, setNewTaskStatus] = useState<Status | undefined>();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<RichInputHandle>(null);

  // Every change goes through autoPill, so "task " becomes the command pill however it got there.
  const setTokens = (next: Token[]) => setRawTokens(autoPill(normalize(next)));

  const { groups, hint, answer, icon: commandIcon } = useSearch({ links, semesters, activeSemesterId, tasks, notes, courseById, actions, app, newTaskStatus }, tokens, open);
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const row: ResultItem | undefined = flat[cursor];
  // The command pill's icon, or while a command's name is typed, the best match's (the highlighted row).
  const icon = commandIcon ?? (tokens.some((t) => t.type === 'text' && t.text.trim()) ? row?.barIcon : undefined) ?? null;

  // The expanded island and the result panel share the space under the bar: one closes the other.
  const islandExpanded = useExpandedJob();
  useEffect(() => {
    if (!islandExpanded) return;
    setOpen(false);
    inputRef.current?.blur();
  }, [islandExpanded]);

  // A dialog covers the bar (its backdrop is above the top bar): the results close and the bar
  // sleeps until the dialog does.
  const dialog = useDialogOpen();
  useEffect(() => {
    if (!dialog) return;
    setOpen(false);
    inputRef.current?.blur();
  }, [dialog]);

  const sig = signature(tokens);
  useEffect(() => setCursor(0), [sig]);

  // The preset status lasts as long as the `task` pill does.
  useEffect(() => {
    if (!tokens.some((t) => t.type === 'pill' && t.pill.kind === 'command' && t.pill.id === 'task')) setNewTaskStatus(undefined);
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () =>
      onSearchPrefill(({ tokens: next, status }) => {
        // iOS only brings up the keyboard for a focus within the tap itself.
        if (touch) inputRef.current?.focus();
        setTokens(next);
        setNewTaskStatus(status);
        setOpen(true);
        // After the new tokens render, so the caret lands in the open slot.
        requestAnimationFrame(() => inputRef.current?.focusEnd());
      }),
    [touch] // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const shortcut = (e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey);
      // Asleep behind a dialog; and leave keys an IME or another handler (a popover) already took.
      if (dialogOpen() || e.isComposing || e.defaultPrevented) return;
      if (shortcut || (e.key === '/' && !isTyping(e.target) && !e.metaKey && !e.ctrlKey)) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useOutsideClick([rootRef], () => setOpen(false));

  const close = () => {
    setOpen(false);
    inputRef.current?.blur();
  };

  const reset = () => {
    setRawTokens([]);
    inputRef.current?.focus();
  };

  /** Enter / click: run, or fill in what the row completes. */
  const run = (item: ResultItem | undefined, via: 'enter' | 'click' = 'enter') => {
    if (!item || item.disabled) return;
    if (via === 'click' && item.clickFills && item.fill) {
      setTokens(item.fill);
      inputRef.current?.focus();
      return;
    }
    if (item.onSelect) {
      item.onSelect();
      setRawTokens([]);
      close();
    } else if (item.fill) {
      setTokens(item.fill);
      inputRef.current?.focus();
    }
  };

  const hasText = tokens.some((t) => t.type === 'text' && t.text.trim());
  const ghostRest = !answer && row?.ghost ? row.ghost : '';
  // What Enter would do, as a gray tag after the text (a quick answer takes precedence).
  const outcome = !ghostRest && hasText && row && !row.disabled ? row.chip : undefined;
  const tag = answer ? `= ${answer}` : outcome ? `— ${outcome}` : null;

  const onKeyDown = (e: React.KeyboardEvent) => {
    const atEnd = inputRef.current?.caretAtEnd() ?? false;
    if (row?.fill && (e.key === 'Tab' || (e.key === 'ArrowRight' && atEnd && ghostRest)) && !e.shiftKey) {
      e.preventDefault();
      setTokens(row.fill);
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      if (flat.length === 0) return;
      setCursor((c) => (c + (e.key === 'ArrowDown' ? 1 : -1) + flat.length) % flat.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(row);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      if (tokens.length) setRawTokens([]);
      else close();
    } else if (e.key === 'Backspace' && atEnd) {
      // In an empty slot or right after a pill: the previous pill opens for editing again.
      const next = backspaceAtEnd(tokens);
      if (next) {
        e.preventDefault();
        setTokens(next);
      }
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
            aria-disabled={item.disabled || undefined}
            className={`finder__item${i === cursor ? ' finder__item--active' : ''}${item.disabled ? ' finder__item--disabled' : ''}`}
            onMouseMove={() => setCursor(i)}
            onClick={() => run(item, 'click')}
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
            {touch && group.id === 'run' && item.onSelect && item.chip ? (
              <span className="finder__run" role="img" aria-label={item.chip}>
                <Icon name="check" size={20} />
              </span>
            ) : (
              !item.disabled && <Icon name={item.onSelect && !item.clickFills ? 'corner-down-left' : 'chevron-right'} size={13} />
            )}
          </button>
        );
      })}
    </div>
  );

  const hasLinks = links.some((l) => linkHref(l)) || semesters.some((s) => s.courses.some((c) => c.moodleId));
  const query = tokens.map((t) => (t.type === 'text' ? t.text : '')).join('').trim();

  return (
    <div className="finder" ref={rootRef}>
      {/* Behind the bar; grows out of its ends while a background job runs. */}
      <Island />
      <div className={`finder__bar${open ? ' finder__bar--open' : ''}`} inert={dialog} onClick={() => inputRef.current?.focus()}>
        {/* Keyed so the swap animates: the bar shows what the command does, not "search". */}
        <span key={icon ?? 'search'} className={`finder__lead${icon ? ' finder__lead--command' : ''}`}>
          <Icon name={icon ?? 'search'} size={icon ? 13 : 17} />
        </span>
        <RichInput
          ref={inputRef}
          tokens={tokens}
          placeholder={t(touch ? 'search.placeholderPhone' : 'search.placeholder')}
          ghostRest={ghostRest}
          tabHint={!!row?.fill && !answer}
          hint={hint}
          tag={tag}
          expanded={open}
          onChange={(next) => {
            setTokens(next);
            setOpen(true);
          }}
          onFocus={() => {
            // A ringing timer holds the island until it is dismissed; the search waits for it.
            if (!foldIsland()) return void inputRef.current?.blur();
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
        />
        {touch && open && commandIcon && row?.fill && (
          <button
            type="button"
            className="finder__next"
            aria-label={t('search.next')}
            // Keeps the focus, and with it the keyboard, in the bar.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setTokens(row.fill!);
              inputRef.current?.focus();
            }}
          >
            <Icon name="arrow-right" size={18} />
          </button>
        )}
        {tokens.length ? (
          <IconButton icon="x" label={t('search.clear')} size={14} onClick={reset} />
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
                {query ? t('search.nothing', { query }) : hasLinks ? t('search.noLinksSemester') : t('search.noLinks')}
              </p>
            )}
          </div>
          <div className="finder__foot">
            <span className="finder__hints">
              <kbd>↑</kbd>
              <kbd>↓</kbd> {t('search.navigate')} <kbd>↵</kbd> {row?.onSelect ? t('search.run') : t('search.choose')}{' '}
              {row?.fill && (
                <>
                  <kbd>tab</kbd> {row.tabLabel ?? t('search.complete')}{' '}
                </>
              )}
              <kbd>esc</kbd> {t('search.close')}
            </span>
            <span className="finder__foot-actions">
              <button
                type="button"
                className="btn btn--medium"
                onClick={() => {
                  setTokens([text('?')]);
                  inputRef.current?.focus();
                }}
              >
                <Icon name="help" size={13} />
                {t('search.help')}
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
                {t('sidebar.settings')}
              </button>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
