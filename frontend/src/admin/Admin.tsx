import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useGet, useSend } from '../api';
import { useMe } from '../auth';
import { PortalLayout } from '../components/Layout';
import { Badge, day, Empty, Field, Load, PageTitle, Sheet } from '../components/ui';
import { Handover, Password } from '../components/Password';
import type { Occupancy } from '../types';
import { NoticeBoard } from '../warden/Notices';

interface Row { id: string; name: string; type: string; city: string; status: 'active' | 'closed'; plan: 'basic' | 'pro'; occupancy: Occupancy; seeking: number; wardens: { id: string; name: string; email: string }[]; details: Details }
interface Details {
  name: string; description: string; annualFee: number; deposit: number; minDistanceKm: number; facilities: string[]; rules: string[]; wardenName: string; wardenPhone: string; wardenEmail: string;
  messFee: number; messIncharge: string; messPhone: string; breakfast: string; lunch: string; dinner: string;
}
interface Enquiry { _id: string; name: string; email: string; phone?: string; topic: string; message: string; handled: boolean; createdAt: string }

export default function Admin() {
  const { section = '' } = useParams();
  const { me } = useMe();
  const enquiries = useGet<{ enquiries: Enquiry[] }>('/admin/enquiries');
  return (
    <PortalLayout title="All hostels" subtitle={me!.name} items={[
      { to: '/admin', label: 'Hostels' }, { to: '/admin/notices', label: 'Public notices' },
      { to: '/admin/enquiries', label: 'Messages', count: enquiries.data?.enquiries.filter((e) => !e.handled).length }, { to: '/admin/password', label: 'Password' },
    ]}>
      {section === 'notices' ? <NoticeBoard list="/admin/notices" item={(id) => `/admin/notices/${id}`} intro="Shown on the public site and to every student." />
        : section === 'enquiries' ? <Load query={enquiries}>{(d) => <Enquiries list={d.enquiries} />}</Load>
          : section === 'password' ? <Password /> : <Hostels />}
    </PortalLayout>
  );
}

function Hostels() {
  const query = useGet<{ hostels: Row[] }>('/admin/hostels');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const send = useSend();
  const patch = (h: Row, body: object, done: string) => send.mutate({ path: `/admin/hostels/${h.id}`, method: 'PATCH', body, done });
  return (
    <>
      <PageTitle title="Hostels" aside={<div className="flex flex-wrap gap-2"><button className="btn btn-plain" onClick={() => setResetting(true)}>Reset someone’s password</button><button className="btn btn-main" onClick={() => setAdding(true)}>Add a hostel</button></div>} />
      <Load query={query}>{({ hostels }) => {
        const beds = hostels.reduce((n, h) => n + h.occupancy.beds, 0);
        const taken = hostels.reduce((n, h) => n + h.occupancy.taken, 0);
        return (
          <>
            <p className="mb-5">{taken.toLocaleString('en-IN')} of {beds.toLocaleString('en-IN')} beds are taken across {hostels.length} hostels. {hostels.reduce((n, h) => n + h.seeking, 0)} approved students are waiting for a room.</p>
            <div className="table-wrap stack"><table><thead><tr><th>Hostel</th><th>Beds taken</th><th>Waiting</th><th>Warden</th><th>Plan</th><th>Status</th><th><span className="sr-only">Edit</span></th></tr></thead><tbody>
              {hostels.map((h) => (
                <tr key={h.id}>
                  <td><Link className="font-semibold underline decoration-line-strong underline-offset-4 hover:text-shutter" to={`/admin/hostel/${h.id}`}>{h.name}</Link><br /><span className="capitalize text-ink-soft">{h.type}, {h.city}</span></td>
                  <td data-label="Beds taken" className="min-w-[8rem]"><span className="tabular-nums">{h.occupancy.taken} of {h.occupancy.beds}</span><span aria-hidden className="mt-1 hidden sm:block h-2 overflow-hidden rounded-full bg-shutter-tint"><span className="block h-full rounded-full bg-shutter" style={{ width: `${h.occupancy.beds ? (h.occupancy.taken / h.occupancy.beds) * 100 : 0}%` }} /></span></td>
                  <td data-label="Waiting" className="tabular-nums">{h.seeking}</td>
                  <td data-label="Warden"><span>{h.wardens.map((w) => <span key={w.id} className="block break-words">{w.name}<br /><span className="text-ink-soft">{w.email}</span></span>)}{!h.wardens.length && 'None'}</span></td>
                  <td data-label="Plan"><select aria-label={`Plan for ${h.name}`} className="input w-28" value={h.plan} disabled={send.isPending} onChange={(e) => patch(h, { plan: e.target.value }, 'Plan changed')}><option value="basic">Basic</option><option value="pro">Pro</option></select></td>
                  <td data-label="Status"><span><Badge tone={h.status === 'active' ? 'good' : 'bad'}>{h.status === 'active' ? 'Open' : 'Closed'}</Badge><button className="link mt-1 block" disabled={send.isPending} onClick={() => patch(h, { status: h.status === 'active' ? 'closed' : 'active' }, h.status === 'active' ? 'Closed to new applications' : 'Open for applications')}>{h.status === 'active' ? 'Close' : 'Open'}</button></span></td>
                  <td><button className="btn btn-plain btn-small" aria-label={`Edit ${h.name}`} onClick={() => setEditing(h.id)}>Edit</button></td>
                </tr>
              ))}
            </tbody></table></div>
            <p className="mt-3 text-ink-soft">Pro adds whole-intake allocation, learned weights and resident groups. Basic keeps rooms, fees, requests and one-by-one matching.</p>
          </>
        );
      }}</Load>
      {adding && <AddHostel onClose={() => setAdding(false)} />}
      {editing && query.data && <EditHostel key={editing} h={query.data.hostels.find((h) => h.id === editing)!} onClose={() => setEditing(null)} />}
      {resetting && <ResetPassword onClose={() => setResetting(false)} />}
    </>
  );
}

