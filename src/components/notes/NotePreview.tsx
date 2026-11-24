import { useLayoutEffect, useRef, useState } from 'react';
import { findHits } from '../../lib/notes';
import { EditorState, EditorView, previewExtensions } from './liveMarkdown';

/** Enough measure rounds for CodeMirror to render its way to a far-off hit. */
const MAX_PLACEMENTS = 12;

/**
 * A note's text for a search result: drawn like the editor at a fixed height,
 * matches marked, faded at the bottom. If the first match lies in or below
 * that fade, it starts at the match and fades at the top too. Loaded lazily
 * (CodeMirror) and only to look at: inert, the row around it takes the click.
 */
export default function NotePreview({ body, query }: { body: string; query: string }) {
  const host = useRef<HTMLSpanElement>(null);
  const [mid, setMid] = useState(false);

  useLayoutEffect(() => {
    let mounted = true;
    let rounds = 0;
    const at = findHits(body, query)[0];

    // CodeMirror only lays out what is near the scroll position and on screen, so a far hit is first
    // scrolled to by estimate, then placed exactly once it is drawn; what it draws next asks again.
    const place = (view: EditorView) => {
      if (at === undefined || rounds >= MAX_PLACEMENTS) return;
      view.requestMeasure({
        key: place,
        read: () => {
          const scroller = view.scrollDOM;
          const height = scroller.clientHeight;
          const coords = view.coordsAtPos(at);
          const top = coords ? coords.top - scroller.getBoundingClientRect().top + scroller.scrollTop : view.lineBlockAt(at).top;
          const line = coords ? coords.bottom - coords.top : view.defaultLineHeight;
          // Clear of the bottom fade already: show the note from its start.
          if (top + line <= height * 0.6) return 0;
          // Otherwise the hit's own (wrapped) line sits in the unfaded middle.
          return Math.max(0, top + line / 2 - height * 0.42);
        },
        write: (top) => {
          if (!mounted) return;
          if (Math.abs(view.scrollDOM.scrollTop - top) > 1) {
            rounds++;
            view.scrollDOM.scrollTop = top;
          }
          setMid(view.scrollDOM.scrollTop > 1);
        },
      });
    };

    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: body,
        extensions: [
          previewExtensions(query),
          EditorView.updateListener.of((u) => {
            if (u.geometryChanged || u.viewportChanged) place(u.view);
          }),
        ],
      }),
    });
    setMid(false);
    place(view);
    return () => {
      mounted = false;
      view.destroy();
    };
  }, [body, query]);

  return <span ref={host} className={`note-preview${mid ? ' note-preview--mid' : ''}`} aria-hidden inert />;
}
