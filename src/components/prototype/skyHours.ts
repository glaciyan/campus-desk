// PROTOTYPE (sky_hours on the board) — throwaway, see BoardPrototype.tsx.
// The ten skies of the sky_hours design system, copied from its tokens.json.

export interface Sky {
  t: string; // HHMM, as in the token name --sky-HHMM
  name: string;
  sun: number; // elevation in whole degrees
  stops: [string, string, string, string]; // 0 / 33 / 67 / 100 %
}

export const SKIES: Sky[] = [
  { t: '0458', name: 'Astronomical Dawn', sun: -18, stops: ['#0B1026', '#1B2350', '#3A3F7A', '#6E5A93'] },
  { t: '0612', name: 'Blue Hour', sun: -6, stops: ['#1E2A5A', '#3E5A9A', '#8FA6CF', '#D7C3D3'] },
  { t: '0647', name: 'First Light', sun: 0, stops: ['#4B5E9C', '#A58CB8', '#F2A7A0', '#FFD3A5'] },
  { t: '0830', name: 'Morning Haze', sun: 18, stops: ['#8FB8E0', '#BFD6EC', '#E8EEF3', '#F7EFE2'] },
  { t: '1204', name: 'High Noon', sun: 62, stops: ['#2D7FD3', '#5FA4E8', '#A9CFF3', '#E9F4FD'] },
  { t: '1540', name: 'Afternoon Gold', sun: 31, stops: ['#6FA3D8', '#B9C9D9', '#EBD7B1', '#F6C58A'] },
  { t: '1755', name: 'Golden Hour', sun: 6, stops: ['#F2C14E', '#F29A4A', '#E8644C', '#A63D55'] },
  { t: '1822', name: 'Sunset Fire', sun: 0, stops: ['#2B1B4A', '#8A2F5E', '#E8554A', '#FFB45E'] },
  { t: '1848', name: 'Dusk Violet', sun: -8, stops: ['#141B3D', '#3D2C6B', '#8C4F8E', '#E58A86'] },
  { t: '2330', name: 'Midnight', sun: -52, stops: ['#04060F', '#0A1024', '#14213F', '#22355E'] },
];

const INK_DAY = '#10131C';
const INK_NIGHT = '#F5F6FA';

function lum(hex: string) {
  return [1, 3, 5]
    .map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    })
    .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
}

function contrast(a: string, b: string) {
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** The ink with the better worst-case contrast over every stop beneath a region. */
export function inkFor(stops: string[]): 'day' | 'night' {
  const d = Math.min(...stops.map((h) => contrast(INK_DAY, h)));
  const n = Math.min(...stops.map((h) => contrast(INK_NIGHT, h)));
  return d >= n ? 'day' : 'night';
}

/** The latest sky at or before the local clock (before 04:58: Midnight). */
export function skyIndexAt(date: Date) {
  const m = date.getHours() * 60 + date.getMinutes();
  let k = SKIES.length - 1;
  SKIES.forEach((s, i) => {
    if (+s.t.slice(0, 2) * 60 + +s.t.slice(2) <= m) k = i;
  });
  return k;
}

export const gradient = (s: Sky) =>
  `linear-gradient(180deg, ${s.stops[0]} 0%, ${s.stops[1]} 33%, ${s.stops[2]} 67%, ${s.stops[3]} 100%)`;

export const signed = (n: number) => `${n >= 0 ? '+' : '-'}${Math.abs(n)}°`;
