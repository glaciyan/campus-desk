import { useEffect, useState, type FormEvent } from 'react';
import type { Semester } from '../types';
import Icon from './Icons';
import ColorPicker from './ColorPicker';

interface Props {
  semesters: Semester[];
  activeSemesterId: string;
  taskCountByCourse: Map<string, number>;
  onClose: () => void;
  onActivateSemester: (id: string) => void;
  onAddSemester: (name: string) => void;
  onRenameSemester: (id: string, name: string) => void;
  onRemoveSemester: (id: string) => void;
  onAddCourse: (semesterId: string, name: string) => void;
  onRenameCourse: (semesterId: string, courseId: string, name: string) => void;
  onSetCourseColor: (semesterId: string, courseId: string, color: string) => void;
  onRemoveCourse: (semesterId: string, courseId: string) => void;
}

export default function CourseManager(props: Props) {
  const {
    semesters,
    activeSemesterId,
    taskCountByCourse,
    onClose,
    onActivateSemester,
    onAddSemester,
    onRenameSemester,
    onRemoveSemester,
    onAddCourse,
    onRenameCourse,
    onSetCourseColor,
    onRemoveCourse,
  } = props;

  const [selectedId, setSelectedId] = useState(activeSemesterId);
  const [newSemesterName, setNewSemesterName] = useState('');
  const [newCourseName, setNewCourseName] = useState('');

  const selected = semesters.find((s) => s.id === selectedId) ?? semesters[0];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const addSemester = (e: FormEvent) => {
    e.preventDefault();
    if (!newSemesterName.trim()) return;
    onAddSemester(newSemesterName.trim());
    setNewSemesterName('');
  };

  const addCourse = (e: FormEvent) => {
    e.preventDefault();
    if (!newCourseName.trim() || !selected) return;
    onAddCourse(selected.id, newCourseName.trim());
    setNewCourseName('');
  };

  return (
    <div className="modal__backdrop" onMouseDown={onClose}>
      <div className="modal modal--wide" onMouseDown={(e) => e.stopPropagation()}>
        <header className="modal__head">
          <h2>Semesters and courses</h2>
          <button type="button" className="modal__close" onClick={onClose} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </header>

        <div className="manager">
          <aside className="manager__semesters">
            {semesters.map((s) => (
              <div
                key={s.id}
                className={`manager__semester${
                  s.id === selected?.id ? ' manager__semester--selected' : ''
                }`}
              >
                <button
                  type="button"
                  className="manager__semester-name"
                  onClick={() => setSelectedId(s.id)}
                >
                  {s.name}
                </button>
                <div className="manager__semester-actions">
                  {s.id === activeSemesterId ? (
                    <span className="badge badge--active">active</span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--small"
                      onClick={() => onActivateSemester(s.id)}
                    >
                      Activate
                    </button>
                  )}
                </div>
              </div>
            ))}
            <form className="manager__add" onSubmit={addSemester}>
              <input
                value={newSemesterName}
                onChange={(e) => setNewSemesterName(e.target.value)}
                placeholder="New semester name"
              />
              <button type="submit" className="btn" disabled={!newSemesterName.trim()}>
                Add
              </button>
            </form>
          </aside>

          {selected && (
            <div className="manager__courses">
              <div className="manager__courses-head">
                <input
                  className="manager__semester-title"
                  value={selected.name}
                  onChange={(e) => onRenameSemester(selected.id, e.target.value)}
                  aria-label="Semester name"
                />
                <button
                  type="button"
                  className="btn btn--danger btn--small"
                  onClick={() => onRemoveSemester(selected.id)}
                  disabled={semesters.length <= 1 || selected.id === activeSemesterId}
                  title={
                    selected.id === activeSemesterId
                      ? 'Activate another semester first'
                      : 'Delete this semester and its tasks'
                  }
                >
                  Delete semester
                </button>
              </div>

              <ul className="manager__course-list">
                {selected.courses.map((c) => (
                  <li key={c.id} className="manager__course">
                    <ColorPicker
                      color={c.color}
                      onChange={(color) => onSetCourseColor(selected.id, c.id, color)}
                    />
                    <input
                      value={c.name}
                      onChange={(e) => onRenameCourse(selected.id, c.id, e.target.value)}
                      aria-label="Course name"
                    />
                    <span className="manager__course-count">
                      {taskCountByCourse.get(c.id) ?? 0} tasks
                    </span>
                    <button
                      type="button"
                      className="btn btn--small btn--danger"
                      onClick={() => onRemoveCourse(selected.id, c.id)}
                    >
                      Remove
                    </button>
                  </li>
                ))}
                {selected.courses.length === 0 && (
                  <li className="manager__course-empty">No courses yet in this semester.</li>
                )}
              </ul>

              <form className="manager__add" onSubmit={addCourse}>
                <input
                  value={newCourseName}
                  onChange={(e) => setNewCourseName(e.target.value)}
                  placeholder="New course name"
                />
                <button type="submit" className="btn" disabled={!newCourseName.trim()}>
                  Add
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
