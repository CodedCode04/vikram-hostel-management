import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGet, useSend } from '../api';
import { Badge, band, Empty, Load, PageTitle, Reasons, Score, seater } from '../components/ui';

interface Match { id: string; name: string; course?: string; bio?: string; taken: boolean; score: number; tags: string[]; cautions: string[] }
interface Request { id: string; status: 'pending' | 'accepted'; mine: boolean; person: { _id: string; name: string; course?: string } | null }
interface Data {
  needsProfile?: boolean; partnerId?: string | null; considered?: number; matches: Match[]; requests: Request[];
  rooms: { id: string; number: string; capacity: number; occupied: number; score: number; tags: string[]; cautions: string[] }[];
}

export default function Matches({ status }: { status: string }) {
  const query = useGet<Data>('/resident/matches', status === 'seeking_room' || status === 'allocated');
  const send = useSend();
  const [limit, setLimit] = useState(8);
  const answer = (id: string, action: string, done: string) => send.mutate({ path: `/resident/requests/${id}`, method: 'PATCH', body: { action }, done });
  if (status === 'applicant' || status === 'inactive') return <><PageTitle title="Matches" /><Empty title="Matches open after approval">Once a warden approves your application, everyone else waiting for a room is scored against you here.</Empty></>;
  if (status === 'allocated') return <><PageTitle title="Matches" /><Empty title="You already have a room">To change it, <Link className="link" to="/me/help">ask your warden for a room change</Link>.</Empty></>;
  return (
    <Load query={query}>{(d) => {
      if (d.needsProfile) return <><PageTitle title="Matches" /><Empty title="Tell us how you live first"><Link className="btn btn-main mt-3" to="/me/lifestyle">Answer the questions</Link></Empty></>;
      const agreed = d.requests.find((r) => r.status === 'accepted');
      const pending = d.requests.filter((r) => r.status === 'pending');
      return (
        <>
          <PageTitle title="Your matches">{d.considered} {d.considered === 1 ? 'person' : 'people'} waiting for a room could live with you. Everyone with a clashing dealbreaker is already left out.</PageTitle>
          {agreed?.person && (
            <section className="mb-10 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-lamp p-6">
              <p><strong>You and {agreed.person.name} have agreed to share.</strong> The warden’s allocation will keep you together if it can.</p>
              <button className="btn btn-plain btn-small" disabled={send.isPending} onClick={() => answer(agreed.id, 'cancel', 'Agreement ended')}>End agreement</button>
            </section>
          )}
          {pending.length > 0 && (
            <section className="mb-10"><h2 className="!text-[2rem]">Requests</h2>
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {pending.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <p>{r.mine ? <>You asked <strong>{r.person?.name}</strong></> : <><strong>{r.person?.name}</strong> would like to share with you</>}</p>
                    {r.mine ? <button className="btn btn-plain btn-small" disabled={send.isPending} onClick={() => answer(r.id, 'cancel', 'Request cancelled')}>Cancel request</button>
                      : <span className="flex gap-2"><button className="btn btn-main btn-small" disabled={send.isPending} onClick={() => answer(r.id, 'accept', 'You agreed to share')}>Accept</button><button className="btn btn-plain btn-small" disabled={send.isPending} onClick={() => answer(r.id, 'decline', 'Request declined')}>Decline</button></span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!d.matches.length ? <Empty title="No matches yet">New students are approved every week. Choosing “Any room”, or accepting a wider range of roommates, also helps. <Link className="link" to="/me/lifestyle">Change your answers</Link></Empty> : (
            <ul className="grid gap-4">
              {d.matches.slice(0, limit).map((m) => {
                const asked = pending.some((r) => r.person?._id === m.id);
                return (
                  <li key={m.id} className="grid items-start gap-x-8 gap-y-4 rounded-lg bg-white p-6 sm:grid-cols-[8.5rem_1fr] lg:grid-cols-[8.5rem_1fr_16rem_auto]">
                    <p className={`text-[3.6rem] font-extrabold leading-[0.85] tracking-tighter ${{ good: 'text-neem', wait: 'text-sun', bad: 'text-porch', calm: '' }[band(m.score).tone]}`}>{m.score}<span className="text-[0.5em]">%</span><span className="mt-2 block text-[1rem] font-semibold leading-none tracking-normal">{band(m.score).word} match</span></p>
                    <div><h3 className="!text-[1.6rem]">{m.name}</h3>{m.course && <p className="text-ink-soft">{m.course}</p>}{m.bio && <p className="mt-2 max-w-prose">“{m.bio}”</p>}</div>
                    <Reasons tags={m.tags} cautions={m.cautions} />
                    <div className="lg:min-w-[8.5rem] lg:text-right">{m.taken ? <Badge tone="calm">Has a roommate</Badge> : asked ? <Badge tone="wait">Waiting</Badge> : !agreed && <button className="btn btn-plain btn-small" disabled={send.isPending} onClick={() => send.mutate({ path: '/resident/requests', body: { userId: m.id }, done: `Asked ${m.name}` })}>Ask to share</button>}</div>
                  </li>
                );
              })}
            </ul>
          )}
          {d.matches.length > limit && <button className="btn btn-plain mt-5" onClick={() => setLimit(99)}>Show {d.matches.length - limit} weaker matches</button>}
          {d.rooms.length > 0 && (
            <section className="mt-14"><h2>Rooms with a free bed that suit you</h2><p className="mt-2 text-ink-soft">Scored by the roommate you match least. Tell your warden if one appeals to you.</p>
              <div className="table-wrap stack mt-5"><table><thead><tr><th>Room</th><th>Living there</th><th>Match</th><th>Why</th></tr></thead>
                <tbody>{d.rooms.map((r) => <tr key={r.id}><td className="font-semibold">{r.number}</td><td data-label="Living there">{r.occupied} in a {seater(r.capacity)}</td><td data-label="Match"><Score value={r.score} /></td><td><Reasons tags={r.tags} cautions={r.cautions} /></td></tr>)}</tbody></table></div>
            </section>
          )}
        </>
      );
    }}</Load>
  );
}
