/** A small colour dot (course, status, finder rows). Without a colour it is a neutral gray. */
export default function Dot({ color, size = 'md' }: { color?: string; size?: 'sm' | 'md' | 'lg' }) {
  return <span className={`dot dot--${size}`} style={color ? { background: color } : undefined} />;
}
