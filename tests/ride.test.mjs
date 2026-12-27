import test from 'node:test'; import assert from 'node:assert/strict';
import { buildTrack, TEST_SLOPE } from '../src/track.js'; import { createRide, DT } from '../src/physics.js'; import { botInput } from '../src/bot.js';
const track = buildTrack(TEST_SLOPE), gap = track.gaps[0], K = 3.6;
// Rides at a chosen take-off speed, then brakes for the corner as hard as needed.
export const ride = (kmh, corner = 26, maxT = 60) => {
  const r = createRide(track), log = { max: 0, air: 0, events: [] }; let lip = 0, land = 0, landT = 1e9;
  while (r.t < maxT && !r.crashed && !(r.finished && r.speed < 1)) {
    const before = r.s;
    r.step(botInput(track, r, { speed: (s) => (s < gap.to - 1 ? kmh : s > gap.to - 1 && s < 126 ? (r.t > landT + 0.3 ? corner : 99) : 45) / K }));
    if (before < gap.from && r.s >= gap.from) lip = r.speed * K;
    for (const e of r.events) { log.events.push({ ...e, s: r.s }); if (e.type === 'land' && !land && r.s > gap.to - 1) { land = r.s; landT = r.t; } } r.events.length = 0; log.max = Math.max(log.max, r.speed * K);
  }
  return { r, lip, land, ...log };
};
const table = [15, 20, 25, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 54, 60, 70].map((v) => { const q = ride(v); return { target: v, lip: +q.lip.toFixed(1), crash: q.r.crashed || '-', at: +q.r.s.toFixed(1), landsPast: q.land ? +(q.land - gap.to).toFixed(1) : null, hit: +(q.events.find((e) => e.type === "land" && e.s > gap.to - 1)?.hit || 0).toFixed(1), time: +q.r.t.toFixed(2) }; });
if (process.env.TABLE) console.table(table);
const at = (v) => table.find((q) => q.target === v);
test('too slow falls short', () => { for (const v of [15, 20, 25]) assert.equal(at(v).crash, 'short'); });
test('the sweet spot clears the gap and makes the corner', () => { for (const v of [36, 38, 40, 42]) assert.equal(at(v).crash, '-'); });
test('too fast clears the gap but not the corner', () => { for (const v of [54, 60]) { assert.equal(at(v).crash, 'wall'); assert.ok(at(v).at > gap.to + 5); } });
test('flat out without braking ends in a wall', () => { const r = createRide(track); while (r.t < 40 && !r.crashed) r.step({ ...botInput(track, r, { speed: () => 99 }) }); assert.equal(r.crashed, 'wall'); });
test('hands off crashes in the S-bend', () => { const r = createRide(track); while (r.t < 30 && !r.crashed) r.step({ pedal: 1 }); assert.equal(r.crashed, 'wall'); assert.ok(r.s < 50); });
test('0 to 40 km/h in 2 to 3.5 s', () => { const r = createRide(track); while (r.speed * K < 40 && r.t < 9) r.step(botInput(track, r, { speed: () => 99 })); assert.ok(r.t > 1.8 && r.t < 3.6, `took ${r.t}`); });
test('brakes work and never push backwards', () => { const r = createRide(track); while (r.speed * K < 35) r.step(botInput(track, r, { speed: () => 99 })); const s = r.s; let g = 0; while (r.speed > 0.01 && g++ < 900) r.step({ ...botInput(track, r, { speed: () => 0 }), brake: 1, pedal: 0 }); assert.ok(r.s - s > 3 && r.s - s < 14, `${r.s - s} m`); });
test('hard braking runs wider than coasting', () => { const wide = (b) => { const r = createRide(track); r.speed = 10; r.vz = -10; r.vx = 0; const y = r.yaw; for (let i = 0; i < 40; i++) r.step({ steer: 1, brake: b }); return r.yaw - y; }; assert.ok(wide(1) < wide(0) * 0.85, `${wide(1)} ${wide(0)}`); });
test('same inputs, same ride', () => { const a = ride(40), b = ride(40); assert.equal(a.r.x, b.r.x); assert.equal(a.r.t, b.r.t); });
