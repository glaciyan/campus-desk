import { courseStyle } from './CoursePill';

/**
 * A small colour dot (course, status, finder rows). Without a colour it is a neutral gray.
 * A theme colour (`var(--…)`) is drawn as is; any other colour is a course colour, which the
 * CSS redraws at the theme's dot lightness (`.dot--course`).
 */
export default function Dot({ color, size = 'md' }: { color?: string; size?: 'sm' | 'md' | 'lg' }) {
  if (color && !color.startsWith('var(')) return <span className={`dot dot--${size} dot--course`} style={courseStyle(color)} />;
  return <span className={`dot dot--${size}`} style={color ? { background: color } : undefined} />;
}
