import { useState } from 'react';
import { linkHref, normalizeUrl } from '../../lib/links';
import type { Course, Link } from '../../types';
import IconButton from '../IconButton';
import Select from '../Select';
import AddForm from './AddForm';
import type { SettingsProps } from './props';

const NO_COURSE = '';

export function courseOptions(courses: Course[]) {
  return [{ value: NO_COURSE, label: 'No course' }, ...courses.map((c) => ({ value: c.id, label: c.name, color: c.color }))];
}

/** Editable rows for links; `courses` lets a link pick one (none for global links). */
export function LinkList({
  links,
  courses,
  onUpdate,
  onRemove,
}: {
  links: Link[];
  courses: Course[];
  onUpdate: SettingsProps['onUpdateLink'];
  onRemove: SettingsProps['onRemoveLink'];
}) {
  return (
    <ul className="linkman__list">
      {links.map((l) => (
        <li key={l.id} className="linkman__row">
          <div className="linkman__row-top">
            <input
              className="linkman__input linkman__input--title"
              value={l.title}
              placeholder="Title"
              onChange={(e) => onUpdate(l.id, { title: e.target.value })}
              aria-label="Title"
            />
            {courses.length > 0 && (
              <Select compact value={l.courseId} options={courseOptions(courses)} onChange={(courseId) => onUpdate(l.id, { courseId })} />
            )}
            <IconButton look="box" danger icon="trash" label="Remove link" size={13} onClick={() => onRemove(l.id)} />
          </div>
          <div className="linkman__row-bottom">
            <input
              className={`linkman__input linkman__input--mono${linkHref(l) ? '' : ' linkman__input--invalid'}`}
              value={l.url}
              placeholder="https://…"
              inputMode="url"
              onChange={(e) => onUpdate(l.id, { url: e.target.value })}
              aria-label="URL"
            />
            <input
              className="linkman__input linkman__input--tags"
              value={l.tags}
              placeholder="tags, aliases"
              onChange={(e) => onUpdate(l.id, { tags: e.target.value })}
              aria-label="Tags"
            />
          </div>
        </li>
      ))}
      {links.length === 0 && <li className="linkman__empty">No links yet.</li>}
    </ul>
  );
}

export function AddLink({
  semesterId,
  courses,
  onAdd,
}: {
  semesterId: string;
  courses: Course[];
  onAdd: SettingsProps['onAddLink'];
}) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [courseId, setCourseId] = useState(NO_COURSE);

  const course = courses.find((c) => c.id === courseId);
  const validUrl = !!normalizeUrl(url);
  const canAdd = validUrl && (title.trim() !== '' || !!course);

  return (
    <AddForm
      canAdd={canAdd}
      onAdd={() => {
        onAdd({ title: title.trim(), url: url.trim(), semesterId, courseId, tags: '' });
        setTitle('');
        setUrl('');
      }}
    >
      <input
        className="linkman__input"
        value={title}
        placeholder={course ? course.name : 'Link title'}
        onChange={(e) => setTitle(e.target.value)}
        aria-label="Link title"
      />
      <input
        className={`linkman__input linkman__input--mono${url && !validUrl ? ' linkman__input--invalid' : ''}`}
        value={url}
        placeholder="https://…"
        inputMode="url"
        onChange={(e) => setUrl(e.target.value)}
        aria-label="URL"
      />
      {courses.length > 0 && <Select compact value={courseId} options={courseOptions(courses)} onChange={setCourseId} />}
    </AddForm>
  );
}
