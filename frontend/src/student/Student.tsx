import type React from 'react';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useGet, useSend } from '../api';
import { Password } from '../components/Password';
import { useMe } from '../auth';
import { PortalLayout } from '../components/Layout';
import { BIG, Scene, Window, type SceneName } from '../components/Window';
import { Badge, day, Empty, Field, Load, PageTitle, Reasons, rupees, Score, type Tone } from '../components/ui';
import type { Answers, Invoice, Notice, Status, Swap, Ticket } from '../types';
import Lifestyle from './Lifestyle';
import Matches from './Matches';

interface Mate { id: string; name: string; course?: string; phone?: string; score: number | null; tags: string[]; cautions: string[]; myRating: number | null }
interface HomeData {
  status: Status; answers: Answers | null; invoices: Invoice[]; tickets: Ticket[]; swaps: Swap[]; notices: Notice[];
  application: { status: string; note?: string; createdAt: string; hostelId: { name: string; slug: string } } | null;
  dealbreakersLocked: boolean;
  room: { number: string; floor: number; capacity: number; mates: Mate[] } | null;
}

export default function Student() {
  const { section = '' } = useParams();
  const { me } = useMe();
  const query = useGet<HomeData>('/resident');
  const due = query.data?.invoices.filter((i) => i.status === 'due').length;
  return (
    <PortalLayout title={me!.name} subtitle={me!.hostel?.name ?? 'No hostel yet'} items={[
      { to: '/me', label: 'Home' }, { to: '/me/lifestyle', label: 'Lifestyle' }, { to: '/me/matches', label: 'Matches' },
      { to: '/me/bills', label: 'Bills', count: due }, { to: '/me/help', label: 'Help' }, { to: '/me/password', label: 'Password' },
    ]}>
      <Load query={query}>{(d) => (
        section === 'lifestyle' ? <Lifestyle answers={d.answers} locked={d.dealbreakersLocked} />
          : section === 'matches' ? <Matches status={d.status} />
            : section === 'bills' ? <Bills invoices={d.invoices} />
              : section === 'help' ? <Help d={d} />
                : section === 'password' ? <Password />
                  : <Home d={d} name={me!.name.split(' ')[0]} />
      )}</Load>
    </PortalLayout>
  );
}

/** The student's own window. It opens a little further with every step towards a room. */
function MyWindow({ scene, ajar, children }: { scene: SceneName; ajar: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOpen(true), 200); return () => clearTimeout(t); }, []);
  return (
    <div className="grid items-center gap-10 rounded-lg bg-wall p-6 sm:grid-cols-[1fr_auto] sm:p-10 [&_h1]:text-porch-dark">
      <div className="[&>div:first-child]:mb-7">{children}</div>
      <div aria-hidden className="hidden w-[min(18vw,13rem)] pb-4 sm:block"><Window open={open} lit style={{ ...BIG, '--ajar': ajar } as CSSProperties}><Scene name={scene} /></Window></div>
    </div>
  );
}

