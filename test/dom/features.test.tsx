/**
 * Everyday features, driven like a user would in the whole app: creating
 * cards, dragging them between columns, writing notes. jsdom only (no
 * browser); see harness.tsx and layout.ts for what stands in for one.
 */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import confetti from 'canvas-confetti';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorView } from '../../src/components/notes/liveMarkdown';
import { card, column, createAccount, idsIn, loadApp, renderApp, stateKey, titlesIn, waitForSave, waitForStored, type User } from './harness';
import { dragCard, installBoardLayout, removeBoardLayout } from './layout';

// Confetti draws on a canvas jsdom does not have; dropping into Done should still fire it.
vi.mock('canvas-confetti', () => ({ default: vi.fn() }));

let App: Awaited<ReturnType<typeof loadApp>>;
beforeAll(async () => {
  App = await loadApp();
});

/** Lets React commit and dnd-kit's animation frames run. */
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

async function signedIn(username: string) {
  const view = renderApp(App);
  await createAccount(view.user, username);
  await waitFor(() => expect(stateKey()).toBeTruthy());
  return view;
}

/**
 * Unmounts and renders the app again in the same tab (the vault reopens from
 * the tab's key cache), once the stored copy passes `saved`.
 */
async function reload(unmount: () => void, saved: Parameters<typeof waitForStored>[0]) {
  await waitForStored(saved);
  unmount();
  const view = renderApp(App);
  await waitFor(() => expect(document.querySelector('section.column, .notes')).toBeTruthy(), { timeout: 5000 });
  return view;
}

const searchBar = () => screen.getByRole('combobox', { name: 'Search' });

describe('creating cards', () => {
  it('creates a task from the search bar', async () => {
    const { user, unmount } = await signedIn('creator');

    await user.click(searchBar());
    await waitFor(() => expect(document.activeElement).toBe(searchBar()));
    await user.keyboard('task Write essay');
    // The bar turned "task " into a command pill with a title slot.
    expect(searchBar().querySelector('[data-kind="command"]')?.textContent).toBe('task');
    await user.keyboard('{Enter}');

    await waitFor(() => expect(titlesIn('todo')).toContain('Write essay'));
    expect(titlesIn('todo')).toHaveLength(4);

    await reload(unmount, (data) => expect(data.tasks.map((t) => t.title)).toContain('Write essay'));
    expect(titlesIn('todo')).toContain('Write essay');
  });

  it("creates a task in a column with its 'Add task' button", async () => {
    const { user } = await signedIn('adder');
    await user.click(within(column('in_progress')).getByRole('button', { name: 'Add task' }));
    // The bar opens with the task command, preset to Doing Today.
    await waitFor(() => expect(document.activeElement).toBe(searchBar()));
    expect(searchBar().querySelector('[data-kind="command"]')?.textContent).toBe('task');
    await user.keyboard('Revise lecture 4{Enter}');

    await waitFor(() => expect(titlesIn('in_progress')).toContain('Revise lecture 4'));
    expect(titlesIn('todo')).not.toContain('Revise lecture 4');
  });

  it('opens the new card in the Large Task and edits it', async () => {
    const { user } = await signedIn('editor');
    await user.click(searchBar());
    await user.keyboard('task Lab report{Enter}');
    await waitFor(() => expect(titlesIn('todo')).toContain('Lab report'));

    const created = [...column('todo').querySelectorAll<HTMLElement>('.card')].find((c) => c.textContent?.includes('Lab report'))!;
    await user.click(created);
    const sheet = await screen.findByRole('dialog', { name: 'Lab report' });
    await user.type(within(sheet).getByLabelText('Title'), ' (draft)');
    await user.click(within(sheet).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(titlesIn('todo')).toContain('Lab report (draft)'));
  });
});

