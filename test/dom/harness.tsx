/**
 * Shared driver for tests of the whole app (see app.test.tsx): renders it as
 * src/main.tsx does and finds things on the board. Pure jsdom, no browser.
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { expect, vi } from 'vitest';
import { importVaultKeys, openLocal } from '../../src/lib/crypto';
import { loadCachedKeys } from '../../src/lib/keycache';
import { loadState } from '../../src/lib/vault';
import type { AppData } from '../../src/types';

export const PASSWORD = 'correct horse battery staple';

/** The app as an offline-only build (VITE_LOCAL_ONLY): accounts are device profiles, no server. */
export async function loadApp() {
  vi.stubEnv('VITE_LOCAL_ONLY', 'true');
  return (await import('../../src/App')).default;
}

/** Renders the app like src/main.tsx does (StrictMode runs effects twice in dev). */
export function renderApp(App: () => React.ReactNode) {
  const user = userEvent.setup();
  const view = render(
    <StrictMode>
      <App />
    </StrictMode>
  );
  return { user, ...view };
}

export type User = ReturnType<typeof userEvent.setup>;

export const column = (status: string) => {
  const el = document.querySelector<HTMLElement>(`section.column[data-status="${status}"]`);
  if (!el) throw new Error(`no ${status} column`);
  return el;
};
export const idsIn = (status: string) =>
  [...column(status).querySelectorAll<HTMLElement>('.card[data-task-id]')].map((card) => card.dataset.taskId);
export const card = (id: string) => document.querySelector<HTMLElement>(`.app__main .card[data-task-id="${id}"]`);
export const titlesIn = (status: string) =>
  [...column(status).querySelectorAll<HTMLElement>('.card .card__title')].map((title) => title.textContent);

export const stateKey = () => Object.keys(localStorage).find((key) => key.startsWith('study-kanban.state.'));

/** Creates a device profile and waits for the demo board. */
export async function createAccount(user: User, username = 'ada') {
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

/**
 * What this tab has stored for the signed-in account: the encrypted local
 * copy, opened with the tab's cached keys (what a reload would show).
 */
export async function storedData(): Promise<AppData | null> {
  const cached = loadCachedKeys();
  const state = cached && loadState(cached.userId);
  const sealed = state?.current ?? state?.base;
  if (!cached || !sealed) return null;
  return openLocal<AppData>(await importVaultKeys(cached.keys), cached.userId, sealed);
}

/** Waits until the stored copy satisfies `check` (saving is debounced, notes on a slower beat). */
export async function waitForStored(check: (data: AppData) => void) {
  await waitFor(
    async () => {
      const data = await storedData();
      expect(data, 'a stored copy').not.toBeNull();
      check(data!);
    },
    { timeout: 10_000 }
  );
}

/** Waits until the encrypted local copy has been rewritten since `before` (autosave is debounced). */
export async function waitForSave(before: string | null) {
  await waitFor(() => expect(localStorage.getItem(stateKey()!)).not.toBe(before), { timeout: 5000 });
}
