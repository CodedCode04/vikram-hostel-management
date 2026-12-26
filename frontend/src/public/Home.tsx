import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { useGet } from '../api';
import type { Hostel, Notice } from '../types';
import { day, Load, rupees, Unveil } from '../components/ui';
import { BIG, Scene, Window, type SceneName } from '../components/Window';
import Facade from './Facade';
import Hero from './Hero';
import { FreeBeds } from './HostelRow';

const STEPS: { title: string; text: string; scene: SceneName; tone: string; ajar: number }[] = [
  { title: 'Check and apply', text: 'Answer three questions to see which hostels you qualify for, then send two photos: your ID and an address proof. You pay only once a bed is yours.', scene: 'beds', tone: 'bg-wall', ajar: 0.25 },
  { title: 'Say how you live', text: 'Sleep, study hours, tidiness, noise, hobbies, and what you will not share a room with. It takes two minutes.', scene: 'reader', tone: 'bg-shutter-dark text-white', ajar: 0.6 },
  { title: 'See your matches', text: 'Everyone waiting for a room is scored against you, with the reasons shown. Ask someone to share if you like.', scene: 'roommates', tone: 'bg-lamp', ajar: 0.9 },
  { title: 'Get your key', text: 'The warden places the whole intake at once, so the last student gets as fair a match as the first.', scene: 'key', tone: 'bg-porch text-white', ajar: 1 },
];

