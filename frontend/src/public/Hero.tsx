import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { motion, useMotionValue, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { Leaves } from '../components/Leaves';
import { BIG, Scene, Window, type SceneName } from '../components/Window';

/** Small windows on the wall, as [left %, top %, how far open, who is in]. Placed clear of the painted words. */
const SMALL: [number, number, number, SceneName][] = [
  [58.2, 15, 0.9, 'reader'], [58.2, 41, 0.35, 'plant'], [58.2, 67, 1, 'music'],
  [95.3, 15, 0.5, 'thali'], [95.3, 41, 1, 'screen'], [95.3, 67, 0.75, 'sleeper'],
];
/** Four lines of different lengths, each stretched to the same measure. */
const LINES: [string, number][] = [['Meet your', 118.9], ['roommate', 114.0], ['before you', 112.1], ['get the key', 109.5]];

/** You stand in front of the hostel, then scroll in through the lit window. */
export default function Hero() {
  const calm = useReducedMotion();
  const section = useRef<HTMLElement>(null);
  const target = useRef<HTMLDivElement>(null);
  const [awake, setAwake] = useState(false);
  const { scrollYProgress: p } = useScroll({ target: section, offset: ['start start', 'end end'] });
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const full = useMotionValue(1);
  const origin = useMotionValue('75% 55%');
  useEffect(() => {
    const measure = () => {
      const el = target.current!;
      const wall = el.offsetParent as HTMLElement;
      const cx = el.offsetLeft + el.offsetWidth / 2;
      const cy = el.offsetTop + el.offsetHeight / 2;
      origin.set(`${cx}px ${cy}px`);
      x.set(wall.offsetWidth / 2 - cx);
      y.set(wall.offsetHeight / 2 - cy);
      full.set(Math.max(wall.offsetWidth / el.offsetWidth, wall.offsetHeight / el.offsetHeight) * 1.08);
    };
    measure();
    const t = setTimeout(() => setAwake(true), 350);
    window.addEventListener('resize', measure);
    return () => { clearTimeout(t); window.removeEventListener('resize', measure); };
  }, [full, origin, x, y]);
  // Eased so the approach is slow and the last step through the frame is quick; exponential, because distance is.
  const near = useTransform(() => { const t = Math.min(1, p.get() / 0.86); return t * t * (3 - 2 * t); });
  const scale = useTransform(() => full.get() ** near.get());
  const dx = useTransform(() => x.get() * near.get());
  const dy = useTransform(() => y.get() * near.get());
  const room = useTransform(p, [0.52, 0.8], [1, 0]);
  const words = useTransform(p, [0, 0.35], [1, 0]);

  return (
    <section ref={section} className={calm ? '' : 'h-[240vh]'}>
      <div className="sticky top-0 h-[100svh] min-h-[49rem] sm:min-h-[52rem] lg:min-h-[38rem] overflow-hidden bg-wall">
        <motion.div className="absolute inset-0" style={calm ? undefined : { scale, x: dx, y: dy, transformOrigin: origin }}>
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-[7%] border-t-[10px] border-wall-deep bg-porch" />
          <div aria-hidden className="hidden lg:block" style={{ '--frame': '6px', '--slat': '8px' } as CSSProperties}>
            {SMALL.map(([left, top, ajar, scene], i) => (
              <span key={i} className="peek absolute block w-[5.2vw]" style={{ left: `${left}%`, top: `${top}%`, translate: '-50% 0' }}>
                <Window open={awake} lit style={{ '--ajar': ajar, '--wait': `${0.15 + i * 0.09}s` } as CSSProperties}><Scene name={scene} /></Window>
              </span>
            ))}
          </div>
          <Leaves />
          <div ref={target} className="absolute inset-x-0 bottom-[11%] mx-auto w-[min(46vw,30svh)] sm:w-[min(40vw,34svh)] lg:bottom-auto lg:left-[calc(76.8%-min(10.5vw,24svh))] lg:right-auto lg:top-[20%] lg:mx-0 lg:w-[min(21vw,48svh)]">
            <Window open={awake} lit style={{ ...BIG, '--ajar': 0.9 } as CSSProperties}><motion.span className="absolute inset-0" style={calm ? undefined : { opacity: room }}><Scene name="roommates" /></motion.span></Window>
          </div>
        </motion.div>
        <motion.div className="pointer-events-none relative flex h-full flex-col px-5 pt-[5.5rem] sm:px-10 lg:justify-center lg:pl-[max(2.5rem,2.8vw)] lg:pt-16" style={calm ? undefined : { opacity: words }}>
          <h1 className="whitespace-nowrap !text-[clamp(3rem,min(13.500vw,9.500svh),4.750rem)] !leading-[0.86] text-porch-dark lg:!text-[min(9.300vw,17svh)]">
            {LINES.map(([text, width]) => <span key={text} className="settle block" style={{ fontStretch: `${width}%` }}>{text}{' '}</span>)}
          </h1>
          <div className="pointer-events-auto mt-5 max-w-md lg:mt-8 lg:max-w-[min(36rem,44vw)]">
            <p className="text-[1.1rem] font-medium leading-snug lg:text-[1.35rem]">Eight university hostels in Ujjain, one application, and a room chosen by how you actually live.</p>
            <div className="mt-5 flex flex-wrap gap-3 lg:mt-7"><Link to="/eligibility" className="btn btn-porch lg:btn-big">Check if you qualify</Link><Link to="/hostels" className="btn btn-plain lg:btn-big">See the hostels</Link></div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
