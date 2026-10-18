import type { ButtonHTMLAttributes } from 'react';
import { cx } from '../lib/cx';
import Icon, { type IconName } from './Icons';

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'children' | 'aria-label'> {
  icon: IconName;
  /** The accessible name, also the tooltip unless `title` says otherwise. */
  label: string;
  size?: number;
  /** `ghost`: no border, faint until hovered. `box`: bordered. */
  look?: 'ghost' | 'box';
  /** Turns red on hover (delete). */
  danger?: boolean;
}

/** A button that is only an icon. */
export default function IconButton({ icon, label, size, look = 'ghost', danger, className, ...rest }: Props) {
  const base = look === 'box' ? 'icon-btn' : 'ghost-btn';
  return (
    <button type="button" className={cx(base, danger && `${base}--danger`, className)} aria-label={label} title={label} {...rest}>
      <Icon name={icon} size={size} />
    </button>
  );
}
