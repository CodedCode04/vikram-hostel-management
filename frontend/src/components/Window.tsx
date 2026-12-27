import type { CSSProperties, ReactNode } from 'react';

/** Beds seen through the window: a filled pillow for each person, an outline for each free bed. */
export function Beds({ taken, capacity }: { taken: number; capacity: number }) {
  return (
    <span aria-hidden className="absolute inset-x-1 bottom-1.5 flex justify-center gap-[3px]">
      {Array.from({ length: capacity }, (_, i) => <span key={i} className={`h-2.5 max-w-[0.8rem] flex-1 rounded-t-sm border border-ink ${i < taken ? 'bg-ink' : ''}`} />)}
    </span>
  );
}

export function Window({ open, lit, children, style, className = '' }: { open: boolean; lit?: boolean; children?: ReactNode; style?: CSSProperties; className?: string }) {
  return (
    <span className={`window ${className}`} data-open={open} data-lit={lit} style={style}>
      {children}
      <span className="shutter shutter-l" /><span className="shutter shutter-r" />
    </span>
  );
}

/** The look of a full-size window: thicker frame, wider slats. */
export const BIG = { '--frame': 'clamp(8px, 1vw, 16px)', '--slat': 'clamp(9px, 1.1vw, 17px)' } as CSSProperties;

function Person({ x, y = 100, s = 1, skin, top, hair, long, flip }: { x: number; y?: number; s?: number; skin: string; top: string; hair: string; long?: boolean; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      {long && <path d="M-11-43c0-9 5-14 11-14s11 5 11 14v20h-22z" fill={hair} />}
      <path d="M-19 0c0-15 6-23 14-24h10c8 1 14 9 14 24z" fill={top} />
      <path d="M-4.5-32h9v7c0 6-9 6-9 0z" fill={skin} />
      <path d="M-8.5-44c0-6 4-9 8.5-9s8.5 3 8.5 9c0 8-4 13-8.5 13s-8.500-5-8.500-13z" fill={skin} />
      {long ? <path d="M-9.500-40c-1-9 3-16 9.500-16s10.500 7 9.500 16c-2-6-5-8-9-9-3 3-7 4-10 9z" fill={hair} /> : <path d="M-9.300-42c-2-9 3-15 10-15 6 0 10 5 8.600 14-1-4-3-6-5-6.500-4 1.500-9 1-11.600 1.500-1 1.500-1.700 3.500-2 6z" fill={hair} />}
    </g>
  );
}
const K = { neem: '#2c6b35', ink: '#15183a', a: '#8a5236', b: '#6e3f2a', c: '#a86a48', indigo: '#1a237e', porch: '#8b1f41', pink: '#e6acb8', cream: '#fdf6e3', lamp: '#f8d98a', deep: '#e3b04f', wood: '#8d5a35' };
const Glass = ({ x, y }: { x: number; y: number }) => <g transform={`translate(${x} ${y})`}><path d="M0 0h7l-1 9h-5z" fill="#fff" opacity=".55" /><path d="M.500 2.500h6l-.700 6.500h-4.600z" fill="#a2592b" /></g>;

