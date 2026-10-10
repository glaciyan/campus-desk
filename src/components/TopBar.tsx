import type { Semester } from '../types';
import Icon from './Icons';
import Select from './Select';

interface Props {
  viewLabel: string;
  taskCount: number;
  semesters: Semester[];
  activeSemesterId: string;
  onSelectSemester: (id: string) => void;
  query: string;
  onQueryChange: (query: string) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNewTask: () => void;
  onOpenImport: () => void;
  onExport: () => void;
  onLock: () => void;
}

export default function TopBar({
  viewLabel,
  taskCount,
  semesters,
  activeSemesterId,
  onSelectSemester,
  query,
  onQueryChange,
  theme,
  onToggleTheme,
  onNewTask,
  onOpenImport,
  onExport,
  onLock,
}: Props) {
  return (
    <header className="topbar">
      <div className="topbar__title">
        <div>
          <span className="topbar__area">Tasks</span>
          <h1>{viewLabel}</h1>
          <p>
            {taskCount} task{taskCount === 1 ? '' : 's'}
          </p>
        </div>
        <Select
          compact
          value={activeSemesterId}
          options={semesters.map((s) => ({ value: s.id, label: s.name }))}
          onChange={onSelectSemester}
        />
      </div>
      <div className="topbar__actions">
        <label className="search">
          <Icon name="search" size={15} />
          <input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search tasks"
            type="search"
          />
          {query && (
            <button
              type="button"
              className="search__clear"
              onClick={() => onQueryChange('')}
              aria-label="Clear search"
            >
              <Icon name="x" size={13} />
            </button>
          )}
        </label>
        <button
          type="button"
          className="icon-btn"
          onClick={onLock}
          aria-label="Lock"
          title="Lock and clear the key from memory"
        >
          <Icon name="lock" />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          aria-label="Toggle dark mode"
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
        </button>
        <button type="button" className="btn" onClick={onOpenImport} title="Paste tasks in bulk">
          Import
        </button>
        <button type="button" className="btn" onClick={onExport} title="Download all tasks as importable text">
          Export
        </button>
        <button type="button" className="btn btn--primary" onClick={onNewTask}>
          <Icon name="plus" size={15} />
          New task
        </button>
      </div>
    </header>
  );
}
