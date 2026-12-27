import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useGet, useSend } from '../api';
import type { HostelDetail } from '../types';
import { Choice, Field, Load, PageTitle, rupees, seater } from '../components/ui';

/** Shrinks a phone screenshot in the browser so it uploads quickly on a weak connection. */
async function shrink(file: File): Promise<string> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.8);
}

export default function Apply() {
  const { slug } = useParams();
  const query = useGet<{ hostel: HostelDetail }>(`/public/hostels/${slug}`);
  return <div className="page max-w-3xl pb-24 pt-32"><Load query={query}>{({ hostel }) => <Form h={hostel} />}</Load></div>;
}

function PhotoField({ label, hint, onPick }: { label: string; hint: string; onPick: (data: string | null) => void }) {
  const [state, setState] = useState<'empty' | 'busy' | 'ready' | 'bad'>('empty');
  return (
    <div>
      <Field label={label} hint={hint}>{(p) => (
        <input {...p} type="file" accept="image/*" className="block w-full file:mr-4 file:min-h-[2.75rem] file:rounded file:border file:border-solid file:border-line-strong file:bg-white file:px-4 file:font-semibold" onChange={async (e) => {
          const file = e.target.files?.[0];
          onPick(null);
          if (!file) { setState('empty'); return; }
          setState('busy');
          try { onPick(await shrink(file)); setState('ready'); } catch { setState('bad'); }
        }} />
      )}</Field>
      {state === 'bad' && <p role="alert" className="mt-1 text-porch">That file could not be read as an image. Choose a JPG or PNG.</p>}
    </div>
  );
}

function Form({ h }: { h: HostelDetail }) {
  const go = useNavigate();
  const [roomType, setRoomType] = useState(0);
  const [category, setCategory] = useState<string | null>(null);
  const [idProof, setIdProof] = useState<string | null>(null);
  const [addressProof, setAddressProof] = useState<string | null>(null);
  const send = useSend(() => go('/me'));
  const { annual, deposit } = h.fees;
  return (
    <>
      <Link to={`/hostels/${h.slug}`} className="link">{h.name}</Link>
      <div className="mt-4"><PageTitle title="Apply for a bed">The warden checks your details, usually within a few days.</PageTitle></div>
      <form className="space-y-7" onSubmit={(e) => {
        e.preventDefault();
        send.mutate({ path: '/resident/application', done: 'Application sent', body: { hostelId: h.id, roomType, category, distanceKm: Number(new FormData(e.currentTarget).get('km')), idProof, addressProof } });
      }}>
        <Choice label="Room size" value={roomType} onChange={setRoomType} hint="“Any room” gives you the most possible matches." options={[{ value: 0, label: 'Any room' }, ...h.occupancy.types.map((t) => ({ value: t.capacity, label: seater(t.capacity) }))]} />
        <Choice label="Category" value={category} onChange={setCategory} options={['General', 'OBC', 'SC/ST'].map((c) => ({ value: c, label: c }))} />
        <Field label="Distance from home to campus, in km" hint={`Must be more than ${h.minDistanceKm} km, and match your address proof.`}>{(p) => <input {...p} name="km" type="number" inputMode="numeric" min={0} max={5000} required className="input max-w-[12rem]" />}</Field>
        <PhotoField label="Photo of your university ID or admission letter" hint="A phone photo is fine if the text can be read." onPick={setIdProof} />
        <PhotoField label="Photo of your address proof" hint="Voter ID, electricity bill or Aadhaar. If you use Aadhaar, cover the first 8 digits." onPick={setAddressProof} />
        <p className="max-w-prose text-ink-soft">Only the warden of {h.name} and the chief warden can open these photos. They are deleted as soon as a decision is made.</p>
        <p className="max-w-prose rounded-lg bg-wall-tint p-5">{annual || deposit ? <><strong>Nothing to pay now.</strong> If you are approved you’ll get {annual ? `a bill for the ${rupees(annual)} hostel fee` : ''}{annual && deposit ? ' and ' : ''}{deposit ? `${annual ? '' : 'a bill for '}a ${rupees(deposit)} refundable deposit` : ''}, due in 14 days.</> : 'This hostel has no fee.'}</p>
        <button className="btn btn-porch btn-big" disabled={!category || !idProof || !addressProof || send.isPending}>{send.isPending ? 'Sending…' : 'Send application'}</button>
      </form>
    </>
  );
}
