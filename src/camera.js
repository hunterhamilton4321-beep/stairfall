// First-person camera: rides on the rider's neck, not the frame, so stairs rattle without turning to mush.
import * as THREE from 'three'; import { clamp, lerp, wrap } from './track.js';
export function createView(cam) {
  const s = { y: 0, vy: 0, pitch: 0, roll: 0, yaw: 0, fov: 76, look: 0, shake: 0, kick: 0, t: 0, steady: false, crash: null, rel: 0 }, e = new THREE.Euler(0, 0, 0, 'YXZ'), off = new THREE.Vector3(), fwd = new THREE.Vector3();
  const n = (f, o) => Math.sin(s.t * f + o) * .6 + Math.sin(s.t * f * 1.73 + o * 2.1) * .4;
  return {
    s, reset(r) { Object.assign(s, { y: r.y, vy: 0, pitch: r.pitch, roll: 0, yaw: r.yaw, fov: 76, look: 0, shake: 0, kick: 0, crash: null }); },
    land(hit) { s.kick = Math.min(1, hit / 7); s.shake = Math.max(s.shake, clamp(hit / 9, 0, .9)); },
    crash(r, why) { const back = why === 'wall' || why === 'short' ? -.32 : .55; s.crash = { t: 0, p: cam.position.clone(), v: new THREE.Vector3(r.vx * back, Math.max(1.6, r.speed * .16), r.vz * back), q: cam.quaternion.clone(), w: new THREE.Vector3(-3.4 - r.speed * .15, (r.d > 0 ? -1 : 1) * 1.6, (r.d > 0 ? 1 : -1) * 3.1), hit: 1 }; },
    step(dt, r, bike, track) {
      s.t += dt; if (s.crash) { // tumbling over the bars
        const c = s.crash; c.t += dt; c.v.y -= 9.81 * dt; c.p.addScaledVector(c.v, dt); const q = track.project(c.p.x, c.p.z, r.s, 6), gap = track.gapAt(q.s), floor = (gap ? track.height(gap.from) - 4.3 : track.surface(q.s)) + .24, lim = track.width(q.s) - .3;
        if (Math.abs(q.d) > lim && !gap) { const p = track.at(q.s, Math.sign(q.d) * lim); c.p.x = p.x; c.p.z = p.z; c.v.x *= -.3; c.v.z *= -.3; } if (c.p.y < floor) { c.p.y = floor; if (c.v.y < -1) c.hit = Math.max(c.hit, Math.min(1, -c.v.y / 6)); c.v.y = c.v.y < -1.2 ? -c.v.y * .28 : 0; c.v.x *= .72; c.v.z *= .72; c.w.multiplyScalar(.55); }
        const k = c.w.length(); if (k > .01) c.q.multiply(new THREE.Quaternion().setFromAxisAngle(off.copy(c.w).divideScalar(k), k * dt)); c.w.multiplyScalar(Math.exp(-dt * 1.1)); c.hit *= Math.exp(-dt * 5); return;
      }
      const st = bike.st, target = (st.yF + st.yR) / 2, k = s.steady ? 70 : 210, d = s.steady ? 17 : 19, ref = r.ground ? r.vy : r.vy; s.vy += (-(s.y - (s.steady ? r.y : target)) * k - (s.vy - ref) * d) * dt; s.y += s.vy * dt; s.y = clamp(s.y, target - .12, target + .07);
      const rough = r.ground ? (r.stairs ? .5 : .13) * clamp(r.speed / 9, 0, 1.3) + r.skid * .22 : .03; s.shake = Math.max(rough, s.shake * Math.exp(-dt * 4.5)); s.kick *= Math.exp(-dt * 5.5);
      s.pitch = lerp(s.pitch, r.pitch * (r.ground ? .8 : .95) - (r.ground ? 0 : .13), 1 - Math.exp(-dt * (r.ground ? (s.steady ? 5 : 8.5) : 12))); s.roll = lerp(s.roll, r.lean * (s.steady ? .1 : .3), 1 - Math.exp(-dt * 9)); s.yaw += wrap(r.yaw - s.yaw) * (1 - Math.exp(-dt * (r.ground ? 11 : 20)));
      { const lag = wrap(r.yaw - s.yaw); if (Math.abs(lag) > .055) s.yaw += lag - Math.sign(lag) * .055; } s.look = lerp(s.look, clamp(r.ground ? (r.lat / Math.max(5, r.speed)) * .11 : r.steer * .1, -.2, .2), 1 - Math.exp(-dt * 6)); s.fov = lerp(s.fov, 77 + 20 * clamp((r.speed - 3) / 19, 0, 1) ** 1.1 + (r.ground ? 0 : 2.5), 1 - Math.exp(-dt * 3.5));
    },
    apply(r, grip) {
      if (s.crash) { const c = s.crash; cam.position.copy(c.p); cam.quaternion.copy(c.q); cam.position.x += n(47, 1) * .04 * c.hit; cam.position.y += n(53, 2) * .04 * c.hit; cam.fov = lerp(cam.fov, 78, .08); cam.updateProjectionMatrix(); return; }
      const a = s.steady ? .12 : 1, sh = s.shake * a; fwd.set(-Math.sin(r.yaw), 0, -Math.cos(r.yaw));
      off.set(-Math.sin(r.lean) * 1.05, 1.61 - s.kick * .17 * (s.steady ? .4 : 1), .05).applyAxisAngle(THREE.Object3D.DEFAULT_UP, r.yaw); cam.position.set(r.x + off.x, s.y + off.y + n(61, 0) * .011 * sh, r.z + off.z).addScaledVector(fwd, Math.sin(s.pitch) * -.5);
      e.set(-.335 + s.pitch - s.kick * .13 * (s.steady ? .4 : 1) + n(57, 1.3) * .011 * sh, s.yaw + s.look + n(43, 4.2) * .007 * sh, s.roll + n(49, 2.7) * .012 * sh); const gx = grip.x - cam.position.x, gz = grip.z - cam.position.z, down = Math.atan2(grip.y - cam.position.y, Math.max(.05, gx * fwd.x + gz * fwd.z)), limit = Math.atan(Math.tan(s.fov * Math.PI / 360) * (s.steady ? .85 : .89));
      if (e.x - down > limit) e.x = down + limit; // the hands never leave the picture
      cam.quaternion.setFromEuler(e); cam.fov = s.fov; cam.updateProjectionMatrix();
    },
  };
}
