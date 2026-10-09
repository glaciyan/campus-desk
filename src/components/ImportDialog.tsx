import { useEffect, useMemo, useState } from 'react';
import { parseImport } from '../lib/importParse';
import type { Course } from '../types';
import Icon from './Icons';

interface Props {
  courses: Course[];
  onImport: (tasks: ReturnType<typeof parseImport>['tasks']) => void;
  onClose: () => void;
}

const EXAMPLE =
  'Problem set 4 | course: Analysis | due: 2026-10-15\n# comment lines are ignored\nPrepare tutorial | course: Programming | due: tomorrow | status: doing | desc: Slides for week 7\nBuy lab notebook';

export default function ImportDialog({ courses, onImport, onClose }: Props) {
  const [text, setText] = useState('');

  const result = useMemo(() => parseImport(text), [text]);

  const newCourses = useMemo(() => {
    const existing = new Set(courses.map((c) => c.name.toLowerCase()));
    const names: string[] = [];
    for (const task of result.tasks) {
      if (
        task.course &&
        !existing.has(task.course.toLowerCase()) &&
        !names.some((n) => n.toLowerCase() === task.course.toLowerCase())
      ) {
        names.push(task.course);
      }
    }
    return names;
  }, [result.tasks, courses]);

  const canImport = result.tasks.length > 0 && result.errors.length === 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal__backdrop" onMouseDown={onClose}>
      <div className="modal modal--wide import-dialog" onMouseDown={(e) => e.stopPropagation()}>
        <header className="modal__head">
          <h2>Import tasks</h2>
          <button type="button" className="modal__close" onClick={onClose} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </header>

        <p className="import-format">
          One task per line:{' '}
          <code>
            Title | semester: Semester | course: Course | due: YYYY-MM-DD | status: todo | desc:
            Notes
          </code>
          . Dates may also be <code>today</code> or <code>tomorrow</code>; status accepts{' '}
          <code>todo</code>, <code>doing</code>, <code>done</code> or <code>old</code>. Semester and
          course are optional; unknown ones are created automatically.
        </p>

        <textarea
          className="import-textarea"
          rows={9}
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={EXAMPLE}
          spellCheck={false}
        />

        {result.tasks.length > 0 && result.errors.length === 0 && (
          <p className="import-summary">
            {result.tasks.length} task{result.tasks.length === 1 ? '' : 's'} ready to import
            {newCourses.length > 0 && <> &middot; new course{newCourses.length === 1 ? '' : 's'}: {newCourses.join(', ')}</>}
          </p>
        )}

        {result.errors.length > 0 && (
          <ul className="import-errors">
            {result.errors.map((e) => (
              <li key={e.line}>
                Line {e.line}: {e.reason}
              </li>
            ))}
          </ul>
        )}

        <footer className="modal__foot">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={!canImport}
            onClick={() => onImport(result.tasks)}
          >
            Import {result.tasks.length > 0 ? result.tasks.length : ''}
          </button>
        </footer>
      </div>
    </div>
  );
}
