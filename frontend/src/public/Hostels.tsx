import { useState } from 'react';
import { useGet } from '../api';
import type { Hostel } from '../types';
import { Choice, Empty, Load, PageTitle } from '../components/ui';
import { HostelRow } from './HostelRow';

export default function Hostels() {
  const query = useGet<{ hostels: Hostel[] }>('/public/hostels');
  const [type, setType] = useState<'all' | 'boys' | 'girls'>('all');
  const [free, setFree] = useState(false);
  const [text, setText] = useState('');
  return (
    <div className="page py-12">
      <PageTitle title="Hostels">Free beds are counted live from the wardens’ room registers.</PageTitle>
      <div className="mb-8 flex flex-wrap items-end gap-x-8 gap-y-4">
        <Choice label="Show" value={type} onChange={setType} options={[{ value: 'all', label: 'All' }, { value: 'boys', label: 'Boys' }, { value: 'girls', label: 'Girls' }]} />
        <label className="block w-full max-w-xs font-semibold">Name or facility<input className="input mt-1 font-normal" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Library, gym, Kalidash" /></label>
        <label className="flex min-h-[2.75rem] items-center gap-2 font-semibold"><input type="checkbox" className="h-5 w-5 accent-shutter" checked={free} onChange={(e) => setFree(e.target.checked)} />Only with free beds</label>
      </div>
      <Load query={query}>{({ hostels }) => {
        const q = text.trim().toLowerCase();
        const list = hostels.filter((h) => (type === 'all' || h.type === type || h.type === 'mixed') && (!free || (h.status === 'active' && h.occupancy.free > 0))
          && (!q || [h.name, ...h.facilities].some((s) => s.toLowerCase().includes(q))));
        return list.length ? <div className="grid gap-x-12 lg:grid-cols-2">{list.map((h) => <HostelRow key={h.id} hostel={h} />)}</div> : <Empty title="Nothing matches">Try a shorter word, or show all hostels.</Empty>;
      }}</Load>
    </div>
  );
}
