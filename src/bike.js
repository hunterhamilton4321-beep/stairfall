// The rider's view of the bike: suspension, steering, spinning wheels, arms that reach the bars.
import { file } from './files.js'; import * as THREE from 'three'; import { loader } from './world.js'; import { surface } from './materials.js'; import { clamp, lerp } from './track.js';
const RAD = .37, FRONT = .62, REAR = -.60;
export async function createBike(scene, tex) {
  const { scene: g } = await loader.loadAsync(file('bike.glb')), get = (n) => g.getObjectByName(n), S = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const lib = { rubber: S({ roughness: .82 }), paint: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .42, clearcoat: .7, clearcoatRoughness: .16 }), alloy: S({ roughness: .34, metalness: .9 }), steel: S({ roughness: .28, metalness: 1 }), brass: S({ roughness: .2, metalness: 1 }), fabric: surface(tex, 'fabric', { scale: .04, normal: .7 }) };
  for (const m of Object.values(lib)) { const f = m.onBeforeCompile, k = m.customProgramCacheKey(); m.onBeforeCompile = (s, r) => { f.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = 0.;'); }; m.customProgramCacheKey = () => 'bike' + k; }
  g.traverse((o) => { if (o.isMesh) { o.material = lib[o.material.name.split('.')[0]] || lib.paint; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
  const root = new THREE.Group(); root.add(g); scene.add(root); const steer = get('steer'), lower = get('lower'), wf = get('wheelF'), wr = get('wheelR'), sq = steer.quaternion.clone(), lp = lower.position.clone(), hands = [];
  g.updateMatrixWorld(true);
  const arms = ['L', 'R'].map((k) => { const m = get('arm' + k), w = get('wrist' + k), a = new THREE.Group(); a.position.setFromMatrixPosition(w.matrixWorld); g.add(a); a.updateMatrixWorld(true); a.attach(m); hands.push(get('hand' + k), a); return { a, w, side: k === 'L' ? -1 : 1 }; });
  const st = { yF: 0, yR: 0, vF: 0, vR: 0, comp: 0, spin: 0, rough: 0, hF: 0, hR: 0 }, q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), t = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0);
  // Height of a wheel rolling over the real step edges, not the smooth line the physics rides.
  const roll = (track, s) => { let h = -1e9; for (let i = -6; i <= 6; i++) { const x = (i / 6) * RAD * .98; h = Math.max(h, track.surface(clamp(s + x, 0, track.length - .01)) + Math.sqrt(RAD * RAD - x * x) - RAD); } return h; };
  const api = {
    root, st, hands, grip: new THREE.Vector3(),
    reset(r, track) { st.yF = track.height(r.s + FRONT); st.yR = track.height(Math.max(0, r.s + REAR)); st.vF = st.vR = st.comp = st.rough = 0; hands.forEach((h) => { h.visible = true; }); },
    step(dt, r, track) { // two springs, one over each wheel
      const airborne = !r.ground, c = Math.cos(r.yaw - track.heading(r.s));
      if (airborne) { const p = Math.sin(r.pitch); st.hF = st.yF = r.y + p * FRONT; st.hR = st.yR = r.y + p * REAR; st.vF = st.vR = r.vy; st.comp = lerp(st.comp, -.05, 1 - Math.exp(-dt * 14)); }
      else {
        const over = (s, d) => (track.gapAt(s) ? track.height(d < 0 ? r.s : r.s) : roll(track, s)); st.hF = over(r.s + FRONT * c, 1); st.hR = over(Math.max(0, r.s + REAR * c), -1);
        const slopeV = r.vy; for (const k of ['F', 'R']) { const y = 'y' + k, w = 'v' + k, f = k === 'F' ? 620 : 520, d = k === 'F' ? 21 : 24; st[w] += (-(st[y] - st['h' + k]) * f - (st[w] - slopeV) * d) * dt; st[y] += st[w] * dt; const lo = st['h' + k] - .12, hi = st['h' + k] + .05; if (st[y] < lo) { st[y] = lo; if (st[w] < slopeV) st[w] = slopeV; } if (st[y] > hi) { st[y] = hi; if (st[w] > slopeV) st[w] = slopeV; } }
        st.comp = clamp(st.hF - st.yF, -.05, .15);
      }
      st.spin -= (r.speed / RAD) * dt;
    },
    pose(r) {
      const pitch = Math.atan2(st.yF - st.yR, FRONT - REAR), mid = (st.yF * -REAR + st.yR * FRONT) / (FRONT - REAR); root.position.set(r.x, mid, r.z); e.set(pitch, r.yaw, r.lean); root.quaternion.setFromEuler(e);
      const ang = r.steer * lerp(.42, .07, clamp(r.speed / 13, 0, 1)) + (r.ground ? 0 : r.steer * .1); steer.quaternion.copy(sq).multiply(q.setFromAxisAngle(Y, ang)); lower.position.copy(lp); lower.position.y += st.comp; wf.rotation.x = st.spin; wr.rotation.x = st.spin; root.updateMatrixWorld(true); api.grip.set(0, 0, 0);
      for (const { a, w, side } of arms) { v.setFromMatrixPosition(w.matrixWorld); api.grip.addScaledVector(v, .5); g.worldToLocal(v); a.position.copy(v); t.set(side * .52, 1.13 - st.comp * .3, .16).sub(v).normalize(); a.quaternion.setFromUnitVectors(Z, t); }
    },
  }; return api;
}
