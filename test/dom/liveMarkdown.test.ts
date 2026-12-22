/**
 * The note editor's CodeMirror setup (src/components/notes/liveMarkdown.ts).
 * It leans on the Markdown parser's node names (ATXHeading1, TaskMarker,
 * EmphasisMark, ...), CodeMirror's decoration, keymap and history APIs:
 * exactly what a @codemirror/* or @lezer/* upgrade can quietly change.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyExternal,
  countHits,
  editorExtensions,
  EditorState,
  EditorView,
  land,
  previewExtensions,
  step,
  webHref,
} from '../../src/components/notes/liveMarkdown';

const views: EditorView[] = [];

afterEach(() => {
  views.splice(0).forEach((view) => view.destroy());
  document.body.innerHTML = '';
});

function editor(doc: string) {
  const onChange = vi.fn<(body: string) => void>();
  const onDocChange = vi.fn();
  const parent = document.body.appendChild(document.createElement('div'));
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc,
      extensions: editorExtensions({
        onChange,
        onBlur: () => {},
        onEscape: () => false,
        onDocChange,
        label: 'Note body',
        placeholder: 'Write something',
      }),
    }),
  });
  views.push(view);
  return { view, onChange, onDocChange };
}

function preview(doc: string, query = '') {
  const parent = document.body.appendChild(document.createElement('div'));
  const view = new EditorView({ parent, state: EditorState.create({ doc, extensions: previewExtensions(query) }) });
  views.push(view);
  return view;
}

/** Presses a key on the editor the way a browser delivers it (Ctrl is Mod outside macOS). */
function press(view: EditorView, key: string, mods: { ctrl?: boolean; shift?: boolean } = {}) {
  const event = new KeyboardEvent('keydown', {
    key,
    ctrlKey: !!mods.ctrl,
    shiftKey: !!mods.shift,
    bubbles: true,
    cancelable: true,
  });
  view.contentDOM.dispatchEvent(event);
  return event;
}

/** Types `insert` the way the browser's input reaches CodeMirror: the input handlers first, then the plain insert. */
function type(view: EditorView, insert: string) {
  const { from, to } = view.state.selection.main;
  const plain = () => view.state.update({ changes: { from, to, insert }, selection: { anchor: from + insert.length }, userEvent: 'input.type' });
  if (!view.state.facet(EditorView.inputHandler).some((handler) => handler(view, from, to, insert, plain))) view.dispatch(plain());
}

const select = (view: EditorView, from: number, to = from) => view.dispatch({ selection: { anchor: from, head: to } });
const text = (view: EditorView) => view.state.doc.toString();
const lineClasses = (view: EditorView) => [...view.contentDOM.querySelectorAll('.cm-line')].map((line) => line.className);

