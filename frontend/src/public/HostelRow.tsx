import { Link } from 'react-router-dom';
import type { Hostel } from '../types';
import { Badge, rupees, Unveil } from '../components/ui';

export function FreeBeds({ hostel }: { hostel: Hostel }) {
  if (hostel.status === 'closed') return <Badge tone="bad">Closed for repairs</Badge>;
  const { free } = hostel.occupancy;
  return <Badge tone={free === 0 ? 'bad' : free < 10 ? 'wait' : 'good'}>{free === 0 ? 'Full' : `${free} ${free === 1 ? 'bed' : 'beds'} free`}</Badge>;
}

export function HostelRow({ hostel: h }: { hostel: Hostel }) {
  return (
    <Link to={`/hostels/${h.slug}`} className="group block">
      {h.photos[0] ? <Unveil src={h.photos[0]} alt="" className="aspect-[3/2] w-full rounded-lg" sizes="(min-width:768px) 45vw, 100vw" /> : <span aria-hidden className="block aspect-[3/2] w-full rounded-lg bg-wall" />}
      <span className="mt-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <span>
          <h2 className="!text-[clamp(1.7rem,2.6vw,2.5rem)] transition-[font-stretch] duration-500 [font-stretch:88%] group-hover:[font-stretch:108%]">{h.name}</h2>
          {h.nameHi && <span lang="hi" className="mt-1.5 block text-[1.25rem] font-bold text-porch">{h.nameHi}</span>}
        </span>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:pt-1"><FreeBeds hostel={h} /><span className="font-semibold">{rupees(h.fees.annual)}{h.fees.annual > 0 && ' a year'}</span></span>
      </span>
      {h.reservedFor && <span className="mt-1 block text-ink-soft">For {h.reservedFor} students</span>}
    </Link>
  );
}
