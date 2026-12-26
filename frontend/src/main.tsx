import '@fontsource/khand/500.css';
import '@fontsource/khand/600.css';
import '@fontsource/mukta/400.css';
import '@fontsource/mukta/600.css';
import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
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
      <BrowserRouter><App /></BrowserRouter>
      <Toaster position="bottom-center" toastOptions={{ style: { background: '#17302f', color: '#fff', borderRadius: '6px' } }} />
    </QueryClientProvider>
  </StrictMode>,
);
