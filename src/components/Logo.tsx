/** The app icon: the same artwork as the favicon (public/favicon.svg), so it exists once. */
export default function Logo({ size = 26, className }: { size?: number; className?: string }) {
  return <img className={className} src="/favicon.svg" width={size} height={size} alt="Campus Desk" />;
}
