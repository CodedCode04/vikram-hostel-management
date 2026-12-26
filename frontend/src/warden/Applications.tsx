import { useState } from 'react';
import { apiUrl, useGet, useSend } from '../api';
import { Badge, day, Empty, Field, Load, PageTitle, seater, Sheet, type Tone } from '../components/ui';
import { useScope } from './Warden';

interface App { id: string; student: { name: string; email: string; phone?: string } | null; roomType: number; category: string; distanceKm: number; idProofId?: string; addressProofId?: string; status: string; note?: string; createdAt: string }
const TONE: Record<string, [Tone, string]> = { approved: ['good', 'Approved'], rejected: ['bad', 'Rejected'], closed: ['calm', 'Closed'] };

export default function Applications() {
  const { api } = useScope();
  const query = useGet<{ applications: App[] }>(api('/applications'));
  const send = useSend(() => setRejecting(null));
  const [rejecting, setRejecting] = useState<App | null>(null);
  return (
    <>
      <PageTitle title="Applications">Approving promises a bed and sends the student their fee and deposit bills. The photos are deleted once you decide.</PageTitle>
      <Load query={query}>{({ applications }) => {
        const open = applications.filter((a) => a.status === 'pending');
        const past = applications.filter((a) => a.status !== 'pending');
        return (
          <>
            {!open.length ? <Empty title="No applications waiting" /> : (
              <ul className="divide-y divide-line border-y border-line">{open.map((a) => (
                <li key={a.id} className="grid gap-4 py-6 md:grid-cols-[1fr_1fr_auto]">
                  <div><h3>{a.student?.name}</h3><p className="break-words">{a.student?.email}</p><p>{a.student?.phone}</p><p className="text-ink-soft">Applied {day(a.createdAt)}</p></div>
                  <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4"><dt className="text-ink-soft">Room</dt><dd>{seater(a.roomType)}</dd><dt className="text-ink-soft">Category</dt><dd>{a.category}</dd><dt className="text-ink-soft">Home</dt><dd>{a.distanceKm} km away</dd><dt className="text-ink-soft">Photos</dt><dd className="flex flex-wrap gap-x-4">{([[a.idProofId, 'University ID'], [a.addressProofId, 'Address proof']] as const).map(([file, label]) => file && <a key={label} className="link" target="_blank" rel="noreferrer" href={apiUrl(api(`/uploads/${file}`))}>{label}</a>)}{!a.idProofId && !a.addressProofId && 'None sent'}</dd></dl>
                  <div className="flex gap-2 md:flex-col"><button className="btn btn-main" disabled={send.isPending} onClick={() => send.mutate({ path: api(`/applications/${a.id}`), method: 'PATCH', body: { approve: true }, done: `${a.student?.name} approved` })}>Approve</button><button className="btn btn-plain" onClick={() => setRejecting(a)}>Reject</button></div>
                </li>
              ))}</ul>
            )}
            {past.length > 0 && <section className="mt-14"><h2>Decided</h2><div className="table-wrap stack mt-4"><table><thead><tr><th>Name</th><th>Applied</th><th>Decision</th><th>Note</th></tr></thead><tbody>{past.map((a) => <tr key={a.id}><td>{a.student?.name}</td><td data-label="Applied">{day(a.createdAt)}</td><td data-label="Decision"><Badge tone={TONE[a.status][0]}>{TONE[a.status][1]}</Badge></td><td data-label={a.note ? 'Note' : undefined}>{a.note}</td></tr>)}</tbody></table></div></section>}
          </>
        );
      }}</Load>
      {rejecting && <Sheet title={`Reject ${rejecting.student?.name}?`} onClose={() => setRejecting(null)}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send.mutate({ path: api(`/applications/${rejecting.id}`), method: 'PATCH', body: { approve: false, note: new FormData(e.currentTarget).get('note') }, done: 'Application rejected' }); }}>
          <Field label="Reason" hint="The student will see this.">{(p) => <textarea {...p} name="note" className="input" rows={3} required maxLength={500} />}</Field>
          <button className="btn btn-danger" disabled={send.isPending}>Reject application</button>
        </form></Sheet>}
    </>
  );
}
