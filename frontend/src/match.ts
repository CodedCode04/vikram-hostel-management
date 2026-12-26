/** The published formula, for the front-page demo only. Real scores always come from the server. */
export interface Habits { sleep: number; clean: number; noise: number; smokes: boolean; okSmoke: boolean }
/** Three of the six real habits, in the same proportions to each other: 25, 17 and 17. */
const WEIGHTS = { sleep: 0.42, clean: 0.29, noise: 0.29 };
const WHY = { sleep: 'Different hours', clean: 'Different tidiness', noise: 'Different noise' };
type Trait = keyof typeof WEIGHTS;
const TRAITS = Object.keys(WEIGHTS) as Trait[];
const gap = (a: Habits, b: Habits, t: Trait) => WEIGHTS[t] * Math.abs(a[t] - b[t]);
export const compatible = (a: Habits, b: Habits) => !((a.smokes && !b.okSmoke) || (b.smokes && !a.okSmoke));
export const similarity = (a: Habits, b: Habits) => Math.round((1 - TRAITS.reduce((n, t) => n + gap(a, b, t), 0)) * 100);

export type Verdict = { score: number | null; why: string };
/** A room is only as good as its weakest pair. */
export function judge(me: Habits, room: Habits[]): Verdict {
  if (room.some((p) => !compatible(me, p))) return { score: null, why: 'Smoking' };
  const worst = room.reduce((w, p) => (similarity(me, p) < similarity(me, w) ? p : w));
  const score = similarity(me, worst);
  if (score >= 75) return { score, why: 'You live alike' };
  return { score, why: WHY[TRAITS.reduce((a, b) => (gap(me, worst, b) > gap(me, worst, a) ? b : a))] };
}
