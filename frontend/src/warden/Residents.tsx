import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useGet, useSend } from '../api';
import { Handover } from '../components/Password';
import { Badge, Choice, day, Empty, Load, PageTitle, Reasons, rupees, Score, seater, Sheet, type Tone } from '../components/ui';
import type { Invoice, Status } from '../types';
import { BILL, BillSheet, NewBill } from './Fees';
import { CheckOutMany, ImportResidents } from './YearEnds';
import { useScope } from './Warden';

interface Row { id: string; name: string; email: string; phone?: string; course?: string; status: Status; room: string | null; roomType: number; hasPartner: boolean; profileDone: boolean; owes: number }
interface Trade { id: string; name: string; room: string; forThem: number | null; forMe: number | null }
interface Option { id: string; number: string; capacity: number; score: number | null; pairs: { name: string; score: number; tags: string[]; cautions: string[] }[] }
interface Detail {
  resident: { id: string; name: string; email: string; phone?: string; course?: string; status: Status; roomType: number; partner: string | null; profileDone: boolean; bio?: string; sports: string[]; dealbreakersOpen: boolean };
  bills: Invoice[]; exchanges: Trade[];
  shared: Option[]; empty: Option[]; history: { room: string; from: string; to?: string; score: number | null; method: string }[];
}
const STATUS: Record<Status, [Tone, string]> = { applicant: ['calm', 'Applied'], seeking_room: ['wait', 'Needs a room'], allocated: ['good', 'Has a room'], inactive: ['calm', 'Left'] };

export default function Residents() {
  const { api } = useScope();
  const query = useGet<{ residents: Row[] }>(api('/residents'));
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState('');
  const [status, setStatus] = useState<'all' | Status>('all');
  const [limit, setLimit] = useState(50);
  const person = params.get('person');
  const [sheet, setSheet] = useState<'import' | 'leave' | null>(null);
  return (
    <>
      <PageTitle title="Residents" aside={<div className="flex flex-wrap gap-2"><button className="btn btn-plain" onClick={() => setSheet('import')}>Add current residents</button><button className="btn btn-plain" onClick={() => setSheet('leave')}>End the year</button></div>} />
      <Load query={query}>{({ residents }) => {
        const q = text.trim().toLowerCase();
        const list = residents.filter((r) => (status === 'all' ? r.status !== 'inactive' : r.status === status) && (!q || `${r.name} ${r.email} ${r.room ?? ''} ${r.course ?? ''}`.toLowerCase().includes(q)));
        return (
          <>
            <div className="mb-5 flex flex-wrap items-end gap-x-8 gap-y-4">
              <Choice label="Show" value={status} onChange={setStatus} options={[{ value: 'all', label: 'Everyone' }, { value: 'seeking_room', label: 'Needs a room' }, { value: 'allocated', label: 'Has a room' }, { value: 'inactive', label: 'Left' }]} />
              <label className="block w-full max-w-xs font-semibold">Find<input type="search" className="input mt-1 font-normal" placeholder="Name, room or course" value={text} onChange={(e) => setText(e.target.value)} /></label>
            </div>
            {!list.length ? <Empty title="Nobody matches" /> : (
              <div className="table-wrap stack"><table><thead><tr><th>Name</th><th>Course</th><th>Room</th><th>Status</th><th>Lifestyle</th><th className="!text-right">Owes</th></tr></thead><tbody>
                {list.slice(0, limit).map((r) => <tr key={r.id}><td><button className="text-left font-semibold underline decoration-line-strong underline-offset-4 hover:text-shutter" onClick={() => setParams({ person: r.id })}>{r.name}</button></td><td data-label="Course">{r.course || '–'}</td><td data-label="Room">{r.room ?? (r.roomType ? `Wants ${seater(r.roomType)}` : 'Any')}</td><td data-label="Status"><Badge tone={STATUS[r.status][0]}>{STATUS[r.status][1]}</Badge></td><td data-label="Lifestyle">{r.profileDone ? 'Done' : 'Missing'}</td><td data-label="Owes" className="text-right tabular-nums">{r.owes ? rupees(r.owes) : '–'}</td></tr>)}
              </tbody></table></div>
            )}
            {list.length > limit && <button className="btn btn-plain mt-4" onClick={() => setLimit(limit + 100)}>Show more ({list.length - limit} left)</button>}
          </>
        );
      }}</Load>
      {sheet === 'import' && <ImportResidents onClose={() => setSheet(null)} />}
      {sheet === 'leave' && query.data && <CheckOutMany people={query.data.residents.filter((r) => r.status === 'allocated')} onClose={() => setSheet(null)} />}
      {person && <Person key={person} id={person} onClose={() => setParams({})} />}
    </>
  );
}