describe('live Markdown styling', () => {
  it('renders the editor with its label and placeholder', () => {
    const { view } = editor('');
    expect(view.contentDOM.getAttribute('aria-label')).toBe('Note body');
    expect(view.contentDOM.getAttribute('contenteditable')).toBe('true');
    expect(view.dom.querySelector('.cm-placeholder')?.textContent).toBe('Write something');
  });

  it('styles headings by level and hides their markers off the cursor line', () => {
    const { view } = editor('# Title\n## Section\n#### Deep');
    const lines = lineClasses(view);
    expect(lines[0]).toContain('nx-hline1');
    expect(lines[1]).toContain('nx-hline2');
    expect(lines[2]).toContain('nx-hline3'); // levels 4-6 look like 3
    expect(view.contentDOM.querySelector('.cm-line')?.textContent).toBe('Title');
    expect(view.contentDOM.querySelector('.nx-h1')).toBeTruthy();
  });

  it('marks inline styles and conceals their markers', () => {
    const { view } = editor('Some **bold**, *italic*, ~~gone~~ and `code`.');
    const content = view.contentDOM;
    expect(content.querySelector('.nx-strong')?.textContent).toBe('bold');
    expect(content.querySelector('.nx-em')?.textContent).toBe('italic');
    expect(content.querySelector('.nx-strike')?.textContent).toBe('gone');
    expect(content.querySelector('.nx-code')?.textContent).toContain('code');
    expect(content.textContent).toBe('Some bold, italic, gone and code.');
    // The document itself is untouched.
    expect(text(view)).toBe('Some **bold**, *italic*, ~~gone~~ and `code`.');
  });

  it('draws bullets and checkboxes for lists', () => {
    const { view } = editor('- apples\n- [ ] milk\n- [x] bread\n1. first');
    const content = view.contentDOM;
    expect(content.querySelectorAll('.nx-bullet')).toHaveLength(1);
    const boxes = [...content.querySelectorAll('[role="checkbox"]')];
    expect(boxes.map((b) => b.getAttribute('aria-checked'))).toEqual(['false', 'true']);
    expect(boxes[0].getAttribute('aria-label')).toBe('Tick off');
    expect(content.querySelector('.nx-task-done')?.textContent).toBe('bread');
    const lines = lineClasses(view);
    expect(lines[0]).toMatch(/nx-li nx-li--bullet/);
    expect(lines[1]).toMatch(/nx-li nx-li--check/);
    expect(lines[3]).toMatch(/nx-li(?! nx-li--)/); // numbered: the marker stays text
    expect(content.querySelectorAll('.cm-line')[3].textContent).toBe('1. first');
  });

  it('styles links, quotes, rules and code blocks', () => {
    const { view } = editor('[Moodle](https://moodle.example)\n> quoted\n\n---\n\n```js\nlet a = 1;\n```\nhttps://bare.example');
    const content = view.contentDOM;
    expect(content.querySelector('.nx-link')?.textContent).toBe('Moodle');
    expect(content.querySelector('.nx-href--open')).toBeTruthy();
    expect(content.querySelectorAll('.cm-line')[0].textContent).toBe('Moodle'); // "[", "](...)" hidden
    const lines = lineClasses(view);
    expect(lines[1]).toContain('nx-quote');
    expect(lines[3]).toContain('nx-hr');
    expect(lines[5]).toContain('nx-codeblock--first');
    expect(lines[6]).toContain('nx-codeblock');
    expect(lines[7]).toContain('nx-codeblock--last');
    expect(content.querySelectorAll('.cm-line')[8].querySelector('.nx-href')?.textContent).toBe('https://bare.example');
  });

  it('keeps a line’s text in place when its markers show (#35)', () => {
    const { view } = editor('- apples\n- [ ] milk\n# Title\n> quoted\n> - in a quote');
    view.focus();
    const line = (n: number) => view.contentDOM.querySelectorAll('.cm-line')[n];
    const offLine = lineClasses(view);
    const lineOf = (n: number) => view.state.doc.line(n + 1).from;

    // A bullet's `-` takes the bullet's box; the line keeps its hanging indent.
    select(view, lineOf(0) + 4);
    expect(line(0).textContent).toBe('- apples');
    expect(line(0).querySelector('.nx-marker--bullet')?.textContent).toBe('-');
    expect(lineClasses(view)[0]).toBe(offLine[0]);
    // Only the item's text wraps, so a long first word can't leave the marker alone on its line.
    expect(line(0).querySelector('.nx-lead-text')?.textContent).toBe('apples');

    // A task's `- [ ]` takes the checkbox's box.
    select(view, lineOf(1) + 8);
    expect(line(1).textContent).toBe('- [ ] milk');
    expect(line(1).querySelector('.nx-marker--task')?.textContent).toBe('- [ ]');
    expect(lineClasses(view)[1]).toBe(offLine[1]);

    // A heading's `# ` is plain text in front of it; `> ` goes into the margin.
    select(view, lineOf(2) + 4);
    expect(line(2).textContent).toBe('# Title');
    expect(line(2).querySelector('[class*="nx-marker"]')).toBeNull();
    select(view, lineOf(3) + 4);
    expect(line(3).querySelector('.nx-marker--quote')?.textContent).toBe('> ');
    select(view, lineOf(4) + 6);
    expect(line(4).querySelector('.nx-marker--quote')?.textContent).toBe('> ');
    expect(line(4).querySelector('.nx-marker--bullet')?.textContent).toBe('-');
  });

  it('hides all the space after a heading’s hashes', () => {
    const { view } = editor('##   Spaced\n#\tTabbed\nend');
    select(view, view.state.doc.length);
    expect([...view.contentDOM.querySelectorAll('.cm-line')].map((l) => l.textContent)).toEqual(['Spaced', 'Tabbed', 'end']);
  });

  it('gives every level of a quote its bar, and its markers one box in the margin', () => {
    const { view } = editor('> one\n> > two\n>>> three\n\n- > in an item');
    view.focus();
    const line = (n: number) => view.contentDOM.querySelectorAll<HTMLElement>('.cm-line')[n];
    const depth = (n: number) => line(n).style.getPropertyValue('--nx-depth');
    expect([0, 1, 2, 3, 4].map(depth)).toEqual(['1', '2', '3', '', '1']);
    select(view, view.state.doc.line(2).to);
    expect([...line(1).querySelectorAll('.nx-marker--quote')].map((m) => m.textContent)).toEqual(['> > ']);
    // Behind a bullet there is no margin to move into: it would cover the bullet.
    select(view, view.state.doc.length);
    expect(line(4).textContent).toBe('- > in an item');
    expect(line(4).querySelector('.nx-marker--quote')).toBeNull();
  });

  it('hangs a quoted list item’s wrapped lines under its text', () => {
    const { view } = editor('> - bullet\n> - [ ] task\n> 1. number');
    expect(lineClasses(view)[0]).toMatch(/nx-li nx-li--bullet/);
    expect(lineClasses(view)[1]).toMatch(/nx-li nx-li--check/);
    expect(lineClasses(view)[2]).toMatch(/nx-li/);
  });

  it('wraps a line that starts with markers only in its text, on the cursor’s line and off it', () => {
    const { view } = editor('# Title\n> quoted\n**bold** rest\n- **item**\nplain **bold**');
    view.focus();
    const leadText = (n: number) => {
      const line = view.contentDOM.querySelectorAll('.cm-line')[n];
      expect(line.classList.contains('nx-lead')).toBe(line.querySelector('.nx-lead-text') !== null);
      return line.querySelector('.nx-lead-text')?.textContent;
    };
    select(view, view.state.doc.length);
    expect([0, 1, 2, 3, 4].map(leadText)).toEqual(['Title', 'quoted', 'bold rest', 'item', undefined]);
    select(view, 3);
    expect(leadText(0)).toBe('Title');
    select(view, view.state.doc.line(3).to);
    expect(leadText(2)).toBe('bold** rest');
  });

  it('shows the markers on the line with the cursor while focused', () => {
    const { view } = editor('**bold**\nplain');
    expect(view.contentDOM.querySelectorAll('.cm-line')[0].textContent).toBe('bold');
    view.focus();
    select(view, 2);
    expect(view.hasFocus).toBe(true);
    expect(view.contentDOM.querySelectorAll('.cm-line')[0].textContent).toBe('**bold**');
    select(view, 10);
    expect(view.contentDOM.querySelectorAll('.cm-line')[0].textContent).toBe('bold');
  });
});