const SCENES = {
  roommates: <>
    <path d="M40 0v13" stroke={K.ink} strokeWidth=".8" /><path d="M33 20c0-5 3-8 7-8s7 3 7 8z" fill={K.porch} /><circle cx="40" cy="21" r="3" fill="#fff" />
    <path d="M5 33h22M53 33h22" stroke={K.wood} strokeWidth="2" /><path d="M8 32V22h3v10zM12 32V20h4v12zM17 32V24h3v8z" fill={K.indigo} /><path d="M21 32l3-9 3 1-3 8z" fill={K.porch} />
    <circle cx="64" cy="26" r="5.500" fill="#fff" stroke={K.ink} strokeWidth="1" /><path d="M64 23v3.200l2 1.300" stroke={K.ink} strokeWidth="1" fill="none" />
    <Person x={20} y={92} skin={K.a} top={K.indigo} hair={K.ink} /><Person x={61} y={92} skin={K.b} top={K.porch} hair="#2a1712" flip />
    <path d="M0 82h80v18H0z" fill={K.wood} /><path d="M0 82h80v2.500H0z" fill="#a87045" /><Glass x={31} y={73.500} /><Glass x={43} y={73.500} />
  </>,
  reader: <>
    <path d="M52 0v16" stroke={K.ink} strokeWidth=".8" /><path d="M43 25c0-6 4-9 9-9s9 3 9 9z" fill={K.indigo} />
    <Person x={36} y={96} s={1.15} skin={K.c} top={K.pink} hair={K.ink} long /><path d="M14 76l21 5v17l-21-5zM56 76l-21 5v17l21-5z" fill="#fff" /><path d="M14 74l21 5 21-5" fill="none" stroke={K.porch} strokeWidth="2.500" />
  </>,
  sleeper: <>
    <path d="M0 0h80v100H0z" fill="#2b3488" /><circle cx="60" cy="20" r="9" fill={K.cream} /><circle cx="56" cy="18" r="8" fill="#2b3488" />
    <path d="M6 58h5v36H6z" fill={K.wood} /><rect x="11" y="66" width="22" height="11" rx="5" fill="#fff" /><circle cx="25" cy="64" r="8" fill={K.a} /><path d="M17 63c0-7 4-10 9-9 4 0 6 3 6 6-6-1-11 0-15 3z" fill={K.ink} /><path d="M28 74c12-12 30-10 52-4v20H28z" fill={K.pink} /><path d="M8 82h72v8H8z" fill={K.wood} />
  </>,
  music: <>
    <path d="M9 14h20v26H9z" fill={K.pink} /><circle cx="19" cy="26" r="6" fill={K.porch} />
    <Person x={42} y={98} s={1.15} skin={K.b} top="#fff" hair={K.ink} /><path d="M32 82L74 52l3 4-41 32z" fill={K.wood} /><path d="M20 80c5-6 11-3 14-1s8 4 4 11-14 9-19 5-4-10 1-15z" fill={K.porch} /><circle cx="29" cy="87" r="3" fill={K.ink} />
  </>,
  screen: <>
    <path d="M0 0h80v100H0z" fill="#4c56b3" /><Person x={40} y={92} s={1.15} skin={K.a} top={K.lamp} hair={K.ink} />
    <path d="M18 66h44v24H18z" fill={K.ink} /><path d="M12 90h56v4H12z" fill="#2c3266" /><circle cx="40" cy="78" r="2.500" fill={K.lamp} />
  </>,
  thali: <>
    <path d="M0 74h80v26H0z" fill={K.porch} /><path d="M12 76c0 9 56 9 56 0z" fill="#cdd0e2" /><ellipse cx="40" cy="75" rx="30" ry="6.500" fill="#f2f3fa" /><ellipse cx="27" cy="74" rx="8" ry="3.500" fill="#e08a2c" /><ellipse cx="46" cy="72.500" rx="9" ry="4.500" fill="#fff" /><ellipse cx="57" cy="76" rx="6" ry="2.500" fill={K.neem} />
    <path d="M28 60c-6-7 6-11 0-19M41 58c-6-7 6-11 0-20M54 60c-6-7 6-11 0-19" stroke="#fff" strokeWidth="2.600" fill="none" strokeLinecap="round" opacity=".8" />
  </>,
  key: <>
    <circle cx="40" cy="18" r="2.500" fill={K.ink} /><path d="M40 18v14" stroke={K.ink} strokeWidth="1.500" /><circle cx="40" cy="42" r="10" fill="none" stroke={K.porch} strokeWidth="5.500" /><path d="M37.200 51h5.600v33h-5.600zM42 70h9v5h-9zM42 78h7v5h-7z" fill={K.porch} />
  </>,
  plant: <>
    <path d="M40 74C36 52 22 46 14 48c2 12 14 18 26 26zM40 74c-2-26 4-40 16-46 4 16-4 34-16 46zM40 74c4-14 14-20 26-20-2 12-14 18-26 20z" fill={K.neem} /><path d="M26 74h28l-4 22H30z" fill={K.porch} /><path d="M24 72h32v6H24z" fill="#a93358" />
  </>,
  beds: <>
    <path d="M12 12h18v22H12z" fill={K.cream} /><path d="M4 56h5v40H4zM71 56h5v40h-5z" fill={K.wood} /><path d="M9 74h62v14H9z" fill={K.indigo} /><rect x="11" y="65" width="18" height="10" rx="4" fill="#fff" /><path d="M9 88h62v4H9z" fill={K.wood} />
  </>,
  board: <>
    <path d="M10 18h60v52H10z" fill={K.wood} /><path d="M14 22h52v44H14z" fill="#d9a36c" /><path d="M19 27h19v24H19z" fill="#fff" /><path d="M42 30h19v14H42z" fill={K.lamp} /><path d="M42 48h15v14H42z" fill={K.pink} /><path d="M22 33h13M22 38h13M22 43h8M45 35h13M45 39h9" stroke={K.ink} strokeWidth="1.500" /><circle cx="28" cy="27" r="2" fill={K.porch} /><circle cx="51" cy="30" r="2" fill={K.porch} /><circle cx="49" cy="48" r="2" fill={K.porch} /><Person x={40} y={106} s={0.9} skin={K.b} top={K.indigo} hair={K.ink} />
  </>,
  phone: <>
    <Person x={38} y={98} s={1.25} skin={K.c} top={K.indigo} hair={K.ink} long /><rect x="51" y="44" width="9" height="19" rx="2.500" transform="rotate(12 55 53)" fill={K.ink} /><path d="M49 62c3-3 8-2 10 1l-5 26-10-4z" fill={K.c} />
  </>,
} as const;
export type SceneName = keyof typeof SCENES;

/** What you see through an open window. Decoration only: the words beside it carry the meaning. */
export const Scene = ({ name }: { name: SceneName }) => <svg aria-hidden className="scene" viewBox="0 0 80 100" preserveAspectRatio="xMidYMax slice">{SCENES[name]}</svg>;