/** Shared with the room-change screen: pick a new room for someone, best match first. */
export function RoomOptions({ shared, empty, onPick, busy }: { shared: Option[]; empty: Option[]; onPick: (o: Option) => void; busy: boolean }) {
  const list = [...shared, ...empty];
  if (!list.length) return <p className="text-ink-soft">No free bed fits this person’s room size and dealbreakers.</p>;
  return (
    <ul className="divide-y divide-line border-y border-line">
      {list.map((o) => (
        <li key={o.id} className="flex items-start justify-between gap-4 py-3">
          <div><div className="flex flex-wrap items-center gap-3"><strong>Room {o.number}</strong>{o.score === null ? <Badge tone="calm">Empty {seater(o.capacity)}</Badge> : <Score value={o.score} />}</div>
            {o.pairs.length > 0 && <><p>with {o.pairs.map((p) => `${p.name}${o.pairs.length > 1 ? ` (${p.score}%)` : ''}`).join(', ')}</p><Reasons tags={o.pairs[0].tags} cautions={o.pairs[0].cautions} /></>}
          </div>
          <button className="btn btn-plain btn-small shrink-0" disabled={busy} onClick={() => onPick(o)}>Give this room</button>
        </li>
      ))}
    </ul>
  );
}

/** Trading beds with someone, for when no better bed is free. */
export function Trades({ list, onPick, busy }: { list: Trade[]; onPick: (t: Trade) => void; busy: boolean }) {
  if (!list.length) return null;
  const fit = (n: number | null) => (n === null ? 'a room alone' : `${n}%`);
  return (
    <section className="mt-8"><h3>Or trade beds with someone</h3><p className="mb-2 text-ink-soft">Works when the hostel is full. Ask them first.</p>
      <ul className="divide-y divide-line border-y border-line">{list.map((t) => (
        <li key={t.id} className="flex items-start justify-between gap-4 py-3"><div><strong>{t.name}</strong>, room {t.room}<p className="text-ink-soft">New match: {fit(t.forMe)} here, {fit(t.forThem)} for {t.name.split(' ')[0]}</p></div>
          <button className="btn btn-plain btn-small shrink-0" disabled={busy} onClick={() => { if (window.confirm(`Trade beds with ${t.name}? Both people move.`)) onPick(t); }}>Trade beds</button></li>
      ))}</ul>
    </section>
  );
}