function ResetPassword({ onClose }: { onClose: () => void }) {
  const [made, setMade] = useState<{ name: string; password: string } | null>(null);
  const send = useSend<{ name: string; password: string }>(setMade);
  if (made) return <Handover {...made} onClose={onClose} />;
  return (
    <Sheet title="Reset someone’s password" onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send.mutate({ path: '/admin/accounts/reset', body: Object.fromEntries(new FormData(e.currentTarget)) }); }}>
        <Field label="Email they sign in with" hint="For wardens, and students who haven’t joined a hostel. Check who is asking first: they will be signed out everywhere.">{(p) => <input {...p} name="email" type="email" className="input" required autoComplete="off" />}</Field>
        <button className="btn btn-main" disabled={send.isPending}>Make a temporary password</button>
      </form>
    </Sheet>
  );
}

const LISTS = ['facilities', 'rules'];
const AMOUNTS = ['annualFee', 'deposit', 'minDistanceKm', 'messFee'];
function EditHostel({ h, onClose }: { h: Row; onClose: () => void }) {
  const send = useSend(onClose);
  const quiet = useSend();
  const [made, setMade] = useState<{ name: string; password: string } | null>(null);
  const add = useSend<{ password: string }>();
  const d = h.details;
  if (made) return <Handover {...made} onClose={onClose} />;
  const text = (name: keyof Details, label: string, type = 'text') => <Field label={label}>{(p) => <input {...p} name={name} type={type} min={type === 'number' ? 0 : undefined} className="input" defaultValue={String(d[name])} />}</Field>;
  const many = (name: 'facilities' | 'rules', label: string) => <Field label={label} hint="One per line.">{(p) => <textarea {...p} name={name} className="input" rows={6} defaultValue={d[name].join('\n')} />}</Field>;
  return (
    <Sheet title={`Edit ${h.name}`} onClose={onClose} wide>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => {
        e.preventDefault();
        const body = Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, AMOUNTS.includes(k) ? Number(v) : LISTS.includes(k) ? String(v).split('\n').map((x) => x.trim()).filter(Boolean) : v]));
        send.mutate({ path: `/admin/hostels/${h.id}`, method: 'PATCH', body, done: 'Hostel saved' });
      }}>
        {text('name', 'Hostel name')}{text('minDistanceKm', 'Home must be further than, in km', 'number')}
        {text('annualFee', 'Yearly fee, in rupees', 'number')}{text('deposit', 'Deposit, in rupees', 'number')}
        <p className="text-ink-soft sm:col-span-2">New fees apply to students approved from now on. Bills already sent don’t change.</p>
        <div className="sm:col-span-2"><Field label="Description">{(p) => <textarea {...p} name="description" className="input" rows={3} maxLength={1000} defaultValue={d.description} />}</Field></div>
        {many('facilities', 'Facilities')}{many('rules', 'House rules')}
        <h3 className="mt-3 sm:col-span-2">Contact shown to the public</h3>
        {text('wardenName', 'Warden’s name')}{text('wardenPhone', 'Phone', 'tel')}{text('wardenEmail', 'Email')}
        <h3 className="mt-3 sm:col-span-2">Mess</h3>
        {text('messFee', 'Monthly fee, in rupees', 'number')}{text('messIncharge', 'Person in charge')}{text('messPhone', 'Phone', 'tel')}{text('breakfast', 'Breakfast')}{text('lunch', 'Lunch')}{text('dinner', 'Dinner')}
        <div className="sm:col-span-2"><button className="btn btn-main" disabled={send.isPending}>Save hostel</button></div>
      </form>
      <section className="mt-10 border-t border-line pt-6"><h3>Who can sign in as warden</h3>
        <ul className="mt-2 divide-y divide-line border-y border-line">{h.wardens.map((w) => <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5"><span className="break-all">{w.name}, {w.email}</span><button className="btn btn-danger btn-small" disabled={quiet.isPending} onClick={() => { if (window.confirm(`Remove ${w.name}? They lose access straight away.`)) quiet.mutate({ path: `/admin/wardens/${w.id}`, method: 'DELETE', done: `${w.name} removed` }); }}>Remove</button></li>)}{!h.wardens.length && <li className="py-3 text-ink-soft">Nobody yet.</li>}</ul>
        <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); const body = Object.fromEntries(new FormData(e.currentTarget)) as { name: string; email: string }; add.mutate({ path: `/admin/hostels/${h.id}/wardens`, body }, { onSuccess: (r) => setMade({ name: body.name, password: r.password }) }); }}>
          <Field label="Name">{(p) => <input {...p} name="name" className="input" required maxLength={80} autoComplete="off" />}</Field><Field label="Email">{(p) => <input {...p} name="email" type="email" className="input" required autoComplete="off" />}</Field>
          <button className="btn btn-plain" disabled={add.isPending}>Add warden</button>
        </form>
      </section>
    </Sheet>
  );
}

