import { useState } from 'react';
import { useGet, useSend } from '../api';
import type { Hostel, Notice } from '../types';
import { Masthead } from '../components/Masthead';
import { Badge, Choice, day, Empty, Field, Load, rupees, Unveil } from '../components/ui';

export default function Info({ page }: { page: 'mess' | 'notices' | 'about' | 'contact' }) {
  return { mess: <Mess />, notices: <Notices />, about: <About />, contact: <Contact /> }[page];
}

function Mess() {
  const query = useGet<{ hostels: Hostel[] }>('/public/hostels');
  return (
    <>
      <Masthead title="Mess" tone="bg-lamp" scene="thali">Meal times, monthly fees, and who to call about the food.</Masthead>
      <div className="page space-y-20 py-16 lg:space-y-32 lg:py-24"><Load query={query}>{({ hostels }) => hostels.filter((h) => h.mess?.name && h.status === 'active').map((h, i) => {
        const m = h.mess!;
        return (
          <article key={h.id} className={`grid items-center gap-8 lg:gap-20 ${i % 2 ? 'md:grid-cols-[1fr_1.25fr] md:[&>:first-child]:order-last' : 'md:grid-cols-[1.25fr_1fr]'}`}>
            {m.photos?.[0] ? <Unveil src={m.photos[0]} alt={`Dining hall, ${m.name}`} className="aspect-[4/3] w-full rounded-lg" sizes="(min-width:768px) 50vw, 100vw" /> : <div className="flex aspect-[4/3] items-end rounded-lg bg-wall p-8 text-[clamp(2rem,4.5vw,4rem)] font-bold leading-tight text-porch-dark" lang="hi">{h.nameHi}</div>}
            <div>
              <h2>{m.name}</h2>
              <p className="mt-3 text-[1.2rem]">{m.mealTypes?.join(', ')}</p>
              <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-8 [&_dd]:border-t [&_dd]:border-line [&_dd]:py-2.5 [&_dt]:border-t [&_dt]:border-line [&_dt]:py-2.5">
                {(['breakfast', 'lunch', 'dinner'] as const).map((k) => m.timings?.[k] && <div key={k} className="contents"><dt className="font-semibold capitalize">{k}</dt><dd>{m.timings[k]}</dd></div>)}
                <dt className="font-semibold">Monthly fee</dt><dd>{m.monthlyFee ? rupees(m.monthlyFee) : 'Not announced'}</dd>
                {m.incharge && <><dt className="font-semibold">In charge</dt><dd>{m.incharge}{m.phone && <>, <a className="link" href={`tel:${m.phone}`}>{m.phone}</a></>}</dd></>}
              </dl>
            </div>
          </article>
        );
      })}</Load></div>
    </>
  );
}

const KINDS = { all: 'All', announcement: 'General', admission: 'Admission', mess: 'Mess', payment: 'Fees', event: 'Events', maintenance: 'Repairs' };
function Notices() {
  const query = useGet<{ notices: Notice[] }>('/public/notices');
  const [kind, setKind] = useState('all');
  return (
    <>
      <Masthead title="Notices" tone="bg-shutter-dark text-white" scene="board" />
      <div className="page py-14 lg:py-20"><Load query={query}>{({ notices }) => {
        const kinds = Object.entries(KINDS).filter(([k]) => k === 'all' || notices.some((n) => n.type === k));
        const list = notices.filter((n) => kind === 'all' || n.type === kind);
        if (!notices.length) return <Empty title="No notices yet" />;
        return (
          <>
            <Choice label="Topic" value={kind} onChange={setKind} options={kinds.map(([value, label]) => ({ value, label }))} />
            <ul className="mt-10 border-t-2 border-ink">
              {list.map((n) => (
                <li key={n._id} className="grid gap-x-10 gap-y-3 border-b-2 border-ink py-9 md:grid-cols-[11rem_1fr]">
                  <time dateTime={n.createdAt} className="text-ink-soft">{day(n.createdAt)}</time>
                  <div><h2 className="!text-[clamp(1.8rem,3.4vw,3.2rem)]">{n.title}</h2>{n.important && <div className="mt-3"><Badge tone="bad">Important</Badge></div>}<p className="mt-4 max-w-prose whitespace-pre-line text-[1.2rem]">{n.body}</p></div>
                </li>
              ))}
            </ul>
          </>
        );
      }}</Load></div>
    </>
  );
}