describe('dragging cards', () => {
  beforeEach(() => {
    installBoardLayout();
    vi.mocked(confetti).mockClear();
  });
  afterEach(removeBoardLayout);

  it('moves a card to another column and keeps it there after a reload', async () => {
    const { unmount } = await signedIn('dragger');

    await dragCard(card('t1')!, column('in_progress'), settle);
    expect(idsIn('todo')).toEqual(['t3', 't4']);
    expect(idsIn('in_progress')).toEqual(['t2', 't1']);

    await reload(unmount, (data) => expect(data.tasks.find((t) => t.id === 't1')?.status).toBe('in_progress'));
    expect(idsIn('in_progress')).toEqual(['t2', 't1']);
  });

  it('reorders cards within a column', async () => {
    await signedIn('sorter');
    await dragCard(card('t4')!, card('t1')!, settle);
    expect(idsIn('todo')).toEqual(['t4', 't1', 't3']);
  });

  it('moves the card live while dragging and only saves once it is dropped', async () => {
    await signedIn('hoverer');
    const before = localStorage.getItem(stateKey()!);
    const drop = await dragCard(card('t3')!, column('in_progress'), settle, { drop: false });
    // Still held: the card already shows in the column it is over (dnd-kit's DragOverlay follows the pointer).
    expect(idsIn('in_progress')).toContain('t3');
    expect(document.querySelector('.card--overlay')?.textContent).toContain(card('t3')!.querySelector('.card__title')!.textContent!);
    // Autosave waits for the drop.
    await act(() => new Promise((resolve) => setTimeout(resolve, 800)));
    expect(localStorage.getItem(stateKey()!)).toBe(before);

    await drop();
    expect(document.querySelector('.card--overlay')).toBeNull();
    await waitForSave(before);
    await waitForStored((data) => expect(data.tasks.find((t) => t.id === 't3')?.status).toBe('in_progress'));
  });

  it('celebrates a card dropped into Done', async () => {
    await signedIn('finisher');
    await dragCard(card('t2')!, column('done'), settle);
    expect(idsIn('done')).toContain('t2');
    expect(idsIn('in_progress')).toEqual([]);
    await waitFor(() => expect(confetti).toHaveBeenCalledTimes(1));
  });

  it('pulls a Backlog card to To do with its button', async () => {
    const { user } = await signedIn('puller');
    const title = card('t7')!.querySelector('.card__title')!.textContent!;
    await user.click(screen.getByRole('button', { name: `Move “${title}” to To do` }));
    await waitFor(() => expect(idsIn('todo')).toContain('t7'));
    expect(idsIn('backlog')).toEqual([]);
  });
});

describe('writing notes', () => {
  const editorView = () => {
    const dom = document.querySelector<HTMLElement>('.nx-editor .cm-editor');
    return dom ? EditorView.findFromDOM(dom) : null;
  };

  async function newNote(user: User, title: string) {
    await user.click(screen.getByRole('button', { name: 'Notes' }));
    // The list's button (the empty pane has a second one).
    await user.click((await screen.findAllByRole('button', { name: 'New note' }))[0]);
    await waitFor(() => expect(document.activeElement).toBe(searchBar()));
    expect(searchBar().querySelector('[data-kind="command"]')?.textContent).toBe('note');
    await user.keyboard(`${title}{Enter}`);
    // The editor loads lazily (CodeMirror stays out of the main chunk) and takes the focus.
    const body = await screen.findByRole('textbox', { name: 'Note text' }, { timeout: 5000 });
    await waitFor(() => expect(document.activeElement).toBe(body));
    return body;
  }

  it('creates a note, writes Markdown and keeps it after a reload', async () => {
    const { user, unmount } = await signedIn('writer');
    await newNote(user, 'Lecture 3');
    expect((screen.getByRole('textbox', { name: 'Title' }) as HTMLInputElement).value).toBe('Lecture 3');

    await user.keyboard('# Recursion{Enter}Base case **first**{Enter}- [[ ] exercise 2');
    expect(editorView()!.state.doc.toString()).toBe('# Recursion\nBase case **first**\n- [ ] exercise 2');
    // Live styling: the heading line, bold text and a checkbox for the task item.
    expect(document.querySelector('.nx-editor .nx-hline1')?.textContent).toBe('Recursion');
    expect(document.querySelector('.nx-editor .nx-strong')?.textContent).toBe('first');
    expect(document.querySelectorAll('.nx-editor .cm-line').length).toBe(3);

    // The list shows it under its title.
    expect([...document.querySelectorAll('.note-row')].map((row) => row.textContent)).toEqual([expect.stringContaining('Lecture 3')]);

    const body = '# Recursion\nBase case **first**\n- [ ] exercise 2';
    const { user: again } = await reload(unmount, (data) => expect(data.notes?.map((n) => [n.title, n.body])).toEqual([['Lecture 3', body]]));
    await again.click(screen.getByRole('button', { name: 'Notes' }));
    await again.click(await screen.findByText('Lecture 3'));
    await waitFor(() => expect(editorView()?.state.doc.toString()).toBe('# Recursion\nBase case **first**\n- [ ] exercise 2'));
  });

  it('ticks a task item with Ctrl+Enter', async () => {
    const { user } = await signedIn('ticker');
    await newNote(user, 'Checklist');
    await user.keyboard('- [[ ] buy chalk');
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(editorView()!.state.doc.toString()).toBe('- [x] buy chalk');
  });

  it('moves a note to the Trash and restores it', async () => {
    const { user } = await signedIn('tidier');
    await newNote(user, 'Scratch');
    await user.keyboard('temporary');
    await user.click(screen.getByRole('button', { name: 'Move to Trash' }));

    const trashed = () => [...document.querySelectorAll('.note-row--trashed .note-row__title')].map((el) => el.textContent);
    const listed = () => [...document.querySelectorAll('.note-row:not(.note-row--trashed)')].map((el) => el.textContent);
    await waitFor(() => expect(trashed()).toEqual(['Scratch']));
    expect(listed()).toEqual([]);
    expect(screen.queryByRole('textbox', { name: 'Note text' })).toBeNull();

    await user.click(screen.getByRole('button', { name: /^Trash/ }));
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(trashed()).toEqual([]));
    expect(listed()).toEqual([expect.stringContaining('Scratch')]);
  });
});

