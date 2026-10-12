import type { ReactNode } from 'react';

/**
 * Building blocks for a job's expanded content (JobKind.Expanded). The
 * content sits in a flex row (`.island__panel`, space-between, centred), on
 * the black shell, with `--job-color` set to the job's colour.
 */

/** A round 56px button; `primary` is tinted with the job's colour. */
export function IslandButton({
  label,
  primary,
  onClick,
  children,
}: {
  label: string;
  primary?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`island__control${primary ? ' island__control--primary' : ''}`}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** A row of IslandButtons. */
export const IslandButtons = ({ children }: { children: ReactNode }) => <div className="island__controls">{children}</div>;

/** A heading with a large thin number beside it ("Paused" "14:52"), in the job's colour. */
export function IslandClock({ heading, value, dim }: { heading: string; value: string; dim?: boolean }) {
  return (
    <div className="island__status">
      <span className="island__heading">{heading}</span>
      <span className={`island__value${dim ? ' island__value--dim' : ''}`}>{value}</span>
    </div>
  );
}

/** A small heading in the job's colour over a line of text (a notice). */
export function IslandMessage({ heading, message }: { heading: string; message: string }) {
  return (
    <div className="island__message">
      <span className="island__message-heading">{heading}</span>
      <span className="island__message-text">{message}</span>
    </div>
  );
}
