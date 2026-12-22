import { useState, type FormEvent } from 'react';
import { t } from '../../i18n';
import { cx } from '../../lib/cx';
import { inDays } from '../../lib/dateParse';
import { formatDeadline } from '../../lib/dates';
import type { Course, Status, Task } from '../../types';
import { courseStyle } from '../CoursePill';
import DatePicker from '../DatePicker';
import Icon from '../Icons';
import Modal, { ModalHead } from '../Modal';

interface Props {
  courses: Course[];
  /** Where the task goes: the list it was added from. */
  status: Status;
  onAdd: (task: Pick<Task, 'title' | 'courseId' | 'deadline' | 'status'>) => void;
  onClose: () => void;
}

/** The phone's way to create a task: a title, and a tap each for course and deadline (the desktop types these into the search bar). */
export default function AddTask({ courses, status, onAdd, onClose }: Props) {
  const [title, setTitle] = useState('');
  const [courseId, setCourseId] = useState('');
  const [deadline, setDeadline] = useState('');
  const presets = [
    { date: inDays(0), label: t('phone.today') },
    { date: inDays(1), label: t('phone.tomorrow') },
  ];
  const custom = deadline !== '' && !presets.some((p) => p.date === deadline);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAdd({ title: title.trim(), courseId, deadline, status });
    onClose();
  };

  return (
    <Modal onClose={onClose} label={t('phone.newTask')} className="padd">
      <ModalHead title={t('phone.newTask')} onClose={onClose} />
      <form onSubmit={submit}>
        <input
          className="padd__title"
          autoFocus
          enterKeyHint="done"
          value={title}
          placeholder={t('phone.titleHint')}
          aria-label={t('sheet.title')}
          onChange={(e) => setTitle(e.target.value)}
        />
        {courses.length > 0 && (
          <div className="pchips" role="group" aria-label={t('sheet.course')}>
            {courses.map((c) => (
              <button
                key={c.id}
                type="button"
                className={cx('pchip', c.id === courseId && 'pchip--course card__course')}
                style={courseStyle(c.color)}
                aria-pressed={c.id === courseId}
                onClick={() => setCourseId(c.id === courseId ? '' : c.id)}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
        <div className="pchips" role="group" aria-label={t('phone.due')}>
          {presets.map((p) => (
            <button
              key={p.date}
              type="button"
              className={cx('pchip', p.date === deadline && 'pchip--on')}
              aria-pressed={p.date === deadline}
              onClick={() => setDeadline(p.date === deadline ? '' : p.date)}
            >
              {p.label}
            </button>
          ))}
          <DatePicker
            value={deadline}
            onChange={setDeadline}
            trigger={{
              className: cx('pchip', custom && 'pchip--on'),
              children: (
                <>
                  <Icon name="calendar" size={14} />
                  {custom ? formatDeadline(deadline) : t('phone.pickDate')}
                </>
              ),
            }}
          />
        </div>
        <button type="submit" className="btn btn--primary padd__submit" disabled={!title.trim()}>
          {t('phone.add')}
        </button>
      </form>
    </Modal>
  );
}