function Person({ id, onClose }: { id: string; onClose: () => void }) {
  const { api } = useScope();
  const query = useGet<Detail>(api(`/residents/${id}`));
  const send = useSend();
  const reset = useSend<{ password: string }>((d) => setPassword(d.password));
  const [password, setPassword] = useState('');
  const [bill, setBill] = useState<Invoice | 'new' | null>(null);
  const r = query.data?.resident;
  if (password) return <Handover name={r!.name} password={password} onClose={onClose} />;
  if (bill === 'new') return <NewBill person={{ id, name: r!.name }} onClose={() => setBill(null)} />;
  if (bill) return <BillSheet bill={{ ...bill, student: { _id: id, name: r!.name } }} onClose={() => setBill(null)} />;
  return (
    <Sheet title={r?.name ?? 'Resident'} onClose={onClose} wide>
      <Load query={query}>{(d) => (
        <div className="space-y-8">
          <div><Badge tone={STATUS[d.resident.status][0]}>{STATUS[d.resident.status][1]}</Badge>
            <p className="mt-2">{[d.resident.course, seater(d.resident.roomType)].filter(Boolean).join(', ')}</p>
            <p><a className="link" href={`mailto:${d.resident.email}`}>{d.resident.email}</a>{d.resident.phone && <>, <a className="link" href={`tel:${d.resident.phone.replace(/\s/g, '')}`}>{d.resident.phone}</a></>}</p>
            {d.resident.partner && <p className="mt-2 rounded bg-neem-tint p-3">Has agreed to share with {d.resident.partner}.</p>}
            {d.resident.bio && <p className="mt-2">“{d.resident.bio}”</p>}
          </div>
          {(d.resident.status === 'seeking_room' || d.resident.status === 'allocated') && (
            <section><h3 className="mb-2">{d.resident.status === 'allocated' ? 'Move to another room' : 'Best rooms for them'}</h3>
              {d.resident.profileDone ? <RoomOptions shared={d.shared} empty={d.empty.slice(0, 3)} busy={send.isPending} onPick={(o) => send.mutate({ path: api('/assign'), body: { userId: id, roomId: o.id }, done: `${d.resident.name} is now in ${o.number}` })} /> : <p>They haven’t answered the lifestyle questions yet, so no room can be scored.</p>}
              <Trades list={d.exchanges} busy={send.isPending} onPick={(t) => send.mutate({ path: api('/exchange'), body: { userA: id, userB: t.id }, done: `${d.resident.name} and ${t.name} traded beds` })} />
            </section>
          )}
          <section><div className="mb-2 flex items-center justify-between gap-4"><h3>Bills</h3><button className="btn btn-plain btn-small" onClick={() => setBill('new')}>Add a bill</button></div>
            {d.bills.length ? <ul className="divide-y divide-line border-y border-line">{d.bills.map((b) => <li key={b._id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2"><span>{b.title}, {rupees(b.amount)}</span><span className="flex items-center gap-3"><Badge tone={BILL[b.status][0]}>{BILL[b.status][1]}</Badge><button className="link" onClick={() => setBill(b)}>Open</button></span></li>)}</ul> : <p className="text-ink-soft">None.</p>}
          </section>
          {d.history.length > 0 && <section><h3 className="mb-2">Room history</h3><ul>{d.history.map((h) => <li key={h.from + h.room}>Room {h.room}, {day(h.from)} to {h.to ? day(h.to) : 'now'}</li>)}</ul></section>}
          {d.resident.status !== 'inactive' && <section><h3 className="mb-2">Account</h3><div className="flex flex-wrap gap-3">
            <button className="btn btn-plain" disabled={reset.isPending} onClick={() => { if (window.confirm(`Give ${d.resident.name} a new password? Check their ID first. They will be signed out everywhere.`)) reset.mutate({ path: api(`/residents/${id}/reset-password`) }); }}>Give a new password</button>
            {d.resident.profileDone && (d.resident.dealbreakersOpen ? <p className="self-center text-ink-soft">They can correct their smoking and drinking answers once.</p> : <button className="btn btn-plain" disabled={send.isPending} onClick={() => send.mutate({ path: api(`/residents/${id}/reopen-dealbreakers`), done: `${d.resident.name} can correct their answers once` })}>Let them correct dealbreakers</button>)}
          </div></section>}
          {(d.resident.status === 'seeking_room' || d.resident.status === 'allocated') && <button className="btn btn-danger" disabled={send.isPending} onClick={() => { if (window.confirm(`Check ${d.resident.name} out of the hostel? Their bed becomes free.${d.bills.some((b) => b.status === 'due' || b.status === 'submitted') ? ' They still have unpaid bills.' : ''}${d.bills.some((b) => b.kind === 'deposit' && b.status === 'paid') ? ' Their deposit is still to be returned.' : ''}`)) send.mutate({ path: api(`/residents/${id}/vacate`), done: `${d.resident.name} has checked out` }); }}>Check out of hostel</button>}
        </div>
      )}</Load>
    </Sheet>
  );
}
