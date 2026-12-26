const LEAVES = Array.from({ length: 240 }, (_, i) => {
  const r = (n: number) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
  // Thick at the top right, thinning towards the ground.
  const x = 1000 - r(1) ** 1.5 * 960; const y = r(2) ** 1.5 * 600;
  return { x, y, a: r(3) * 360, s: 0.35 + r(4) * 0.55 };
});

/** Shadows of the neem trees that stand in front of the hostels. */
export const Leaves = () => (
  <svg aria-hidden className="leaves" viewBox="0 0 1000 600" preserveAspectRatio="xMaxYMin slice" fill="#3d0a1c">
    <path d="M1010 20C800 40 640 120 520 260M900 40C860 160 780 250 700 330M1010 160C920 200 860 300 840 420" stroke="#3d0a1c" strokeWidth="4" fill="none" />
    {LEAVES.map((l, i) => <path key={i} d="M0 0c12-14 34-14 46 0-12 12-34 12-46 0z" transform={`translate(${l.x.toFixed(0)} ${l.y.toFixed(0)}) rotate(${l.a.toFixed(0)}) scale(${l.s.toFixed(2)})`} />)}
  </svg>
);
