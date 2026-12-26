import { useMemo, useState } from 'react';
import { Choice } from '../components/ui';
import { Beds, Window } from '../components/Window';
import { judge, type Habits } from '../match';

const h = (sleep: number, tidy: number, smokes = false, okSmoke = smokes): Habits => ({ sleep, clean: (tidy - 1) / 4, smokes, okSmoke });
const ROOMS: { number: string; people: Habits[]; beds: number }[] = [
  { number: '201', people: [h(1, 4)], beds: 2 }, { number: '202', people: [h(0, 5), h(0, 4)], beds: 3 }, { number: '203', people: [h(1, 1, true)], beds: 2 },
  { number: '204', people: [h(0.5, 4)], beds: 2 }, { number: '205', people: [h(1, 5), h(1, 4, false, true)], beds: 3 }, { number: '206', people: [h(0, 2)], beds: 2 },
  { number: '101', people: [h(0.5, 2), h(1, 2)], beds: 3 }, { number: '102', people: [h(0, 4)], beds: 2 }, { number: '103', people: [h(1, 2, false, true)], beds: 2 },
  { number: '104', people: [h(1, 3)], beds: 2 }, { number: '105', people: [h(0.5, 5)], beds: 2 }, { number: '106', people: [h(0.5, 3, true)], beds: 2 },
];

export default function Facade() {
  const [sleep, setSleep] = useState(1);
  const [tidy, setTidy] = useState(4);
  const [okSmoke, setOkSmoke] = useState(false);
  const rooms = useMemo(() => ROOMS.map((r) => ({ ...r, ...judge(h(sleep, tidy, false, okSmoke), r.people) })), [sleep, tidy, okSmoke]);
  const open = rooms.filter((r) => r.score !== null && r.score >= 75);
  const best = open.reduce<(typeof rooms)[number] | null>((b, r) => (!b || r.score! > b.score! ? r : b), null);

  const row = (from: number) => rooms.slice(from, from + 6).map((r) => {
    const on = r.score !== null && r.score >= 75;
    return (
      <li key={r.number} className="min-w-0 text-center">
        <Window open={on} lit={on}><Beds taken={r.people.length} capacity={r.beds} /></Window>
        <p className="mt-3 text-[0.95rem] font-semibold leading-tight">
          <span className="sr-only">Room {r.number}: </span>{r.score === null ? 'No' : `${r.score}%`}
          <span className="hidden text-[0.95rem] font-normal sm:block">{r.why}</span>
        </p>
      </li>
    );
  });

  return (
    <div className="grid items-stretch lg:grid-cols-[21rem_1fr]">
      <form className="space-y-5 bg-white p-6 sm:p-8" onSubmit={(e) => e.preventDefault()}>
        <h2 className="!text-[2rem]">Which windows open for you?</h2>
        <Choice label="You go to sleep" value={sleep} onChange={setSleep} options={[{ value: 0, label: 'Early' }, { value: 0.5, label: 'In between' }, { value: 1, label: 'Late' }]} />
        <Choice label="Your side of the room is" value={tidy} onChange={setTidy} options={[{ value: 2, label: 'Lived in' }, { value: 4, label: 'Tidy' }, { value: 5, label: 'Spotless' }]} />
        <Choice label="A roommate who smokes" value={okSmoke} onChange={setOkSmoke} options={[{ value: false, label: 'Not for me' }, { value: true, label: 'Is fine' }]} />
        <p aria-live="polite" className="border-t border-line pt-4">
          {best ? <><strong>{open.length} of {rooms.length} rooms suit you.</strong> The best is {best.number} at {best.score}%.</> : <strong>No room here suits you well.</strong>}
        </p>
      </form>
      <div className="relative flex flex-col overflow-hidden bg-wall">
        <div aria-hidden className="h-5 bg-porch" />
        <div className="flex flex-1 flex-col justify-center gap-6 px-5 py-7 sm:px-9">
          <ul aria-label="Upper floor" className="grid grid-cols-6 gap-3 sm:gap-6">{row(0)}</ul>
          <div aria-hidden className="-mx-9 h-2 bg-wall-deep" />
          <ul aria-label="Ground floor" className="grid grid-cols-6 gap-3 sm:gap-6">{row(6)}</ul>
        </div>
        <p className="bg-porch px-5 py-2.5 text-white sm:px-9">An example hostel. Yours is scored on more habits, against the people who really live there.</p>
      </div>
    </div>
  );
}
