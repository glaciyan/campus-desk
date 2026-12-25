/**
 * The phone version (components/phone): which screens get it, its Agenda and
 * Tasks lists, adding, finishing and undoing, notes, and the back button.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ImportDialog from '../../src/components/ImportDialog';
import { agendaGroups } from '../../src/lib/agenda';
import { inDays } from '../../src/lib/dateParse';
import { PHONE_QUERY, useBackToClose, useVisibleHeight } from '../../src/lib/phone';
import { usePopoverAnchor } from '../../src/lib/usePopover';
import { dateLabel } from '../../src/search/tokens';
import { createTask } from '../../src/lib/tasks';
import type { Status } from '../../src/types';
import { loadApp, PASSWORD, renderApp, waitForStored, type User } from './harness';

// It draws on a canvas, which jsdom lacks.
vi.mock('canvas-confetti', () => ({ default: vi.fn() }));

const plainMatchMedia = window.matchMedia;

/** Makes exactly the phone query match, as on a small touch screen. */
function asPhone() {
  window.matchMedia = (query: string) =>
    Object.assign(new EventTarget(), { matches: query === PHONE_QUERY, media: query, onchange: null, addListener() {}, removeListener() {} });
}

afterEach(() => {
  window.matchMedia = plainMatchMedia;
  window.history.replaceState(null, '');
});
afterAll(() => vi.unstubAllEnvs());

describe('agendaGroups', () => {
  const task = (title: string, deadline: string, status: Status = 'todo') => createTask({ title, deadline, status });
  const shape = (tasks: ReturnType<typeof task>[]) => agendaGroups(tasks).map((g) => [g.key, ...g.tasks.map((t) => t.title)]);

  it('groups open tasks by how far off the deadline is, soonest first', () => {
    expect(
      shape([
        task('far', inDays(8)),
        task('week end', inDays(7)),
        task('in two', inDays(2)),
        task('tomorrow', inDays(1)),
        task('today', inDays(0)),
        task('late', inDays(-1)),
        task('later still', inDays(-5)),
      ])
    ).toEqual([
      ['overdue', 'later still', 'late'],
      ['today', 'today'],
      ['tomorrow', 'tomorrow'],
      ['week', 'in two', 'week end'],
      ['later', 'far'],
    ]);
  });

  it('puts Doing Today under today whatever its deadline, and leaves out undated and finished tasks', () => {
    expect(
      shape([
        task('undated', ''),
        task('picked', '', 'in_progress'),
        task('picked late', inDays(-3), 'in_progress'),
        task('done', inDays(0), 'done'),
        task('old', inDays(-9), 'old'),
        task('backlog', inDays(1), 'backlog'),
      ])
    ).toEqual([
      ['today', 'picked late', 'picked'],
      ['tomorrow', 'backlog'],
    ]);
  });
});

describe('useBackToClose', () => {
  function Layers({ close }: { close: (() => void) | null }) {
    useBackToClose(close);
    return null;
  }
  const back = () => act(async () => void window.dispatchEvent(new PopStateEvent('popstate', { state: null })));

  it('guards once per open layer and closes on back, again for a layer underneath', async () => {
    const push = vi.spyOn(window.history, 'pushState');
    const goBack = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const top = vi.fn();
    const under = vi.fn();
    const view = render(<Layers close={null} />);
    expect(push).not.toHaveBeenCalled();
    view.rerender(<Layers close={top} />);
    view.rerender(<Layers close={top} />);
    expect(push).toHaveBeenCalledTimes(1);
    await back();
    expect(top).toHaveBeenCalledTimes(1);
    view.rerender(<Layers close={under} />);
    expect(push).toHaveBeenCalledTimes(2);
    await back();
    expect(under).toHaveBeenCalledTimes(1);
    expect(goBack).not.toHaveBeenCalled();
    // Nothing open: back does what it says.
    view.rerender(<Layers close={null} />);
    await back();
    expect(goBack).toHaveBeenCalledTimes(1);
    push.mockRestore();
    goBack.mockRestore();
  });
});