function Home({ d, name }: { d: HomeData; name: string }) {
  const send = useSend();
  const app = d.application;
  let now;
  if (d.room) {
    now = (
      <section>
        <MyWindow scene={d.room.mates.length ? 'roommates' : 'reader'} ajar={1}><PageTitle title={`Room ${d.room.number}`}>{d.room.floor === 0 ? 'Ground floor' : `Floor ${d.room.floor}`}, {d.room.mates.length ? `shared with ${d.room.mates.length === 1 ? 'one person' : `${d.room.mates.length} people`}` : d.room.capacity === 1 ? 'a room of your own' : 'nobody else has moved in yet'}.</PageTitle></MyWindow>
        <ul className="mt-8 divide-y divide-line">
          {d.room.mates.map((m) => (
            <li key={m.id} className="grid gap-x-8 gap-y-4 py-6 md:grid-cols-[1fr_1fr_15rem]">
              <div><div className="flex flex-wrap items-center gap-3"><h3>{m.name}</h3>{m.score !== null && <Score value={m.score} />}</div><p className="text-ink-soft">{m.course}</p>{m.phone && <a className="link" href={`tel:${m.phone.replace(/\s/g, '')}`}>{m.phone}</a>}</div>
              <Reasons tags={m.tags} cautions={m.cautions} />
              <fieldset><legend className="mb-1 font-semibold">How is it going?</legend>
                <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} aria-label={`${n} out of 5`} aria-pressed={m.myRating === n} disabled={send.isPending} onClick={() => send.mutate({ path: '/resident/ratings', body: { userId: m.id, rating: n }, done: 'Rating saved. Only the hostel office can see it.' })} className="h-11 w-11 rounded border-2 border-line-strong bg-white font-bold transition-[transform,background-color] hover:border-ink active:scale-90 aria-pressed:border-shutter aria-pressed:bg-shutter aria-pressed:text-white">{n}</button>)}</div>
                <p className="mt-1 text-[0.95rem] text-ink-soft">1 is awful, 5 is great. Private.</p>
              </fieldset>
            </li>
          ))}
        </ul>
        {!d.answers && <p className="mt-5 rounded bg-sun-tint p-4">You haven’t told us how you live yet. <Link className="link" to="/me/lifestyle">Answer the questions</Link> so the warden can match new roommates to you.</p>}
        <p className="mt-5">Something wrong? <Link className="link" to="/me/help">Report a problem or ask to change rooms</Link></p>
      </section>
    );
  } else if (d.status === 'seeking_room') {
    now = d.answers
      ? <MyWindow scene="beds" ajar={0.7}><PageTitle title={`You’re approved, ${name}`}>The warden will give you a room soon. Meanwhile, look at who you match with.</PageTitle><Link className="btn btn-main" to="/me/matches">See your matches</Link></MyWindow>
      : <MyWindow scene="beds" ajar={0.5}><PageTitle title={`You’re approved, ${name}`}>One thing left: tell us how you live. You can’t be given a room until this is done.</PageTitle><Link className="btn btn-main" to="/me/lifestyle">Answer the questions</Link></MyWindow>;
  } else if (app?.status === 'pending') {
    now = <MyWindow scene="board" ajar={0.3}><PageTitle title="Your application is with the warden">You applied to {app.hostelId.name} on {day(app.createdAt)}. You can fill in your lifestyle answers while you wait.</PageTitle><div className="flex flex-wrap gap-3">{!d.answers && <Link className="btn btn-main" to="/me/lifestyle">Answer the questions</Link>}<button className="btn btn-plain" disabled={send.isPending} onClick={() => { if (window.confirm('Withdraw this application?')) send.mutate({ path: '/resident/application', method: 'DELETE', done: 'Application withdrawn' }); }}>Withdraw application</button></div></MyWindow>;
  } else {
    now = <MyWindow scene="key" ajar={0.2}><PageTitle title={`Welcome, ${name}`}>{app?.status === 'rejected' ? <>{app.hostelId.name} did not accept your application{app.note ? `: ${app.note}` : '.'} You can apply to another hostel.</> : 'You don’t have a hostel yet. Check which ones you qualify for, then apply.'}</PageTitle><div className="flex flex-wrap gap-3"><Link className="btn btn-main" to="/eligibility">Check if you qualify</Link><Link className="btn btn-plain" to="/hostels">See the hostels</Link></div></MyWindow>;
  }
  return (
    <>
      {now}
      {d.notices.length > 0 && <section className="mt-14"><h2>Notices</h2><ul className="mt-3 divide-y divide-line border-y border-line">{d.notices.map((n) => <li key={n._id} className="py-4"><p className="font-semibold">{n.title}</p><p className="max-w-prose">{n.body}</p><p className="text-[0.95rem] text-ink-soft">{day(n.createdAt)}</p></li>)}</ul></section>}
    </>
  );
}

