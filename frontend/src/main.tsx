import '@fontsource/anek-devanagari/devanagari-700.css';
import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { BrowserRouter } from 'react-router-dom';
import toast, { Toaster } from 'react-hot-toast';
import App from './App';
import { ApiError } from './api';

const client: QueryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, retry: (n, e) => n < 1 && !(e instanceof ApiError && e.status < 500) },
  },
  mutationCache: new MutationCache({
    // Forms that print their own error set meta.quiet.
    onError: (e, _v, _r, m) => { if (!m.meta?.quiet) toast.error(e.message, { duration: 6000 }); },
    onSuccess: () => { client.invalidateQueries(); },
  }),
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <MotionConfig reducedMotion="user"><BrowserRouter><App /></BrowserRouter></MotionConfig>
      <Toaster position="bottom-center" toastOptions={{ style: { background: '#0a0e36', color: '#fff', borderRadius: '8px', padding: '12px 18px', fontWeight: 600 } }} />
    </QueryClientProvider>
  </StrictMode>,
);
