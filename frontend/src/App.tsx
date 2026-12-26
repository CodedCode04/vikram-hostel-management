import { lazy, Suspense, useEffect, type ComponentType } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { Need } from './auth';
import { PublicLayout } from './components/Layout';
import { Stage } from './components/Stage';
import { Loading } from './components/ui';
import Home from './public/Home';

const early: (() => Promise<unknown>)[] = [];
/** Public pages are fetched once the browser is idle, so the shutters never open on an empty room. */
function page<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) { early.push(load); return lazy(load); }

const Hostels = page(() => import('./public/Hostels'));
const HostelPage = page(() => import('./public/HostelPage'));
const Info = page(() => import('./public/Info'));
const Eligibility = page(() => import('./public/Eligibility'));
const Account = page(() => import('./public/Account'));
const Apply = page(() => import('./student/Apply'));
const Student = lazy(() => import('./student/Student'));
const Warden = lazy(() => import('./warden/Warden'));
const Admin = lazy(() => import('./admin/Admin'));

const NotFound = () => (
  <div className="page pb-24 pt-40">
    <h1 className="settle">No room at this address</h1>
    <p className="mt-4">The page may have moved. <Link className="link" to="/">Go to the front page</Link></p>
  </div>
);

export default function App() {
  useEffect(() => { const t = setTimeout(() => early.forEach((load) => load().catch(() => {})), 1200); return () => clearTimeout(t); }, []);
  return (
    <Stage>{(location) => <Suspense fallback={<Loading />}>
      <Routes location={location}>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="hostels" element={<Hostels />} />
          <Route path="hostels/:slug" element={<HostelPage />} />
          <Route path="hostels/:slug/apply" element={<Need role="resident"><Apply /></Need>} />
          <Route path="mess" element={<Info page="mess" />} />
          <Route path="notices" element={<Info page="notices" />} />
          <Route path="about" element={<Info page="about" />} />
          <Route path="contact" element={<Info page="contact" />} />
          <Route path="eligibility" element={<Eligibility />} />
          <Route path="sign-in" element={<Account mode="sign-in" />} />
          <Route path="register" element={<Account mode="register" />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="me/:section?" element={<Need role="resident"><Student /></Need>} />
        <Route path="warden/:section?" element={<Need role="warden"><Warden /></Need>} />
        <Route path="admin/:section?" element={<Need role="super_admin"><Admin /></Need>} />
        <Route path="admin/hostel/:hostelId/:section?" element={<Need role="super_admin"><Warden /></Need>} />
      </Routes>
    </Suspense>}</Stage>
  );
}
