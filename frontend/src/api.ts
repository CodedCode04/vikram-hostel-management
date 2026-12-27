import { useMutation, useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const BASE = import.meta.env.VITE_API_URL ?? '';
export const apiUrl = (path: string) => `${BASE}/api${path}`;

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(apiUrl(path), {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'No connection to the hostel server. Check your internet and try again.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.message ?? 'The hostel server did not answer properly. Try again in a minute.');
  return data as T;
}

export const useGet = <T,>(path: string, enabled = true) => useQuery({ queryKey: [path], queryFn: () => api<T>(path), enabled });

interface Send { path: string; method?: string; body?: unknown; done?: string }
/** A write. Shows `done` when it works; every open list refreshes itself afterwards. */
export const useSend = <T = unknown,>(onDone?: (data: T) => void) => useMutation({
  mutationFn: ({ path, method = 'POST', body = {} }: Send) => api<T>(path, method, body),
  onSuccess: (data, { done }) => { if (done) toast.success(done); onDone?.(data); },
});
