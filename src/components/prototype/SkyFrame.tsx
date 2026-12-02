// PROTOTYPE — throwaway, see BoardPrototype.tsx. Lazy chunk: the fonts and
// skyBoard.css only load when a variant is on.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/ibm-plex-mono/400.css';
import './skyBoard.css';
import { SKIES, gradient, inkFor, signed, skyIndexAt } from './skyHours';

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

const pad = (n: number) => String(n).padStart(2, '0');

export default function SkyFrame({ variant, children }: { variant: 'A' | 'B' | 'C'; children: ReactNode }) {
  const now = useClock();
  // A sky can be pinned with ?sky=1..10 to check every ground.
  const pinned = Number(new URLSearchParams(location.search).get('sky'));
  const index = pinned >= 1 && pinned <= 10 ? pinned - 1 : skyIndexAt(now);
  const sky = SKIES[index];
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;

  const ticks = (
    <ol className="sh-ticks" aria-label={`Sky ${index + 1} of 10`}>
      {SKIES.map((s, i) => (
        <li key={s.t} className="sh-tick" aria-current={i === index} title={`${s.t.slice(0, 2)}:${s.t.slice(2)} ${s.name}`} />
      ))}
    </ol>
  );

  if (variant === 'A') {
    // The sky of the hour is the ground; columns and headers take the ink of
    // the stop under them, cards are paper slips on the sky.
    const headInk = inkFor([sky.stops[0]]);
    const boardInk = inkFor(sky.stops);
    return (
      <div
        className={`sky-board sky-board--A on-${boardInk}`}
        style={{ '--sky': gradient(sky) } as CSSProperties}
      >
        <header className={`sky-head on-${headInk}`}>
          <div>
            <p className="sh-index">{pad(index + 1)}/10</p>
            <p className="sh-time">{time}</p>
            <p className="sh-sunline">
              {sky.name.toUpperCase()}  ·  SUN  {signed(sky.sun)}
            </p>
          </div>
          {ticks}
        </header>
        {children}
      </div>
    );
  }

  if (variant === 'B') {
    return (
      <div className="sky-board sky-board--B">
        {children}
        <footer className="sh-foot sky-foot">
          <span>sky_hours</span>
          <span>{time}</span>
          <span>one day, five skies</span>
        </footer>
      </div>
    );
  }

  return (
    <div className="sky-board sky-board--C" style={{ '--sky': gradient(sky) } as CSSProperties}>
      <header className="sky-head sky-head--sheet">
        <p className="sh-index">
          {pad(index + 1)}/10  ·  {time}  ·  {sky.name.toUpperCase()}
        </p>
        {ticks}
      </header>
      {children}
    </div>
  );
}
