import { useDeferredValue, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api as call, useSend } from '../api';
import { Badge, Choice, day, Empty, Field, Load, PageTitle, rupees, Sheet, type Tone } from '../components/ui';
import type { BillStatus, Invoice } from '../types';
import { useScope } from './Warden';

export const BILL: Record<BillStatus, [Tone, string]> = { submitted: ['wait', 'To check'], due: ['bad', 'Unpaid'], paid: ['good', 'Paid'], cancelled: ['calm', 'Cancelled'], refunded: ['calm', 'Refunded'] };
const ORDER = ['submitted', 'due', 'paid', 'cancelled', 'refunded'] as const;
type Totals = Partial<Record<BillStatus, { count: number; amount: number }>>;

export default function Fees() {
  const { api, hostelId } = useScope();
  const [show, setShow] = useState<BillStatus>('submitted');
  const [page, setPage] = useState(0);
  const [text, setText] = useState('');
  const q = useDeferredValue(text.trim());
  const [billing, setBilling] = useState(false);
  const [open, setOpen] = useState<Invoice | null>(null);
  const path = `/warden/invoices?${new URLSearchParams({ status: show, page: String(page), q, ...(hostelId && { hostelId }) })}`;
  const query = useQuery({ queryKey: [path], queryFn: () => call<{ invoices: Invoice[]; totals: Totals; matching: number; pages: number }>(path), placeholderData: keepPreviousData });
  const send = useSend();
  return (
    <>
      <PageTitle title="Fees" aside={<button className="btn btn-plain" onClick={() => setBilling(true)}>Bill everyone</button>} />
      <Load query={query}>{({ invoices, totals, matching, pages }) => (
        <>
          <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
            <Choice label="Show" value={show} onChange={(v) => { setShow(v); setPage(0); }} options={ORDER.map((s) => ({ value: s, label: `${BILL[s][1]} (${totals[s]?.count ?? 0})` }))} />
            <label className="block w-full max-w-xs font-semibold">Student<input type="search" className="input mt-1 font-normal" placeholder="Name" value={text} onChange={(e) => { setText(e.target.value); setPage(0); }} /></label>
          </div>
          {!invoices.length ? <div className="mt-6"><Empty title={q ? 'No bills for that name here' : 'Nothing here'} /></div> : (
            <>
              <p className="my-4">{q ? `${matching} found` : `${rupees(totals[show]?.amount ?? 0)} in total`}{show === 'due' && ', oldest first'}</p>
              <div className="table-wrap stack"><table><thead><tr><th>Student</th><th>Bill</th><th className="!text-right">Amount</th><th>Due</th><th>Reference</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
                {invoices.map((i) => (
                  <tr key={i._id}>
                    <td className="font-semibold">{i.student?.name}</td><td data-label="Bill">{i.title}</td><td data-label="Amount" className="text-right tabular-nums">{rupees(i.amount)}</td>
                    <td data-label="Due" className="whitespace-nowrap">{day(i.dueOn)}{i.status === 'due' && new Date(i.dueOn) < new Date() && <span className="block text-porch">Overdue</span>}</td><td data-label="Reference" className="break-all">{i.paymentRef ?? '–'}</td>
                    <td><span className="flex flex-1 flex-wrap justify-end gap-2">
                      {i.status === 'submitted' && <button className="btn btn-main btn-small" disabled={send.isPending} onClick={() => send.mutate({ path: api(`/invoices/${i._id}`), method: 'PATCH', body: { action: 'paid' }, done: `${i.student?.name}: marked paid` })}>Mark paid</button>}
                      <button className="btn btn-plain btn-small" onClick={() => setOpen(i)}>{i.status === 'cancelled' || i.status === 'refunded' ? 'Details' : 'Change'}</button>
                    </span></td>
                  </tr>
                ))}
              </tbody></table></div>
              {pages > 1 && <nav aria-label="Pages" className="mt-4 flex items-center gap-4"><button className="btn btn-plain" disabled={!page} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page + 1} of {pages}</span><button className="btn btn-plain" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button></nav>}
            </>
          )}
        </>
      )}</Load>
      {billing && <NewBill onClose={() => setBilling(false)} />}
      {open && <BillSheet bill={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/** For everyone with a room, or one person. Sending it twice is harmless: the name decides who still needs it. */
export function NewBill({ person, onClose }: { person?: { id: string; name: string }; onClose: () => void }) {
  const { api } = useScope();
  const [sent, setSent] = useState<{ count: number; skipped: number } | null>(null);
  const send = useSend<{ count: number; skipped: number }>(setSent);
  return (
    <Sheet title={person ? `Bill ${person.name}` : 'Bill everyone with a room'} onClose={onClose}>
      {sent ? <p role="status">{person ? 'Bill sent.' : `${sent.count} ${sent.count === 1 ? 'bill' : 'bills'} sent.`}{sent.skipped > 0 && ` ${sent.skipped} students already had this one and were not billed again.`}</p> : (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); send.mutate({ path: api('/invoices'), body: { userId: person?.id, title: f.get('title'), amount: Number(f.get('amount')), dueOn: f.get('dueOn') } }); }}>
          <Field label="What for" hint="Include the month or term. Nobody is billed twice under the same name.">{(p) => <input {...p} name="title" className="input" required maxLength={100} placeholder={person ? 'Broken window' : `Mess fee, ${new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}`} />}</Field>
          <Field label={person ? 'Amount, in rupees' : 'Amount per student, in rupees'}>{(p) => <input {...p} name="amount" type="number" min={1} className="input" required />}</Field>
          <Field label="Due by">{(p) => <input {...p} name="dueOn" type="date" className="input" required />}</Field>
          <button className="btn btn-main" disabled={send.isPending}>{person ? 'Send bill' : 'Send bills'}</button>
        </form>
      )}
    </Sheet>
  );
}

