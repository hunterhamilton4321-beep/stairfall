// Bike physics at a fixed 120 Hz. Pure and deterministic: same inputs, same ride (the ghost will rely on that).
import { clamp, lerp, wrap } from './track.js';

export const DT = 1 / 120;
export const TUNE = {
  gravity: 9.81,
  pedal: 5.4, pedalTop: 14.5,        // push from a standstill, and the speed where pedalling stops helping (m/s)
  brake: 15, drag: 0.0062, roll: 0.25,
  grip: 14.5, stairGrip: 0.74,        // sideways grip in m/s2; share left on stairs
  tightest: 2.6,                     // turning radius at walking pace
  steerIn: 5.5, steerOut: 9,         // how fast a key press becomes steering
  curve: 1.7, reach: 0.5, settle: 2.6, // above 1 = gentler taps; how close full lock gets to the grip limit; how firmly the bike straightens when you let go
  flow: 0.85,                        // Assisted only: share of each bend the bike takes by itself
  ownReach: 0.6,                     // Manual: the same as reach, when every bit of turning is yours
  body: 0.4,                         // half the handlebar width kept clear of walls
  wallCrash: 4.8,                    // speed into the wall that ends the run (m/s)
  hardLanding: 9.5, sideways: 0.75,  // landing impact (m/s) and angle (rad) that end the run
  airTurn: 1.35, absorb: 5,          // turning in the air; how well the rider soaks up crests
  front: 0.62,                       // front axle ahead of the rider
};