describe('the sidebar', () => {
  const app = () => document.querySelector<HTMLElement>('.app')!;
  const handle = () => screen.getByRole('separator', { name: 'Resize sidebar' });
  const prefs = () => JSON.parse(localStorage.getItem('study-kanban.sidebar') ?? '{}');
  const drag = (from: number, to: number) => {
    fireEvent.pointerDown(handle(), { button: 0, clientX: from, pointerId: 1 });
    fireEvent.pointerMove(handle(), { clientX: (from + to) / 2, pointerId: 1 });
    fireEvent.pointerMove(handle(), { clientX: to, pointerId: 1 });
    fireEvent.pointerUp(handle(), { clientX: to, pointerId: 1 });
  };

  it('resizes by dragging, snaps to the rail and back, and remembers both', async () => {
    const { user, unmount } = await signedIn('sidebar');
    expect(handle().getAttribute('aria-valuenow')).toBe('236');

    drag(236, 300);
    expect(app().style.getPropertyValue('--sidebar-w')).toBe('300px');
    expect(handle().getAttribute('aria-valuenow')).toBe('300');
    expect(prefs()).toEqual({ width: 300, collapsed: false });

    // Past the maximum it stops there.
    drag(300, 900);
    expect(app().style.getPropertyValue('--sidebar-w')).toBe('360px');

    // Well below the minimum it snaps to the icon rail, keeping the width for later.
    drag(360, 80);
    expect(app().classList.contains('app--collapsed')).toBe(true);
    expect(prefs()).toEqual({ width: 360, collapsed: true });
    // The rail labels its icons and shows the Agenda as a count.
    expect(screen.getByRole('button', { name: 'Notes' }).getAttribute('title')).toBe('Notes');
    expect(screen.getByRole('button', { name: /^Agenda: \d+ tasks?$/ })).toBeTruthy();

    // Dragging out of the rail opens it again.
    drag(52, 250);
    expect(app().classList.contains('app--collapsed')).toBe(false);
    expect(app().style.getPropertyValue('--sidebar-w')).toBe('250px');

    // Ctrl+B toggles it; a reload keeps the state and the width.
    await user.keyboard('{Control>}b{/Control}');
    expect(app().classList.contains('app--collapsed')).toBe(true);
    unmount();
    renderApp(App);
    await waitFor(() => expect(document.querySelector('.app')).toBeTruthy(), { timeout: 5000 });
    expect(app().classList.contains('app--collapsed')).toBe(true);
    expect(app().style.getPropertyValue('--sidebar-w')).toBe('250px');
  });

  it('opens the rail with a click on its empty part, on its edge, or from the keyboard', async () => {
    const { user } = await signedIn('rail');
    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(app().classList.contains('app--collapsed')).toBe(true);

    await user.click(document.querySelector('.sidebar__section--grow')!);
    expect(app().classList.contains('app--collapsed')).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    fireEvent.pointerDown(handle(), { button: 0, clientX: 52, pointerId: 2 });
    fireEvent.pointerUp(handle(), { clientX: 52, pointerId: 2 });
    expect(app().classList.contains('app--collapsed')).toBe(false);

    // The separator: arrows resize, Enter toggles.
    handle().focus();
    await user.keyboard('{ArrowRight}');
    expect(handle().getAttribute('aria-valuenow')).toBe('252');
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    expect(handle().getAttribute('aria-valuenow')).toBe('204');
    await user.keyboard('{Enter}');
    expect(app().classList.contains('app--collapsed')).toBe(true);
    expect(handle().getAttribute('aria-valuetext')).toBe('Collapsed');
    await user.keyboard('{Enter}');
    expect(app().classList.contains('app--collapsed')).toBe(false);
  });

  it('collapses and expands from the search bar', async () => {
    const { user } = await signedIn('sidecmd');
    await user.click(searchBar());
    await waitFor(() => expect(document.activeElement).toBe(searchBar()));
    await user.keyboard('sidebar{Enter}');
    await waitFor(() => expect(app().classList.contains('app--collapsed')).toBe(true));
    await user.click(searchBar());
    await waitFor(() => expect(document.activeElement).toBe(searchBar()));
    await user.keyboard('sidebar{Enter}');
    await waitFor(() => expect(app().classList.contains('app--collapsed')).toBe(false));
  });
});
