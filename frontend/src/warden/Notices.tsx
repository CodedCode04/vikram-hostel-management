import { useGet, useSend } from '../api';
import { Badge, day, Empty, Field, Load, PageTitle } from '../components/ui';
import type { Notice } from '../types';
import { useScope } from './Warden';

export default function Notices() {
  const { api } = useScope();
  return <NoticeBoard list={api('/notices')} item={(id) => api(`/notices/${id}`)} intro="Only students of this hostel see these." />;
}

export function NoticeBoard({ list, item, intro }: { list: string; item: (id: string) => string; intro: string }) {
  const query = useGet<{ notices: Notice[] }>(list);
  const send = useSend();
  return (
    <>
      <PageTitle title="Notices">{intro}</PageTitle>
      <div className="grid gap-10 lg:grid-cols-[22rem_1fr]">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const f = new FormData(form); send.mutate({ path: list, body: { title: f.get('title'), body: f.get('body'), type: f.get('type'), important: f.get('important') === 'on' }, done: 'Notice posted' }, { onSuccess: () => form.reset() }); }}>
          <Field label="Title">{(p) => <input {...p} name="title" className="input" required maxLength={140} />}</Field>
          <Field label="Notice">{(p) => <textarea {...p} name="body" className="input" rows={5} required maxLength={3000} />}</Field>
          <Field label="Topic">{(p) => <select {...p} name="type" className="input"><option value="announcement">General</option><option value="maintenance">Repairs</option><option value="mess">Mess</option><option value="payment">Fees</option><option value="event">Event</option><option value="admission">Admission</option></select>}</Field>
          <label className="flex items-center gap-2 font-semibold"><input type="checkbox" name="important" className="h-5 w-5 accent-shutter" />Mark as important</label>
          <button className="btn btn-main" disabled={send.isPending}>Post notice</button>
        </form>
        <Load query={query}>{({ notices }) => (notices.length ? <ul className="divide-y divide-line border-y border-line">{notices.map((n) => <li key={n._id} className="flex items-start justify-between gap-4 py-4"><div><p className="font-semibold">{n.title} {n.important && <Badge tone="bad">Important</Badge>}</p><p className="whitespace-pre-line">{n.body}</p><p className="text-ink-soft">{day(n.createdAt)}</p></div><button className="btn btn-plain btn-small" disabled={send.isPending} aria-label={`Delete notice: ${n.title}`} onClick={() => { if (window.confirm(`Delete “${n.title}”?`)) send.mutate({ path: item(n._id), method: 'DELETE', done: 'Notice deleted' }); }}>Delete</button></li>)}</ul> : <Empty title="Nothing posted yet" />)}</Load>
      </div>
    </>
  );
}