describe('useVisibleHeight', () => {
  it('follows the space above the keyboard and cleans up', () => {
    const visual = Object.assign(new EventTarget(), { height: 700, scale: 1, offsetTop: 0 });
    vi.stubGlobal('visualViewport', visual);
    const root = document.documentElement;
    const client = vi.spyOn(root, 'clientHeight', 'get').mockReturnValue(700);
    function Probe() {
      useVisibleHeight();
      return null;
    }
    const view = render(<Probe />);
    expect(root.style.getPropertyValue('--app-h')).toBe('700px');
    expect(root.hasAttribute('data-keyboard')).toBe(false);
    visual.height = 380;
    visual.dispatchEvent(new Event('resize'));
    expect(root.style.getPropertyValue('--app-h')).toBe('380px');
    expect(root.hasAttribute('data-keyboard')).toBe(true);
    view.unmount();
    expect(root.style.getPropertyValue('--app-h')).toBe('');
    expect(root.hasAttribute('data-keyboard')).toBe(false);
    client.mockRestore();
    vi.unstubAllGlobals();
  });

  it('resets scroll on visualViewport scroll when offsetTop > 0 and ignores pinch-zoom', () => {
    const visual = Object.assign(new EventTarget(), { height: 700, scale: 1, offsetTop: 0 });
    vi.stubGlobal('visualViewport', visual);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const root = document.documentElement;
    const client = vi.spyOn(root, 'clientHeight', 'get').mockReturnValue(700);
    function Probe() {
      useVisibleHeight();
      return null;
    }
    const view = render(<Probe />);
    visual.offsetTop = 120;
    visual.dispatchEvent(new Event('scroll'));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);

    visual.scale = 1.5;
    visual.height = 400;
    visual.dispatchEvent(new Event('resize'));
    expect(root.style.getPropertyValue('--app-h')).toBe('700px');
    expect(root.hasAttribute('data-keyboard')).toBe(false);

    view.unmount();
    scrollTo.mockRestore();
    client.mockRestore();
    vi.unstubAllGlobals();
  });
});

describe('usePopoverAnchor', () => {
  it('flips upward when visualViewport height shrinks below the popover bottom', () => {
    const visual = Object.assign(new EventTarget(), { width: 390, height: 800, scale: 1, offsetTop: 0 });
    vi.stubGlobal('visualViewport', visual);
    let lastPos: { top: number; left: number } | null = null;
    function Probe() {
      const anchor = usePopoverAnchor(true, () => {}, 200);
      lastPos = anchor.position;
      return (
        <>
          <button ref={anchor.triggerRef} type="button">
            Open
          </button>
          <div ref={anchor.popoverRef} />
        </>
      );
    }
    const view = render(<Probe />);
    const button = screen.getByRole('button', { name: 'Open' });
    const popover = view.container.querySelector('div')!;
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({
      top: 320,
      bottom: 360,
      left: 20,
      right: 120,
      width: 100,
      height: 40,
      x: 20,
      y: 320,
      toJSON: () => ({}),
    });
    Object.defineProperty(popover, 'offsetHeight', { value: 200, configurable: true });

    // Full height (800): fits below trigger (360 + 6 + 200 = 566 <= 792).
    act(() => {
      visual.dispatchEvent(new Event('resize'));
    });
    expect(lastPos).toEqual({ top: 366, left: 20 });

    // Keyboard shrinks visualViewport to 420: flips above trigger (320 - 6 - 200 = 114).
    visual.height = 420;
    act(() => {
      visual.dispatchEvent(new Event('resize'));
    });
    expect(lastPos).toEqual({ top: 114, left: 20 });

    view.unmount();
    vi.unstubAllGlobals();
  });
});

describe('ImportDialog', () => {
  it('skips autoFocus on phones and keeps it on desktop', () => {
    asPhone();
    const phoneView = render(<ImportDialog courses={[]} onImport={() => {}} />);
    expect(document.activeElement).not.toBe(phoneView.container.querySelector('.import-textarea'));
    phoneView.unmount();

    window.matchMedia = plainMatchMedia;
    const desktopView = render(<ImportDialog courses={[]} onImport={() => {}} />);
    expect(document.activeElement).toBe(desktopView.container.querySelector('.import-textarea'));
    desktopView.unmount();
  });
});

