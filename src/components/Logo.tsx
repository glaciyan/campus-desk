import { LOGO_SRC, usePalette } from '../lib/useTheme';

/** The app icon: the favicon artwork (public/favicon.svg; favicon-warm.svg for the warm palette), so it exists once per palette. */
export default function Logo({ size = 26, className }: { size?: number; className?: string }) {
  const palette = usePalette();
  return <img className={className} src={LOGO_SRC[palette]} width={size} height={size} alt="Campus Desk" />;
}
