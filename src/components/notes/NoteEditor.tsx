import { useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react';
import { t } from '../../i18n';
import { requestFlush } from '../../lib/saveBeat';
import { applyExternal, editorExtensions, EditorState, EditorView, FLASH_MS, land, setFlash } from './liveMarkdown';

/** One request to show a note; a new object each time, so asking for the same note again lands again. */
export interface OpenNote {
  id: string;
  /** Lands before the first match of this and flashes them all. */
  find?: string;
}

export interface NoteEditorHandle {
  focus: () => void;
}

interface Props {
  body: string;
  onChange: (body: string) => void;
  request: OpenNote;
  ref?: Ref<NoteEditorHandle>;
}

/** The body as the editor holds it (CodeMirror joins lines with \n). */
const normalize = (body: string) => body.replace(/\r\n?/g, '\n');

/** A note's Markdown body. Keyed by the note (and the language) by its parent. */
export default function NoteEditor({ body, onChange, request, ref }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const change = useRef(onChange);
  change.current = onChange;
  /** The `body` last taken from outside, and the edits it has not come back with yet. */
  const seen = useRef(body);
  const emitted = useRef<string[]>([]);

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
          label: t('notes.bodyLabel'),
          placeholder: t('notes.bodyPlaceholder'),
        }),
      }),
    });
    viewRef.current = view;
    return () => {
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
    land(view, request.find);
    view.focus();
    if (!request.find) return;
    const timer = setTimeout(() => view.dispatch({ effects: setFlash.of(null) }), FLASH_MS);
    return () => clearTimeout(timer);
  }, [request]);

  useImperativeHandle(ref, () => ({ focus: () => viewRef.current?.focus() }), []);

  return <div ref={host} className="nx-editor" />;
}
