import { useState } from 'react';
import { useSend } from '../api';
import { Field, PageTitle, Sheet } from './ui';

/** `first`: someone at the office set the current password, so it has to be replaced before anything else. */
export function Password({ first }: { first?: boolean }) {
  const send = useSend();
  return (
    <>
      <PageTitle title={first ? 'Choose your own password' : 'Change password'}>{first ? 'The one you signed in with was given to you by the hostel office, so someone else knows it.' : 'You’ll stay signed in here and be signed out everywhere else.'}</PageTitle>
      <form className="max-w-sm space-y-4" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; send.mutate({ path: '/auth/password', body: Object.fromEntries(new FormData(f)), done: 'Password changed' }, { onSuccess: () => f.reset() }); }}>
        <Field label={first ? 'Password you were given' : 'Current password'}>{(p) => <input {...p} name="current" type="password" className="input" required autoComplete="current-password" />}</Field>
        <Field label="New password" hint="At least 8 characters.">{(p) => <input {...p} name="next" type="password" className="input" required minLength={8} autoComplete="new-password" />}</Field>
        <button className="btn btn-main" disabled={send.isPending}>{first ? 'Save and continue' : 'Change password'}</button>
      </form>
    </>
  );
}

/** Shows a temporary password once. It is not stored anywhere readable, so it cannot be shown again. */
export function Handover({ name, password, onClose }: { name: string; password: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <Sheet title="Temporary password" onClose={onClose}>
      <p>Give this to {name}. They choose their own when they sign in. It is shown only now.</p>
      <p className="my-5 select-all rounded bg-wall-tint p-4 text-center text-[1.6rem] font-semibold tracking-wide">{password}</p>
      <button className="btn btn-main" onClick={() => navigator.clipboard.writeText(password).then(() => setCopied(true), () => {})}>{copied ? 'Copied' : 'Copy password'}</button>
    </Sheet>
  );
}
