import { useId, useMemo, useState, type CSSProperties } from 'react';
import { Scene, Window, type SceneName } from '../components/Window';
import { judge, type Habits } from '../match';

const h = (sleep: number, clean: number, noise: number, smokes = false, okSmoke = smokes): Habits => ({ sleep, clean, noise, smokes, okSmoke });
const ROOMS: { number: string; people: Habits[]; scene: SceneName }[] = [
  { number: '201', people: [h(1, 0.8, 0.2)], scene: 'screen' }, { number: '202', people: [h(0, 1, 0), h(0.1, 0.8, 0.2)], scene: 'reader' }, { number: '203', people: [h(1, 0.1, 1, true)], scene: 'music' },
  { number: '204', people: [h(0.5, 0.7, 0.5)], scene: 'plant' }, { number: '205', people: [h(0.9, 1, 0.1), h(1, 0.8, 0.3, false, true)], scene: 'roommates' }, { number: '206', people: [h(0.1, 0.3, 0.8)], scene: 'thali' },
  { number: '101', people: [h(0.6, 0.2, 0.9), h(0.9, 0.3, 1)], scene: 'music' }, { number: '102', people: [h(0, 0.8, 0.6)], scene: 'plant' }, { number: '103', people: [h(1, 0.3, 0.7, false, true)], scene: 'phone' },
  { number: '104', people: [h(0.8, 0.5, 0)], scene: 'reader' }, { number: '105', people: [h(0.4, 1, 0.9)], scene: 'roommates' }, { number: '106', people: [h(0.3, 0.4, 0.2, true)], scene: 'screen' },
];
const words = (v: number, a: string, b: string) => (v < 0.2 ? a : v > 0.8 ? b : v < 0.45 ? `Mostly ${a.toLowerCase()}` : v > 0.55 ? `Mostly ${b.toLowerCase()}` : 'In between');

/** Two words share one line. Drag the wall and one gives up the room the other takes. */
function Share({ label, left, right, value, onChange, tones }: { label: string; left: string; right: string; value: number; onChange: (v: number) => void; tones: [string, string] }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-semibold">{label}</label>
      <div className="share" style={{ '--v': 1 - value } as CSSProperties}>
        <div aria-hidden className="rooms"><span className={tones[0]} onClick={() => onChange(0)}>{left}</span><span className={tones[1]} onClick={() => onChange(1)}>{right}</span></div>
        <span aria-hidden className="knob" />
        {/* The wall moves away from the word you choose, so the control runs the same way as the wall. */}
        <input id={id} type="range" min={0} max={1} step={0.05} value={1 - value} aria-valuetext={words(value, left, right)} onChange={(e) => onChange(1 - Number(e.target.value))} />
      </div>
    </div>
  );
}

export default function Facade() {
  const [sleep, setSleep] = useState(0.8);
  const [mess, setMess] = useState(0.2);
  const [noise, setNoise] = useState(0.2);
  const [okSmoke, setOkSmoke] = useState(false);
  const rooms = useMemo(() => ROOMS.map((r) => ({ ...r, ...judge(h(sleep, 1 - mess, noise, false, okSmoke), r.people) })), [sleep, mess, noise, okSmoke]);
  const open = rooms.filter((r) => r.score !== null && r.score >= 75);
  const best = open.reduce<(typeof rooms)[number] | null>((b, r) => (!b || r.score! > b.score! ? r : b), null);
  return (
    <>
      <div className="page">
        <div className="grid items-end gap-x-16 gap-y-6 lg:grid-cols-[1.5fr_1fr]">
          <h2 className="!text-[clamp(2.8rem,7.2vw,7rem)]">Move the wall between you</h2>
          <p className="max-w-lg text-[1.25rem]">Roommates fight over sleep, mess and noise. Drag each wall to give your own habit more space, and see which rooms open up.</p>
        </div>
        <form className="mt-12 space-y-6" onSubmit={(e) => e.preventDefault()}>
          <Share label="When you sleep" left="Early bird" right="Night owl" value={sleep} onChange={setSleep} tones={['bg-wall', 'bg-shutter text-white']} />
          <Share label="Your side of the room" left="Spotless" right="Lived in" value={mess} onChange={setMess} tones={['bg-white', 'bg-porch text-white']} />
          <Share label="How you like the room" left="Silent" right="Lively" value={noise} onChange={setNoise} tones={['bg-shutter-dark text-white', 'bg-wall']} />
          <label className="flex w-fit cursor-pointer items-center gap-4 py-2 text-[1.25rem] font-semibold">
            <input type="checkbox" role="switch" className="peer sr-only" checked={okSmoke} onChange={(e) => setOkSmoke(e.target.checked)} />
            <span aria-hidden className="relative h-9 w-16 shrink-0 rounded-full bg-ink/25 transition-colors after:absolute after:left-1 after:top-1 after:h-7 after:w-7 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-shutter peer-checked:after:translate-x-7 peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink" />
            A roommate who smokes is fine
          </label>
        </form>
      </div>
      <div className="mt-14 border-t-[18px] border-porch bg-wall">
        <div className="page pb-12 pt-10">
          <p role="status" className="min-h-[2.2em] text-[clamp(1.5rem,2.6vw,2.4rem)] font-bold leading-[1.1] tracking-tight">
            {best ? <>{open.length} of {rooms.length} rooms suit you. Knock on {best.number} first: {best.score}%.</> : 'No room here suits you. Try giving one wall a push.'}
          </p>
          <ul className="mt-8 grid grid-cols-4 gap-x-5 gap-y-8 sm:grid-cols-6 lg:grid-cols-12" style={{ '--frame': '5px' } as CSSProperties}>
            {rooms.map((r, i) => {
              const on = r.score !== null && r.score >= 75;
              return (
                <li key={r.number}>
                  <Window open={on} lit style={{ '--wait': `${i * 25}ms` } as CSSProperties}><Scene name={r.scene} /></Window>
                  <p className="mt-5 leading-tight"><span className="sr-only">Room {r.number}: </span><strong className="block text-[1.5rem]">{r.score === null ? 'No' : `${r.score}%`}</strong><span className="text-[0.95rem]">{r.why}</span></p>
                </li>
              );
            })}
          </ul>
          <p className="mt-8 max-w-2xl">An example hostel. Yours is scored on more habits, against the people who really live there.</p>
        </div>
      </div>
    </>
  );
}
