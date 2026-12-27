import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api as call, useSend } from '../api';
import { Field, rupees, Sheet } from '../components/ui';
import { download, toRows } from './sheet-text';
import { useScope } from './Warden';

interface Added { name?: string; email?: string; password?: string; room?: string | null; error?: string }

/** Bring in people who already live here, from the register the warden keeps today. */
export function ImportResidents({ onClose }: { onClose: () => void }) {
  const { api } = useScope();
  const client = useQueryClient();
  const [text, setText] = useState('');
  const [results, setResults] = useState<Added[]>([]);
  const [state, setState] = useState<'edit' | 'busy' | 'done'>('edit');
  const [problem, setProblem] = useState('');
  const { rows, missing } = toRows(text);
  const run = async () => {
    setState('busy');
    const all: Added[] = [];
    try {
      for (let i = 0; i < rows.length; i += 25) {
        all.push(...(await call<{ results: Added[] }>(api('/residents/import'), 'POST', { rows: rows.slice(i, i + 25) })).results);
        setResults([...all]);
      }
    } catch (e) { setProblem(`${(e as Error).message} The first ${all.length} rows went in; paste only the rest to continue.`); }
    setState('done');
    client.invalidateQueries();
  };
  const made = results.filter((r) => r.password);
  const failed = results.filter((r) => r.error);
  return (
    <Sheet title="Add current residents" onClose={onClose} wide>
      {state === 'edit' && (
        <div className="space-y-4">
          <p>Paste your register from Excel, with a heading row. It needs <strong>Name</strong> and <strong>Email</strong>. <strong>Phone</strong>, <strong>Course</strong>, <strong>Room</strong> and <strong>Gender</strong> are optional.</p>
          <Field label="Rows">{(p) => <textarea {...p} className="input" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Name\tEmail\tPhone\tCourse\tRoom\nAsha Jain\tasha@example.com\t98260 00000\tBCom\t101'} />}</Field>
          <Field label="Or choose a CSV file">{(p) => <input {...p} type="file" accept=".csv,text/csv,text/plain" className="block w-full" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); }} />}</Field>
          {text.trim() && missing.length > 0 && <p role="alert" className="text-porch">The first row has no column called {missing.join(' or ')}.</p>}
          <button className="btn btn-main" disabled={!rows.length} onClick={run}>Add {rows.length || ''} {rows.length === 1 ? 'resident' : 'residents'}</button>
        </div>
      )}
      {state === 'busy' && <p role="status">Adding {results.length} of {rows.length}. Keep this open.</p>}
      {state === 'done' && (
        <div className="space-y-5">
          {problem && <p role="alert" className="text-porch">{problem}</p>}
          <p role="status"><strong>{made.length} {made.length === 1 ? 'account' : 'accounts'} made.</strong> Everyone gets a temporary password and has to answer the lifestyle questions before new roommates can be matched to them.</p>
          {made.length > 0 && <><button className="btn btn-main" onClick={() => download('temporary-passwords.csv', [['Name', 'Email', 'Temporary password', 'Room'], ...made.map((r) => [r.name, r.email, r.password, r.room])])}>Download the passwords</button><p className="text-ink-soft">They can’t be shown again after you close this. You can still give anyone a new one from their page.</p></>}
          {failed.length > 0 && <section><h3>{failed.length} need attention</h3><ul className="mt-2 divide-y divide-line border-y border-line">{failed.map((r, i) => <li key={i} className="py-2"><strong>{r.name || r.email || 'Unnamed row'}</strong>: {r.error}</li>)}</ul></section>}
        </div>
      )}
    </Sheet>
  );
}

interface Person { id: string; name: string; room: string | null; owes: number }
interface Gone { left: { name: string; email: string; phone?: string; owes: number; deposit: number }[]; failed: { userId: string; reason: string }[] }

/** The end of the year: everyone out in one go, except those who stay on. */
export function CheckOutMany({ people, onClose }: { people: Person[]; onClose: () => void }) {
  const { api } = useScope();
  const [staying, setStaying] = useState<Set<string>>(new Set());
  const [sure, setSure] = useState('');
  const [text, setText] = useState('');
  const [gone, setGone] = useState<Gone | null>(null);
  const send = useSend<Gone>(setGone);
  const leaving = people.filter((p) => !staying.has(p.id));
  const toggle = (id: string) => setStaying((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  if (gone) {
    const owing = gone.left.filter((p) => p.owes);
    const deposits = gone.left.filter((p) => p.deposit);
    const sum = (k: 'owes' | 'deposit') => rupees(gone.left.reduce((n, p) => n + p[k], 0));
    return (
      <Sheet title={`${gone.left.length} checked out`} onClose={onClose}>
        <p>{owing.length ? `${owing.length} still owe ${sum('owes')} between them.` : 'Nobody owes anything.'} {deposits.length > 0 && `${deposits.length} paid a deposit, ${sum('deposit')} in all. Mark each one refunded under Fees as you return it.`}</p>
        {gone.failed.length > 0 && <p className="mt-3 text-porch">{gone.failed.length} could not be checked out: {gone.failed[0].reason}</p>}
        <button className="btn btn-main mt-5" onClick={() => download('checked-out.csv', [['Name', 'Email', 'Phone', 'Owes', 'Deposit to return'], ...gone.left.map((p) => [p.name, p.email, p.phone, p.owes, p.deposit])])}>Download the list</button>
      </Sheet>
    );
  }
  return (
    <Sheet title="End the year" onClose={onClose} wide>
      <p>Everyone below is checked out and their bed becomes free. Untick those who are staying on. Unpaid bills stay on record.</p>
      <label className="mt-5 block max-w-xs font-semibold">Find<input type="search" className="input mt-1 font-normal" value={text} onChange={(e) => setText(e.target.value)} /></label>
      <ul className="my-5 max-h-[38vh] divide-y divide-line overflow-y-auto border-y border-line">
        {people.filter((p) => `${p.name} ${p.room}`.toLowerCase().includes(text.toLowerCase())).map((p) => (
          <li key={p.id}><label className="flex cursor-pointer items-center gap-3 py-2"><input type="checkbox" className="h-5 w-5 accent-shutter" checked={!staying.has(p.id)} onChange={() => toggle(p.id)} /><span className="flex-1"><strong>{p.name}</strong>{p.room && `, room ${p.room}`}</span>{p.owes > 0 && <span className="text-porch">owes {rupees(p.owes)}</span>}</label></li>
        ))}
      </ul>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send.mutate({ path: api('/residents/checkout'), body: { userIds: leaving.map((p) => p.id) } }); }}>
        <Field label={`Type ${leaving.length} to confirm`} hint="This can’t be undone in one go.">{(p) => <input {...p} className="input max-w-[8rem]" inputMode="numeric" autoComplete="off" value={sure} onChange={(e) => setSure(e.target.value)} />}</Field>
        <button className="btn btn-danger" disabled={!leaving.length || sure !== String(leaving.length) || send.isPending}>{send.isPending ? 'Checking out…' : `Check out ${leaving.length}`}</button>
      </form>
    </Sheet>
  );
}