const NUMBERS = ['annualFee', 'deposit', 'floors', 'roomsPerFloor', 'capacity'];
function AddHostel({ onClose }: { onClose: () => void }) {
  const send = useSend(onClose);
  const num = (name: string, label: string, value: number, min: number, max: number) => <Field label={label}>{(p) => <input {...p} name={name} type="number" className="input" required min={min} max={max} defaultValue={value} />}</Field>;
  return (
    <Sheet title="Add a hostel" onClose={onClose} wide>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => {
        e.preventDefault();
        const body = Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, NUMBERS.includes(k) ? Number(v) : v]));
        send.mutate({ path: '/admin/hostels', body, done: 'Hostel added' });
      }}>
        <Field label="Hostel name">{(p) => <input {...p} name="name" className="input" required maxLength={100} />}</Field>
        <Field label="City">{(p) => <input {...p} name="city" className="input" required maxLength={60} defaultValue="Ujjain" />}</Field>
        <Field label="For">{(p) => <select {...p} name="type" className="input"><option value="boys">Boys</option><option value="girls">Girls</option><option value="mixed">Both, on separate floors</option></select>}</Field>
        <Field label="Beds per room">{(p) => <select {...p} name="capacity" className="input" defaultValue="2">{[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select>}</Field>
        {num('floors', 'Floors', 2, 1, 10)}{num('roomsPerFloor', 'Rooms per floor', 20, 1, 60)}
        {num('annualFee', 'Yearly fee, in rupees', 9600, 0, 1000000)}{num('deposit', 'Deposit, in rupees', 5000, 0, 1000000)}
        <div className="sm:col-span-2"><Field label="Description (optional)">{(p) => <textarea {...p} name="description" className="input" rows={2} maxLength={1000} />}</Field></div>
        <h3 className="sm:col-span-2">Warden’s account</h3>
        <Field label="Name">{(p) => <input {...p} name="wardenName" className="input" required maxLength={80} />}</Field>
        <Field label="Email">{(p) => <input {...p} name="wardenEmail" type="email" className="input" required />}</Field>
        <Field label="First password" hint="At least 8 characters. They choose their own when they first sign in.">{(p) => <input {...p} name="wardenPassword" type="password" className="input" required minLength={8} autoComplete="new-password" />}</Field>
        <div className="sm:col-span-2"><button className="btn btn-main" disabled={send.isPending}>Add hostel</button></div>
      </form>
    </Sheet>
  );
}

function Enquiries({ list }: { list: Enquiry[] }) {
  const send = useSend();
  return (
    <>
      <PageTitle title="Messages">Sent from the public contact page.</PageTitle>
      {!list.length ? <Empty title="No messages yet" /> : <ul className="divide-y divide-line border-y border-line">{list.map((e) => <li key={e._id} className="flex flex-wrap items-start justify-between gap-4 py-5"><div className="max-w-prose"><p><strong>{e.name}</strong>, {e.topic}</p><p><a className="link" href={`mailto:${e.email}`}>{e.email}</a> {e.phone}</p><p className="mt-1 whitespace-pre-line">{e.message}</p><p className="text-ink-soft">{day(e.createdAt)}</p></div>{e.handled ? <Badge tone="good">Answered</Badge> : <button className="btn btn-plain btn-small" disabled={send.isPending} onClick={() => send.mutate({ path: `/admin/enquiries/${e._id}/handled`, done: 'Marked as answered' })}>Mark answered</button>}</li>)}</ul>}
    </>
  );
}