describe('editing', () => {
  it('reports the user’s edits, not changes from outside', () => {
    const { view, onChange, onDocChange } = editor('hello');
    view.dispatch({ changes: { from: 5, insert: ' world' }, userEvent: 'input.type' });
    expect(onChange).toHaveBeenLastCalledWith('hello world');

    onChange.mockClear();
    applyExternal(view, 'hello brave world');
    expect(text(view)).toBe('hello brave world');
    expect(onChange).not.toHaveBeenCalled();
    expect(onDocChange).toHaveBeenCalledTimes(2);
  });

  it('applies outside changes as a minimal edit, keeping the cursor', () => {
    const { view } = editor('alpha beta gamma');
    select(view, 14); // inside "gamma"
    applyExternal(view, 'alpha BETA gamma');
    expect(text(view)).toBe('alpha BETA gamma');
    expect(view.state.selection.main.head).toBe(14);
    applyExternal(view, 'new alpha BETA gamma');
    expect(view.state.selection.main.head).toBe(18);
  });

  it('keeps outside changes out of undo', () => {
    const { view } = editor('one');
    view.dispatch({ changes: { from: 3, insert: ' two' }, userEvent: 'input.type' });
    applyExternal(view, 'zero one two');
    press(view, 'z', { ctrl: true });
    expect(text(view)).toBe('zero one');
  });

  it('toggles bold and italic with Ctrl+B and Ctrl+I', () => {
    const { view, onChange } = editor('make this strong');
    select(view, 5, 9);
    const bold = press(view, 'b', { ctrl: true });
    expect(bold.defaultPrevented).toBe(true);
    expect(text(view)).toBe('make **this** strong');
    expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)).toBe('this');
    press(view, 'b', { ctrl: true });
    expect(text(view)).toBe('make this strong');

    select(view, 10, 16);
    press(view, 'i', { ctrl: true });
    expect(text(view)).toBe('make this *strong*');
    expect(onChange).toHaveBeenLastCalledWith('make this *strong*');

    // One undo step per toggle.
    press(view, 'z', { ctrl: true });
    expect(text(view)).toBe('make this strong');
  });

  it('keeps a selection’s outer spaces outside the markers', () => {
    const { view } = editor('a word here');
    select(view, 1, 7); // " word "
    press(view, 'b', { ctrl: true });
    expect(text(view)).toBe('a **word** here');
  });

  it('wraps a selection when * is typed over it, and makes it bold on a second *', () => {
    const { view, onChange } = editor('make this strong');
    select(view, 5, 9);
    type(view, '*');
    expect(text(view)).toBe('make *this* strong');
    expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)).toBe('this');
    type(view, '*');
    expect(text(view)).toBe('make **this** strong');
    expect(onChange).toHaveBeenLastCalledWith('make **this** strong');

    // One undo step per keystroke.
    press(view, 'z', { ctrl: true });
    expect(text(view)).toBe('make *this* strong');
    press(view, 'z', { ctrl: true });
    expect(text(view)).toBe('make this strong');
  });

  it('wraps with _ and `, keeping outer spaces outside', () => {
    const { view } = editor('a word here');
    select(view, 2, 7); // "word "
    type(view, '_');
    expect(text(view)).toBe('a _word_ here');
    select(view, 13, 9); // "here", selected backwards
    type(view, '`');
    expect(text(view)).toBe('a _word_ `here`');
    expect(view.state.selection.main).toMatchObject({ anchor: 14, head: 10 });
  });

  it('types a marker as usual with no selection or a selection across lines', () => {
    const { view } = editor('one\ntwo');
    select(view, 3);
    type(view, '*');
    expect(text(view)).toBe('one*\ntwo');
    select(view, 0, 8);
    type(view, '*');
    expect(text(view)).toBe('*');
  });

  it('ticks a task with Ctrl+Enter and with a click on its checkbox', () => {
    const { view, onChange } = editor('- [ ] buy milk\n- [x] done');
    select(view, 8);
    press(view, 'Enter', { ctrl: true });
    expect(text(view)).toBe('- [x] buy milk\n- [x] done');

    view.contentDOM.blur();
    select(view, 0);
    const boxes = view.contentDOM.querySelectorAll('[role="checkbox"]');
    boxes[1].dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, cancelable: true }));
    expect(text(view)).toBe('- [x] buy milk\n- [ ] done');
    expect(onChange).toHaveBeenLastCalledWith('- [x] buy milk\n- [ ] done');
  });

  it('continues a list on Enter (Markdown keymap)', () => {
    const { view } = editor('- first');
    view.focus();
    select(view, 7);
    press(view, 'Enter');
    expect(text(view)).toBe('- first\n- ');
  });

  it('indents with Tab using four spaces', () => {
    const { view } = editor('line');
    select(view, 0);
    press(view, 'Tab');
    expect(text(view)).toBe('    line');
  });
});

