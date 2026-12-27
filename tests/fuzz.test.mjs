import test from 'node:test'; import assert from 'node:assert/strict'; import { buildCourse } from '../src/track.js'; import { createRide, DT } from '../src/physics.js'; import { botInput, plans } from '../src/bot.js'; import { rng } from '../src/level.js';
const course = buildCourse(), stats = { rides: 0, finished: 0, crashed: 0, switches: 0, worstStep: 0, worstSlide: 0, stuck: [], where: {} };
for (let seed = 1; seed <= 400; seed++) {
  const R = rng(seed), r = createRide(course), take = [['jump'], ['steps'], ['jump', 'steps'], []][seed % 4], speed = plans(course, { skill: .55 + R() * .5, top: 34 + R() * 22 }), sloppy = R() * .9; let wob = 0, until = 0, still = 0; stats.rides++;
  while (r.t < 150 && !r.crashed && !r.finished) {
    if (r.t > until) { wob = (R() - .5) * 2 * sloppy; until = r.t + .1 + R() * .5; } const i = botInput(course, r, { speed, take }), b = [r.x, r.y, r.z, r.track, r.ground, r.vy]; i.steer = Math.max(-1, Math.min(1, i.steer + wob)); r.step(i); r.events.length = 0;
    assert.ok(Number.isFinite(r.x + r.y + r.z + r.yaw + r.speed), `seed ${seed} broke at ${r.s}`); const slide = Math.hypot(r.x - b[0], r.z - b[2]) - r.speed * DT; stats.worstSlide = Math.max(stats.worstSlide, slide);
    if (r.track !== b[3]) { stats.switches++; const st = Math.abs(r.y - b[1] - b[5] * DT); if (st > stats.worstStep) { stats.worstStep = st; stats.at = `${b[3].name}->${r.track.name} ${r.s.toFixed(1)} seed ${seed}`; } }
    still = r.speed < .15 ? still + DT : 0; if (still > 4) { stats.stuck.push(`${seed}:${r.track.name}@${r.s.toFixed(1)}`); break; }
  }
  if (r.finished) stats.finished++; if (r.crashed) { stats.crashed++; const k = `${r.crashed} ${r.track.name}@${Math.round(r.s / 20) * 20}`; stats.where[k] = (stats.where[k] || 0) + 1; }
}
if (process.env.TABLE) console.log(JSON.stringify(stats));
test('400 messy rides: nobody gets stuck', () => assert.deepEqual(stats.stuck, []));
test('changing lanes never jolts or teleports the rider', () => { assert.ok(stats.switches > 200); assert.ok(stats.worstStep < .08, `${stats.worstStep} at ${stats.at}`); assert.ok(stats.worstSlide < .35, `${stats.worstSlide}`); });
test('messy rides both finish and crash', () => { assert.ok(stats.finished > 60 && stats.crashed > 20, `${stats.finished} ${stats.crashed}`); });
