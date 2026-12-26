import { lazy, Suspense } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { Need } from './auth';
import { PublicLayout } from './components/Layout';
import { Loading } from './components/ui';
import Home from './public/Home';

const Hostels = lazy(() => import('./public/Hostels'));
const HostelPage = lazy(() => import('./public/HostelPage'));
const Info = lazy(() => import('./public/Info'));
const Eligibility = lazy(() => import('./public/Eligibility'));
const Account = lazy(() => import('./public/Account'));
const Apply = lazy(() => import('./student/Apply'));
const Student = lazy(() => import('./student/Student'));
const Warden = lazy(() => import('./warden/Warden'));
const Admin = lazy(() => import('./admin/Admin'));

const NotFound = () => (
  <div className="page py-20">
    <h1>No room at this address</h1>
    <p className="mt-4">The page may have moved. <Link className="link" to="/">Go to the front page</Link></p>
  </div>
);

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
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
    </Suspense>
  );
}
