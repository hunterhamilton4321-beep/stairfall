import test from 'node:test'; import assert from 'node:assert/strict';
import { buildCourse } from '../src/track.js'; import { createRide, DT } from '../src/physics.js'; import { botInput, plans, speedPlan } from '../src/bot.js';
const track = buildCourse(), gap = track.gaps[0], K = 3.6;
// Rides at a chosen take-off speed, then brakes for the corner as hard as needed.
export const ride = (kmh, corner = 26, maxT = 60) => {
  const r = createRide(track), log = { max: 0, air: 0, events: [] }; let lip = 0, land = 0, landT = 1e9;
  while (r.t < maxT && !r.crashed && r.s < 135) {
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
test('holding W over a ramp lands with room to turn', () => { for (const g of track.gaps) { const r = createRide(track), p = track.at(g.from - 40), v = 14.5; Object.assign(r, { x: p.x, y: p.y, z: p.z, s: g.from - 40, yaw: p.th, speed: v, vx: -Math.sin(p.th) * v, vz: -Math.cos(p.th) * v }); let lip = 0, land = 0; while (!r.crashed && !land && r.t < 20) { r.step({ pedal: 1 }); if (!r.ground && r.s < g.to) lip = r.speed * K; if (r.ground && r.s > g.to) land = r.s - g.to; } assert.equal(r.crashed, null); assert.ok(lip < 56, `leaves at ${lip} km/h`); assert.ok(land < 11, `lands ${land} m past the edge`); } });
test('flat out without braking ends in a wall', () => { const r = createRide(track); while (r.t < 40 && !r.crashed) r.step({ ...botInput(track, r, { speed: () => 99 }) }); assert.equal(r.crashed, 'wall'); });
test('hands off never gets far', () => { const r = createRide(track); while (r.t < 30 && !r.crashed) r.step({ pedal: 1 }); assert.equal(r.crashed, 'wall'); assert.ok(r.s < 160); });
test('0 to 40 km/h in 2 to 3.2 s', () => { const r = createRide(track); while (r.speed * K < 40 && r.t < 9) r.step(botInput(track, r, { speed: () => 99 })); assert.ok(r.t > 2 && r.t < 3.2, `took ${r.t}`); });
test('brakes work and never push backwards', () => { const r = createRide(track); while (r.speed * K < 35) r.step(botInput(track, r, { speed: () => 99 })); const s = r.s; let g = 0; while (r.speed > 0.01 && g++ < 900) r.step({ ...botInput(track, r, { speed: () => 0 }), brake: 1, pedal: 0 }); assert.ok(r.s - s > 3 && r.s - s < 14, `${r.s - s} m`); });
test('hard braking runs wider than coasting', () => { const wide = (b) => { const r = createRide(track); r.speed = 10; r.vz = -10; r.vx = 0; for (let i = 0; i < 40; i++) r.step({ steer: 1, brake: b }); return r.lat; }; assert.ok(wide(1) < wide(0) * 0.85, `${wide(1)} ${wide(0)}`); });
test('same inputs, same ride', () => { const a = ride(40), b = ride(40); assert.equal(a.r.x, b.r.x); assert.equal(a.r.t, b.r.t); });

// --- the whole course ---
export const full = (opt, take = []) => { const r = createRide(track), speed = plans(track, opt), log = []; let last = -1; while (r.t < 120 && !r.crashed && !r.finished) { r.step(botInput(track, r, { speed, take })); for (const e of r.events) if (e.type !== 'scrape' || r.t - last > .5) { log.push({ ...e, on: r.track.name, s: +r.s.toFixed(1), t: +r.t.toFixed(2) }); last = r.t; } r.events.length = 0; } return { r, log }; };
if (process.env.TABLE) { const y = track.height(track.length - 1); console.log('length', track.length, 'end height', y.toFixed(2), track.branches.map((b) => `${b.name}: ${b.from}-${b.to} chord ${b.track.length.toFixed(1)} open ${b.open} shut ${b.shut} misses by ${(b.track.height(b.track.length - .01) - track.height(b.to)).toFixed(3)} grades ${b.track.segs.map((g) => g.grade.toFixed(2))}`));
  for (const top of [30, 34, 38, 42, 46, 50, 60]) for (const take of [[], ['jump'], ['steps'], ['jump', 'steps']]) { const { r, log } = full({ skill: .8, top }, take); console.log(top, take.join('+') || 'road', r.finished ? 'FINISH ' + r.t.toFixed(2) : `${r.crashed} on ${r.track.name} at ${r.s.toFixed(1)}`, 'lands', log.filter((e) => e.type === 'land' && e.air > .3).map((e) => `${e.on}@${e.s} hit ${e.hit.toFixed(1)}`).join(', '), 'took', r.shortcuts.join('+')); } }
const T = (skill, top, take) => { const { r } = full({ skill, top }, take); return r.finished ? r.t : Infinity; };
test('the course is about 500 m and drops to the harbour', () => { assert.ok(track.finish > 470 && track.finish < 530); const y = track.height(track.length - 1); assert.ok(y > 2.6 && y < 4.5, `ends at ${y}`); });
test('a careful and a quick rider both finish by road', () => { for (const [k, v] of [[.6, 38], [.8, 42], [.9, 50]]) assert.ok(T(k, v, []) < 90, `skill ${k} top ${v}`); });
test('each shortcut can be ridden and saves time', () => { const road = T(.85, 50, []); for (const n of ['jump', 'steps']) { const t = T(.85, 50, [n]); assert.ok(t < road - .4, `${n}: ${t} against ${road}`); } });
test('the big shortcut gap punishes a slow run', () => { const { r } = full({ skill: .8, top: 31 }, ['jump']); assert.equal(r.crashed, 'short'); });
test('shortcuts meet the road without a step', () => { for (const b of track.branches) { for (const v of [0, 1, 2, 3, b.track.length - 2, b.track.length - .05]) { const p = b.track.at(v), q = track.project(p.x, p.z, v < 20 ? b.from + v : b.to - (b.track.length - v), 6); assert.ok(Math.abs(p.y - track.height(q.s)) < .05, `${b.name} at ${v}: ${p.y - track.height(q.s)}`); } } });
