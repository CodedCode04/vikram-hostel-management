import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Leaves } from './Leaves';
import { BIG, Scene, Window, type SceneName } from './Window';

/** The top of a public page: one wall, one colour, one window that opens when you arrive. */
export function Masthead({ title, tone, scene, children }: { title: string; tone: string; scene: SceneName; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOpen(true), 250); return () => clearTimeout(t); }, []);
  return (
    <div className={`relative overflow-hidden ${tone}`}>
      <Leaves />
      <div className="page relative grid grid-cols-[1fr_auto] items-end gap-x-6 gap-y-8 pb-14 pt-32 sm:gap-x-12 lg:pb-20 lg:pt-40">
        <div className="col-span-2 md:col-span-1">
          <h1 className="settle !text-[clamp(3.2rem,10vw,10rem)] !leading-[0.86] [font-stretch:104%]">{title}</h1>
          {children && <p className="mt-6 max-w-2xl text-[1.25rem] leading-snug lg:text-[1.5rem]">{children}</p>}
        </div>
        <div aria-hidden className="mr-[2vw] hidden w-[min(19vw,15rem)] pb-4 md:block"><Window open={open} lit style={{ ...BIG, '--ajar': 0.88 } as CSSProperties}><Scene name={scene} /></Window></div>
      </div>
    </div>
  );
}
