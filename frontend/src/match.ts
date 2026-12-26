/** The published formula, for the front-page demo only. Real scores always come from the server. */
export interface Habits { sleep: number; clean: number; smokes: boolean; okSmoke: boolean }
export const compatible = (a: Habits, b: Habits) => !((a.smokes && !b.okSmoke) || (b.smokes && !a.okSmoke));
export const similarity = (a: Habits, b: Habits) => Math.round((1 - (0.6 * Math.abs(a.sleep - b.sleep) + 0.4 * Math.abs(a.clean - b.clean))) * 100);

export type Verdict = { score: number | null; why: string };
/** A room is only as good as its weakest pair. */
export function judge(me: Habits, room: Habits[]): Verdict {
  if (room.some((p) => !compatible(me, p))) return { score: null, why: 'Smoking dealbreaker' };
  const score = Math.min(...room.map((p) => similarity(me, p)));
  const worst = room.reduce((w, p) => (similarity(me, p) < similarity(me, w) ? p : w));
  if (score >= 75) return { score, why: 'You live alike' };
  return { score, why: Math.abs(me.sleep - worst.sleep) * 0.6 > Math.abs(me.clean - worst.clean) * 0.4 ? 'Different sleep hours' : 'Different tidiness' };
}
