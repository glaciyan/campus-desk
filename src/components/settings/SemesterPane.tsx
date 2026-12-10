import { useState } from 'react';
import { t } from '../../i18n';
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
        placeholder={t('semester.newCourse')}
        onChange={(e) => setName(e.target.value)}
        aria-label={t('semester.newCourse')}
      />
      <input
        className={`linkman__input linkman__input--mono${idInvalid ? ' linkman__input--invalid' : ''}`}
        value={moodleId}
        placeholder={t('semester.moodleOptional')}
        inputMode="numeric"
        onChange={(e) => setMoodleId(e.target.value)}
        aria-label={t('semester.moodle')}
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
      <p className="linkman__group-title">{t('semester.courses')}</p>
      {semester.courses.length > 0 && <p className="linkman__hint">{t('semester.hint')}</p>}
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
                  aria-label={t('semester.courseName')}
                />
                <span className="linkman__count">{t('semester.taskCount', { count: taskCountByCourse.get(c.id) ?? 0 })}</span>
                <IconButton look="box" danger icon="trash" label={t('semester.removeCourse')} size={13} onClick={() => props.onRemoveCourse(semester.id, c.id)} />
              </div>
              <div className="linkman__row-bottom">
                <input
                  className={`linkman__input linkman__input--mono${idInvalid ? ' linkman__input--invalid' : ''}`}
                  value={c.moodleId ?? ''}
                  placeholder={t('semester.moodle')}
                  inputMode="numeric"
                  onChange={(e) => props.onUpdateCourse(semester.id, c.id, { moodleId: e.target.value })}
                  aria-label={t('semester.moodle')}
                />
                <input
                  className="linkman__input linkman__input--tags"
                  value={c.tags ?? ''}
                  placeholder={t('links.tagsPlaceholder')}
                  onChange={(e) => props.onUpdateCourse(semester.id, c.id, { tags: e.target.value })}
                  aria-label={t('links.tags')}
                />
              </div>
            </li>
          );
        })}
        {semester.courses.length === 0 && <li className="linkman__empty">{t('semester.noCourses')}</li>}
      </ul>
      <AddCourse onAdd={(name, moodleId) => props.onAddCourse(semester.id, name, moodleId)} />

      <p className="linkman__group-title">{t('settings.links')}</p>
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
        {t('semester.delete')}
      </button>
      {(props.semesters.length <= 1 || isActive) && (
        <p className="linkman__hint linkman__delete-hint">
          {isActive ? t('semester.makeOtherActive') : t('semester.lastOne')}
        </p>
      )}
    </>
  );
}
