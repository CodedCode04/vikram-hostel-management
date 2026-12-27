import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { api, useSend } from '../api';
import type { Answers } from '../types';
import { Choice, Field, PageTitle } from '../components/ui';

const SPORTS = ['cricket', 'badminton', 'football', 'kabaddi', 'volleyball', 'table tennis', 'chess', 'gym', 'yoga', 'running', 'music', 'reading', 'gaming', 'movies', 'art', 'cooking'];
const YES_NO = [{ value: false, label: 'No' }, { value: true, label: 'Yes' }];
const OK = [{ value: false, label: 'Not for me' }, { value: true, label: 'I don’t mind' }];
type Draft = { [K in keyof Answers]: Answers[K] | null };
const BLANK: Draft = { smokes: null, acceptsSmoker: null, drinks: null, acceptsDrinker: null, sleep: null, shift: null, hours: 8, cleanliness: null, noise: null, sports: [], bio: '', roomType: 0 };

const NOISE = [{ value: 0, label: 'Quiet' }, { value: 0.5, label: 'A bit of both' }, { value: 1, label: 'Lively, friends welcome' }];

export default function Lifestyle({ answers, locked }: { answers: Answers | null; locked?: boolean }) {
  const [a, setA] = useState<Draft>(answers ?? BLANK);
  const set = <K extends keyof Answers>(k: K) => (v: Answers[K]) => setA((d) => ({ ...d, [k]: v }));
  const go = useNavigate();
  const [heard, setHeard] = useState<number | null>(null);
  const send = useSend<{ partnerLost?: boolean }>((r) => {
    if (r.partnerLost) toast('Your new answers clash with the roommate you had agreed on, so that agreement has ended.', { duration: 9000 });
    go('/me/matches');
  });
  /** Only ever a suggestion: the reader can get a sentence backwards, the student cannot. */
  const listen = async () => {
    if (!a.bio?.trim() || a.bio === answers?.bio) return;
    const { noise } = await api<{ noise: number | null }>('/resident/read-bio', 'POST', { text: a.bio }).catch(() => ({ noise: null }));
    setHeard(noise);
  };
  const missing = Object.values(a).filter((v) => v === null).length;
  const sports = a.sports ?? [];
  return (
    <>
      <PageTitle title="How you live">Answer for a normal week, not your best one. Honest answers get you a better roommate. Students you match with see your name, course, what you write about yourself, and which habits you share.</PageTitle>
      <form className="max-w-2xl space-y-12" onSubmit={(e) => { e.preventDefault(); send.mutate({ path: '/resident/profile', method: 'PUT', body: a, done: 'Lifestyle saved' }); }}>
        <section className="space-y-6">
          <div><h2>Dealbreakers</h2><p className="mt-1 text-ink-soft">{locked ? 'Fixed since you were approved, so that nobody can change theirs to work out yours. If something is wrong, ask your warden to reopen them.' : 'Used to rule rooms out. Other students aren’t shown these answers, but your matches will only be people you could share with, so someone may guess. They can’t be changed after you’re approved.'}</p></div>
          <fieldset disabled={locked} className="grid gap-6 disabled:opacity-60 sm:grid-cols-2">
            <Choice label="Do you smoke?" value={a.smokes} onChange={set('smokes')} options={YES_NO} />
            <Choice label="A roommate who smokes" value={a.acceptsSmoker} onChange={set('acceptsSmoker')} options={OK} />
            <Choice label="Do you drink?" value={a.drinks} onChange={set('drinks')} options={YES_NO} />
            <Choice label="A roommate who drinks" value={a.acceptsDrinker} onChange={set('acceptsDrinker')} options={OK} />
          </fieldset>
        </section>
        <section className="space-y-6">
          <h2>Your day</h2>
          <Choice label="When do you usually sleep?" value={a.sleep} onChange={set('sleep')} options={[{ value: 0, label: 'Before 11' }, { value: 0.5, label: 'Around midnight' }, { value: 1, label: 'After 1 AM' }]} />
          <Choice label="When do you study or work?" value={a.shift} onChange={set('shift')} options={[{ value: 0, label: 'Daytime' }, { value: 0.5, label: 'It varies' }, { value: 1, label: 'At night' }]} />
          <Field label={`Hours of study or work a day: ${a.hours}`}>{(p) => <input {...p} type="range" min={4} max={14} value={a.hours ?? 8} onChange={(e) => set('hours')(Number(e.target.value))} className="h-11 w-full max-w-md accent-shutter" />}</Field>
          <Choice label="How tidy do you keep your side?" value={a.cleanliness} onChange={set('cleanliness')} options={['Messy', 'Lived in', 'Okay', 'Tidy', 'Spotless'].map((label, i) => ({ value: i + 1, label }))} />
          <Choice label="In your room you want it" value={a.noise} onChange={(v) => { set('noise')(v); setHeard(null); }} options={NOISE} />
        </section>
        <section className="space-y-6">
          <h2>What you like</h2>
          <fieldset><legend className="mb-2 font-semibold">Sports and hobbies, up to 8</legend>
            <div className="flex flex-wrap gap-2">
              {SPORTS.map((s) => {
                const on = sports.includes(s);
                return <button type="button" key={s} aria-pressed={on} disabled={!on && sports.length >= 8} onClick={() => set('sports')(on ? sports.filter((x) => x !== s) : [...sports, s])} className="min-h-[2.75rem] rounded border border-line-strong bg-white px-4 capitalize hover:border-shutter disabled:opacity-40 aria-pressed:border-shutter aria-pressed:bg-shutter aria-pressed:text-white">{s}</button>;
              })}
            </div>
          </fieldset>
          <Field label="Your living habits, in your own words (optional)" hint={`Possible roommates can read this. ${400 - (a.bio?.length ?? 0)} characters left.`}>{(p) => <textarea {...p} className="input" rows={3} maxLength={400} placeholder="Preparing for GATE, prefer a quiet room after 11 PM." value={a.bio ?? ''} onChange={(e) => set('bio')(e.target.value)} onBlur={listen} />}</Field>
          {heard !== null && heard !== a.noise && (
            <p role="status" className="flex flex-wrap items-center gap-3 rounded bg-wall-tint p-4">That sounds like you want a {heard === 0 ? 'quiet' : 'lively'} room. {a.noise === null ? 'Is that right?' : 'You answered something else above.'}
              <button type="button" className="btn btn-plain btn-small" onClick={() => { set('noise')(heard); setHeard(null); }}>Set it to {heard === 0 ? 'quiet' : 'lively'}</button>
              <button type="button" className="link" onClick={() => setHeard(null)}>No, leave it</button></p>
          )}
          <Choice label="Room size" value={a.roomType} onChange={set('roomType')} hint="“Any room” gives you the most possible matches." options={['Any room', 'Single room', '2-seater', '3-seater'].map((label, value) => ({ value, label }))} />
        </section>
        <div className="flex flex-wrap items-center gap-4 border-t border-line pt-6">
          <button className="btn btn-main" disabled={missing > 0 || send.isPending}>{send.isPending ? 'Saving…' : 'Save and see matches'}</button>
          {missing > 0 && <p className="text-ink-soft">{missing} {missing === 1 ? 'question' : 'questions'} left</p>}
        </div>
      </form>
    </>
  );
}