export function createRide(course, tune = TUNE) {
  const r = {}; let track = course;
  r.reset = () => {
    track = course;
    const p = track.at(track.spawn);
    Object.assign(r, { x: p.x, y: p.y, z: p.z, yaw: p.th, vx: 0, vy: 0, vz: 0, speed: 0, s: track.spawn, d: 0, steer: 0, lean: 0, pitch: Math.atan(track.slope(track.spawn)),
      ground: true, air: 0, lastAir: 0, skid: 0, brake: 0, pedal: 0, t: 0, crashed: null, finished: false, track, progress: track.spawn, shortcuts: [], time: null, fork: 0, stairs: false, lat: 0, events: [] });
  };
  const crash = (why, hit) => { r.crashed = why; r.events.push({ type: 'crash', why, hit }); };

  // Which road are we on? Where a shortcut leaves or rejoins, the rider belongs to whichever lane they are nearer the middle of.
  const place = (p) => {
    if (track === course) {
      for (const b of course.branches || []) if (p.s > b.from + 1 && p.s < b.from + b.open * 1.15 + 2) { const q = b.track.project(r.x, r.z, p.s - b.from, 6); if (q.s > 1 && Math.abs(q.d) / b.track.width(q.s) < Math.abs(p.d) / track.width(p.s) - 0.12) { r.on = b; track = r.track = b.track; if (!r.shortcuts.includes(b.name)) r.shortcuts.push(b.name); r.progress = b.from + q.s; return q; } }
      r.progress = p.s; return p;
    }
    const b = r.on, L = track.length; r.progress = b.from + (p.s / L) * (b.to - b.from);
    if (p.s < b.open + 1.5 || p.s > L - b.shut - 1.5) { const q = course.project(r.x, r.z, p.s < L / 2 ? b.from + p.s : b.to - (L - p.s), 8); if (p.s > L - 0.6 || Math.abs(q.d) / course.width(q.s) < Math.abs(p.d) / track.width(p.s) - 0.12) { track = r.track = course; r.progress = q.s; return q; } }
    return p;
  };

  r.step = (input) => {
    if (r.crashed) return;
    const T = tune, dt = DT, guide = input.guide || r.finished ? 1 : 0; r.t += dt; // guide: the bike helps follow the road (Assisted). Without it, it turns only when you steer.
    let want = clamp(input.steer || 0, -1, 1), brake = clamp(input.brake || 0, 0, 1), pedal = brake > 0.05 ? 0 : clamp(input.pedal || 0, 0, 1);
    if (r.finished) { pedal = 0; brake = 0.75; want = clamp(wrap(track.heading(r.s + 4) - r.yaw) * 2 - r.d * 0.25, -1, 1); }
    r.steer += clamp(want - r.steer, -dt * (want === 0 ? T.steerOut : T.steerIn), dt * (want === 0 ? T.steerOut : T.steerIn));
    r.pedal = pedal; r.brake = lerp(r.brake, brake, 1 - Math.exp(-dt * 18));
    r.stairs = !!track.stairAt(r.s);
    let v = Math.hypot(r.vx, r.vz);

    if (r.ground) {
      // At a fork, straight on leads into the shortcut; steering into the bend takes the road. The latest press decides.
      const fork = track === course ? (course.branches || []).find((b) => r.s > b.from - 7 && r.s < b.from + b.open + 2) : null; if (!fork) r.fork = 0; else if (Math.abs(r.steer) > 0.2) r.fork = Math.sign(r.steer) === Math.sign(track.curvature(fork.from + 4)) ? 1 : 0;
      const straight = fork && !r.fork && r.s > fork.from, rel = wrap(r.yaw - track.heading(r.s)), aim = straight ? wrap(r.yaw - fork.track.heading(r.s - fork.from)) : rel, slope = track.slope(r.s) * Math.cos(rel);
      const grip = T.grip * (r.stairs ? T.stairGrip : 1);
      let a = -T.gravity * slope / Math.sqrt(1 + slope * slope);
      a += pedal * T.pedal * clamp(1.15 - v / T.pedalTop, 0, 1) * (r.stairs ? 0.6 : 1);
      a -= T.drag * v * v + (v > 0.05 ? T.roll + (r.stairs ? 0.7 : 0) : 0);
      const brk = Math.min(r.brake * T.brake, grip * 0.92);
      const v0 = v; v = Math.max(0, v + a * dt); v = Math.max(0, v - brk * dt); if (v0 < 0.02 && a < 0) v = 0;
      // Braking and turning share the same grip, so hard braking makes the bike run wide.
      const side = grip * Math.sqrt(Math.max(0.08, 1 - (Math.min(1, (1.2 * brk) / grip)) ** 2));
      const road = track.curvature(Math.min(track.length - 0.01, r.s + v * 0.08)), ask = (fork && !r.fork ? 0 : T.flow * guide) * road * Math.max(0, Math.cos(rel)) + Math.sign(r.steer) * Math.abs(r.steer) ** T.curve * Math.min(1 / T.tightest, ((guide ? T.reach : T.ownReach) * grip) / Math.max(1, v * v)), max = side / Math.max(1, v * v);
      const k = clamp(ask, -max, max), over = Math.abs(ask) > max * 1.001 && v > 5 ? Math.min(1, Math.abs(ask) / max - 1) : 0;
      r.yaw += k * v * dt;
      if (guide && Math.abs(input.steer || 0) < 0.05 && Math.abs(aim) < 0.7) r.yaw -= aim * (1 - Math.exp(-dt * T.settle)) * clamp(v / 6, 0, 1); // the bike settles straight when you let go
      // Tyres pull the direction of travel round to where the bike points.
      let dir = v > 0.05 && v0 > 0.05 ? Math.atan2(-r.vx, -r.vz) : r.yaw;
      const slip = wrap(r.yaw - dir); dir += slip * (1 - Math.exp(-dt * (13 - 6 * r.brake) * (r.stairs ? 0.7 : 1)));
      v = Math.max(0, v - (Math.abs(slip) * 2.2 + over * 1.1) * dt);
      r.skid = lerp(r.skid, clamp(over * 1.2 + Math.max(0, Math.abs(slip) - 0.07) * 4 + (r.brake > 0.8 && v > 5 ? 0.35 : 0), 0, 1), 1 - Math.exp(-dt * 14));
      r.lat = k * v * v; r.lean = lerp(r.lean, Math.atan(r.lat / T.gravity) * 0.55, 1 - Math.exp(-dt * 10));
      r.vx = -Math.sin(dir) * v; r.vz = -Math.cos(dir) * v; r.vy = slope * v;
      r.pitch = lerp(r.pitch, Math.atan(slope), 1 - Math.exp(-dt * 16));
    } else {
      r.air += dt; r.skid = 0; r.lat = 0;
      r.vy -= T.gravity * dt; r.yaw += r.steer * T.airTurn * dt;
      r.lean = lerp(r.lean, r.steer * 0.28, 1 - Math.exp(-dt * 4));
      r.pitch = lerp(r.pitch, Math.atan2(r.vy, Math.max(4, v)) * 0.8, 1 - Math.exp(-dt * 3.2));
    }

    r.x += r.vx * dt; r.z += r.vz * dt;
    const p = place(track.project(r.x, r.z, r.s)); r.s = p.s; r.d = p.d; r.speed = v;

    const gap = track.gapAt(r.s), h = track.height(r.s);
    if (r.ground) {
      const fall = r.y + r.vy * dt - 0.5 * (T.gravity + T.absorb) * dt * dt * 2;
      if (gap || fall > h + 0.0006) { r.ground = false; r.air = 0; r.y += r.vy * dt; } else r.y = h;
    } else {
      r.y += r.vy * dt;
      const g = track.gaps.find((q) => r.s > q.from && r.s < q.to + 0.3);
      if (g && r.s + T.front >= g.to && r.s < g.to) { // the front wheel reaches the far edge
        const miss = track.height(g.to + 1e-3) - (r.y + Math.sin(r.pitch) * T.front);
        if (miss > 0.32) { crash('short', miss); return; }
      }
      if (gap) { if (r.y < track.height(gap.to + 1e-3) - 2.6) { crash('short', 3); return; } }
      else if (r.y <= h) {
        const rel = wrap(r.yaw - p.th), slope = track.slope(r.s), hit = Math.max(0, (slope * v * Math.cos(wrap(Math.atan2(-r.vx, -r.vz) - p.th)) - r.vy) / Math.sqrt(1 + slope * slope));
        const off = Math.abs(wrap(r.yaw - Math.atan2(-r.vx, -r.vz)));
        r.y = h; r.ground = true; r.lastAir = r.air;
        if (hit > T.hardLanding) { crash('hard', hit); return; }
        if (off > T.sideways && v > 4) { crash('sideways', hit); return; }
        if (r.air > 0.12) { r.events.push({ type: 'land', hit, air: r.air }); const keep = 1 - clamp((hit - 2.5) * 0.02, 0, 0.12); r.vx *= keep; r.vz *= keep; }
        r.vy = slope * v * Math.cos(rel);
      }
    }

    // Walls: a graze scrapes speed off, anything squarer ends the run. Gaps have open sides.
    const lim = track.width(r.s) - T.body;
    if (Math.abs(r.d) > lim) {
      const sg = Math.sign(r.d), lx = -Math.cos(p.th) * sg, lz = Math.sin(p.th) * sg, into = r.vx * lx + r.vz * lz;
      if (into > T.wallCrash) { crash('wall', into); return; }
      const push = Math.abs(r.d) - lim; r.x -= lx * push; r.z -= lz * push; r.d = lim * sg;
      if (into > 0) {
        r.vx -= lx * into * 1.25; r.vz -= lz * into * 1.25; const keep = 1 - clamp(into * 0.05, 0.002, 0.16); r.vx *= keep; r.vz *= keep;
        r.yaw += clamp(wrap(p.th - r.yaw), -0.06, 0.06); if (into > 0.35) r.events.push({ type: 'scrape', hit: into, side: sg });
      }
    }
    if (!r.finished && track === course && r.s >= track.finish) { r.finished = true; r.time = r.t - clamp((r.s - track.finish) / Math.max(1, v), 0, DT); r.events.push({ type: 'finish', t: r.time }); }
  };
  r.reset(); return r;
}
