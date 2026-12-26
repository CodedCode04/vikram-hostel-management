import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';

export const rupees = (n: number) => (n === 0 ? 'No fee' : `₹${n.toLocaleString('en-IN')}`);
export const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const seater = (n: number) => ['Any room', 'Single room', '2-seater', '3-seater', '4-seater'][n] ?? `${n}-seater`;

export const Loading = () => <p role="status" className="page py-16 text-ink-soft">Loading…</p>;

export function Failed({ error, retry }: { error: Error; retry?: () => void }) {
  return (
    <div role="alert" className="panel max-w-xl">
      <p className="mb-4">{error.message}</p>
      {retry && <button className="btn btn-plain" onClick={() => retry()}>Try again</button>}
    </div>
  );
}

/** Loading and error handling for one query, so pages only describe the good case. */
export function Load<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.error) return <Failed error={query.error} retry={query.refetch} />;
  return <p role="status" className="py-10 text-ink-soft">Loading…</p>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line-strong px-6 py-10">
      <h3>{title}</h3>
      {children && <div className="mt-2 max-w-prose text-ink-soft">{children}</div>}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: (props: { id: string; 'aria-describedby'?: string }) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">{label}</label>
      {children({ id, 'aria-describedby': hint ? `${id}-hint` : undefined })}
      {hint && <p id={`${id}-hint`} className="mt-1 text-[0.95rem] text-ink-soft">{hint}</p>}
    </div>
  );
}

/** A row of mutually exclusive buttons, built on radios so the keyboard and screen readers just work. */
export function Choice<T extends string | number | boolean>({ label, options, value, onChange, hint }: {
  label: string; hint?: string; options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1 font-semibold">{label}</legend>
      {hint && <p className="mb-2 text-[0.95rem] text-ink-soft">{hint}</p>}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={String(o.value)} className="cursor-pointer">
            <input type="radio" name={name} className="peer sr-only" checked={value === o.value} onChange={() => onChange(o.value)} />
            <span className="flex min-h-[2.75rem] items-center rounded border border-line-strong bg-white px-4 leading-tight transition-colors hover:border-shutter peer-checked:border-shutter peer-checked:bg-shutter peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sun-mark">
              {o.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const TONES = { good: 'bg-neem-tint text-neem', wait: 'bg-sun-tint text-sun', bad: 'bg-porch-tint text-porch', calm: 'bg-shutter-tint text-shutter' };
export type Tone = keyof typeof TONES;
export const Badge = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <span className={`inline-block whitespace-nowrap rounded-sm px-2 py-0.5 text-[0.95rem] font-semibold leading-snug ${TONES[tone]}`}>{children}</span>
);

export const band = (score: number): { tone: Tone; word: string } => (score >= 75 ? { tone: 'good', word: 'Strong' } : score >= 55 ? { tone: 'wait', word: 'Fair' } : { tone: 'bad', word: 'Weak' });
export function Score({ value }: { value: number }) {
  const b = band(value);
  return <Badge tone={b.tone}>{value}% {b.word.toLowerCase()}</Badge>;
}

export function Reasons({ tags, cautions }: { tags: string[]; cautions: string[] }) {
  if (!tags.length && !cautions.length) return null;
  return (
    <ul className="space-y-0.5 text-[1rem]">
      {tags.map((t) => <li key={t} className="flex gap-2"><span aria-hidden className="font-bold text-neem">+</span>{t}</li>)}
      {cautions.map((t) => <li key={t} className="flex gap-2"><span aria-hidden className="font-bold text-porch">−</span>{t}</li>)}
    </ul>
  );
}

/** Native dialog: focus trap, Escape and inert background come from the browser. */
export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current!;
    if (!el.open) el.showModal();
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);
  return (
    <dialog
      ref={ref} aria-labelledby={id} onClose={onClose}
      onMouseDown={(e) => { if (e.target === ref.current) ref.current?.close(); }}
      className={`m-auto max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg p-0 text-ink ${wide ? 'max-w-3xl' : 'max-w-xl'}`}
    >
      <div className="p-6 sm:p-8">
        <div className="mb-5 flex items-start justify-between gap-6">
          <h2 id={id} className="!text-[2rem]">{title}</h2>
          <button className="btn btn-plain btn-small" onClick={() => ref.current?.close()}>Close</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Photo({ src, alt, className = '', sizes = '100vw', eager }: { src: string; alt: string; className?: string; sizes?: string; eager?: boolean }) {
  return (
    <img
      src={src} srcSet={`${src.replace('.webp', '-sm.webp')} 720w, ${src} 1600w`} sizes={sizes} alt={alt}
      loading={eager ? 'eager' : 'lazy'} decoding="async" className={`bg-wall-tint object-cover ${className}`}
    />
  );
}

export function PageTitle({ title, children, aside }: { title: string; children?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="max-w-2xl">
        <h1 className="!text-[clamp(2.25rem,1.6rem+2vw,3.25rem)]">{title}</h1>
        {children && <p className="mt-3 text-ink-soft">{children}</p>}
      </div>
      {aside}
    </div>
  );
}
