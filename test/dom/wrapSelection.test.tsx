/**
 * Typing a Markdown marker over a selection wraps it (#45): the Large Task description's textarea.
 * The note editor's side is in liveMarkdown.test.ts.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import TaskSheet from '../../src/components/TaskSheet';
import { createTask } from '../../src/lib/tasks';
import { wrapSpan, wrapTextareaSelection } from '../../src/lib/wrapSelection';
import type { Task } from '../../src/types';

afterEach(() => {
  document.body.innerHTML = '';
});

/** Types `data` into the field the way a browser starts it: a cancelable `beforeinput`, then the input if nobody took it. */
function type(el: HTMLTextAreaElement, data: string) {
  const event = new InputEvent('beforeinput', { inputType: 'insertText', data, bubbles: true, cancelable: true });
  act(() => {
    if (el.dispatchEvent(event)) {
      el.setRangeText(data, el.selectionStart, el.selectionEnd, 'end');
      fireEvent.input(el);
    }
  });
}

const selected = (el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd);

describe('wrapSpan', () => {
  it('leaves outer spaces out, and gives up on blank or multi-line selections', () => {
    expect(wrapSpan('word ')).toEqual({ start: 0, end: 4 });
    expect(wrapSpan(' a b ')).toEqual({ start: 1, end: 4 });
    expect(wrapSpan('')).toBeNull();
    expect(wrapSpan('   ')).toBeNull();
    expect(wrapSpan('one\ntwo')).toBeNull();
  });
});

describe('a textarea', () => {
  function field(value: string) {
    const el = document.body.appendChild(document.createElement('textarea'));
    el.value = value;
    el.addEventListener('beforeinput', (e) => wrapTextareaSelection(el, e as InputEvent));
    return el;
  }

  it('wraps the selection on * and again on a second *, keeping the inner text selected', () => {
    const el = field('make this strong');
    el.setSelectionRange(5, 9);
    type(el, '*');
    expect(el.value).toBe('make *this* strong');
    expect(selected(el)).toBe('this');
    type(el, '*');
    expect(el.value).toBe('make **this** strong');
    expect(selected(el)).toBe('this');
  });

  it('wraps with _ and `, keeping outer spaces outside', () => {
    const el = field('a word here');
    el.setSelectionRange(2, 7); // "word "
    type(el, '_');
    expect(el.value).toBe('a _word_ here');
    el.setSelectionRange(3, 7);
    type(el, '`');
    expect(el.value).toBe('a _`word`_ here');
  });

  it('types as usual with no selection, a selection across lines, or another character', () => {
    const el = field('one\ntwo');
    el.setSelectionRange(3, 3);
    type(el, '*');
    expect(el.value).toBe('one*\ntwo');
    el.setSelectionRange(0, 8);
    type(el, '*');
    expect(el.value).toBe('*');
    el.value = 'word';
    el.setSelectionRange(0, 4);
    type(el, 'x');
    expect(el.value).toBe('x');
  });
});

describe('the Large Task description', () => {
  function Sheet({ initial }: { initial: Task }) {
    const [task, setTask] = useState(initial);
    return <TaskSheet task={task} courses={[]} onSave={setTask} onDelete={() => {}} onClose={() => {}} />;
  }

  it('saves the wrapped text', () => {
    render(<Sheet initial={{ ...createTask({ title: 'Essay' }), description: '' }} />);
    const desc = screen.getByLabelText<HTMLTextAreaElement>('Description');
    act(() => desc.focus());
    fireEvent.change(desc, { target: { value: 'read the intro' } });
    desc.setSelectionRange(5, 8);
    type(desc, '*');
    type(desc, '*');
    expect(desc.value).toBe('read **the** intro');
    expect(selected(desc)).toBe('the');
  });
});
