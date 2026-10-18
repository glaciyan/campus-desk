import type { Course, CoursePatch, Link, NewLink, Semester } from '../../types';
import type { ParsedTask } from '../../lib/importParse';

/** Everything the settings dialog shows and changes; Workspace implements the handlers. */
export interface SettingsProps {
  semesters: Semester[];
  activeSemesterId: string;
  links: Link[];
  taskCountByCourse: Map<string, number>;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLock: () => void;
  courses: Course[];
  onImportTasks: (tasks: ParsedTask[]) => void;
  onExport: () => void;
  onClose: () => void;
  onActivateSemester: (id: string) => void;
  onAddSemester: (name: string) => void;
  onRenameSemester: (id: string, name: string) => void;
  onRemoveSemester: (id: string) => void;
  onAddCourse: (semesterId: string, name: string, moodleId: string) => void;
  onUpdateCourse: (semesterId: string, courseId: string, patch: CoursePatch) => void;
  onRemoveCourse: (semesterId: string, courseId: string) => void;
  onAddLink: (link: NewLink) => void;
  onUpdateLink: (id: string, patch: Partial<NewLink>) => void;
  onRemoveLink: (id: string) => void;
}
