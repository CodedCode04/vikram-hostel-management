import type { ReactNode } from 'react';

/** Beds seen through the window: a filled pillow for each person, an outline for each free bed. */
export function Beds({ taken, capacity, dark }: { taken: number; capacity: number; dark?: boolean }) {
  return (
    <span aria-hidden className="absolute inset-x-1 bottom-1.5 flex justify-center gap-[3px]">
      {Array.from({ length: capacity }, (_, i) => (
        <span key={i} className={`h-2.5 max-w-[0.8rem] flex-1 rounded-t-sm border ${dark ? 'border-shutter-tint' : 'border-ink'} ${i < taken ? (dark ? 'bg-shutter-tint' : 'bg-ink') : ''}`} />
      ))}
    </span>
  );
}

export function Window({ open, lit, children }: { open: boolean; lit?: boolean; children?: ReactNode }) {
  return (
    <span className="window" data-open={open} data-lit={lit}>
      {children}
      <span className="shutter shutter-l" /><span className="shutter shutter-r" />
    </span>
  );
}
