import { Link } from 'react-router-dom';
import type { Hostel } from '../types';
import { Badge, Photo, rupees } from '../components/ui';

export function FreeBeds({ hostel }: { hostel: Hostel }) {
  if (hostel.status === 'closed') return <Badge tone="bad">Closed for repairs</Badge>;
  const { free } = hostel.occupancy;
  return <Badge tone={free === 0 ? 'bad' : free < 10 ? 'wait' : 'good'}>{free === 0 ? 'Full' : `${free} ${free === 1 ? 'bed' : 'beds'} free`}</Badge>;
}

export function HostelRow({ hostel: h }: { hostel: Hostel }) {
  return (
    <article className="relative flex gap-4 border-t border-line py-5 sm:gap-6">
      {h.photos[0]
        ? <Photo src={h.photos[0]} alt="" className="h-28 w-28 shrink-0 rounded sm:w-44" sizes="180px" />
        : <span aria-hidden className="h-28 w-28 shrink-0 rounded bg-wall sm:w-44" />}
      <div className="min-w-0">
        <h3><Link to={`/hostels/${h.slug}`} className="after:absolute after:inset-0 hover:text-shutter">{h.name}</Link></h3>
        {h.nameHi && <p lang="hi" className="font-sign text-[1.1rem] text-ink-soft">{h.nameHi}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1"><FreeBeds hostel={h} /><span>{rupees(h.fees.annual)}{h.fees.annual > 0 && ' a year'}</span></div>
        {h.reservedFor && <p className="mt-1 text-ink-soft">For {h.reservedFor} students</p>}
      </div>
    </article>
  );
}
