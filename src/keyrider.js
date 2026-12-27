// A test rider that plays like a person on a keyboard: keys are fully on or off, decisions come every 0.07 s or so, and everything is seen a moment late, though they expect a turn already under way to continue.
import { DT } from './physics.js'; import { wrap } from './track.js'; import { rng } from './level.js';
export function keyRider(course, { plan, take = [], delay = 0.2, seed = 1, brakes = true, slop = 0.05 }) {
  const R = rng(seed), seen = []; let turn = 0, steer = 0, pedal = 1, brake = 0, next = 0, off = 0;
  return (r) => {
    seen.push([r.x, r.z, r.yaw, r.s, r.speed, r.track, r.steer]); if (seen.length > Math.round(delay / DT)) seen.shift(); if (r.t < next) return { steer, pedal, brake }; next = r.t + 0.05 + R() * 0.05;
    const [x, z, yaw0, s, v, t] = seen[0], n = seen[Math.min(6, seen.length - 1)]; turn = seen.length > 6 ? wrap(n[2] - yaw0) / (6 * DT) : 0; const yaw = yaw0 + turn * delay, ahead = v * delay, L = 2.6 + v * 0.38 + ahead; off += (R() - 0.5) * slop - off * 0.1; let q;
    if (t === course) { const b = course.branches.find((k) => take.includes(k.name) && s + L > k.from && s < k.from + k.open + 2); q = b ? b.track.at(Math.min(s + L - b.from, b.track.length - 0.5)) : course.at(Math.min(s + L, course.length - 0.5)); } else { const b = r.on, u = s + L; q = u > t.length ? course.at(b.to + u - t.length) : t.at(u); }
    const mid = yaw0 + turn * delay * 0.5, fx = x - Math.sin(mid) * ahead, fz = z - Math.cos(mid) * ahead, e = wrap(Math.atan2(-(q.x - fx), -(q.z - fz)) + off - yaw) * 3.4;
    steer = Math.abs(e) < (steer ? 0.12 : 0.26) ? 0 : Math.sign(e);
    const want = plan.get(t)(s + ahead + v * 0.12); const jump = t.gaps.some((g) => s + ahead > g.from - 13 && s < g.to); brake = brakes && !jump && v > want + (brake ? -0.3 : 0.5) ? 1 : 0; pedal = brake ? 0 : 1; return { steer, pedal, brake };
  };
}
