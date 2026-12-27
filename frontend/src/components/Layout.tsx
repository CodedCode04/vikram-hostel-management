import { Suspense, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { motion } from 'motion/react';
import { homeFor, useMe, useSignOut } from '../auth';
import { Loading } from './ui';
import { Scene, Window, type SceneName } from './Window';

const LINKS = [['/hostels', 'Hostels'], ['/mess', 'Mess'], ['/eligibility', 'Eligibility'], ['/notices', 'Notices'], ['/about', 'Matching'], ['/contact', 'Contact']];
/** Pages that open on a dark colour, where the header has to be light. */
const DARK = ['/eligibility', '/notices'];

export function SkipLink() {
  return <a href="#main" className="sr-only z-50 bg-white px-4 py-3 focus:not-sr-only focus:fixed">Skip to content</a>;
}

function useSmoothScroll() {
  useEffect(() => {
    if (typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // The wheel glides; touch keeps the phone's own scrolling, and nested lists and dialogs keep theirs.
    const lenis = new Lenis({ autoRaf: true, lerp: 0.11, allowNestedScroll: true, anchors: true });
    return () => lenis.destroy();
  }, []);
}

export function PublicLayout() {
  const { me } = useMe();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [bar, setBar] = useState({ solid: false, hidden: false });
  const toggle = useRef<HTMLButtonElement>(null);
  const underline = useId();
  useSmoothScroll();
  useEffect(() => { setOpen(false); setBar({ solid: false, hidden: false }); }, [pathname]);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 6) return;
      const next = { solid: y > 60, hidden: y > 300 && y > last };
      last = y;
      setBar((b) => (b.solid === next.solid && b.hidden === next.hidden ? b : next));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    if (!open) return;
    document.documentElement.style.overflow = 'hidden';
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); toggle.current?.focus(); } };
    window.addEventListener('keydown', esc);
    return () => { document.documentElement.style.overflow = ''; window.removeEventListener('keydown', esc); };
  }, [open]);

  const light = open || (DARK.includes(pathname) && !bar.solid);
  const account = me
    ? <Link className={`btn ${light ? 'btn-lamp' : 'btn-main'} btn-small`} to={homeFor(me.role)}>{me.role === 'resident' ? 'My hostel' : 'Dashboard'}</Link>
    : <><Link className="px-2 font-semibold underline-offset-4 hover:underline" to="/sign-in">Sign in</Link><Link className={`btn ${light ? 'btn-lamp' : 'btn-main'} btn-small`} to="/register">Create account</Link></>;
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <header className={`fixed inset-x-0 top-0 z-40 transition-[transform,background-color,color] duration-300 focus-within:translate-y-0 ${bar.hidden && !open ? '-translate-y-full' : ''} ${light ? 'text-white' : ''} ${bar.solid && !open ? 'bg-cream' : ''}`}>
        <div className="flex items-center justify-between gap-6 px-5 py-4 sm:px-10 lg:px-[max(2.5rem,2.8vw)]">
          <Link to="/" className="flex items-center gap-3 text-[1.3rem] font-extrabold leading-none [font-stretch:112%]">
            <img src="/media/crest.webp" alt="" className="h-11 w-11 rounded-full bg-white object-cover" />University Hostels
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-7 xl:flex">
            {LINKS.map(([to, label]) => (
              <NavLink key={to} to={to} className="relative py-2 font-semibold">{({ isActive }) => <>{label}{isActive
                ? <motion.span layoutId={underline} className="absolute inset-x-0 bottom-0.5 h-[3px] bg-current" />
                : <span className="absolute inset-x-0 bottom-0.5 h-[3px] origin-left scale-x-0 bg-current transition-transform duration-300 [a:hover>&]:scale-x-100" />}</>}</NavLink>
            ))}
          </nav>
          <div className="hidden items-center gap-4 xl:flex">{account}</div>
          <button ref={toggle} className="relative z-10 flex min-h-[2.75rem] items-center gap-3 font-bold xl:hidden" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>
            {open ? 'Close' : 'Menu'}
            <span aria-hidden className="grid w-7 gap-[7px]"><span className={`h-[3px] bg-current transition-transform duration-300 ${open ? 'translate-y-[5px] rotate-45' : ''}`} /><span className={`h-[3px] bg-current transition-transform duration-300 ${open ? '-translate-y-[5px] -rotate-45' : ''}`} /></span>
          </button>
        </div>
      </header>
      {/* Phone menu: an indigo shutter pulled down over the page. */}
      <div id="menu" inert={!open} className={`no-bar fixed inset-0 z-30 flex flex-col justify-between gap-8 overflow-y-auto bg-shutter-dark px-5 pb-8 pt-24 text-white transition-[transform,visibility] duration-500 [transition-timing-function:cubic-bezier(.6,0,.15,1)] sm:px-10 xl:hidden ${open ? '' : 'invisible -translate-y-full'}`}>
        <nav aria-label="Main menu" className="flex flex-col">
          {LINKS.map(([to, label]) => <NavLink key={to} to={to} className={({ isActive }) => `border-b border-shutter-light py-2.5 text-[clamp(2.2rem,11vw,4rem)] font-bold leading-none tracking-tight transition-[font-stretch,color] duration-300 hover:[font-stretch:125%] ${isActive ? 'text-lamp [font-stretch:125%]' : ''}`}>{label}</NavLink>)}
        </nav>
        <div className="flex flex-wrap items-center gap-4">{account}</div>
      </div>
      <main id="main" tabIndex={-1} className="flex-1">{/* Inside the layout, so the header stays put and keeps focus while a page loads. */}<Suspense fallback={<Loading />}><Outlet /></Suspense></main>
      <Footer />
    </div>
  );
}

