// Assisted mode: eases the brakes on before corners and helps the bike follow the road. It never pedals or picks a line for you, so you can still miss a corner or a gap.
import { speedPlan } from './bot.js';
export const ASSIST = { skill: 0.82, brake: 11.2, ahead: 0.16, soft: 0.9, spare: 1 };
export function createAssist(course) {
  const main = speedPlan(course, { ...ASSIST, top: 90 }), by = new Map([[course, main]]);
  for (const b of course.branches) by.set(b.track, speedPlan(b.track, { ...ASSIST, top: 90, end: main(b.to) }));
  const out = { steer: 0, pedal: 0, brake: 0, assisting: 0, guide: 1 };
  return (input, r) => {
    const over = r.ground && !r.finished ? r.speed - by.get(r.track)(r.s + r.speed * ASSIST.ahead) : -1, a = over > 0 ? Math.min(1, over * ASSIST.soft) : 0;
    out.steer = input.steer; out.brake = Math.max(input.brake, a); out.pedal = over > -0.25 ? 0 : input.pedal; out.assisting = a; return out;
  };
}
