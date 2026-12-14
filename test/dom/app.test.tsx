/**
 * The whole app in jsdom, as an offline-only build (VITE_LOCAL_ONLY): React,
 * react-dom, dnd-kit, the browser crypto (PBKDF2 with the real 600k
 * iterations, AES-GCM, Ed25519) and the encrypted local storage together.
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

const PASSWORD = 'correct horse battery staple';

let App: typeof import('../../src/App').default;

beforeAll(async () => {
  vi.stubEnv('VITE_LOCAL_ONLY', 'true');
  App = (await import('../../src/App')).default;
});

/** Renders the app like src/main.tsx does (StrictMode runs effects twice in dev). */
function renderApp() {
  const user = userEvent.setup();
  const view = render(
    <StrictMode>
      <App />
    </StrictMode>
  );
  return { user, ...view };
}

const column = (status: string) => {
  const el = document.querySelector<HTMLElement>(`section.column[data-status="${status}"]`);
  if (!el) throw new Error(`no ${status} column`);
  return el;
};
const idsIn = (status: string) =>
  [...column(status).querySelectorAll<HTMLElement>('.card[data-task-id]')].map((card) => card.dataset.taskId);
const card = (id: string) => document.querySelector<HTMLElement>(`.app__main .card[data-task-id="${id}"]`);

const stateKey = () => Object.keys(localStorage).find((key) => key.startsWith('study-kanban.state.'));

async function createAccount(user: ReturnType<typeof userEvent.setup>, username = 'ada') {
  expect(await screen.findByRole('heading', { name: 'Create an account' })).toBeTruthy();
  await user.type(screen.getByLabelText('Username'), username);
  await user.type(screen.getByLabelText('Password'), PASSWORD);
  await user.type(screen.getByLabelText('Confirm password'), PASSWORD);
  await user.click(screen.getByRole('button', { name: 'Create account' }));
  // PBKDF2 with 600k iterations takes a moment.
  await waitFor(() => expect(document.querySelector('section.column[data-status="todo"]')).toBeTruthy(), {
    timeout: 10_000,
  });
}

describe('the app (offline-only build)', () => {
  it('starts at account creation and only enables the button for a valid form', async () => {
    const { user } = renderApp();
    const submit = await screen.findByRole('button', { name: 'Create account' });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByLabelText('Username'), 'ada');
    await user.type(screen.getByLabelText('Password'), PASSWORD);
    await user.type(screen.getByLabelText('Confirm password'), `${PASSWORD}!`);
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByLabelText('Confirm password'), '{Backspace}');
    expect((submit as HTMLButtonElement).disabled).toBe(false);
  });

  it('creates an account and shows the demo board in its columns', async () => {
    const { user } = renderApp();
    await createAccount(user);

    expect(idsIn('backlog')).toEqual(['t7']);
    expect(idsIn('todo')).toEqual(['t1', 't3', 't4']);
    expect(idsIn('in_progress')).toEqual(['t2']);
    expect(idsIn('done')).toContain('t5');
    expect(within(column('todo')).getByRole('heading', { name: 'To do' })).toBeTruthy();
    expect(within(column('in_progress')).getByRole('heading', { name: 'Doing Today' })).toBeTruthy();

    // dnd-kit wires every card up as a draggable with its keyboard instructions.
    expect(card('t1')?.closest('[aria-roledescription="sortable"]')).toBeTruthy();
    expect(document.body.textContent).toContain('To pick up a draggable item, press the space bar.');

    // A deadline two days ago reads as overdue.
    expect(card('t1')?.dataset.deadline).toBe('overdue');

    // Only ciphertext is stored: no task title in plain text.
    await waitFor(() => expect(stateKey()).toBeTruthy());
    const stored = JSON.stringify({ ...localStorage });
    expect(stored).not.toContain(card('t1')!.querySelector('.card__title')!.textContent!);
  });

  it('edits a task in the Large Task and keeps the change after a reload', async () => {
    const { user, unmount } = renderApp();
    await createAccount(user, 'grace');
    const title = card('t3')!.querySelector('.card__title')!.textContent!;
    await waitFor(() => expect(stateKey()).toBeTruthy());
    const before = localStorage.getItem(stateKey()!);

    await user.click(card('t3')!);
    const sheet = await screen.findByRole('dialog', { name: title });
    const titleField = within(sheet).getByLabelText('Title');
    await user.clear(titleField);
    await user.type(titleField, 'Read chapter 6');

    // Status: Doing Today, through the custom Select.
    await user.click(within(sheet).getByRole('button', { name: 'Status' }));
    await user.click(await screen.findByRole('button', { name: 'Doing Today' }));
    await user.click(within(sheet).getByRole('button', { name: 'Close' }));

    await waitFor(() => expect(idsIn('in_progress')).toEqual(expect.arrayContaining(['t2', 't3'])));
    expect(idsIn('todo')).not.toContain('t3');
    expect(card('t3')!.querySelector('.card__title')!.textContent).toBe('Read chapter 6');

    // The encrypted local copy is rewritten after the autosave debounce.
    await waitFor(() => expect(localStorage.getItem(stateKey()!)).not.toBe(before), { timeout: 3000 });

    // A reload in the same tab reopens the vault from the per-tab key cache.
    unmount();
    renderApp();
    await waitFor(() => expect(card('t3')).toBeTruthy(), { timeout: 5000 });
    expect(idsIn('in_progress')).toContain('t3');
    expect(card('t3')!.querySelector('.card__title')!.textContent).toBe('Read chapter 6');
  });

  it('needs the password in a new tab, and rejects a wrong one', async () => {
    const first = renderApp();
    await createAccount(first.user, 'linus');
    await waitFor(() => expect(stateKey()).toBeTruthy());
    first.unmount();
    sessionStorage.clear(); // a new tab: no cached keys

    const { user } = renderApp();
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy();
    expect(screen.queryByLabelText('Confirm password')).toBeNull();
    expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('linus');

    await user.type(screen.getByLabelText('Password'), 'not the password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Wrong username or password.', {}, { timeout: 10_000 })).toBeTruthy();

    await user.clear(screen.getByLabelText('Password'));
    await user.type(screen.getByLabelText('Password'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(idsIn('todo')).toEqual(['t1', 't3', 't4']), { timeout: 10_000 });
  });

  it('switches the whole interface to German', async () => {
    const { user } = renderApp();
    await user.click(await screen.findByRole('button', { name: 'Language' }));
    expect(await screen.findByRole('heading', { name: 'Konto erstellen' })).toBeTruthy();
    expect(document.documentElement.lang).toBe('de');
    // Back to English for the other tests in this file.
    await act(async () => {
      (await import('../../src/i18n')).setLang('en');
    });
  });
});