const MOVES: Partial<Record<BillStatus, { value: string; label: string; hint?: string; done: string }[]>> = {
  submitted: [{ value: 'due', label: 'Payment not found', done: 'Sent back to the student' }, { value: 'cancelled', label: 'Cancel the bill', done: 'Bill cancelled' }],
  due: [{ value: 'paid', label: 'Paid at the office', done: 'Marked paid' }, { value: 'cancelled', label: 'Cancel the bill', done: 'Bill cancelled' }],
  paid: [{ value: 'refunded', label: 'Refunded', done: 'Marked refunded' }, { value: 'due', label: 'Marked paid by mistake', done: 'Bill is unpaid again' }],
};
export function BillSheet({ bill: b, onClose }: { bill: Invoice; onClose: () => void }) {
  const { api } = useScope();
  const send = useSend(onClose);
  const moves = MOVES[b.status];
  const [action, setAction] = useState(moves?.[0].value ?? '');
  const move = moves?.find((m) => m.value === action);
  return (
    <Sheet title={b.title} onClose={onClose}>
      <p>{b.student?.name}, {rupees(b.amount)}, due {day(b.dueOn)} <Badge tone={BILL[b.status][0]}>{BILL[b.status][1]}</Badge></p>
      {b.paymentRef && <p>Reference {b.paymentRef}</p>}
      {b.note && <p className="mt-2 text-ink-soft">{b.note}</p>}
      {moves && (
        <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); send.mutate({ path: api(`/invoices/${b._id}`), method: 'PATCH', body: { action, note: f.get('note') ?? '', paymentRef: f.get('paymentRef') ?? '' }, done: move!.done }); }}>
          <Choice label="What happened?" value={action} onChange={setAction} options={moves} />
          {action === 'paid' ? <Field label="Receipt number (optional)">{(p) => <input {...p} name="paymentRef" className="input" maxLength={60} />}</Field>
            : <Field label="Reason" hint="The student will see this.">{(p) => <input {...p} name="note" className="input" required maxLength={500} />}</Field>}
          <button className="btn btn-main" disabled={send.isPending}>Save</button>
        </form>
      )}
    </Sheet>
  );
}
