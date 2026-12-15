/**
 * The notes list: in the ungrouped view each row names its note's course in a
 * muted label that the stylesheet shows on hover (jsdom has no :hover, so this
 * checks the label is there, and only in that view).
 */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NotesView from '../../src/components/notes/NotesView';
import { t } from '../../src/i18n';
import type { Course, Note } from '../../src/types';

const courses: Course[] = [{ id: 'c1', name: 'Linear Algebra', color: '#3b82f6' }];
const note = (id: string, courseId: string, title: string, at: number): Note => ({
  id,
  semesterId: 's1',
  courseId,
  title,
  body: '',
  createdAt: at,
  updatedAt: at,
});
const notes = [note('n1', 'c1', 'Eigenvalues', 2), note('n2', '', 'Exam dates', 1)];

function view(grouping: string) {
  localStorage.setItem('study-kanban.notesGrouping', grouping);
  const noop = vi.fn();
  return render(
    <NotesView
      notes={notes}
      courses={courses}
      open={null}
      onOpen={noop}
      onNew={noop}
      onChange={noop}
      onTrash={noop}
      onRestore={noop}
      onRelevant={noop}
      onDelete={noop}
    />,
  );
}

afterEach(() => localStorage.clear());

describe('notes list course label', () => {
  it('names each note’s course in the ungrouped list, General for none', () => {
    const { container } = view('none');
    const rows = [...container.querySelectorAll<HTMLElement>('.note-row')];
    expect(rows.map((r) => within(r).getByText(/./, { selector: '.note-row__title' }).textContent)).toEqual(['Eigenvalues', 'Exam dates']);
    expect(rows.map((r) => r.querySelector('.note-row__course')?.textContent)).toEqual(['Linear Algebra', t('notes.general')]);
    // The label follows the title, so the row's accessible name reads "title course".
    expect(rows[0].querySelector('.note-row__title')?.nextElementSibling?.className).toBe('note-row__course');
  });

  it('leaves the label out when the list is grouped by course', () => {
    const { container } = view('course');
    expect(container.querySelectorAll('.note-row')).toHaveLength(2);
    expect(container.querySelector('.note-row__course')).toBeNull();
  });
});

describe('collapsing course groups', () => {
  it('folds a group shut from its header and remembers it', () => {
    const { unmount } = view('course');
    const header = screen.getByRole('button', { name: /Linear Algebra/ });
    expect(header.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(header);
    expect(header.getAttribute('aria-expanded')).toBe('false');
    // Hidden by the stylesheet (display: none) at once, no animation.
    expect(screen.getByText('Eigenvalues').closest('.notes__group--shut')).not.toBeNull();
    expect(screen.getByText('Exam dates').closest('.notes__group--shut')).toBeNull();
    // A group toggled by hand doesn't replay its rows' entrance.
    expect(header.closest('.notes__group--toggled')).not.toBeNull();
    // A shut group shows how many notes it holds.
    expect(header.querySelector('.notes__count')?.textContent).toBe('1');

    unmount();
    view('recent');
    const again = screen.getByRole('button', { name: /Linear Algebra/ });
    expect(again.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(again);
    expect(again.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Eigenvalues').closest('.notes__group--shut')).toBeNull();
  });

  it('collapses every group, then expands them all again', () => {
    view('course');
    const headers = () => screen.getAllByRole('button', { name: /Linear Algebra|General/ }).filter((b) => b.hasAttribute('aria-expanded'));
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }));
    expect(headers().map((h) => h.getAttribute('aria-expanded'))).toEqual(['false', 'false']);
    expect(JSON.parse(localStorage.getItem('study-kanban.notesCollapsed') ?? '[]')).toEqual(['c1', 'general']);

    // Once all are shut the button expands them.
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(headers().map((h) => h.getAttribute('aria-expanded'))).toEqual(['true', 'true']);
  });

  it('has no headers to fold in the ungrouped list', () => {
    view('none');
    expect(screen.queryAllByRole('button', { expanded: true })).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Collapse all' })).toBeNull();
  });
});

describe('sorting by last edited', () => {
  it('moves the open note to the top as soon as it is edited', () => {
    localStorage.setItem('study-kanban.notesGrouping', 'none');
    localStorage.setItem('study-kanban.notesSort', 'edited');
    const noop = vi.fn();
    const props = { courses, onOpen: noop, onNew: noop, onChange: noop, onTrash: noop, onRestore: noop, onRelevant: noop, onDelete: noop };
    const { container, rerender } = render(<NotesView {...props} notes={notes} open={{ id: 'n2' }} />);
    const titles = () => [...container.querySelectorAll('.note-row__title')].map((e) => e.textContent);
    expect(titles()).toEqual(['Eigenvalues', 'Exam dates']);

    // Typing in the open note bumps its updatedAt: it goes up the list without leaving it.
    rerender(<NotesView {...props} notes={[notes[0], { ...notes[1], body: 'x', updatedAt: 3 }]} open={{ id: 'n2' }} />);
    expect(titles()).toEqual(['Exam dates', 'Eigenvalues']);
  });
});
