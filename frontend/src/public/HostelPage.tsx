import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { useGet } from '../api';
import type { Hostel, HostelDetail } from '../types';
import { Load, Photo, rupees, seater, Sheet, Unveil } from '../components/ui';
import { FreeBeds } from './HostelRow';

export default function HostelPage() {
  const { slug } = useParams();
  const query = useGet<{ hostel: HostelDetail }>(`/public/hostels/${slug}`);
  if (!query.data) return <div className="page pt-32"><Load query={query}>{() => null}</Load></div>;
  return <Detail key={query.data.hostel.id} h={query.data.hostel} />;
}

function Detail({ h }: { h: HostelDetail }) {
  const calm = useReducedMotion();
  const cover = useRef<HTMLDivElement>(null);
  const [photo, setPhoto] = useState<number | null>(null);
  const all = useGet<{ hostels: Hostel[] }>('/public/hostels').data?.hostels ?? [];
  const next = all[(all.findIndex((x) => x.slug === h.slug) + 1) % all.length];
  const { scrollYProgress } = useScroll({ target: cover, offset: ['start end', 'end start'] });
  const drift = useTransform(scrollYProgress, [0, 1], ['-7%', '7%']);
  useEffect(() => { document.title = `${h.name} | University Hostels, Ujjain`; }, [h.name]);
  const taking = h.status === 'active' && h.occupancy.free > 0;
  return (
    <>
      <div className="bg-wall">
        <div className="page pt-32 lg:pt-36">
          <Link to="/hostels" className="link !decoration-porch">All hostels</Link>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-x-10 gap-y-4 pb-10">
            <h1 className="settle max-w-[12ch] !text-[clamp(3rem,9.2vw,9.2rem)] !leading-[0.86] text-porch-dark [font-stretch:100%]">{h.name}</h1>
            {h.nameHi && <p lang="hi" className="text-[clamp(1.6rem,3vw,3rem)] font-bold leading-tight">{h.nameHi}</p>}
          </div>
        </div>
      </div>
      {h.photos.length > 0 && (
        <div ref={cover} className="relative bg-[linear-gradient(theme(colors.wall.DEFAULT)_50%,transparent_50%)]">
          <div className="page overflow-hidden"><div className="overflow-hidden rounded-lg"><motion.div style={calm ? undefined : { y: drift, scale: 1.15 }}><Unveil eager src={h.photos[0]} alt={`${h.name}, seen from outside`} className="aspect-[4/3] w-full sm:aspect-[2/1]" sizes="100vw" /></motion.div></div></div>
        </div>
      )}
      <div className="page grid gap-12 py-14 lg:grid-cols-[1fr_24rem] lg:gap-20 lg:py-20">
        <div className="min-w-0">
          {h.description && <p className="max-w-[46ch] text-[clamp(1.35rem,2vw,1.8rem)] font-medium leading-snug">{h.description}</p>}
          <div className="mt-14 grid gap-12 sm:grid-cols-2">
            {([['Facilities', h.facilities], ['House rules', h.rules]] as const).map(([title, items]) => items.length > 0 && <section key={title}><h2 className="!text-[2.2rem]">{title}</h2><ul className="mt-4 border-t-2 border-ink">{items.map((f) => <li key={f} className="border-b border-line py-2.5">{f}</li>)}</ul></section>)}
          </div>
        </div>
        <aside className="space-y-8 self-start lg:sticky lg:top-24">
          <div className="rounded-lg bg-lamp p-7">
            <FreeBeds hostel={h} />
            <p className="mt-4 text-[3.6rem] font-extrabold leading-none tracking-tight">{rupees(h.fees.annual)}</p>
            <p className="mt-1">{h.fees.annual ? 'hostel fee for the year' : 'to live here'}{h.fees.deposit > 0 && `, plus ${rupees(h.fees.deposit)} refundable deposit`}</p>
            {h.occupancy.types.length > 0 && (
              <table className="mt-5 w-full text-left"><caption className="sr-only">Free beds by room size</caption>
                <thead><tr className="border-b-2 border-ink"><th className="py-1.5 font-semibold">Room</th><th className="py-1.5 text-right font-semibold">Free beds</th></tr></thead>
                <tbody>{h.occupancy.types.map((t) => <tr key={t.capacity} className="border-b border-ink/20 last:border-0"><td className="py-2">{seater(t.capacity)}</td><td className="py-2 text-right tabular-nums">{h.status === 'closed' ? 'Closed' : `${t.free} of ${t.beds}`}</td></tr>)}</tbody>
              </table>
            )}
            {h.occupancy.promised > 0 && h.status === 'active' && <p className="mt-3">{h.occupancy.promised} of these are already promised to approved students.</p>}
            {taking ? <Link className="btn btn-porch btn-big mt-6 w-full" to={`/hostels/${h.slug}/apply`}>Apply for a bed</Link> : <p className="mt-6 rounded bg-white p-4 font-semibold text-porch">Not taking applications right now.</p>}
            <p className="mt-4">{h.reservedFor && `Reserved for ${h.reservedFor} students. `}Your home must be more than {h.minDistanceKm} km from campus.</p>
          </div>
          {h.warden?.name && (
            <div><h3>Warden</h3><p className="mt-1">{h.warden.name}</p>
              {h.warden.phone && <p><a className="link" href={`tel:${h.warden.phone.replace(/\s/g, '')}`}>{h.warden.phone}</a></p>}
              {h.warden.email && <p className="break-words"><a className="link" href={`mailto:${h.warden.email}`}>{h.warden.email}</a></p>}
            </div>
          )}
          {h.landmarks.length > 0 && <div><h3>Nearby</h3><p className="mt-1">{h.landmarks.join(', ')}</p></div>}
        </aside>
      </div>
      {h.photos.length > 1 && (
        <section aria-label="Photos" className="page columns-1 gap-5 pb-24 sm:columns-2 lg:gap-8">
          {h.photos.slice(1).map((p, i) => <button key={p} className="mb-5 block w-full break-inside-avoid lg:mb-8" aria-label={`Enlarge photo ${i + 2} of ${h.photos.length}`} onClick={() => setPhoto(i + 1)}><Unveil src={p} alt="" className="min-h-[14rem] w-full rounded-lg" sizes="(min-width:640px) 45vw, 100vw" /></button>)}
        </section>
      )}
      {next && next.slug !== h.slug && (
        <Link to={`/hostels/${next.slug}`} className="group block bg-porch text-white">
          <span className="page flex flex-wrap items-end justify-between gap-6 py-16 lg:py-24"><span><span className="block text-[1.25rem]">Next door</span><span className="mt-2 block text-[clamp(2.4rem,7vw,7rem)] font-extrabold leading-[0.9] tracking-tight transition-[font-stretch] duration-700 [font-stretch:80%] group-hover:[font-stretch:104%]">{next.name}</span></span></span>
        </Link>
      )}
      {photo !== null && (
        <Sheet title={`Photo ${photo + 1} of ${h.photos.length}`} wide onClose={() => setPhoto(null)}>
          <Photo eager src={h.photos[photo]} alt={`${h.name}, photo ${photo + 1}`} className="max-h-[62dvh] w-full rounded !object-contain" sizes="90vw" />
          <div className="mt-5 flex justify-between"><button className="btn btn-plain" onClick={() => setPhoto((photo + h.photos.length - 1) % h.photos.length)}>Previous</button><button className="btn btn-plain" onClick={() => setPhoto((photo + 1) % h.photos.length)}>Next</button></div>
        </Sheet>
      )}
    </>
  );
}
