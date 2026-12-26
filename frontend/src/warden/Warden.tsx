import { createContext, useContext } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useGet } from '../api';
import { useMe } from '../auth';
import { PortalLayout } from '../components/Layout';
import type { Occupancy, Room } from '../types';
import { Password } from '../components/Password';
import Overview from './Overview';
import Rooms from './Rooms';
import Residents from './Residents';
import Applications from './Applications';
import Allocate from './Allocate';
import Requests from './Requests';
import Fees from './Fees';
import Matching from './Matching';
import Notices from './Notices';

export interface OverviewData {
  hostel: { id: string; name: string; plan: string; status: string }; occupancy: Occupancy;
  todo: { applications: number; seeking: number; noProfile: number; tickets: number; swaps: number; paymentsToCheck: number };
  unpaid: number; harmony: { average: number | null; bands: { from: number; to: number; rooms: number }[] }; watch: Room[];
}

const Scope = createContext({ base: '/warden', api: (path: string) => `/warden${path}`, hostelId: '' });
/** Where this console's links and API calls point: a warden's own hostel, or the one a chief warden opened. */
export const useScope = () => useContext(Scope);

export default function Warden() {
  const { hostelId = '' } = useParams();
  const base = hostelId ? `/admin/hostel/${hostelId}` : '/warden';
  const suffix = hostelId ? `?hostelId=${hostelId}` : '';
  return <Scope.Provider key={base} value={{ base, hostelId, api: (path) => `/warden${path}${suffix}` }}><Console /></Scope.Provider>;
}

function Console() {
  const { section = '' } = useParams();
  const { base, api, hostelId } = useScope();
  const { me } = useMe();
  const { data } = useGet<OverviewData>(api('/overview'));
  const t = data?.todo;
  const Page = { rooms: Rooms, residents: Residents, applications: Applications, allocate: Allocate, requests: Requests, fees: Fees, matching: Matching, notices: Notices, password: Password }[section] ?? Overview;
  return (
    <PortalLayout
      title={data?.hostel.name ?? me?.hostel?.name ?? 'Hostel'} subtitle={me!.name}
      back={hostelId ? <Link to="/admin" className="mb-2 inline-block underline underline-offset-4">All hostels</Link> : undefined}
      items={[
        { to: base, label: 'Overview' }, { to: `${base}/applications`, label: 'Applications', count: t?.applications },
        { to: `${base}/allocate`, label: 'Allocate rooms', count: t?.seeking }, { to: `${base}/rooms`, label: 'Rooms' },
        { to: `${base}/residents`, label: 'Residents' }, { to: `${base}/requests`, label: 'Requests', count: t && t.tickets + t.swaps },
        { to: `${base}/fees`, label: 'Fees', count: t?.paymentsToCheck }, { to: `${base}/matching`, label: 'Matching' },
        { to: `${base}/notices`, label: 'Notices' }, ...(hostelId ? [] : [{ to: `${base}/password`, label: 'Password' }]),
      ]}
    ><Page /></PortalLayout>
  );
}
