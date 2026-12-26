import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useGet } from '../api';
import type { HostelDetail } from '../types';
import { Load, Photo, rupees, seater } from '../components/ui';
import { FreeBeds } from './HostelRow';

export default function HostelPage() {
  const { slug } = useParams();
  const query = useGet<{ hostel: HostelDetail }>(`/public/hostels/${slug}`);
  return <div className="page py-10"><Load query={query}>{({ hostel }) => <Detail key={hostel.id} h={hostel} />}</Load></div>;
}

function Detail({ h }: { h: HostelDetail }) {
  const [photo, setPhoto] = useState(0);
  return (
    <>
      <Link to="/hostels" className="link">All hostels</Link>
      <div className="mb-8 mt-4">
        <h1>{h.name}</h1>
        {h.nameHi && <p lang="hi" className="mt-1 font-sign text-3xl text-ink-soft">{h.nameHi}</p>}
      </div>
      <div className="grid gap-10 lg:grid-cols-[1fr_21rem]">
        <div className="min-w-0">
          {h.photos.length > 0 && <Photo eager src={h.photos[photo]} alt={`${h.name}, photo ${photo + 1} of ${h.photos.length}`} className="aspect-[16/10] w-full rounded-lg" sizes="(min-width:1024px) 60vw, 100vw" />}
          {h.photos.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {h.photos.map((p, i) => <button key={p} aria-label={`Show photo ${i + 1}`} aria-pressed={i === photo} onClick={() => setPhoto(i)} className="rounded border-[3px] border-transparent aria-pressed:border-porch"><Photo src={p} alt="" className="h-16 w-20 rounded-sm" sizes="80px" /></button>)}
            </div>
          )}
          {h.description && <p className="mt-8 max-w-prose text-[1.15rem]">{h.description}</p>}
          <div className="mt-10 grid gap-10 sm:grid-cols-2">
            {h.facilities.length > 0 && <section><h2 className="!text-[2rem]">Facilities</h2><ul className="mt-3 list-disc space-y-1 pl-5 marker:text-wall-deep">{h.facilities.map((f) => <li key={f}>{f}</li>)}</ul></section>}
            {h.rules.length > 0 && <section><h2 className="!text-[2rem]">House rules</h2><ul className="mt-3 list-disc space-y-1 pl-5 marker:text-wall-deep">{h.rules.map((f) => <li key={f}>{f}</li>)}</ul></section>}
          </div>
        </div>
        <aside className="space-y-6">
          <div className="panel">
            <FreeBeds hostel={h} />
            <p className="mt-3 font-sign text-4xl font-semibold leading-none">{rupees(h.fees.annual)}</p>
            <p className="text-ink-soft">{h.fees.annual ? 'hostel fee for the year' : 'no hostel fee'}{h.fees.deposit > 0 && `, plus ${rupees(h.fees.deposit)} refundable deposit`}</p>
            {h.occupancy.types.length > 0 && (
              <table className="mt-5 w-full text-left"><caption className="sr-only">Free beds by room size</caption>
                <thead><tr className="border-b border-line text-ink-soft"><th className="py-1 font-semibold">Room</th><th className="py-1 text-right font-semibold">Free beds</th></tr></thead>
                <tbody>{h.occupancy.types.map((t) => <tr key={t.capacity} className="border-b border-line last:border-0"><td className="py-1.5">{seater(t.capacity)}</td><td className="py-1.5 text-right tabular-nums">{h.status === 'closed' ? 'Closed' : `${t.free} of ${t.beds}`}</td></tr>)}</tbody>
              </table>
            )}
            {h.occupancy.promised > 0 && h.status === 'active' && <p className="mt-3 text-ink-soft">{h.occupancy.promised} of these are already promised to approved students.</p>}
            {h.status === 'active' && h.occupancy.free > 0
              ? <Link className="btn btn-main mt-5 w-full" to={`/hostels/${h.slug}/apply`}>Apply for a bed</Link>
              : <p className="mt-5 rounded bg-porch-tint p-3 text-porch">Not taking applications right now.</p>}
            <ul className="mt-4 space-y-1 text-ink-soft">
              {h.reservedFor && <li>Reserved for {h.reservedFor} students.</li>}
              <li>Your home must be more than {h.minDistanceKm} km from campus.</li>
            </ul>
          </div>
          {h.warden?.name && (
            <div className="panel"><h3>Warden</h3><p className="mt-1">{h.warden.name}</p>
              {h.warden.phone && <p><a className="link" href={`tel:${h.warden.phone.replace(/\s/g, '')}`}>{h.warden.phone}</a></p>}
              {h.warden.email && <p className="break-words"><a className="link" href={`mailto:${h.warden.email}`}>{h.warden.email}</a></p>}
            </div>
          )}
          {h.landmarks.length > 0 && <div className="panel"><h3>Nearby</h3><p className="mt-1">{h.landmarks.join(', ')}</p></div>}
        </aside>
      </div>
    </>
  );
}
