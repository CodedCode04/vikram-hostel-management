import { useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api, useGet } from './api';
import type { Me, Role } from './types';
import { Failed, Loading } from './components/ui';
import { Password } from './components/Password';

export function useMe() {
  const query = useGet<{ user: Me | null }>('/auth/me');
  return { me: query.data?.user ?? null, loading: query.isPending, error: query.error, retry: query.refetch };
}

export function useSignOut() {
  const client = useQueryClient();
  return async () => {
    await api('/auth/logout', 'POST', {});
    client.clear(); // nothing from this account may linger for the next person on a shared computer
    client.setQueryData(['/auth/me'], { user: null });
  };
}

export const homeFor = (role: Role) => ({ resident: '/me', warden: '/warden', super_admin: '/admin' })[role];

export function Need({ role, children }: { role: Role; children: ReactNode }) {
  const { me, loading, error, retry } = useMe();
  const { pathname } = useLocation();
  if (loading) return <Loading />;
  if (error) return <div className="page py-16"><Failed error={error} retry={retry} /></div>;
  if (!me) return <Navigate to={`/sign-in?next=${encodeURIComponent(pathname)}`} replace />;
  if (me.role !== role) return <Navigate to={homeFor(me.role)} replace />;
  if (me.mustChangePassword) return <main className="page py-16"><Password first /></main>;
  return children;
}