const NIGHT: { scene: SceneName; on: boolean }[] = [
  { scene: 'plant', on: false }, { scene: 'reader', on: true }, { scene: 'beds', on: false }, { scene: 'music', on: true }, { scene: 'sleeper', on: true },
  { scene: 'key', on: false }, { scene: 'screen', on: true }, { scene: 'roommates', on: true }, { scene: 'beds', on: false }, { scene: 'thali', on: true },
];
/** The hostel after lights-out: some people are still up. Hover a dark window to wake it. */
function Footer() {
  return (
    <footer className="overflow-hidden bg-shutter-dark text-white">
      <div className="page flex flex-wrap items-end justify-between gap-8 pb-16 pt-24">
        <h2 className="max-w-3xl !text-[clamp(2.6rem,6.5vw,6.5rem)]">One of these windows is yours</h2>
        <Link to="/eligibility" className="btn btn-lamp btn-big">Check if you qualify</Link>
      </div>
      <div aria-hidden className="page grid grid-cols-5 gap-x-6 gap-y-8 lg:grid-cols-10 lg:gap-x-8" style={{ '--frame': '5px' } as CSSProperties}>
        {NIGHT.map((w, i) => <span key={i} className="peek block"><Window open={w.on} lit style={{ '--ajar': 0.7 + (i % 3) * 0.15 } as CSSProperties}><Scene name={w.scene} /></Window></span>)}
      </div>
      <div className="mt-14 bg-night">
        <div className="page grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          <div><p lang="hi" className="text-[1.7rem] font-bold leading-tight">विश्वविद्यालय छात्रावास</p><p className="mt-2 max-w-sm">Hostels of Samrat Vikramaditya University (formerly Vikram University), Dewas Road, Ujjain 456010.</p></div>
          <nav aria-label="Footer" className="columns-2 leading-loose">{LINKS.map(([to, label]) => <Link key={to} to={to} className="block underline-offset-4 hover:underline">{label}</Link>)}</nav>
          <div><p className="font-bold">Hostel office</p><p><a className="underline-offset-4 hover:underline" href="tel:+917342274545">0734 227 4545</a></p><p><a className="underline-offset-4 hover:underline" href="mailto:hostel@vikramuniv.ac.in">hostel@vikramuniv.ac.in</a></p></div>
          <div><p className="font-bold">Security, day and night</p><p><a className="underline-offset-4 hover:underline" href="tel:+917342274500">0734 227 4500</a></p></div>
        </div>
      </div>
    </footer>
  );
}

export interface NavItem { to: string; label: string; count?: number }

export function PortalLayout({ title, subtitle, items, children, back }: { title: string; subtitle?: string; items: NavItem[]; children: ReactNode; back?: ReactNode }) {
  const signOut = useSignOut();
  const go = useNavigate();
  const { pathname } = useLocation();
  const pill = useId();
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    // The phone tab strip is wider than the screen: keep the current tab in it.
    const tab = nav.current?.querySelector<HTMLElement>('[aria-current]');
    if (tab) nav.current!.scrollLeft = tab.offsetLeft - 20;
  }, [pathname]);
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17.5rem_1fr]">
      <SkipLink />
      <header className="bg-shutter text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <div className="flex items-start justify-between gap-4 px-5 pb-4 pt-5 lg:px-7 lg:pb-8 lg:pt-8">
          <div>
            {back}
            <p className="text-[1.45rem] font-extrabold leading-[1.05]">{title}</p>
            {subtitle && <p className="mt-1 text-shutter-tint">{subtitle}</p>}
          </div>
          <div className="flex shrink-0 gap-4 pt-1 lg:hidden"><Link to="/" className="underline underline-offset-4">Site</Link><SignOut run={async () => { await signOut(); go('/'); }} /></div>
        </div>
        <nav ref={nav} aria-label="Dashboard" className="no-bar relative flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:overflow-y-auto lg:px-4">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to} end className={({ isActive }) => `relative flex shrink-0 items-center justify-between gap-3 whitespace-nowrap rounded px-4 py-2.5 font-semibold transition-colors ${isActive ? 'text-ink' : 'hover:bg-shutter-dark'}`}>
              {({ isActive }) => <>
                {isActive && <motion.span layoutId={pill} className="absolute inset-0 rounded bg-lamp" transition={{ type: 'spring', bounce: 0.15, visualDuration: 0.35 }} />}
                <span className="relative">{i.label}</span>
                {i.count ? <span className={`relative rounded-full px-2.5 text-[0.95rem] font-bold leading-snug ${isActive ? 'bg-ink text-white' : 'bg-wall text-ink'}`}>{i.count}<span className="sr-only"> waiting</span></span> : null}
              </>}
            </NavLink>
          ))}
        </nav>
        <div className="hidden gap-5 px-8 py-6 lg:flex">
          <Link to="/" className="underline underline-offset-4">Public site</Link>
          <SignOut run={async () => { await signOut(); go('/'); }} />
        </div>
      </header>
      <main id="main" tabIndex={-1} className="min-w-0 px-5 py-8 sm:px-8 lg:px-14 lg:py-12"><div key={pathname} className="portal-page max-w-6xl">{children}</div></main>
    </div>
  );
}
const SignOut = ({ run }: { run: () => void }) => <button className="underline underline-offset-4" onClick={run}>Sign out</button>;
