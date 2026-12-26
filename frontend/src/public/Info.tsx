import { useState } from 'react';
import { useGet, useSend } from '../api';
import type { Hostel, Notice } from '../types';
import { Badge, Choice, day, Empty, Field, Load, PageTitle, Photo, rupees } from '../components/ui';

export default function Info({ page }: { page: 'mess' | 'notices' | 'about' | 'contact' }) {
  return <div className="page py-12">{{ mess: <Mess />, notices: <Notices />, about: <About />, contact: <Contact /> }[page]}</div>;
}

function Mess() {
  const query = useGet<{ hostels: Hostel[] }>('/public/hostels');
  return (
    <>
      <PageTitle title="Mess">Meal times, monthly fees, and who to call about the food.</PageTitle>
      <Load query={query}>{({ hostels }) => hostels.filter((h) => h.mess?.name && h.status === 'active').map((h) => {
        const m = h.mess!;
        return (
          <article key={h.id} className="grid gap-6 border-t border-line py-8 md:grid-cols-[18rem_1fr]">
            {m.photos?.[0] ? <Photo src={m.photos[0]} alt={`Dining hall, ${m.name}`} className="aspect-[4/3] w-full rounded" sizes="(min-width:768px) 18rem, 100vw" /> : <div className="flex aspect-[4/3] items-end rounded bg-wall p-4 font-sign text-2xl font-semibold" lang="hi">{h.nameHi}</div>}
            <div>
              <h2 className="!text-[2rem]">{m.name}</h2>
              <p className="mt-1">{m.mealTypes?.join(', ')}</p>
              <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
                {(['breakfast', 'lunch', 'dinner'] as const).map((k) => m.timings?.[k] && <div key={k} className="contents"><dt className="font-semibold capitalize">{k}</dt><dd>{m.timings[k]}</dd></div>)}
                <dt className="font-semibold">Monthly fee</dt><dd>{m.monthlyFee ? rupees(m.monthlyFee) : 'Not announced'}</dd>
                {m.incharge && <><dt className="font-semibold">In charge</dt><dd>{m.incharge}{m.phone && <>, <a className="link" href={`tel:${m.phone}`}>{m.phone}</a></>}</dd></>}
              </dl>
            </div>
          </article>
        );
      })}</Load>
    </>
  );
}

const KINDS = { all: 'All', announcement: 'General', admission: 'Admission', mess: 'Mess', payment: 'Fees', event: 'Events', maintenance: 'Repairs' };
function Notices() {
  const query = useGet<{ notices: Notice[] }>('/public/notices');
  const [kind, setKind] = useState('all');
  return (
    <>
      <PageTitle title="Notices" />
      <Load query={query}>{({ notices }) => {
        const kinds = Object.entries(KINDS).filter(([k]) => k === 'all' || notices.some((n) => n.type === k));
        const list = notices.filter((n) => kind === 'all' || n.type === kind);
        if (!notices.length) return <Empty title="No notices yet" />;
        return (
          <>
            <Choice label="Topic" value={kind} onChange={setKind} options={kinds.map(([value, label]) => ({ value, label }))} />
            <ul className="mt-8 divide-y divide-line border-y border-line">
              {list.map((n) => (
                <li key={n._id} className="grid gap-x-8 gap-y-2 py-6 sm:grid-cols-[9rem_1fr]">
                  <time dateTime={n.createdAt} className="text-ink-soft">{day(n.createdAt)}</time>
                  <div><h2 className="!text-[1.6rem]">{n.title}</h2>{n.important && <div className="mt-1"><Badge tone="bad">Important</Badge></div>}<p className="mt-2 max-w-prose whitespace-pre-line">{n.body}</p></div>
                </li>
              ))}
            </ul>
          </>
        );
      }}</Load>
    </>
  );
}

const TRAITS = [
  ['Sleep schedule', '25%'], ['Study or work shift', '21%'], ['Tidiness', '17%'], ['Quiet or company', '17%'], ['Daily study or work hours', '12%'], ['Sports and hobbies', '8%'],
];
function About() {
  return (
    <>
      <PageTitle title="How rooms are matched">Most room fights are about sleep, noise and mess, not character. So that is what we match on.</PageTitle>
      <div className="grid gap-12 lg:grid-cols-[1fr_24rem]">
        <div className="max-w-prose space-y-10">
          <section><h2>Dealbreakers come first</h2><p className="mt-3">You tell us whether you smoke or drink, and separately whether you mind a roommate who does. Two people whose answers clash are never given the same room, by the system or by a warden. If answers change after you move in, the warden is told.</p><p className="mt-3">These answers are fixed once you are approved, so nobody can change theirs to work out yours.</p></section>
          <section><h2>Then we compare habits</h2><p className="mt-3">Each habit is measured from 0 to 1 and the differences are added up by weight. No difference is 100%. Hostels can change the weights, and they can be re-learned from which rooms actually worked out.</p><p className="mt-3">If you write a few lines about yourself, the site may suggest an answer to the question about noise. You can change it, and what you wrote is never scored.</p></section>
          <section><h2>A room is as good as its weakest pair</h2><p className="mt-3">Getting on with one roommate and not the other is still a bad year. In shared rooms we show the lowest score, not the average.</p></section>
          <section><h2>The warden decides</h2><p className="mt-3">Scores come with reasons, such as “similar sleep schedule” or “different standards of tidiness”. A person reads them and makes the final choice. Other students are not shown your smoking and drinking answers, though anyone who appears in your matches is someone you could share with, so they may guess.</p></section>
        </div>
        <aside className="self-start rounded-lg bg-wall-tint p-6">
          <h3>Starting weights</h3>
          <table className="mt-3 w-full text-left"><tbody>{TRAITS.map(([t, w]) => <tr key={t} className="border-b border-wall last:border-0"><th className="py-2 font-normal">{t}</th><td className="py-2 text-right font-semibold tabular-nums">{w}</td></tr>)}</tbody></table>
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
      <PageTitle title="Contact the hostel office" />
      <div className="grid gap-12 lg:grid-cols-2">
        <div className="divide-y divide-line border-y border-line self-start">
          {OFFICES.map((o) => <section key={o.name} className="py-5"><h2 className="!text-[1.6rem]">{o.name}</h2><p className="mt-1"><a className="link" href={`tel:${o.tel}`}>{o.phone}</a></p><p><a className="link" href={`mailto:${o.email}`}>{o.email}</a></p><p className="text-ink-soft">{o.where}. {o.when}.</p></section>)}
        </div>
        {sent ? <Empty title="Message sent">The hostel office will reply by email or phone. <button className="link" onClick={() => setSent(false)}>Write another</button></Empty> : (
          <form className="panel space-y-4" onSubmit={(e) => { e.preventDefault(); send.mutate({ path: '/public/enquiries', body: Object.fromEntries(new FormData(e.currentTarget)) }); }}>
            <h2 className="!text-[2rem]">Write to us</h2>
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
