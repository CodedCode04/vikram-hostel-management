import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useGet, useSend } from '../api';
import { Beds, Window } from '../components/Window';
import { Badge, band, Choice, Empty, Field, Load, PageTitle, Reasons, Score, seater, Sheet } from '../components/ui';
import type { Room } from '../types';
import { useScope } from './Warden';

const SILL = { good: 'bg-neem', wait: 'bg-sun-mark', bad: 'bg-porch', calm: 'bg-line-strong' };
const describe = (r: Room) => `Room ${r.number}, ${r.status === 'maintenance' ? 'under repair' : `${r.occupants.length} of ${r.capacity} beds taken`}${r.score === null ? '' : `, ${r.score}% match`}`;

export default function Rooms() {
  const { api } = useScope();
  const query = useGet<{ rooms: Room[]; hasModel: boolean }>(api('/rooms'));
  const [params, setParams] = useSearchParams();
  const [show, setShow] = useState<'all' | 'free' | 'weak' | 'repair'>('all');
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const pick = (number?: string) => setParams(number ? { room: number } : {}, { replace: true });
  return (
    <>
      <PageTitle title="Rooms" aside={<button className="btn btn-plain" onClick={() => setAdding(true)}>Add a room</button>}>The building, floor by floor. Open shutters have a free bed.</PageTitle>
      <Load query={query}>{({ rooms }) => {
        if (!rooms.length) return <Empty title="No rooms yet">Add the first room to start giving out beds.</Empty>;
        const q = text.trim().toLowerCase();
        const found = (r: Room) => r.number.toLowerCase() === q || r.occupants.some((o) => o.name.toLowerCase().includes(q));
        const match = (r: Room) => (!q || found(r)) && (show === 'all' || (show === 'free' && r.status === 'available' && r.occupants.length < r.capacity) || (show === 'weak' && (r.clash || (r.score !== null && r.score < 55))) || (show === 'repair' && r.status === 'maintenance'));
        const floors = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => b - a);
        const current = rooms.find((r) => r.number === params.get('room'));
        return (
          <>
            <div className="flex flex-wrap items-end gap-x-8 gap-y-4"><Choice label="Highlight" value={show} onChange={setShow} options={[{ value: 'all', label: 'All rooms' }, { value: 'free', label: `Free beds (${rooms.filter((r) => r.status === 'available' && r.occupants.length < r.capacity).length})` }, { value: 'weak', label: `Weak match (${rooms.filter((r) => r.clash || (r.score !== null && r.score < 55)).length})` }, { value: 'repair', label: `Under repair (${rooms.filter((r) => r.status === 'maintenance').length})` }]} />
              <label className="block w-full max-w-xs font-semibold">Find a person or room<input type="search" className="input mt-1 font-normal" value={text} onChange={(e) => setText(e.target.value)} /></label></div>
            {q && <p role="status" className="mt-3">{rooms.filter(found).length ? <>Found in {rooms.filter(found).slice(0, 12).map((r, i) => <span key={r.id}>{i > 0 && ', '}<button className="link" onClick={() => pick(r.number)}>{r.number}</button></span>)}{rooms.filter(found).length > 12 && ` and ${rooms.filter(found).length - 12} more`}.</> : 'Nobody here by that name.'}</p>}
            <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-1 text-[1rem]">
              <li className="font-semibold">Line under each window:</li>
              {([['good', 'strong match, 75% or more'], ['wait', 'fair, 55 to 74%'], ['bad', 'weak, under 55%'], ['calm', 'not shared']] as const).map(([k, t]) => <li key={k} className="flex items-center gap-2"><span aria-hidden className={`h-1.5 w-6 ${SILL[k]}`} />{t}</li>)}
            </ul>
            <div className="mt-6 overflow-hidden rounded-lg border-t-[14px] border-porch bg-wall">
              {floors.map((f) => (
                <section key={f} aria-label={f === 0 ? 'Ground floor' : `Floor ${f}`} className="border-b-8 border-wall-deep px-4 py-5 last:border-b-0 sm:px-6">
                  <h2 className="mb-4 !text-[1.4rem]">{f === 0 ? 'Ground floor' : `Floor ${f}`}</h2>
                  <ul className="grid grid-cols-[repeat(auto-fill,minmax(3.4rem,1fr))] gap-x-5 gap-y-5">
                    {rooms.filter((r) => r.floor === f).map((r) => {
                      const free = r.status === 'available' && r.occupants.length < r.capacity;
                      return (
                        <li key={r.id} className={`transition-opacity ${match(r) ? '' : 'opacity-25'}`}>
                          <button className="block w-full text-center" aria-label={describe(r)} title={describe(r)} onClick={() => pick(r.number)}>
                            <Window open={free} lit={free}><Beds taken={r.occupants.length} capacity={r.capacity} /></Window>
                            <span aria-hidden className={`-mx-1 mt-[14px] block h-1.5 ${SILL[r.clash ? 'bad' : r.score === null ? 'calm' : band(r.score).tone]}`} />
                            <span className="mt-1 block font-semibold leading-tight">{r.number}</span><span aria-hidden className="block text-[0.95rem] leading-tight">{r.status === 'maintenance' ? 'repair' : `${r.occupants.length} of ${r.capacity}`}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
            {current && <RoomSheet key={current.id} room={current} onClose={() => pick()} />}
          </>
        );
      }}</Load>
      {adding && <RoomForm onClose={() => setAdding(false)} />}
    </>
  );
}

function RoomSheet({ room: r, onClose }: { room: Room; onClose: () => void }) {
  const { api, base } = useScope();
  const send = useSend();
  const repair = r.status === 'maintenance';
  const [editing, setEditing] = useState(false);
  const empty = r.occupants.length === 0;
  if (editing) return <RoomForm room={r} onClose={onClose} />;
  return (
    <Sheet title={`Room ${r.number}`} onClose={onClose}>
      <p>{seater(r.capacity)}, {repair ? 'under repair' : `${r.capacity - r.occupants.length} free`}</p>
      <ul className="my-5 divide-y divide-line border-y border-line">
        {r.occupants.map((o) => <li key={o.id} className="flex items-center justify-between gap-4 py-2.5"><span><strong>{o.name}</strong> <span className="text-ink-soft">{o.course}</span></span><Link className="link" to={`${base}/residents?person=${o.id}`}>Open</Link></li>)}
        {!r.occupants.length && <li className="py-3 text-ink-soft">Nobody lives here.</li>}
      </ul>
      {r.unanswered > 0 && <p className="mb-4 rounded bg-sun-tint p-3">{r.unanswered} of them {r.unanswered === 1 ? 'has' : 'have'} not answered the lifestyle questions, so nobody new can be placed here yet.</p>}
      {r.pairs.map((p) => <div key={p.a + p.b} className="mb-4"><div className="flex flex-wrap items-center gap-3"><span className="font-semibold">{p.a} and {p.b}</span><Score value={p.score} />{p.clash && <Badge tone="bad">Dealbreaker clash</Badge>}</div>{p.clash && <p>Someone’s smoking or drinking answers changed after they moved in. Talk to them, or move one of them.</p>}<Reasons tags={p.tags} cautions={p.cautions} />{p.risk != null && <p className="text-ink-soft">Learned chance of conflict: {Math.round(p.risk * 100)}%</p>}</div>)}
      <div className="flex flex-wrap gap-3"><button className="btn btn-plain" onClick={() => setEditing(true)}>Edit room</button>
      <button className="btn btn-plain" disabled={send.isPending || (!repair && r.occupants.length > 0)} onClick={() => send.mutate({ path: api(`/rooms/${r.id}`), method: 'PATCH', body: { status: repair ? 'available' : 'maintenance' }, done: repair ? 'Room reopened' : 'Room closed for repair' })}>{repair ? 'Reopen room' : 'Close for repair'}</button>
      {empty && <button className="btn btn-danger" disabled={send.isPending} onClick={() => { if (window.confirm(`Delete room ${r.number}?`)) send.mutate({ path: api(`/rooms/${r.id}`), method: 'DELETE', done: `Room ${r.number} deleted` }, { onSuccess: onClose }); }}>Delete room</button>}</div>
      {!repair && r.occupants.length > 0 && <p className="mt-2 text-ink-soft">Move everyone out before closing or deleting it.</p>}
    </Sheet>
  );
}

/** Add a room, or correct one: the real building decides the numbers, not the software. */
function RoomForm({ room: r, onClose }: { room?: Room; onClose: () => void }) {
  const { api } = useScope();
  const send = useSend(onClose);
  return (
    <Sheet title={r ? `Edit room ${r.number}` : 'Add a room'} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const body = { number: f.get('number'), floor: Number(f.get('floor')), capacity: Number(f.get('capacity')), ...(!r && { gender: f.get('gender') }) }; send.mutate(r ? { path: api(`/rooms/${r.id}`), method: 'PATCH', body, done: 'Room saved' } : { path: api('/rooms'), body, done: 'Room added' }); }}>
        <Field label="Room number">{(p) => <input {...p} name="number" className="input" required maxLength={12} defaultValue={r?.number} />}</Field>
        <Field label="Floor" hint="0 is the ground floor.">{(p) => <input {...p} name="floor" type="number" min={0} max={30} defaultValue={r?.floor ?? 0} className="input" required />}</Field>
        <Field label="Beds">{(p) => <select {...p} name="capacity" className="input" defaultValue={r?.capacity ?? 2}>{[1, 2, 3, 4].filter((n) => n >= (r?.occupants.length ?? 1)).map((n) => <option key={n}>{n}</option>)}</select>}</Field>
        {!r && <Field label="For" hint="Only matters in a mixed hostel.">{(p) => <select {...p} name="gender" className="input"><option value="male">Boys</option><option value="female">Girls</option></select>}</Field>}
        <button className="btn btn-main" disabled={send.isPending}>{r ? 'Save room' : 'Add room'}</button>
      </form>
    </Sheet>
  );
}
