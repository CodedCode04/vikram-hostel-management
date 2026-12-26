import { useState } from 'react';
import { useGet, useSend } from '../api';
import { Load, PageTitle } from '../components/ui';
import type { Weights } from '../types';
import { useScope } from './Warden';

const TRAITS: [keyof Weights, string, string, string][] = [
  ['sleep', 'Sleep schedule', 'Early', 'Late'], ['workShift', 'Study or work shift', 'Day', 'Night'], ['cleanliness', 'Tidiness', 'Messy', 'Spotless'],
  ['noise', 'Quiet or company', 'Quiet', 'Lively'], ['workHours', 'Daily study hours', '4 hours', '14 hours'], ['sports', 'Sports and hobbies', 'None', 'Many'],
];
interface Persona { name: string; count: number; traits: Record<string, number> }
interface Training { trained: boolean; reason?: string; rows: number; conflicts: number; demoRows: number; aucLearned?: number; aucCurrent?: number; recommended?: boolean; weights?: Record<string, number>; current: Weights }

export default function Matching() {
  const { api } = useScope();
  const query = useGet<{ weights: Weights; source: string }>(api('/matching'));
  return (
    <>
      <PageTitle title="Matching">What counts when two students are compared, and what your own hostel’s history says should count.</PageTitle>
      <Load query={query}>{(d) => <WeightForm key={JSON.stringify(d.weights)} weights={d.weights} source={d.source} />}</Load>
      <Learning />
      <Personas />
    </>
  );
}

function WeightForm({ weights, source }: { weights: Weights; source: string }) {
  const { api } = useScope();
  const send = useSend();
  const [w, setW] = useState(weights);
  const total = Object.values(w).reduce((a, b) => a + b, 0);
  const changed = JSON.stringify(w) !== JSON.stringify(weights);
  return (
    <section className="panel max-w-3xl"><h2>What matters most</h2>
      <p className="mt-1 text-ink-soft">{{ default: 'These are the starting weights.', manual: 'Set by a warden.', learned: 'Learned from this hostel’s own outcomes.' }[source]} Dealbreakers always apply, whatever is set here.</p>
      <div className="mt-5 space-y-3">
        {TRAITS.map(([k, label]) => (
          <label key={k} className="grid grid-cols-[1fr_3.5rem] items-center gap-x-4 sm:grid-cols-[16rem_1fr_3.5rem]"><span className="font-semibold">{label}</span>
            <input type="range" min={0} max={1} step={0.05} value={w[k]} onChange={(e) => setW({ ...w, [k]: Number(e.target.value) })} className="order-last col-span-2 h-8 w-full accent-shutter sm:order-none sm:col-span-1" />
            <span className="text-right tabular-nums">{total ? Math.round((w[k] / total) * 100) : 0}%</span></label>
        ))}
      </div>
      <div className="mt-5 flex gap-3"><button className="btn btn-main" disabled={!changed || !total || send.isPending} onClick={() => send.mutate({ path: api('/matching'), method: 'PUT', body: w, done: 'Weights saved' })}>Save weights</button>{changed && <button className="btn btn-plain" onClick={() => setW(weights)}>Undo</button>}</div>
    </section>
  );
}

/** How often weights rank a conflicting pair above a peaceful one: easier to say than "AUC 0.78". */
const right = (auc?: number) => `${Math.round((auc ?? 0) * 100)} times in 100`;

function Learning() {
  const { api } = useScope();
  const query = useGet<Training>(api('/training'));
  const send = useSend();
  return (
    <section className="mt-14 max-w-3xl"><h2>Learn from what happened</h2>
      <div className="mt-3"><Load query={query}>{(d) => {
        const total = Object.values(d.current).reduce((n, v) => n + v, 0) || 1;
        return (
          <>
            {d.demoRows > 0 && <p className="mb-4 rounded bg-sun-tint p-3"><strong>Demo data.</strong> {d.demoRows} of these {d.rows} outcomes are simulated, so treat the result as an example, not a finding.</p>}
            {!d.trained ? <p>{d.reason}</p> : (
              <>
                <p className="max-w-prose">From {d.rows} pairs of roommates, {d.conflicts} ended in a complaint, a room change or a bad rating. The rest shared for at least two months without trouble. Shown one pair of each kind that it had not seen, the learned weights pick out the trouble {right(d.aucLearned)}. Your current weights manage {right(d.aucCurrent)}.</p>
                <div className="table-wrap mt-5"><table><thead><tr><th>Habit</th><th className="!text-right">Now</th><th className="!text-right">Learned</th><th className="w-2/5"><span className="sr-only">Learned weight as a bar</span></th></tr></thead><tbody>
                  {TRAITS.map(([k, label]) => <tr key={k}><td>{label}</td><td className="text-right tabular-nums">{Math.round((d.current[k] / total) * 100)}%</td><td className="text-right font-semibold tabular-nums">{Math.round(d.weights![k] * 100)}%</td><td className="!align-middle"><span aria-hidden className="block h-3 rounded-r bg-shutter" style={{ width: `${Math.min(100, d.weights![k] * 160)}%` }} /></td></tr>)}
                </tbody></table></div>
                {d.recommended ? <button className="btn btn-main mt-4" disabled={send.isPending} onClick={() => send.mutate({ path: api('/training/apply'), done: 'Now using the learned weights' })}>Use the learned weights</button> : <p className="mt-4">The learned weights are not clearly better than your current ones, so there is nothing to change.</p>}
              </>
            )}
          </>
        );
      }}</Load></div>
    </section>
  );
}

function Personas() {
  const { api } = useScope();
  const query = useGet<{ personas: Persona[]; reason?: string; total: number }>(api('/personas'));
  return (
    <section className="mt-14"><h2>Who lives here</h2>
      <div className="mt-3"><Load query={query}>{(d) => (!d.personas.length ? <p>{d.reason}</p> : (
        <><p className="max-w-prose">{d.total} students fall into {d.personas.length} groups with similar habits. Useful for planning quiet floors.</p>
          <div className="mt-6 grid gap-x-12 gap-y-8 md:grid-cols-2">
            {d.personas.map((p) => (
              <article key={p.name} className="border-t-4 border-wall pt-3"><h3>{p.name}</h3><p className="text-ink-soft">{p.count} students, {Math.round((p.count / d.total) * 100)}%</p>
                <dl className="mt-3 space-y-2">{TRAITS.map(([k, label, lo, hi]) => <div key={k} className="grid grid-cols-[9.5rem_1fr] items-center gap-4" title={`${label}: ${Math.round(p.traits[k] * 100)} on a scale from 0 (${lo}) to 100 (${hi})`}><dt className="text-[0.95rem] leading-tight">{label}</dt><dd><span className="relative block h-3"><span className="absolute inset-x-0 top-[5px] h-px bg-line-strong" /><span className="absolute top-0 h-3 w-3 -translate-x-1/2 rounded-full bg-shutter ring-2 ring-cream" style={{ left: `${p.traits[k] * 100}%` }} /></span><span className="flex justify-between text-[0.95rem] leading-tight text-ink-soft"><span>{lo}</span><span>{hi}</span></span></dd></div>)}</dl>
              </article>
            ))}
          </div></>
      ))}</Load></div>
    </section>
  );
}
