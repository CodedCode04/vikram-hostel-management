import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { homeFor, useMe, useSignOut } from '../auth';

const LINKS = [['/hostels', 'Hostels'], ['/mess', 'Mess'], ['/eligibility', 'Eligibility'], ['/notices', 'Notices'], ['/about', 'About'], ['/contact', 'Contact']];

export function SkipLink() {
  return <a href="#main" className="sr-only z-50 bg-white px-4 py-3 focus:not-sr-only focus:absolute">Skip to content</a>;
}

/** The painted board over every hostel porch. */
export function Signboard({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="flex items-center gap-3">
      <img src="/media/crest.webp" alt="" className="h-11 w-11 rounded-full border border-line bg-white object-cover" />
      <span className="font-sign text-[1.35rem] font-semibold leading-[1.05]">University Hostels<span lang="hi" className="block text-[1.05rem] font-medium">विश्वविद्यालय छात्रावास, उज्जैन</span></span>
    </Link>
  );
}

export function PublicLayout() {
  const { me } = useMe();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  const account = me
    ? <Link className="btn btn-main" to={homeFor(me.role)}>{me.role === 'resident' ? 'My hostel' : 'Dashboard'}</Link>
    : <><Link className="btn btn-plain" to="/sign-in">Sign in</Link><Link className="btn btn-main" to="/register">Create account</Link></>;
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <header className="border-b border-line bg-lime">
        <div className="page flex items-center justify-between gap-6 py-3">
          <Signboard />
          <nav aria-label="Main" className="hidden items-center gap-6 lg:flex">
            {LINKS.map(([to, label]) => <NavLink key={to} to={to} className={({ isActive }) => `py-2 font-semibold hover:text-shutter ${isActive ? 'underline decoration-porch decoration-[3px] underline-offset-8' : ''}`}>{label}</NavLink>)}
          </nav>
          <div className="hidden gap-2 lg:flex">{account}</div>
          <button className="btn btn-plain lg:hidden" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>{open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}Menu</button>
        </div>
        {open && (
          <nav id="menu" aria-label="Main" className="page flex flex-col border-t border-line py-3 lg:hidden">
            {LINKS.map(([to, label]) => <NavLink key={to} to={to} className="py-2.5 text-[1.2rem] font-semibold">{label}</NavLink>)}
            <div className="flex flex-wrap gap-2 py-3">{account}</div>
          </nav>
        )}
      </header>
      <main id="main" className="flex-1"><Outlet /></main>
      <footer className="mt-24 bg-shutter-dark text-white">
        <div className="page grid gap-8 py-12 sm:grid-cols-[2fr_1fr_1fr]">
          <div>
            <p lang="hi" className="font-sign text-3xl font-semibold">विश्वविद्यालय छात्रावास</p>
            <p className="mt-2 max-w-sm text-shutter-tint">Hostels of Samrat Vikramaditya University (formerly Vikram University), Dewas Road, Ujjain 456010.</p>
          </div>
          <div><p className="font-semibold">Hostel office</p><p><a className="hover:underline" href="tel:+917342274545">0734 227 4545</a></p><p><a className="hover:underline" href="mailto:hostel@vikramuniv.ac.in">hostel@vikramuniv.ac.in</a></p></div>
          <div><p className="font-semibold">Security, day and night</p><p><a className="hover:underline" href="tel:+917342274500">0734 227 4500</a></p></div>
        </div>
      </footer>
    </div>
  );
}

export interface NavItem { to: string; label: string; count?: number }

export function PortalLayout({ title, subtitle, items, children, back }: { title: string; subtitle?: string; items: NavItem[]; children: ReactNode; back?: ReactNode }) {
  const signOut = useSignOut();
  const go = useNavigate();
  const { pathname } = useLocation();
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    // The phone tab strip is wider than the screen: keep the current tab in it.
    const tab = nav.current?.querySelector<HTMLElement>('[aria-current]');
    if (tab) nav.current!.scrollLeft = tab.offsetLeft - 20;
  }, [pathname]);
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <SkipLink />
      <header className="bg-shutter-dark text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <div className="px-5 pb-3 pt-5">
          {back}
          <p className="text-[1.25rem] font-semibold leading-tight">{title}</p>
          {subtitle && <p className="text-shutter-tint">{subtitle}</p>}
        </div>
        <nav ref={nav} aria-label="Dashboard" className="relative flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:overflow-y-auto">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to} end className={({ isActive }) => `flex shrink-0 items-center justify-between gap-3 whitespace-nowrap rounded px-3 py-2.5 font-semibold ${isActive ? 'bg-white text-shutter-dark' : 'hover:bg-shutter'}`}>
              {i.label}
              {i.count ? <span className="rounded-full bg-wall px-2 text-[0.95rem] leading-snug text-ink">{i.count}<span className="sr-only"> waiting</span></span> : null}
            </NavLink>
          ))}
        </nav>
        <div className="flex gap-5 border-t border-shutter px-6 py-3 lg:py-5">
          <Link to="/" className="hover:underline">Public site</Link>
          <button className="hover:underline" onClick={async () => { await signOut(); go('/'); }}>Sign out</button>
        </div>
      </header>
      <main id="main" className="min-w-0 px-5 py-8 sm:px-8 lg:px-12 lg:py-10"><div className="max-w-6xl">{children}</div></main>
    </div>
  );
}