/** Each step slides over the one before it, and its window stands a little wider open. */
function Steps() {
  return (
    <section aria-labelledby="steps">
      <h2 id="steps" className="page py-20 !text-[clamp(2.8rem,7.2vw,7rem)] sm:py-28">Four steps from here to your key</h2>
      <ol>
        {STEPS.map((s, i) => (
          <li key={s.title} className={`sticky top-0 flex min-h-[100svh] items-center overflow-hidden ${s.tone}`}>
            <div className="page grid items-center gap-10 py-20 md:grid-cols-[1.4fr_1fr] lg:gap-24">
              <div>
                <h3 className="!text-[clamp(3rem,8.5vw,8.5rem)] font-extrabold !leading-[0.86] !tracking-[-0.03em]"><span className="mb-4 block text-[0.42em] [font-stretch:75%]">{i + 1}<span className="sr-only">.</span></span>{s.title}</h3>
                <p className="mt-7 max-w-xl text-[1.25rem] leading-snug lg:text-[1.5rem]">{s.text}</p>
              </div>
              <StepWindow {...s} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
function StepWindow({ scene, ajar }: { scene: SceneName; ajar: number }) {
  const [open, setOpen] = useState(false);
  return <motion.div aria-hidden className="mx-auto w-[min(44vw,15rem)] md:w-[min(26vw,54svh)]" onViewportEnter={() => setOpen(true)} viewport={{ amount: 0.6 }}><Window open={open} lit style={{ ...BIG, '--ajar': ajar } as CSSProperties}><Scene name={scene} /></Window></motion.div>;
}

/** A walk down the hostel road: on a wide screen the page's own scroll carries you sideways. */
function Road({ list }: { list: Hostel[] }) {
  const calm = useReducedMotion();
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const [extra, setExtra] = useState(0);
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 1024px)');
    const measure = () => setExtra(wide.matches && !calm ? Math.max(0, track.current!.scrollWidth - window.innerWidth) : 0);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [calm, list.length]);
  const { scrollYProgress } = useScroll({ target: section, offset: ['start start', 'end end'] });
  const x = useTransform(scrollYProgress, [0, 1], [0, -extra]);
  /** Tabbing to a hostel further along walks you there. */
  const follow = (e: React.FocusEvent<HTMLLIElement>) => {
    if (!extra || !e.target.matches(':focus-visible')) return;
    section.current!.querySelector('.road')!.scrollLeft = 0;
    window.scrollTo(0, section.current!.offsetTop + Math.min(extra, Math.max(0, e.currentTarget.offsetLeft - 80)));
  };
  return (
    <section ref={section} aria-labelledby="road" className="bg-cream" style={extra ? { height: `calc(100vh + ${extra}px)` } : undefined}>
      <div className="flex flex-col justify-center gap-8 overflow-hidden py-20 lg:sticky lg:top-0 lg:h-screen lg:min-h-[40rem] lg:gap-[4vh] lg:py-0 lg:pt-16">
        <div className="page flex flex-wrap items-end justify-between gap-4"><h2 id="road" className="!text-[clamp(2.8rem,6vw,5.5rem)]">Eight hostels, one road</h2><Link to="/hostels" className="link text-[1.2rem]">Compare all of them</Link></div>
        <div className={`road no-bar pb-3 pt-1 ${extra ? 'overflow-hidden' : 'snap-x snap-mandatory overflow-x-auto scroll-px-5'}`}>
          <motion.ul ref={track} style={{ x }} className="flex w-max gap-5 px-5 sm:px-10 lg:gap-10">
            {list.map((h, i) => (
              <li key={h.id} onFocus={follow} className={`w-[82vw] shrink-0 snap-start sm:w-[60vw] lg:w-auto ${i % 2 ? 'lg:pt-[7vh]' : ''}`}>
                <Link to={`/hostels/${h.slug}`} className="group block">
                  {h.photos[0] ? <Unveil src={h.photos[0]} alt="" className="aspect-[4/3] w-full rounded lg:aspect-auto lg:h-[46vh] lg:w-[62vh]" sizes="(min-width:1024px) 62vh, 82vw" /> : <span className="block aspect-[4/3] w-full rounded bg-wall lg:h-[46vh] lg:w-[62vh]" />}
                  <span className="mt-4 flex items-start justify-between gap-6">
                    <span><span className="block text-[1.7rem] font-extrabold leading-none tracking-tight transition-[font-stretch] duration-500 [font-stretch:85%] group-hover:[font-stretch:112%]">{h.name}</span>{h.nameHi && <span lang="hi" className="mt-1.5 block text-[1.15rem] font-bold text-porch">{h.nameHi}</span>}</span>
                    <span className="shrink-0 text-right"><FreeBeds hostel={h} /><span className="mt-1 block font-semibold">{rupees(h.fees.annual)}</span></span>
                  </span>
                </Link>
              </li>
            ))}
          </motion.ul>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const hostels = useGet<{ hostels: Hostel[] }>('/public/hostels');
  const notices = useGet<{ notices: Notice[] }>('/public/notices');
  return (
    <>
      <Hero />
      <section aria-label="Room matching demo" className="relative bg-lamp pt-24 sm:pt-32"><Facade /></section>
      <Steps />
      <Load query={hostels}>{({ hostels: list }) => <Road list={list} />}</Load>
      {!!notices.data?.notices.length && (
        <section className="bg-wall-tint py-20 sm:py-28">
          <div className="page grid gap-12 lg:grid-cols-[1fr_1.3fr] lg:gap-20">
            <div><h2>From the notice board</h2><Unveil src="/media/shaligram-tomar-2.webp" alt="Students playing in the courtyard of Shaligram Tomar hostel" className="mt-8 aspect-[4/3] w-full rounded" sizes="(min-width:1024px) 40vw, 100vw" /></div>
            <div>
              <ul className="border-t-2 border-ink">
                {notices.data.notices.slice(0, 3).map((n) => <li key={n._id} className="border-b-2 border-ink py-7"><p className="text-[1.6rem] font-bold leading-tight tracking-tight">{n.title}</p><p className="mt-2 max-w-prose">{n.body}</p><p className="mt-2 text-ink-soft">{day(n.createdAt)}</p></li>)}
              </ul>
              <Link to="/notices" className="btn btn-plain mt-8">Read all notices</Link>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
