import { useState } from 'react';
import { isMoodleId } from '../../lib/links';
import type { Semester } from '../../types';
import ColorPicker from '../ColorPicker';
import { courseStyle } from '../CoursePill';
import Icon from '../Icons';
import IconButton from '../IconButton';
import AddForm from './AddForm';
import { AddLink, LinkList } from './LinkList';
import type { SettingsProps } from './props';

function AddCourse({ onAdd }: { onAdd: (name: string, moodleId: string) => void }) {
  const [name, setName] = useState('');
  const [moodleId, setMoodleId] = useState('');
  const idInvalid = moodleId.trim() !== '' && !isMoodleId(moodleId);

  return (
    <AddForm
      canAdd={name.trim() !== '' && !idInvalid}
      onAdd={() => {
        onAdd(name.trim(), moodleId.trim());
        setName('');
        setMoodleId('');
      }}
    >
      <input
        className="linkman__input"
        value={name}
        placeholder="New course name"
        onChange={(e) => setName(e.target.value)}
        aria-label="New course name"
      />
      <input
        className={`linkman__input linkman__input--mono${idInvalid ? ' linkman__input--invalid' : ''}`}
        value={moodleId}
        placeholder="Moodle id (optional)"
        inputMode="numeric"
        onChange={(e) => setMoodleId(e.target.value)}
        aria-label="Moodle id"
      />
    </AddForm>
  );
}

/** One semester: its courses, its links and the delete button. */
export default function SemesterPane(props: SettingsProps & { semester: Semester }) {
  const { semester, activeSemesterId, links, taskCountByCourse } = props;
  const isActive = semester.id === activeSemesterId;
  return (
    <>
      <p className="linkman__group-title">Courses</p>
      <ul className="linkman__list">
        {semester.courses.map((c) => {
          const idInvalid = !!c.moodleId && !isMoodleId(c.moodleId);
          return (
            <li key={c.id} className="linkman__row">
              <div className="linkman__row-top">
                <ColorPicker color={c.color} onChange={(color) => props.onUpdateCourse(semester.id, c.id, { color })} />
                <input
                  className="linkman__input linkman__input--course"
                  style={courseStyle(c.color)}
                  value={c.name}
                  onChange={(e) => props.onUpdateCourse(semester.id, c.id, { name: e.target.value })}
                  aria-label="Course name"
                />
                <span className="manager__course-count">{taskCountByCourse.get(c.id) ?? 0} tasks</span>
                <IconButton look="box" danger icon="trash" label="Remove course" size={13} onClick={() => props.onRemoveCourse(semester.id, c.id)} />
              </div>
              <div className="linkman__row-bottom">
                <input
                  className={`linkman__input linkman__input--mono${idInvalid ? ' linkman__input--invalid' : ''}`}
                  value={c.moodleId ?? ''}
                  placeholder="Moodle id"
                  inputMode="numeric"
                  onChange={(e) => props.onUpdateCourse(semester.id, c.id, { moodleId: e.target.value })}
                  aria-label="Moodle id"
                />
                <input
                  className="linkman__input linkman__input--tags"
                  value={c.tags ?? ''}
                  placeholder="tags, aliases"
                  onChange={(e) => props.onUpdateCourse(semester.id, c.id, { tags: e.target.value })}
                  aria-label="Tags"
                />
              </div>
            </li>
          );
        })}
        {semester.courses.length === 0 && <li className="linkman__empty">No courses yet in this semester.</li>}
      </ul>
      <AddCourse onAdd={(name, moodleId) => props.onAddCourse(semester.id, name, moodleId)} />

      <p className="linkman__group-title">Links</p>
      <LinkList
        links={links.filter((l) => l.semesterId === semester.id)}
        courses={semester.courses}
        onUpdate={props.onUpdateLink}
        onRemove={props.onRemoveLink}
      />
      <AddLink semesterId={semester.id} courses={semester.courses} onAdd={props.onAddLink} />

      <button
        type="button"
        className="btn btn--danger-solid linkman__delete"
        onClick={() => props.onRemoveSemester(semester.id)}
        disabled={props.semesters.length <= 1 || isActive}
      >
        <Icon name="trash" size={15} />
        Delete semester
      </button>
      {(props.semesters.length <= 1 || isActive) && (
        <p className="linkman__hint linkman__delete-hint">
          {isActive ? 'Make another semester active to delete this one.' : 'The last semester cannot be deleted.'}
        </p>
      )}
    </>
  );
}
