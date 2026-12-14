/**
 * NoteEditor: CodeMirror owned by a React component (mounted in a layout
 * effect, fed outside changes on re-render, searched from the bar).
 */
import { act, render } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import NoteEditor, { type NoteFind, type OpenNote } from '../../src/components/notes/NoteEditor';
import { EditorView } from '../../src/components/notes/liveMarkdown';

function viewOf(container: HTMLElement): EditorView {
  const dom = container.querySelector<HTMLElement>('.cm-editor');
  const view = dom && EditorView.findFromDOM(dom);
  if (!view) throw new Error('no editor');
  return view;
}

interface HostProps {
  initial: string;
  /** A newer body from elsewhere (a pull, an undo). */
  remote?: string;
  request: OpenNote;
  onChange: (body: string) => void;
  onFind: (find: NoteFind | null) => void;
}

/** A parent like NotesView: it stores every change and passes the body back down. */
function Host({ initial, remote, request, onChange, onFind }: HostProps) {
  const [body, setBody] = useState(initial);
  useEffect(() => {
    if (remote !== undefined) setBody(remote);
  }, [remote]);
  return (
    <NoteEditor
      body={body}
      request={request}
      onFind={onFind}
      onChange={(next) => {
        onChange(next);
        setBody(next);
      }}
    />
  );
}

describe('NoteEditor', () => {
  it('shows the note and takes focus', () => {
    const { container } = render(<Host initial={'# Notes\r\nline two'} request={{ id: 'n1' }} onChange={vi.fn()} onFind={vi.fn()} />);
    const view = viewOf(container);
    expect(view.state.doc.toString()).toBe('# Notes\nline two'); // \r\n normalized
    expect(view.hasFocus).toBe(true);
    expect(container.querySelector('.cm-content')?.getAttribute('aria-label')).toBe('Note text');
  });

  it('passes typing up and does not re-apply its own echo', () => {
    const onChange = vi.fn();
    const { container } = render(<Host initial="abc" request={{ id: 'n1' }} onChange={onChange} onFind={vi.fn()} />);
    const view = viewOf(container);
    act(() => view.dispatch({ changes: { from: 3, insert: 'd' }, selection: { anchor: 4 }, userEvent: 'input.type' }));
    act(() => view.dispatch({ changes: { from: 4, insert: 'e' }, selection: { anchor: 5 }, userEvent: 'input.type' }));
    expect(onChange.mock.calls.map(([b]) => b)).toEqual(['abcd', 'abcde']);
    expect(view.state.doc.toString()).toBe('abcde');
    expect(view.state.selection.main.head).toBe(5);
  });

  it('takes a change from outside (a pull) without reporting it as an edit', () => {
    const onChange = vi.fn();
    const request = { id: 'n1' };
    const { container, rerender } = render(<Host initial="shared text" request={request} onChange={onChange} onFind={vi.fn()} />);
    rerender(<Host initial="shared text" remote="shared text, edited elsewhere" request={request} onChange={onChange} onFind={vi.fn()} />);
    expect(viewOf(container).state.doc.toString()).toBe('shared text, edited elsewhere');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('lands on a search from the bar and steps with Ctrl+.', () => {
    const onFind = vi.fn<(f: NoteFind | null) => void>();
    const { container } = render(
      <Host initial={'lecture notes\n\nlecture two'} request={{ id: 'n1', find: 'lecture' }} onChange={vi.fn()} onFind={onFind} />
    );
    expect(onFind).toHaveBeenLastCalledWith({ at: 1, count: 2 });
    expect(container.querySelectorAll('.nx-flash')).toHaveLength(2);

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '.', ctrlKey: true, bubbles: true, cancelable: true }));
    });
    expect(onFind).toHaveBeenLastCalledWith({ at: 2, count: 2 });
    expect(viewOf(container).state.selection.main.head).toBe(15);
  });
});
