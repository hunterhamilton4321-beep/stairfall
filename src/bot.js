// A rider that plans its speed like a person would: slow enough for the next corner, fast enough for the next gap. Used by tests and headless pictures.
import { clamp, wrap, DS } from './track.js';
import { TUNE } from './physics.js';
// Fastest sensible speed at every point (m/s), working backwards from corners. skill 1 uses nearly all the grip.
export function speedPlan(track, { skill = 0.8, top = 60, brake = 5.2, end = null, spare = 0 } = {}) {
  const n = track.n, V = new Float64Array(n), cap = top / 3.6;
  for (let i = 0; i < n; i++) { const s = i * DS, k = Math.abs(track.curvature(Math.min(s, track.length))), g = TUNE.grip * (track.stairAt(s) ? TUNE.stairGrip : 1); V[i] = Math.min(cap, Math.sqrt((g * skill) / Math.max(k, 1e-4))); }
  if (end) V[n - 1] = Math.min(V[n - 1], end);
  for (let i = n - 2; i >= 0; i--) { const s = i * DS, air = track.gaps.some((g) => s > g.from - 0.5 && s < g.to + 5); V[i] = Math.min(V[i], air ? V[i + 1] : Math.sqrt(V[i + 1] ** 2 + 2 * (brake * (track.stairAt(s) ? 0.75 : 1) * skill + 9.81 * track.slope(s) * 0.9) * DS)); }
  for (const g of track.gaps) { const need = 3.55 + g.drop * -0.35 + (g.to - g.from) * 1.05 + spare; for (let i = Math.floor((g.from - 14) / DS); i * DS < g.to; i++) if (i >= 0) V[i] = Math.max(V[i], Math.min(cap, need)); } // commit to the jump
  return (s) => V[clamp(Math.round(s / DS), 0, n - 1)];
}
export const plans = (course, opt) => new Map(course.all.map((t) => { const b = course.branches.find((q) => q.track === t), m = opt && speedPlan(course, opt); return [t, speedPlan(t, { ...opt, end: b && m ? m(b.to) : null })]; }));
// plan: { speed: Map or function, take: ['jump', 'steps'] }
export const botInput = (course, r, plan) => {
  const t = r.track || course, L = 2.2 + r.speed * 0.36; let p;
  if (t === course) { const b = (course.branches || []).find((q) => plan.take?.includes(q.name) && r.s + L > q.from && r.s < q.from + q.open + 2); p = b ? b.track.at(Math.min(r.s + L - b.from, b.track.length - 0.5)) : course.at(Math.min(r.s + L, course.length - 0.5)); }
  else { const b = r.on, q = r.s + L; p = q > t.length ? course.at(b.to + q - t.length) : t.at(q); }
  const want = Math.atan2(-(p.x - r.x), -(p.z - r.z)), v = typeof plan.speed === 'function' ? plan.speed(r.s, r) : plan.speed.get(t)(r.s + r.speed * 0.12);
  return { steer: clamp(wrap(want - r.yaw) * 3.4, -1, 1), pedal: r.speed < v - 0.15 ? 1 : 0, brake: r.speed > v + 0.4 ? clamp((r.speed - v) * 0.8, 0, 1) : 0 };
};
