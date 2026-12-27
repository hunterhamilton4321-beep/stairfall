// Sun shadows, cheaply. The town stands still, so its shadow picture is kept and redrawn only every few metres; the bike gets a small, sharp one of its own every frame.
import * as THREE from 'three'; import { SUN_DIR } from './sky.js';
const C = THREE.ShaderChunk, all = 'i < NUM_DIR_LIGHTS', end = 'vDirectionalShadowCoord[ i ] ) : 1.0;'; if (!C.lights_fragment_begin.includes(all) || !C.lights_fragment_begin.includes(end)) throw new Error('three.js lighting changed: update shade.js');
// The second light only carries the bike's shadow: it gives no light and is never shaded.
C.lights_fragment_begin = C.lights_fragment_begin.replace(all, 'i < 1').replace(end, `${end}
		#if NUM_DIR_LIGHT_SHADOWS > 1
		directLight.color *= receiveShadow ? getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] ) : 1.0;
		#endif`);
export function createShade(renderer, scene, color, power) {
  const light = (half, size, near, far, bias, normal, radius, I) => { const l = new THREE.DirectionalLight(color, I), c = l.shadow.camera; l.castShadow = true; l.shadow.mapSize.set(size, size); c.left = c.bottom = -half; c.right = c.top = half; c.near = near; c.far = far; l.shadow.bias = bias; l.shadow.normalBias = normal; l.shadow.radius = radius; scene.add(l, l.target); return l; };
  const sun = light(44, 4096, 10, 420, -.0006, .035, 1.6, power), own = light(3.2, 1024, 1, 60, -.0008, .012, 2, 0);
  const R = new THREE.Matrix4().lookAt(SUN_DIR, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), Ri = R.clone().invert(), p = new THREE.Vector3(), at = new THREE.Vector3(1e9, 0, 0), api = { sun, bike: null, drawn: 0, stale: true };
  // Move in whole shadow pixels so edges never crawl.
  const place = (l, pos, half, size, far) => { const tx = 2 * half / size; p.copy(pos).applyMatrix4(Ri); p.x = Math.round(p.x / tx) * tx; p.y = Math.round(p.y / tx) * tx; p.applyMatrix4(R); l.target.position.copy(p); l.position.copy(p).addScaledVector(SUN_DIR, far); l.updateMatrixWorld(); l.target.updateMatrixWorld(); };
  const want = new THREE.Vector3(); api.follow = (pos, dir) => { want.copy(pos).addScaledVector(dir, 26); if (want.distanceToSquared(at) > 25) api.stale = true; };
  const S = renderer.shadowMap, draw = S.render.bind(S);
  S.render = (lights, sc, cam) => { if (sc !== scene || !lights.length) return draw(lights, sc, cam); const b = api.bike;
    if (api.stale || !sun.shadow.map) { const v = b?.visible; if (b) b.visible = false; at.copy(want); place(sun, at, 44, 4096, 210); draw([sun], sc, cam); if (b) b.visible = v; api.stale = false; api.drawn++; }
    if (b) { place(own, b.position, 3.2, 1024, 40); draw([own], b, cam); } };
  return api;
}
