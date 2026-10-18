import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';

/** A titled group of settings rows; `spaced` leaves room for what follows. */
export function SettingGroup({ title, spaced, children }: { title: string; spaced?: boolean; children: ReactNode }) {
  return (
    <>
      <p className="linkman__group-title">{title}</p>
      <ul className={cx('linkman__list', spaced && 'linkman__list--spaced-below')}>{children}</ul>
    </>
  );
}

/** One row: a title with an optional hint on the left, its control on the right. */
export function SettingRow({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <li className="linkman__row linkman__row--action">
      <span>
        {title}
        {hint && <small>{hint}</small>}
      </span>
      {children}
    </li>
  );
}
