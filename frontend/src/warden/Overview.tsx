import { Link } from 'react-router-dom';
import { useGet } from '../api';
import { Badge, Load, PageTitle, Reasons, rupees, Score, seater } from '../components/ui';
import { useScope, type OverviewData } from './Warden';

const TILES = ['bg-porch text-white', 'bg-wall', 'bg-lamp', 'bg-shutter text-white', 'bg-wall-tint'];

export default function Overview() {
  const { api, base } = useScope();
  const query = useGet<OverviewData>(api('/overview'));
  return <Load query={query}>{(d) => {
    const { todo: t, occupancy: o } = d;
    const jobs = [
      [t.applications, t.applications === 1 ? 'application to decide' : 'applications to decide', 'applications'], [t.seeking, t.seeking === 1 ? 'approved student without a room' : 'approved students without a room', 'allocate'], [t.swaps, t.swaps === 1 ? 'room change to decide' : 'room changes to decide', 'requests'],
      [t.tickets, t.tickets === 1 ? 'problem not yet fixed' : 'problems not yet fixed', 'requests'], [t.paymentsToCheck, t.paymentsToCheck === 1 ? 'payment to confirm' : 'payments to confirm', 'fees'],
    ].filter(([n]) => n) as [number, string, string][];
    const max = Math.max(1, ...d.harmony.bands.map((b) => b.rooms));
    return (
      <>
        <PageTitle title={jobs.length ? 'Waiting for you' : 'You’re up to date'} />
        {jobs.length > 0 && <ul className="mb-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">{jobs.map(([n, label, to], i) => (
          <li key={label} className={jobs.length === 5 && i > 2 ? 'lg:col-span-3' : jobs.length === 4 ? 'lg:col-span-3' : jobs.length < 3 ? 'lg:col-span-3' : 'lg:col-span-2'}><Link to={`${base}/${to}`} className={`flex h-full min-h-[9.5rem] flex-col justify-between rounded-lg p-6 transition-transform duration-300 hover:-translate-y-1 ${TILES[i]}`}><span className="text-[4.2rem] font-extrabold leading-[0.8] tracking-tighter">{n}</span><span className="text-[1.15rem] font-semibold leading-tight">{label}</span></Link></li>
        ))}</ul>}
        {d.unpaid > 0 && <p className="mb-14 text-[1.2rem]"><Link className="link" to={`${base}/fees`}>{rupees(d.unpaid)}</Link> in bills is still unpaid.</p>}
        <div className="grid gap-x-14 gap-y-14 lg:grid-cols-2">
          <section><h2>Beds</h2>
            <p className="mt-3"><strong>{o.taken} of {o.beds}</strong> beds are taken. {o.free} are empty{o.promised > 0 && `, ${o.promised} of them promised to approved students`}.</p>
            <div className="mt-4 space-y-3">{o.types.map((x) => (
              <div key={x.capacity} title={`${x.beds - x.free} of ${x.beds} beds not available, ${x.free} free`}><div className="flex justify-between"><span>{seater(x.capacity)}</span><span className="tabular-nums text-ink-soft">{x.free} free</span></div><div className="mt-1.5 h-4 overflow-hidden rounded-sm bg-shutter-tint"><div className="h-full bg-shutter" style={{ width: `${((x.beds - x.free) / x.beds) * 100}%` }} /></div></div>
            ))}</div>
          </section>
          <section aria-labelledby="harmony"><h2 id="harmony">How well rooms fit</h2>
            {d.harmony.average === null ? <p className="mt-3">This appears once rooms are shared.</p> : (
              <><p className="mt-3">Shared rooms by the match score of their weakest pair. The average is <strong>{d.harmony.average}%</strong>.</p>
                <div role="img" aria-label={d.harmony.bands.map((b) => `${b.from} to ${b.to}%: ${b.rooms} rooms`).join('. ')} className="mt-6 grid grid-cols-5 gap-2">
                  {d.harmony.bands.map((b) => <div key={b.from} className="group flex flex-col items-center" title={`${b.rooms} rooms score ${b.from} to ${b.to}%`}><div className="flex h-40 w-full flex-col items-center justify-end border-b border-line-strong"><span className="mb-1 font-semibold">{b.rooms}</span><span className="w-full max-w-[4.5rem] rounded-t bg-shutter transition-colors group-hover:bg-shutter-light" style={{ height: `${(b.rooms / max) * 82}%` }} /></div><span className="mt-1 text-[0.95rem] text-ink-soft">{b.from}–{b.to}%</span></div>)}
                </div></>
            )}
          </section>
          <section><h2>Rooms to keep an eye on</h2>
            {d.watch.length ? <ul className="mt-3 divide-y divide-line border-y border-line">{d.watch.map((r) => { const p = [...r.pairs].sort((a, b) => Number(b.clash) - Number(a.clash) || a.score - b.score)[0]; return <li key={r.id} className="py-3"><div className="flex items-center gap-3"><Link to={`${base}/rooms?room=${r.number}`} className="font-semibold underline underline-offset-4">Room {r.number}</Link><Score value={r.score!} />{r.clash && <Badge tone="bad">Dealbreaker clash</Badge>}</div><p>{p.a} and {p.b}</p><Reasons tags={[]} cautions={p.cautions} /></li>; })}</ul> : <p className="mt-3">No shared rooms yet.</p>}
          </section>
        </div>
      </>
    );
  }}</Load>;
}
