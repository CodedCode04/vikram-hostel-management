import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useGet } from '../api';
import type { Hostel } from '../types';
import { Choice, Empty, Load } from '../components/ui';
import { Masthead } from '../components/Masthead';
import { HostelRow } from './HostelRow';

export default function Hostels() {
  const query = useGet<{ hostels: Hostel[] }>('/public/hostels');
  const [type, setType] = useState<'all' | 'boys' | 'girls'>('all');
  const [free, setFree] = useState(false);
  const [text, setText] = useState('');
  return (
    <>
      <Masthead title="Hostels" tone="bg-wall" scene="beds">Free beds are counted live from the wardens’ room registers.</Masthead>
      <div className="page py-12 sm:py-16">
        <div className="mb-12 flex flex-wrap items-end gap-x-10 gap-y-5">
          <Choice label="Show" value={type} onChange={setType} options={[{ value: 'all', label: 'All' }, { value: 'boys', label: 'Boys' }, { value: 'girls', label: 'Girls' }]} />
          <label className="block w-full max-w-xs font-semibold">Name or facility<input className="input mt-1 font-normal" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Library, gym, Kalidash" /></label>
          <label className="flex min-h-[3rem] cursor-pointer items-center gap-3 font-semibold"><input type="checkbox" className="h-6 w-6 accent-shutter" checked={free} onChange={(e) => setFree(e.target.checked)} />Only with free beds</label>
        </div>
        <Load query={query}>{({ hostels }) => {
          const q = text.trim().toLowerCase();
          const list = hostels.filter((h) => (type === 'all' || h.type === type || h.type === 'mixed') && (!free || (h.status === 'active' && h.occupancy.free > 0))
            && (!q || [h.name, ...h.facilities].some((s) => s.toLowerCase().includes(q))));
          return list.length ? (
            <ul className="relative grid gap-x-10 gap-y-16 md:grid-cols-2 lg:gap-x-16 lg:gap-y-24">
              <AnimatePresence mode="popLayout" initial={false}>
                {list.map((h) => <motion.li key={h.id} layout initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }} transition={{ type: 'spring', bounce: 0.1, visualDuration: 0.45 }}><HostelRow hostel={h} /></motion.li>)}
              </AnimatePresence>
            </ul>
          ) : <Empty title="Nothing matches">Try a shorter word, or show all hostels.</Empty>;
        }}</Load>
      </div>
    </>
  );
}
