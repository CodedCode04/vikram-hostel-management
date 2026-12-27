import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useLocation, useNavigationType, type Location } from 'react-router-dom';

const isPortal = (p: string) => /^\/(me|warden|admin)(\/|$)/.test(p);
const calm = () => typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const TITLES: Record<string, string> = { hostels: 'Hostels', mess: 'Mess', eligibility: 'Check if you qualify', notices: 'Notices', about: 'How rooms are matched', contact: 'Contact', 'sign-in': 'Sign in', register: 'Create account', me: 'My hostel', warden: 'Warden', admin: 'Chief warden' };
/** Where each history entry was scrolled to, so Back returns to the same place. */
const places = new Map<string, number>();

/**
 * Changes pages behind closed shutters: they shut over the old page, the new one is put in place, they open.
 * Redirects and moves inside a dashboard skip it, because work should not wait for an animation.
 */
export function Stage({ children }: { children: (location: Location) => ReactNode }) {
  const location = useLocation();
  const type = useNavigationType();
  const [shown, setShown] = useState(location);
  const [shut, setShut] = useState(false);
  const first = useRef(true);
  const client = useQueryClient();

  useEffect(() => {
    if (location === shown) return;
    places.set(shown.key, window.scrollY);
    const quick = calm() || location.pathname === shown.pathname || type === 'REPLACE' || (isPortal(location.pathname) && isPortal(shown.pathname));
    if (quick) { setShown(location); setShut(false); return; }
    setShut(true);
    // Use the time the shutters are closed to fetch what is behind them.
    const hostel = location.pathname.match(/^\/hostels\/([\w-]+)$/);
    if (hostel) client.prefetchQuery({ queryKey: [`/public${location.pathname}`], queryFn: () => api(`/public${location.pathname}`) });
    const timer = setTimeout(() => { setShown(location); setShut(false); }, 440);
    return () => clearTimeout(timer);
    // `shown` is compared, not watched: this runs once per navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location]);

  useEffect(() => {
    document.title = `${TITLES[shown.pathname.split('/')[1]] ? `${TITLES[shown.pathname.split('/')[1]]} | ` : ''}University Hostels, Ujjain`;
    if (first.current) { first.current = false; return; }
    const y = type === 'POP' ? places.get(shown.key) ?? 0 : 0;
    window.scrollTo(0, y);
    // Cached pages reach full height a frame later.
    const frame = requestAnimationFrame(() => { if (y) window.scrollTo(0, y); });
    document.getElementById('main')?.focus({ preventScroll: true });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown.pathname]);

  return <>{children(shown)}<div aria-hidden className="gate" data-shut={shut}><span /><span /></div></>;
}
