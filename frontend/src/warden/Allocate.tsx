import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGet, useSend } from '../api';
import { Load, PageTitle, Reasons, Score, seater } from '../components/ui';
import type { Pair } from '../types';
import { useScope, type OverviewData } from './Warden';

interface Metric { placed: number; unplaced: number; average: number | null; lowest: number | null; below60: number }
interface Metrics { optimised: Metric; greedy: Metric; firstCome: Metric; partnersRequested: number; partnersKept: number; milliseconds: number }
interface Plan {
  metrics: Metrics[]; withoutProfile: number; unplaced: { userId: string; name: string; reason: string }[];
  rooms: { id: string; number: string; capacity: number; score: number | null; existing: string[]; added: { id: string; name: string }[]; pairs: Pair[] }[];
}
interface Outcome { placed: number; skipped: { userId: string; reason: string }[] }
const pct = (n: number | null) => (n === null ? '–' : `${Math.round(n)}%`);

export default function Allocate() {
  const { api, base } = useScope();
  const overview = useGet<OverviewData>(api('/overview'));
  const [plan, setPlan] = useState<Plan | null>(null);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const preview = useSend<Plan>((p) => { setPlan(p); setRemoved(new Set()); setOutcome(null); });
  const commit = useSend<Outcome>((o) => { setOutcome(o); setPlan(null); });
  const chosen = plan?.rooms.filter((r) => !removed.has(r.id)) ?? [];
  const count = chosen.reduce((n, r) => n + r.added.length, 0);

  return (
    <>
      <PageTitle title="Allocate rooms">Places everyone who is waiting in one go, so the last student gets as fair a match as the first. Nothing changes until you confirm.</PageTitle>
      <Load query={overview}>{({ todo, occupancy }) => (
        <div className="flex flex-wrap items-center justify-between gap-5 rounded-lg bg-wall-tint p-6">
          <p className="text-[1.2rem]"><strong>{todo.seeking}</strong> {todo.seeking === 1 ? 'student needs' : 'students need'} a room. <strong>{occupancy.free}</strong> beds are free.{todo.noProfile > 0 && <><br /><span className="text-[1.0625rem]">{todo.noProfile} of them must answer the lifestyle questions first.</span></>}</p>
          <button className="btn btn-main" disabled={preview.isPending || todo.seeking === todo.noProfile} onClick={() => preview.mutate({ path: api('/allocate/preview') })}>{preview.isPending ? 'Working out the best plan…' : plan ? 'Work it out again' : 'Work out the best plan'}</button>
        </div>
      )}</Load>

      {outcome && (
        <section role="status" className="mt-8 rounded-lg bg-neem-tint p-6"><h2>{outcome.placed} students have a room</h2>
          {outcome.skipped.length > 0 && <><p className="mt-2">{outcome.skipped.length} could not be placed because something changed since the plan was made:</p><ul className="mt-1 list-disc pl-5">{outcome.skipped.map((s) => <li key={s.userId}>{s.reason}</li>)}</ul></>}
          <p className="mt-3"><Link className="link" to={`${base}/rooms`}>See the rooms</Link></p>
        </section>
      )}

      {plan && (
        <>
          {plan.metrics.map((m, i) => (
            <section key={i} className="mt-10"><h2>What this plan gains</h2>
              <div className="table-wrap stack mt-4"><table>
                <caption className="sr-only">This plan compared with two simpler ways of filling the same rooms</caption>
                <thead><tr><th>Same students, same beds</th><th>Average match</th><th>Worst match</th><th>Under 60%</th><th>Left without a bed</th></tr></thead>
                <tbody>{([['This plan', m.optimised], ['Best room for each student in turn', m.greedy], ['First come, first served', m.firstCome]] as const).map(([label, x], k) => <tr key={label} className={k === 0 ? 'bg-shutter-tint font-semibold' : ''}><td>{label}</td><td data-label="Average match" className="tabular-nums">{pct(x.average)}</td><td data-label="Worst match" className="tabular-nums">{pct(x.lowest)}</td><td data-label="Under 60%" className="tabular-nums">{x.below60}</td><td data-label="Left without a bed" className="tabular-nums">{x.unplaced}</td></tr>)}</tbody>
              </table></div>
              <p className="mt-2 text-ink-soft">Each student is counted by the roommate they match least. {m.partnersRequested > 0 && `${m.partnersKept} of ${m.partnersRequested} agreed roommate pairs stay together. `}Worked out in {(m.milliseconds / 1000).toFixed(1)} seconds.</p>
            </section>
          ))}
          {plan.unplaced.length > 0 && <section className="mt-10"><h2>Not placed</h2><ul className="mt-3 divide-y divide-line border-y border-line">{plan.unplaced.map((u) => <li key={u.userId} className="py-2.5"><strong>{u.name}</strong>: {u.reason}.</li>)}</ul></section>}
          <section className="mt-10"><h2>The plan, room by room</h2><p className="mt-2 text-ink-soft">Untick a room to leave its new students waiting.</p>
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {plan.rooms.map((r) => {
                const worst = [...r.pairs].sort((a, b) => a.score - b.score)[0];
                return (
                  <li key={r.id} className={`grid gap-x-6 gap-y-2 py-4 md:grid-cols-[10rem_1fr_17rem] ${removed.has(r.id) ? 'opacity-50' : ''}`}>
                    <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 h-5 w-5 accent-shutter" checked={!removed.has(r.id)} onChange={() => setRemoved((s) => { const n = new Set(s); if (!n.delete(r.id)) n.add(r.id); return n; })} /><span><strong>Room {r.number}</strong><br />{seater(r.capacity)}</span></label>
                    <div><p className="font-semibold">{r.added.map((a) => a.name).join(', ')}</p>{r.existing.length > 0 && <p className="text-ink-soft">joining {r.existing.join(', ')}</p>}{r.score !== null && <p className="mt-1"><Score value={r.score} /></p>}</div>
                    {worst ? <Reasons tags={worst.tags} cautions={worst.cautions} /> : <p className="text-ink-soft">{r.capacity === 1 ? 'Single room' : 'On their own for now'}</p>}
                  </li>
                );
              })}
            </ul>
          </section>
          <div className="sticky bottom-0 mt-6 flex flex-wrap items-center gap-4 border-t border-line bg-cream py-4">
            <button className="btn btn-main" disabled={!count || commit.isPending} onClick={() => commit.mutate({ path: api('/allocate/commit'), body: { assignments: chosen.flatMap((r) => r.added.map((a) => ({ userId: a.id, roomId: r.id }))) } })}>{commit.isPending ? 'Giving out rooms…' : `Give ${count} students their rooms`}</button>
            <button className="btn btn-plain" onClick={() => setPlan(null)}>Discard plan</button>
          </div>
        </>
      )}
    </>
  );
}
