import type { CSSProperties, ReactNode } from 'react';

/** Hands a colour to the CSS (`--course-color`) for course-tinted pills, cards and inputs. */
export const courseStyle = (color: string | undefined) => ({ '--course-color': color }) as CSSProperties;

/** A rounded label tinted with a course colour (cards, search rows, settings); `className` adds context styles. */
export default function CoursePill({
  color,
  className,
  title,
  children,
}: {
  color: string;
  className?: string;
  title?: string;
  children: ReactNode;
}) {
  return (
    <span className={className ? `card__course ${className}` : 'card__course'} style={courseStyle(color)} title={title}>
      {children}
    </span>
  );
}
