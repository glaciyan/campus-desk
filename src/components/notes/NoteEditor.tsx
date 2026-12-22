import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react';
import { t } from '../../i18n';
import { dialogOpen } from '../../lib/layers';
import { requestFlush } from '../../lib/saveBeat';
import { applyExternal, countHits, editorExtensions, EditorState, EditorView, FLASH_MS, land, setFlash, step } from './liveMarkdown';

/** One request to show a note; a new object each time, so asking for the same note again lands again. */
export interface OpenNote {
  id: string;
  /** Lands before the best match of this, flashes them all, and Ctrl+. / Ctrl+, step through them. */
  find?: string;
}

/** The search the note was opened from: the match last gone to (null once it is edited away) of how many. */
export interface NoteFind {
  at: number | null;
  count: number;
}

export interface NoteEditorHandle {
  focus: () => void;
  nextMatch: () => void;
}

/** Matches are counted again this long after an edit. */
const RECOUNT_MS = 200;

interface Props {
  body: string;
  onChange: (body: string) => void;
  request: OpenNote;
  /** Null: the note shows no search (any more). */
  onFind: (find: NoteFind | null) => void;
  /** Opens without the cursor in the text (on a phone, focus brings up the keyboard). */
  quiet?: boolean;
  ref?: Ref<NoteEditorHandle>;
}

/** The body as the editor holds it (CodeMirror joins lines with \n). */
const normalize = (body: string) => body.replace(/\r\n?/g, '\n');

/** A note's Markdown body. Keyed by the note (and the language) by its parent. */
export default function NoteEditor({ body, onChange, request, onFind, quiet, ref }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const change = useRef(onChange);
  change.current = onChange;
  const report = useRef(onFind);
  report.current = onFind;
  const finding = useRef<{ query: string; at: number | null } | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const countTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** The `body` last taken from outside, and the edits it has not come back with yet. */
  const seen = useRef(body);
  const emitted = useRef<string[]>([]);

  const recount = () => {
    const view = viewRef.current;
    clearTimeout(countTimer.current);
    report.current(view && finding.current ? countHits(view, finding.current.query, finding.current.at) : null);
  };

  const fadeFlash = () => {
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => viewRef.current?.dispatch({ effects: setFlash.of(null) }), FLASH_MS);
  };

  const endFind = () => {
    if (!finding.current) return false;
    finding.current = null;
    clearTimeout(flashTimer.current);
    viewRef.current?.dispatch({ effects: setFlash.of(null) });
    recount();
    return true;
  };

  const go = (direction: 1 | -1) => {
    const view = viewRef.current;
    if (!view || !finding.current) return;
    finding.current.at = step(view, finding.current.query, direction);
    view.focus();
    fadeFlash();
    recount();
  };
  const goRef = useRef(go);
  goRef.current = go;

  useLayoutEffect(() => {
    seen.current = body;
    emitted.current = [];
    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: normalize(body),
        extensions: editorExtensions({
          onChange: (text) => {
            emitted.current.push(text);
            change.current(text);
          },
          onBlur: requestFlush,
          onEscape: endFind,
          onDocChange: (changes) => {
            const now = finding.current;
            if (!now) return;
            if (now.at !== null) now.at = changes.mapPos(now.at, 1);
            clearTimeout(countTimer.current);
            countTimer.current = setTimeout(recount, RECOUNT_MS);
          },
          label: t('notes.bodyLabel'),
          placeholder: t('notes.bodyPlaceholder'),
        }),
      }),
    });
    viewRef.current = view;
    return () => {
      clearTimeout(flashTimer.current);
      clearTimeout(countTimer.current);
      viewRef.current = null;
      view.destroy();
      requestFlush(); // leaving the note
    };
    // The editor owns the text once it is mounted; the next effect brings in changes from outside.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Every edit comes back as `body`, sometimes late; those echoes are not news. Anything else
  // (a pull, an undo, taking theirs) goes into the editor.
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const next = normalize(body);
    if (next === view.state.doc.toString()) {
      emitted.current = [];
      seen.current = body;
      return;
    }
    if (body === seen.current) return;
    seen.current = body;
    const echo = emitted.current.indexOf(next);
    if (echo >= 0) {
      emitted.current.splice(0, echo + 1);
      return;
    }
    emitted.current = [];
    applyExternal(view, next);
  });

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    host.current?.closest('.notes__pane')?.scrollTo({ top: 0 });
    const at = land(view, request.find);
    finding.current = request.find && at !== null ? { query: request.find, at } : null;
    if (!quiet) view.focus();
    if (finding.current) fadeFlash();
    recount();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  // Not only with the cursor in the text: anywhere but in the search bar or behind a dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!finding.current || !e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || (e.key !== '.' && e.key !== ',')) return;
      if (dialogOpen() || e.isComposing || e.defaultPrevented || (e.target as Element | null)?.closest?.('.finder')) return;
      e.preventDefault();
      goRef.current(e.key === '.' ? 1 : -1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useImperativeHandle(ref, () => ({ focus: () => viewRef.current?.focus(), nextMatch: () => goRef.current(1) }), []);

  return <div ref={host} className="nx-editor" />;
}
