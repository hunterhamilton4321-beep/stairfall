// A simple rider used by the tests and by the headless screenshots.
import { clamp, wrap } from './track.js';
export const botInput = (track, r, plan) => {
  const look = r.s + 2.2 + r.speed * 0.42, p = track.at(Math.min(look, track.length - 0.5), plan.line ? plan.line(look) : 0);
  const want = Math.atan2(-(p.x - r.x), -(p.z - r.z)), v = plan.speed(r.s, r);
  return { steer: clamp(wrap(want - r.yaw) * 3.4, -1, 1), pedal: r.speed < v - 0.15 ? 1 : 0, brake: r.speed > v + 0.4 ? clamp((r.speed - v) * 0.8, 0, 1) : 0 };
};