const BILL: Record<Invoice['status'], [Tone, string]> = { due: ['bad', 'To pay'], submitted: ['wait', 'Being checked'], paid: ['good', 'Paid'], cancelled: ['calm', 'Cancelled'], refunded: ['calm', 'Refunded'] };
function Bills({ invoices }: { invoices: Invoice[] }) {
  const send = useSend();
  const owed = invoices.filter((i) => i.status === 'due').reduce((n, i) => n + i.amount, 0);
  return (
    <>
      <PageTitle title="Bills">{owed ? `You have ${rupees(owed)} to pay. Pay at the office or by bank transfer, then enter the reference.` : 'Nothing to pay right now.'}</PageTitle>
      {!invoices.length ? <Empty title="No bills yet" /> : (
        <ul className="divide-y divide-line border-y border-line">
          {invoices.map((i) => (
            <li key={i._id} className="flex flex-wrap items-center justify-between gap-4 py-5">
              <div><p className="font-semibold">{i.title}</p><p className="text-ink-soft">{i.status === 'paid' ? `Paid${i.paidAt ? ` on ${day(i.paidAt)}` : ''}` : i.status === 'due' || i.status === 'submitted' ? `Due by ${day(i.dueOn)}` : ''}{i.paymentRef && i.status !== 'due' && `${i.status === 'cancelled' || i.status === 'refunded' ? 'Reference' : ', reference'} ${i.paymentRef}`}</p>{i.note && <p className={i.status === 'due' ? 'font-semibold text-porch' : ''}>Hostel office: {i.note}</p>}</div>
              <div className="flex flex-wrap items-center gap-4"><span className="text-[1.6rem] font-extrabold tabular-nums tracking-tight">{rupees(i.amount)}</span><Badge tone={BILL[i.status][0]}>{BILL[i.status][1]}</Badge>
                {(i.status === 'due' || i.status === 'submitted') && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send.mutate({ path: `/resident/invoices/${i._id}/pay`, body: Object.fromEntries(new FormData(e.currentTarget)), done: 'Reference sent to the office' }); }}><input name="paymentRef" required maxLength={60} aria-label={`Payment reference for ${i.title}`} placeholder="Payment reference" defaultValue={i.status === 'submitted' ? i.paymentRef : ''} className="input w-44" /><button className={`btn ${i.status === 'due' ? 'btn-main' : 'btn-plain'}`} disabled={send.isPending}>{i.status === 'due' ? 'Send' : 'Correct'}</button></form>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const TICKET: Record<Ticket['status'], [Tone, string]> = { open: ['wait', 'Received'], in_progress: ['calm', 'Being fixed'], resolved: ['good', 'Done'] };
const SWAP: Record<Swap['status'], [Tone, string]> = { pending: ['wait', 'With the warden'], approved: ['good', 'Approved'], declined: ['bad', 'Declined'], cancelled: ['calm', 'Cancelled'] };
function Help({ d }: { d: HomeData }) {
  const send = useSend();
  const [kind, setKind] = useState('maintenance');
  const mates = d.room?.mates ?? [];
  const about = mates.length > 1 && <Field label="About which roommate?">{(p) => <select {...p} name="aboutId" className="input"><option value="">Everyone</option>{mates.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>}</Field>;
  if (d.status !== 'allocated' && d.status !== 'seeking_room') return <><PageTitle title="Help" /><Empty title="This opens once you join a hostel">For questions before that, <Link className="link" to="/contact">write to the hostel office</Link>.</Empty></>;
  const submit = (path: string, done: string) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    send.mutate({ path, body: { ...body, aboutId: body.aboutId || null }, done }, { onSuccess: () => form.reset() });
  };
  return (
    <>
      <PageTitle title="Help">Goes straight to your warden. Roommate problems stay private: your roommate is not told.</PageTitle>
      <div className="grid gap-8 lg:grid-cols-2">
        <form className="panel space-y-4" onSubmit={submit('/resident/tickets', 'Problem reported')}>
          <h2 className="!text-[2rem]">Report a problem</h2>
          <Field label="What kind?">{(p) => <select {...p} name="category" className="input" value={kind} onChange={(e) => setKind(e.target.value)}><option value="maintenance">Something is broken</option><option value="cleaning">Cleaning</option><option value="internet">Internet</option><option value="mess">Mess</option>{mates.length > 0 && <option value="roommate">Trouble with a roommate</option>}<option value="other">Something else</option></select>}</Field>
          {kind === 'roommate' && about}
          <Field label="Short title">{(p) => <input {...p} name="subject" className="input" required maxLength={120} />}</Field>
          <Field label="Details">{(p) => <textarea {...p} name="body" className="input" rows={4} required maxLength={2000} />}</Field>
          <button className="btn btn-main" disabled={send.isPending}>Report problem</button>
        </form>
        {d.room && (
          <form className="panel space-y-4 self-start" onSubmit={submit('/resident/swaps', 'Room change requested')}>
            <h2 className="!text-[2rem]">Ask to change rooms</h2>
            <Field label="Main reason">{(p) => <select {...p} name="reason" className="input"><option value="room">The room itself</option>{mates.length > 0 && <option value="roommate">My roommate and I don’t fit</option>}<option value="medical">Medical</option><option value="other">Something else</option></select>}</Field>
            {about}
            <Field label="Details">{(p) => <textarea {...p} name="details" className="input" rows={4} required maxLength={1000} />}</Field>
            <button className="btn btn-main" disabled={send.isPending || d.swaps.some((s) => s.status === 'pending')}>Ask for a room change</button>
            {d.swaps.some((s) => s.status === 'pending') && <p className="text-ink-soft">Your warden is already looking at one.</p>}
          </form>
        )}
      </div>
      {(d.tickets.length > 0 || d.swaps.length > 0) && (
        <section className="mt-12"><h2>What you’ve asked for</h2>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {d.swaps.map((s) => <li key={s._id} className="flex flex-wrap justify-between gap-3 py-4"><div><p className="font-semibold">Room change from {s.fromRoom}{s.toRoom && ` to ${s.toRoom}`}</p><p className="text-ink-soft">{s.details}</p>{s.note && <p className="mt-1">Warden: {s.note}</p>}</div><span><Badge tone={SWAP[s.status][0]}>{SWAP[s.status][1]}</Badge></span></li>)}
            {d.tickets.map((t) => <li key={t._id} className="flex flex-wrap justify-between gap-3 py-4"><div><p className="font-semibold">{t.subject}</p><p className="text-ink-soft">{t.body}</p>{t.reply && <p className="mt-1">Warden: {t.reply}</p>}</div><span><Badge tone={TICKET[t.status][0]}>{TICKET[t.status][1]}</Badge></span></li>)}
          </ul>
        </section>
      )}
    </>
  );
}