describe('the app on a phone', () => {
  beforeEach(asPhone);

  async function start() {
    const { user } = renderApp(await loadApp());
    await screen.findByRole('heading', { name: 'Create an account' });
    await user.type(screen.getByLabelText('Username'), 'ada');
    await user.type(screen.getByLabelText('Password'), PASSWORD);
    await user.type(screen.getByLabelText('Confirm password'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(document.querySelector('.phone')).toBeTruthy(), { timeout: 10_000 });
    return user;
  }
  const titles = () => [...document.querySelectorAll('.phone__main .ptask__title')].map((el) => el.textContent);
  const tab = (user: User, name: string) => user.click(within(screen.getByRole('navigation', { name: 'Views' })).getByRole('button', { name }));

  it('opens on the Agenda, without the board, sidebar or Mensa of an offline build', async () => {
    await start();
    expect([...document.querySelectorAll('.phone__group')].map((g) => g.getAttribute('data-group'))).toEqual(['overdue', 'today', 'week', 'later']);
    expect(titles()).toEqual(['Problem set 4', 'Implement B-tree', 'Read chapter 5', 'Prepare tutorial']);
    expect(document.querySelector('.board, .sidebar, .topbar__title')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mensa' })).toBeNull();
  });

  it('adds a task to the list on screen, finishes it and takes that back', async () => {
    const user = await start();
    await tab(user, 'Tasks');
    await user.click(screen.getByRole('button', { name: /^Doing Today/ }));
    await user.click(screen.getByRole('button', { name: 'New task' }));
    // The search bar's `task` command, all by tapping: the arrow is Tab, the check mark Enter.
    await waitFor(() => expect(document.activeElement?.className).toBe('finder__editor'));
    const bar = document.querySelector('.finder__editor')!;
    bar.querySelector('.finder__input')!.textContent = 'Call the lab';
    fireEvent.input(bar);
    await user.click(screen.getByRole('button', { name: 'next' }));
    await user.click(screen.getByRole('button', { name: /^Databases/ }));
    await user.click(screen.getByRole('button', { name: new RegExp(`^${dateLabel(inDays(1))}`) }));
    await user.click(screen.getByRole('img', { name: 'create' }));
    expect(titles()).toEqual(['Implement B-tree', 'Call the lab']);
    await waitForStored((data) =>
      expect(data.tasks.find((t) => t.title === 'Call the lab')).toMatchObject({ status: 'in_progress', courseId: 'c_db', deadline: inDays(1) })
    );

    await user.click(screen.getByRole('button', { name: 'Mark “Call the lab” as done' }));
    expect(titles()).toEqual(['Implement B-tree']);
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(titles()).toEqual(['Implement B-tree', 'Call the lab']);
  });

  it('moves a task a step closer: Backlog to To do to Doing Today', async () => {
    const user = await start();
    await tab(user, 'Tasks');
    await user.click(screen.getByRole('button', { name: /^Backlog/ }));
    await user.click(screen.getByRole('button', { name: 'Move “Exam topic list” to To do' }));
    expect(titles()).toEqual([]);
    await user.click(screen.getByRole('button', { name: /^To do/ }));
    await user.click(screen.getByRole('button', { name: 'Do “Exam topic list” today' }));
    await user.click(screen.getByRole('button', { name: /^Doing Today/ }));
    expect(titles()).toEqual(['Implement B-tree', 'Exam topic list']);
  });

  it('starts a note from the search bar and goes back to the list with the back button', async () => {
    const user = await start();
    await tab(user, 'Notes');
    await user.click(await screen.findByRole('button', { name: 'New note' }));
    await user.click(await screen.findByRole('img', { name: 'create' }));
    await user.type(await screen.findByLabelText('Title'), 'Lecture 9');
    await act(async () => void window.dispatchEvent(new PopStateEvent('popstate', { state: null })));
    await waitFor(() => expect(document.querySelector('.note')).toBeNull());
    await user.click(screen.getByRole('button', { name: /Lecture 9/ }));
    // Reading comes first: the cursor (and the keyboard) waits for a tap.
    expect(document.activeElement?.closest('.nx-editor') ?? null).toBeNull();
    await user.click(screen.getByRole('button', { name: 'All notes' }));
    expect(document.querySelector('.note')).toBeNull();
  });
});
