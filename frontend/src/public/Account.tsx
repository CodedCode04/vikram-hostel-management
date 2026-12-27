import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { homeFor, useMe } from '../auth';
import type { Me } from '../types';
import { Leaves } from '../components/Leaves';
import { Choice, Field } from '../components/ui';
import { BIG, Scene, Window } from '../components/Window';

const DEMO = import.meta.env.DEV || import.meta.env.VITE_DEMO === 'true';
const DEMO_USERS = [['student', 'Student looking for a room'], ['resident', 'Student with a room'], ['warden.sandipini', 'Warden'], ['admin', 'Chief warden']];

export default function Account({ mode }: { mode: 'sign-in' | 'register' }) {
  const { me } = useMe();
  const [params] = useSearchParams();
  const client = useQueryClient();
  const [gender, setGender] = useState<'male' | 'female' | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOpen(true), 250); return () => clearTimeout(t); }, []);
  const go = useMutation({ meta: { quiet: true },
    mutationFn: (body: unknown) => api<{ user: Me }>(mode === 'register' ? '/auth/register' : '/auth/login', 'POST', body),
    onSuccess: (data) => client.setQueryData(['/auth/me'], data),
  });
  const next = params.get('next');
  // Same-site paths only; "//evil.com" is a valid absolute URL.
  if (me) return <Navigate replace to={next && /^\/(?![/\\])/.test(next) ? next : homeFor(me.role)} />;
  const register = mode === 'register';
  const query = next ? `?next=${encodeURIComponent(next)}` : '';
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div aria-hidden className="relative hidden place-items-center overflow-hidden bg-wall lg:grid"><Leaves /><span className="sticky top-[18vh] my-[18vh] block w-[min(26vw,50vh)] self-start"><Window open={open} lit style={BIG}><Scene name={register ? 'roommates' : 'reader'} /></Window></span><span className="absolute inset-x-0 bottom-0 h-16 border-t-[10px] border-wall-deep bg-porch" /></div>
      <div className="mx-auto w-full max-w-[34rem] px-5 pb-20 pt-32 sm:px-10">
        <h1 className="settle !text-[clamp(3rem,5.5vw,5rem)]">{register ? 'Create your account' : 'Sign in'}</h1>
        <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); go.mutate({ ...Object.fromEntries(new FormData(e.currentTarget)), ...(register && { gender }) }); }}>
          {register && <Field label="Full name" hint="As on your university registration.">{(p) => <input {...p} name="name" className="input" required maxLength={80} autoComplete="name" />}</Field>}
          <Field label="Email">{(p) => <input {...p} name="email" type="email" className="input" required autoComplete="email" />}</Field>
          {register && <Field label="Phone (optional)">{(p) => <input {...p} name="phone" type="tel" className="input" autoComplete="tel" />}</Field>}
          <Field label="Password" hint={register ? 'At least 8 characters.' : undefined}>{(p) => <input {...p} name="password" type="password" className="input" required minLength={register ? 8 : 1} autoComplete={register ? 'new-password' : 'current-password'} />}</Field>
          {register && <Choice label="Which hostels will you apply to?" value={gender} onChange={setGender} options={[{ value: 'male', label: 'Boys’ hostels' }, { value: 'female', label: 'Girls’ hostels' }]} />}
          {go.error && <p role="alert" className="rounded bg-porch-tint p-3 text-porch">{go.error.message}</p>}
          <button className="btn btn-porch btn-big w-full" disabled={go.isPending || (register && !gender)}>{register ? 'Create account' : 'Sign in'}</button>
        </form>
        <p className="mt-5">{register ? <>Already have an account? <Link className="link" to={`/sign-in${query}`}>Sign in</Link></> : <>New here? <Link className="link" to={`/register${query}`}>Create an account</Link></>}</p>
        {!register && <details className="mt-3"><summary className="link cursor-pointer">Forgot your password?</summary><p className="mt-2">Your warden can give you a new one at the hostel office. Bring your ID. If you haven’t joined a hostel yet, or you are a warden, ask the main office on <a className="link" href="tel:+917342274545">0734 227 4545</a>.</p></details>}
        {DEMO && !register && (
          <div className="mt-8 rounded-lg bg-wall-tint p-5"><p className="mb-3 font-semibold">Try the demo as</p>
            <div className="flex flex-wrap gap-2">{DEMO_USERS.map(([u, label]) => <button key={u} className="btn btn-plain btn-small" disabled={go.isPending} onClick={() => go.mutate({ email: `${u}@demo.hostel`, password: 'hostel-demo' })}>{label}</button>)}</div>
          </div>
        )}
      </div>
    </div>
  );
}