const TRAITS = [
  ['Sleep schedule', '25%'], ['Study or work shift', '21%'], ['Tidiness', '17%'], ['Quiet or company', '17%'], ['Daily study or work hours', '12%'], ['Sports and hobbies', '8%'],
];
function About() {
  return (
    <>
      <Masthead title="How rooms are matched" tone="bg-wall" scene="roommates">Most room fights are about sleep, noise and mess, not character. So that is what we match on.</Masthead>
      <div className="page grid gap-14 py-16 lg:grid-cols-[1fr_26rem] lg:gap-24 lg:py-24">
        <div className="max-w-[44rem] space-y-16 text-[1.2rem] [&_p]:!mt-5">
          <section><h2>Dealbreakers come first</h2><p className="mt-3">You tell us whether you smoke or drink, and separately whether you mind a roommate who does. Two people whose answers clash are never given the same room, by the system or by a warden. If answers change after you move in, the warden is told.</p><p className="mt-3">These answers are fixed once you are approved, so nobody can change theirs to work out yours.</p></section>
          <section><h2>Then we compare habits</h2><p className="mt-3">Each habit is measured from 0 to 1 and the differences are added up by weight. No difference is 100%. Hostels can change the weights, and they can be re-learned from which rooms actually worked out.</p><p className="mt-3">If you write a few lines about yourself, the site may suggest an answer to the question about noise. You can change it, and what you wrote is never scored.</p></section>
          <section><h2>A room is as good as its weakest pair</h2><p className="mt-3">Getting on with one roommate and not the other is still a bad year. In shared rooms we show the lowest score, not the average.</p></section>
          <section><h2>The warden decides</h2><p className="mt-3">Scores come with reasons, such as “similar sleep schedule” or “different standards of tidiness”. A person reads them and makes the final choice. Other students are not shown your smoking and drinking answers, though anyone who appears in your matches is someone you could share with, so they may guess.</p></section>
        </div>
        <aside className="self-start rounded-lg bg-lamp p-7 lg:sticky lg:top-24">
          <h3>What counts, and how much</h3>
          <table className="mt-5 w-full text-left"><caption className="sr-only">Starting weights</caption><tbody>{TRAITS.map(([t, w]) => <tr key={t}><th className="pb-4 font-medium">{t}<span aria-hidden className="mt-1.5 block h-2.5 rounded-sm bg-ink" style={{ width: `calc(${w} * 3.8)` }} /></th><td className="pb-3 text-right align-bottom text-[1.35rem] font-bold leading-none tabular-nums">{w}</td></tr>)}</tbody></table>
        </aside>
      </div>
    </>
  );
}

const OFFICES = [
  { name: 'Hostel administration', phone: '0734 227 4545', tel: '+917342274545', email: 'hostel@vikramuniv.ac.in', where: 'University campus, Dewas Road, Ujjain 456010', when: 'Monday to Friday, 9 AM to 6 PM' },
  { name: 'Student affairs', phone: '0734 227 4546', tel: '+917342274546', email: 'studentaffairs@vikramuniv.ac.in', where: 'Administrative block', when: 'Monday to Saturday, 9 AM to 5 PM' },
  { name: 'Emergency and security', phone: '0734 227 4500', tel: '+917342274500', email: 'emergency@vikramuniv.ac.in', where: 'Security office, main gate', when: 'Day and night' },
];
function Contact() {
  const [sent, setSent] = useState(false);
  const send = useSend(() => setSent(true));
  return (
    <>
      <Masthead title="Talk to the hostel office" tone="bg-wall" scene="phone" />
      <div className="page grid gap-14 py-16 lg:grid-cols-2 lg:gap-24 lg:py-24">
        <div className="self-start border-t-2 border-ink">
          {OFFICES.map((o) => <section key={o.name} className="border-b-2 border-ink py-7"><h2 className="!text-[1.6rem]">{o.name}</h2><p className="mt-2 text-[clamp(1.9rem,3.4vw,3rem)] font-extrabold leading-tight tracking-tight"><a className="hover:text-porch" href={`tel:${o.tel}`}>{o.phone}</a></p><p><a className="link" href={`mailto:${o.email}`}>{o.email}</a></p><p className="text-ink-soft">{o.where}. {o.when}.</p></section>)}
        </div>
        {sent ? <Empty title="Message sent">The hostel office will reply by email or phone. <button className="link" onClick={() => setSent(false)}>Write another</button></Empty> : (
          <form className="panel space-y-4" onSubmit={(e) => { e.preventDefault(); send.mutate({ path: '/public/enquiries', body: Object.fromEntries(new FormData(e.currentTarget)) }); }}>
            <h2>Write to us</h2>
            <Field label="Your name">{(p) => <input {...p} name="name" className="input" required maxLength={80} autoComplete="name" />}</Field>
            <Field label="Email">{(p) => <input {...p} name="email" type="email" className="input" required autoComplete="email" />}</Field>
            <Field label="Phone (optional)">{(p) => <input {...p} name="phone" type="tel" className="input" autoComplete="tel" />}</Field>
            <Field label="About">{(p) => <select {...p} name="topic" className="input">{['Admission', 'Fees', 'Mess', 'Repairs', 'Something else'].map((t) => <option key={t}>{t}</option>)}</select>}</Field>
            <Field label="Message">{(p) => <textarea {...p} name="message" className="input" rows={5} required maxLength={2000} />}</Field>
            <button className="btn btn-main" disabled={send.isPending}>Send message</button>
          </form>
        )}
      </div>
    </>
  );
}
