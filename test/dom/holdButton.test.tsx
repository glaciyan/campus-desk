/** HoldButton: a quick click only explains itself (the bar is a CSS transition, which jsdom doesn't run). */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import HoldButton from '../../src/components/HoldButton';

const onConfirm = vi.fn();
const overlay = () => document.querySelector('.hold-overlay');
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  onConfirm.mockClear();
  render(<HoldButton icon="trash" label="Delete" holdingText="Deleting..." hintText="Hold to delete" onConfirm={onConfirm} />);
});
afterEach(() => vi.useRealTimers());

it('shows the hint for a moment after a quick press, without the bar', () => {
  const button = screen.getByRole('button');
  fireEvent.keyDown(button, { key: 'Enter' });
  wait(100);
  expect(overlay()?.className).toContain('hold-overlay--filling');
  fireEvent.keyUp(button, { key: 'Enter' });
  expect(overlay()?.textContent).toContain('Hold to delete');
  expect(overlay()?.className).toContain('hold-overlay--grown');
  expect(overlay()?.className).not.toContain('hold-overlay--filling');
  wait(2500);
  expect(overlay()).toBeNull();
  expect(onConfirm).not.toHaveBeenCalled();
});

it('shows no hint when a longer hold is called off', () => {
  const button = screen.getByRole('button');
  fireEvent.keyDown(button, { key: 'Enter' });
  wait(700);
  fireEvent.keyUp(button, { key: 'Enter' });
  expect(overlay()?.textContent).not.toContain('Hold to delete');
  wait(400);
  expect(overlay()).toBeNull();
});

it('goes from the hint to the bar when the button is then held', () => {
  const button = screen.getByRole('button');
  fireEvent.keyDown(button, { key: 'Enter' });
  wait(100);
  fireEvent.keyUp(button, { key: 'Enter' });
  wait(600);
  const hint = overlay();
  fireEvent.keyDown(button, { key: 'Enter' });
  wait(2500);
  expect(overlay()).toBe(hint);
  expect(hint?.className).toContain('hold-overlay--filling');
  expect(hint?.textContent).toContain('Deleting...');
});