describe('search in notes', () => {
  it('lands on the best match and steps through all of them', () => {
    const { view } = editor('exam on monday\nthe exam room\nexam prep');
    const at = land(view, 'exam');
    expect(at).toBe(0);
    expect(view.state.selection.main.head).toBe(0);
    expect(view.contentDOM.querySelectorAll('.nx-flash')).toHaveLength(3);
    expect(view.contentDOM.querySelector('.nx-flash--current')?.textContent).toBe('exam');

    expect(step(view, 'exam', 1)).toBe(19);
    expect(countHits(view, 'exam', 19)).toEqual({ at: 2, count: 3 });
    expect(step(view, 'exam', 1)).toBe(29);
    expect(step(view, 'exam', 1)).toBe(0); // wraps around
    expect(step(view, 'exam', -1)).toBe(29);
  });

  it('puts the cursor at the start without a query', () => {
    const { view } = editor('some text');
    select(view, 4);
    expect(land(view, '')).toBeNull();
    expect(view.state.selection.main.head).toBe(0);
  });
});

describe('preview', () => {
  it('is read-only, with inert checkboxes and the matches marked', () => {
    const view = preview('# Lab\n- [ ] bring the lab coat', 'lab');
    expect(view.state.readOnly).toBe(true);
    expect(view.contentDOM.getAttribute('contenteditable')).toBe('false');
    const box = view.contentDOM.querySelector('[role="checkbox"]')!;
    expect(box.getAttribute('aria-label')).toBeNull();
    box.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
    expect(text(view)).toBe('# Lab\n- [ ] bring the lab coat');
    expect([...view.contentDOM.querySelectorAll('.nx-hit')].map((el) => el.textContent)).toEqual(['Lab', 'lab']);
  });
});

describe('webHref', () => {
  it('opens only web addresses', () => {
    expect(webHref('https://moodle.example/course?id=1')).toBe('https://moodle.example/course?id=1');
    expect(webHref('http://example.com')).toBe('http://example.com/');
    expect(webHref('example.com/path')).toBe('https://example.com/path');
    expect(webHref('javascript:alert(1)')).toBeNull();
    expect(webHref('file:///etc/passwd')).toBeNull();
    expect(webHref('not a link')).toBeNull();
  });
});
