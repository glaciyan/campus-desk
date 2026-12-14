import type { ReactNode } from 'react';

export type IconName =
  | 'plus'
  | 'x'
  | 'check'
  | 'search'
  | 'sun'
  | 'moon'
  | 'palette'
  | 'chevron-left'
  | 'chevron-right'
  | 'chevron-down'
  | 'chevrons-left'
  | 'chevrons-right'
  | 'chevrons-down-up'
  | 'chevrons-up-down'
  | 'calendar'
  | 'kanban'
  | 'calendar-view'
  | 'mensa'
  | 'sliders'
  | 'lock'
  | 'trash'
  | 'archive'
  | 'history'
  | 'user'
  | 'link'
  | 'book'
  | 'note'
  | 'globe'
  | 'corner-down-left'
  | 'calculator'
  | 'help'
  | 'play'
  | 'undo'
  | 'arrow-right'
  | 'to-backlog'
  | 'sort'
  | 'timer'
  | 'pause'
  | 'cloud-off'
  | 'refresh'
  | 'alert'
  | 'volume'
  | 'checklist';

interface Props {
  name: IconName;
  size?: number;
  /** Filled shape (play/pause on the island's buttons) instead of an outline. */
  solid?: boolean;
}

export default function Icon({ name, size = 16, solid }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={solid ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}

const PATHS: Record<IconName, ReactNode> = {
  plus: <path d="M12 5v14M5 12h14" />,
  x: <path d="M18 6 6 18M6 6l12 12" />,
  check: <path d="M20 6 9 17l-5-5" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.3-4.3" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </>
  ),
  moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />,
  palette: (
    <>
      <path d="M12 3a9 9 0 0 0 0 18c1.1 0 1.8-.8 1.8-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8Z" />
      <circle cx="7.5" cy="11.5" r="1" />
      <circle cx="10" cy="7.5" r="1" />
      <circle cx="14.5" cy="7.5" r="1" />
    </>
  ),
  'chevron-left': <path d="m15 18-6-6 6-6" />,
  'chevron-right': <path d="m9 18 6-6-6-6" />,
  'chevron-down': <path d="m6 9 6 6 6-6" />,
  'chevrons-left': <path d="m11 17-5-5 5-5m7 10-5-5 5-5" />,
  'chevrons-right': <path d="m6 17 5-5-5-5m7 10 5-5-5-5" />,
  'chevrons-down-up': <path d="m7 20 5-5 5 5M7 4l5 5 5-5" />,
  'chevrons-up-down': <path d="m7 15 5 5 5-5M7 9l5-5 5 5" />,
  trash: (
    <>
      <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M10 11v6M14 11v6" />
    </>
  ),
  archive: (
    <>
      <rect x="2" y="3" width="20" height="5" rx="1" />
      <path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M8 2v4M16 2v4M3 10h18" />
    </>
  ),
  kanban: <path d="M5 5v14M12 5v8M19 5v11" />,
  'calendar-view': (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M8 2v4M16 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01" />
    </>
  ),
  mensa: <path d="M6 3v6a3 3 0 0 0 6 0V3M9 3v18M17 21V3c-2 1.5-3 4-3 7v3h3" />,
  lock: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </>
  ),
  sliders: (
    <>
      <line x1="21" x2="14" y1="4" y2="4" />
      <line x1="10" x2="3" y1="4" y2="4" />
      <line x1="21" x2="12" y1="12" y2="12" />
      <line x1="8" x2="3" y1="12" y2="12" />
      <line x1="21" x2="16" y1="20" y2="20" />
      <line x1="12" x2="3" y1="20" y2="20" />
      <line x1="14" x2="14" y1="2" y2="6" />
      <line x1="8" x2="8" y1="10" y2="14" />
      <line x1="16" x2="16" y1="18" y2="22" />
    </>
  ),
  history: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5M12 7v5l3 2" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  link: (
    <>
      <path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5" />
      <path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5" />
    </>
  ),
  book: (
    <>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5Z" />
      <path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" />
    </>
  ),
  note: (
    <>
      <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" />
      <path d="M14 3v6h6M8 13h8M8 17h5" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" />
    </>
  ),
  'corner-down-left': <path d="M20 4v7a4 4 0 0 1-4 4H4m5-5-5 5 5 5" />,
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .9-1 1.6M12 17h.01" />
    </>
  ),
  calculator: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01" />
    </>
  ),
  play: <path d="M7 4.5v15l12-7.5-12-7.5Z" />,
  undo: <path d="M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" />,
  'arrow-right': <path d="M5 12h14m-6-6 6 6-6 6" />,
  /** An arrow into the side tray: send to Backlog. */
  'to-backlog': <path d="M20 12H9m5-5-5 5 5 5M4 5v14" />,
  timer: (
    <>
      <circle cx="12" cy="13.5" r="7.5" />
      <path d="M12 13.5V10M10 2.5h4M18.5 6.5 20 5" />
    </>
  ),
  pause: (
    <>
      <rect x="6.7" y="5" width="2.4" height="14" rx="0.6" />
      <rect x="14.9" y="5" width="2.4" height="14" rx="0.6" />
    </>
  ),
  'cloud-off': <path d="M2 2l20 20M5.8 8.3A6 6 0 0 0 7 20h10M21 15.5A4.5 4.5 0 0 0 17.5 9h-.7A7 7 0 0 0 10 4.2" />,
  refresh: <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />,
  alert: <path d="M12 8v5m0 3.5h.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" />,
  // Three waves; the cross (hidden here) is for muted. VolumeSlider shows them by level in CSS.
  volume: (
    <>
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      <path className="vol-w1" d="M14.5 10a3 3 0 0 1 0 4" />
      <path className="vol-w2" d="M17 7.5a6.5 6.5 0 0 1 0 9" />
      <path className="vol-w3" d="M19.5 5a10 10 0 0 1 0 14" />
      <path className="vol-x" opacity="0" d="m15.5 9.5 5 5m0-5-5 5" />
    </>
  ),
  checklist: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
      <path d="m8 12.5 3 3 5-6" />
    </>
  ),
  sort: (
    <>
      <path d="m3 16 4 4 4-4" />
      <path d="M7 20V4" />
      <path d="M11 5h10" />
      <path d="M11 9h7" />
      <path d="M11 13h4" />
    </>
  ),
};
