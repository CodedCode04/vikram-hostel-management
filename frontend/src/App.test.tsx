import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import Facade from './public/Facade';
import Lifestyle from './student/Lifestyle';
import { judge } from './match';
import { toRows } from './warden/sheet-text';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
beforeAll(() => { window.scrollTo = () => {}; });

const show = (ui: React.ReactNode, path = '/') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter></QueryClientProvider>,
);
const serve = (routes: Record<string, unknown>) => vi.stubGlobal('fetch', vi.fn(async (url: string) => {
  const body = routes[url.split('?')[0]];
  return new Response(JSON.stringify(body ?? { message: 'Not found' }), { status: body ? 200 : 404 });
}));
const user = { id: '1', name: 'Asha Jain', email: 'a@b.in', role: 'resident', gender: 'female', status: 'applicant', profileDone: false, hostel: null };
const home = { status: 'applicant', answers: null, invoices: [], tickets: [], swaps: [], notices: [], application: null, room: null, dealbreakersLocked: false };

test('a room is judged by its weakest pair, and dealbreakers win', () => {
  const me = { sleep: 1, clean: 1, noise: 0, smokes: false, okSmoke: false };
  expect(judge(me, [me, { ...me, sleep: 0 }]).score).toBe(58);
  expect(judge(me, [me, { ...me, smokes: true }]).score).toBeNull();
});

test('the front page demo reacts to answers', async () => {
  show(<Facade />);
  const before = screen.getByText(/rooms suit you/).textContent;
  fireEvent.change(screen.getByRole('slider', { name: 'When you sleep' }), { target: { value: '1' } });
  expect(screen.getByText(/rooms suit you/).textContent).not.toBe(before);
});

test('signed-out visitors are sent to sign in', async () => {
  serve({ '/api/auth/me': { user: null } });
  show(<App />, '/me/matches');
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy();
});

test('students cannot open the warden console', async () => {
  serve({ '/api/auth/me': { user }, '/api/resident': home });
  show(<App />, '/warden');
  expect(await screen.findByRole('heading', { name: 'Welcome, Asha' })).toBeTruthy();
});

test('sign-in never redirects to another site', async () => {
  serve({ '/api/auth/me': { user }, '/api/resident': home });
  show(<App />, '/sign-in?next=//evil.example');
  expect(await screen.findByRole('heading', { name: 'Welcome, Asha' })).toBeTruthy();
});

test('a server failure is explained and can be retried', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
  show(<App />, '/hostels');
  expect((await screen.findByRole('alert')).textContent).toMatch(/Check your internet/);
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
});

test('the lifestyle form waits for every required answer', async () => {
  show(<Lifestyle answers={null} />);
  const save = screen.getByRole('button', { name: 'Save and see matches' }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  for (const r of screen.getAllByRole('radio', { name: 'No' })) await userEvent.click(r);
  for (const r of screen.getAllByRole('radio', { name: 'Not for me' })) await userEvent.click(r);
  for (const name of ['Around midnight', 'Daytime', 'Tidy', 'Quiet']) await userEvent.click(screen.getByRole('radio', { name }));
  expect(save.disabled).toBe(false);
});

test('the bio only ever suggests an answer', async () => {
  serve({ '/api/resident/read-bio': { noise: 0 } });
  show(<Lifestyle answers={null} />);
  await userEvent.type(screen.getByLabelText(/own words/), 'I need silence');
  await userEvent.tab();
  const quiet = screen.getByRole('radio', { name: 'Quiet' }) as HTMLInputElement;
  const accept = await screen.findByRole('button', { name: 'Set it to quiet' });
  expect(quiet.checked).toBe(false);
  await userEvent.click(accept);
  expect(quiet.checked).toBe(true);
});

test('a password chosen by someone else has to be replaced first', async () => {
  serve({ '/api/auth/me': { user: { ...user, mustChangePassword: true } } });
  show(<App />, '/me');
  expect(await screen.findByRole('heading', { name: 'Choose your own password' })).toBeTruthy();
});

test('a register pasted from Excel or a CSV file is understood', () => {
  const want = [{ name: 'Jain, Asha', email: 'a@b.in', room: '101', gender: 'female' }, { name: 'Ravi "RT"', email: 'r@b.in' }];
  expect(toRows('Room No\tStudent Name\tE-mail\tGender\n101\tJain, Asha\ta@b.in\tF\n\tRavi "RT"\tr@b.in\t\n\n').rows).toEqual(want);
  expect(toRows('\uFEFFname,email,room,gender\r\n"Jain, Asha",a@b.in,101,Girl\r\n"Ravi ""RT""",r@b.in,,').rows).toEqual(want);
  expect(toRows('Student,Room\nAsha,101').missing).toEqual(['name', 'email']);
});
