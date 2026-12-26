import { useState } from 'react';
import { useGet, useSend } from '../api';
import { Badge, day, Empty, Field, Load, PageTitle, Sheet, type Tone } from '../components/ui';
import type { Swap, Ticket } from '../types';
import { RoomOptions, Trades } from './Residents';
import { useScope } from './Warden';

const KIND: Record<string, string> = { maintenance: 'Repair', cleaning: 'Cleaning', internet: 'Internet', mess: 'Mess', roommate: 'Roommate trouble', other: 'Other' };
const REASON: Record<string, string> = { roommate: 'Does not fit with roommate', room: 'The room itself', medical: 'Medical', other: 'Other reason' };
const STATE: Record<Ticket['status'], [Tone, string]> = { open: ['wait', 'New'], in_progress: ['calm', 'Being fixed'], resolved: ['good', 'Done'] };

export default function Requests() {
  const { api } = useScope();
  const query = useGet<{ tickets: Ticket[]; swaps: Swap[] }>(api('/requests'));
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [swap, setSwap] = useState<Swap | null>(null);
  return (
    <>
      <PageTitle title="Requests" />
      <Load query={query}>{({ tickets, swaps }) => {
        const waiting = swaps.filter((s) => s.status === 'pending');
        const sorted = [...tickets].sort((a, b) => Number(a.status === 'resolved') - Number(b.status === 'resolved'));
        return (
          <>
            <h2>Room changes</h2>
            {waiting.length ? <ul className="mt-4 divide-y divide-line border-y border-line">{waiting.map((s) => <li key={s.id} className="flex flex-wrap items-start justify-between gap-4 py-5"><div className="max-w-prose"><p><strong>{s.student?.name}</strong>, room {s.fromRoom}</p><p className="text-ink-soft">{REASON[s.reason]}, {day(s.createdAt)}</p><p className="mt-1">{s.details}</p></div><button className="btn btn-main btn-small" onClick={() => setSwap(s)}>Decide</button></li>)}</ul> : <p className="mt-3">None waiting.</p>}
            <h2 className="mt-14">Problems</h2>
            {sorted.length ? <ul className="mt-4 divide-y divide-line border-y border-line">{sorted.map((t) => <li key={t.id} className="flex flex-wrap items-start justify-between gap-4 py-5"><div className="max-w-prose"><div className="flex flex-wrap items-center gap-3"><strong>{t.subject}</strong><Badge tone={STATE[t.status][0]}>{STATE[t.status][1]}</Badge></div><p className="text-ink-soft">{KIND[t.category]}{t.roomNumber && `, room ${t.roomNumber}`}, {t.student?.name}, {day(t.createdAt)}</p><p className="mt-1">{t.body}</p>{t.reply && <p className="mt-1">You replied: {t.reply}</p>}</div><button className="btn btn-plain btn-small" onClick={() => setTicket(t)}>Update</button></li>)}</ul> : <div className="mt-4"><Empty title="No problems reported" /></div>}
          </>
        );
      }}</Load>
      {ticket && <TicketSheet t={ticket} onClose={() => setTicket(null)} />}
      {swap && <SwapSheet s={swap} onClose={() => setSwap(null)} />}
    </>
  );
}

function TicketSheet({ t, onClose }: { t: Ticket; onClose: () => void }) {
  const { api } = useScope();
  const send = useSend(onClose);
  return (
    <Sheet title={t.subject} onClose={onClose}>
      <p className="mb-5">{t.body}</p>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send.mutate({ path: api(`/tickets/${t.id}`), method: 'PATCH', body: Object.fromEntries(new FormData(e.currentTarget)), done: 'Request updated' }); }}>
        <Field label="Status">{(p) => <select {...p} name="status" className="input" defaultValue={t.status}><option value="open">New</option><option value="in_progress">Being fixed</option><option value="resolved">Done</option></select>}</Field>
        <Field label="Reply to the student">{(p) => <textarea {...p} name="reply" className="input" rows={3} maxLength={1000} defaultValue={t.reply} />}</Field>
        <button className="btn btn-main" disabled={send.isPending}>Save</button>
      </form>
    </Sheet>
  );
}

function SwapSheet({ s, onClose }: { s: Swap; onClose: () => void }) {
  const { api } = useScope();
  const send = useSend(onClose);
  const [note, setNote] = useState('');
  const query = useGet<Parameters<typeof RoomOptions>[0] & { exchanges: Parameters<typeof Trades>[0]['list'] }>(api(`/residents/${s.student?._id}`));
  return (
    <Sheet title={`Move ${s.student?.name}?`} onClose={onClose} wide>
      <p>{s.details}</p>
      <div className="my-5"><Field label="Note to the student (optional)">{(p) => <input {...p} className="input" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />}</Field></div>
      <h3 className="mb-2">Better rooms, best first</h3>
      <Load query={query}>{(d) => <><RoomOptions shared={d.shared} empty={d.empty.slice(0, 3)} busy={send.isPending} onPick={(o) => send.mutate({ path: api(`/swaps/${s.id}`), method: 'PATCH', body: { approve: true, roomId: o.id, note }, done: `${s.student?.name} moved to ${o.number}` })} />
        <Trades list={d.exchanges} busy={send.isPending} onPick={(t) => send.mutate({ path: api(`/swaps/${s.id}`), method: 'PATCH', body: { approve: true, exchangeWith: t.id, note }, done: `${s.student?.name} and ${t.name} traded beds` })} /></>}</Load>
      <button className="btn btn-danger mt-6" disabled={send.isPending} onClick={() => send.mutate({ path: api(`/swaps/${s.id}`), method: 'PATCH', body: { approve: false, note }, done: 'Room change declined' })}>Decline request</button>
    </Sheet>
  );
}
