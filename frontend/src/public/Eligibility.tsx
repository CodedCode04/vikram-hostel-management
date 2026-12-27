import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { api } from '../api';
import { useMe } from '../auth';
import { Masthead } from '../components/Masthead';
import { Badge, Choice, Failed, Field, rupees } from '../components/ui';

interface Result { slug: string; name: string; eligible: boolean; problems: string[]; annualFee: number }

export default function Eligibility() {
  const { me } = useMe();
  const [gender, setGender] = useState<'male' | 'female' | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [km, setKm] = useState('');
  const check = useMutation({ meta: { quiet: true }, mutationFn: (body: unknown) => api<{ results: Result[] }>('/public/eligibility', 'POST', body) });
  const g = gender ?? me?.gender ?? null;
  const results = check.data?.results.slice().sort((a, b) => Number(b.eligible) - Number(a.eligible));
  const ok = results?.filter((r) => r.eligible).length ?? 0;
  return (
    <>
      <Masthead title="Check if you qualify" tone="bg-porch text-white" scene="key">Three questions. Nothing is saved.</Masthead>
      <div className="page grid gap-14 py-14 lg:grid-cols-[26rem_1fr] lg:gap-24 lg:py-20">
        <form className="space-y-8" onSubmit={(e) => { e.preventDefault(); check.mutate({ gender: g, category, distanceKm: Number(km) }); }}>
          <Choice label="Hostels for" value={g} onChange={setGender} options={[{ value: 'male', label: 'Boys' }, { value: 'female', label: 'Girls' }]} />
          <Choice label="Category" value={category} onChange={setCategory} options={['General', 'OBC', 'SC/ST'].map((c) => ({ value: c, label: c }))} />
          <Field label="Distance from home to campus, in km" hint="By road, to the Dewas Road campus.">{(p) => <input {...p} className="input" type="number" min={0} max={5000} required inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} />}</Field>
          <button className="btn btn-porch btn-big w-full" disabled={!g || !category || check.isPending}>Check hostels</button>
        </form>
        <div aria-live="polite">
          {check.error && <Failed error={check.error} />}
          {!results && !check.error && <p className="rounded-lg bg-lamp p-8 text-[1.35rem] font-medium leading-snug">To apply you’ll need two photos: your university ID or admission letter, and an address proof such as a voter ID or electricity bill. You pay after a bed is approved, not before.</p>}
          {results && (
            <>
              <h2>{ok ? `You qualify for ${ok} ${ok === 1 ? 'hostel' : 'hostels'}` : 'No hostel fits these answers'}</h2>
              <ul className="mt-8 border-t-2 border-ink">
                {results.map((r) => (
                  <li key={r.slug} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-5">
                    <div><p className="text-[1.35rem] font-bold leading-tight">{r.name}</p><p className="text-ink-soft">{r.eligible ? `${rupees(r.annualFee)}${r.annualFee ? ' a year' : ''}` : `${r.problems.join('. ')}.`}</p></div>
                    {r.eligible ? <Link to={`/hostels/${r.slug}`} className="btn btn-plain btn-small">View and apply</Link> : <Badge tone="bad">Not open to you</Badge>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </>
  );
}
