import { Link } from 'react-router-dom';
import { useGet } from '../api';
import type { Hostel, Notice } from '../types';
import { day, Load, Photo } from '../components/ui';
import Facade from './Facade';
import { HostelRow } from './HostelRow';

const STEPS = [
  ['Check and apply', 'Answer three questions to see which hostels you qualify for, then apply. You pay only once a bed is yours.'],
  ['Say how you live', 'Sleep, study hours, tidiness, hobbies, and what you will not share a room with. It takes two minutes.'],
  ['See your matches', 'Everyone waiting for a room is scored against you, with the reasons shown. Ask someone to share if you like.'],
  ['Get your room', 'The warden places the whole intake at once, so the last student gets as fair a match as the first.'],
];

export default function Home() {
  const hostels = useGet<{ hostels: Hostel[] }>('/public/hostels');
  const notices = useGet<{ notices: Notice[] }>('/public/notices');
  return (
    <>
      <section className="page pb-10 pt-12 sm:pt-16">
        <h1 className="max-w-4xl">Meet your roommate before you get the key</h1>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
          <p className="max-w-xl text-[1.2rem]">Eight university hostels in Ujjain, one application, and a room chosen by how you actually live.</p>
          <div className="flex flex-wrap gap-3"><Link to="/eligibility" className="btn btn-main">Check if you qualify</Link><Link to="/hostels" className="btn btn-plain">See the hostels</Link></div>
        </div>
      </section>
      <section aria-label="Room matching demo" className="page"><div className="overflow-hidden rounded-lg border border-line"><Facade /></div></section>

      <section className="page mt-24">
        <h2>How you get a room</h2>
        <ol className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="border-t-4 border-wall pt-4">
              <h3>{i + 1}. {title}</h3><p className="mt-2 text-ink-soft">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="page mt-24">
        <div className="flex flex-wrap items-end justify-between gap-4"><h2>The hostels</h2><Link to="/hostels" className="link">Compare all of them</Link></div>
        <div className="mt-6"><Load query={hostels}>{({ hostels: list }) => <div className="grid gap-x-12 lg:grid-cols-2">{list.map((h) => <HostelRow key={h.id} hostel={h} />)}</div>}</Load></div>
      </section>

      <section className="mt-24 bg-wall-tint">
        <div className="page grid items-center gap-10 py-14 lg:grid-cols-2">
          <Photo src="/media/shaligram-tomar-2.webp" alt="Students playing in the courtyard of Shaligram Tomar hostel" className="aspect-[16/10] w-full rounded" sizes="(min-width:1024px) 50vw, 100vw" />
          <div>
            <h2>Latest notices</h2>
            <div className="mt-5"><Load query={notices}>{({ notices: list }) => (
              <ul className="divide-y divide-wall">
                {list.slice(0, 3).map((n) => <li key={n._id} className="py-4"><p className="font-semibold">{n.title}</p><p className="text-ink-soft">{n.body}</p><p className="mt-1 text-[0.95rem] text-ink-soft">{day(n.createdAt)}</p></li>)}
              </ul>
            )}</Load></div>
            <Link to="/notices" className="link mt-2 inline-block">Read all notices</Link>
          </div>
        </div>
      </section>
    </>
  );
}
