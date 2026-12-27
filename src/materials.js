import * as THREE from 'three';
import { shared, SUN_COLOR } from './sky.js';
const T = import.meta.env.BASE_URL + 'assets/tex/';
export async function loadTextures(aniso, onProgress) {
  const ld = new THREE.TextureLoader(), tex = {}, jobs = []; let done = 0;
  const get = (key, file, srgb) => jobs.push(ld.loadAsync(T + file).then((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; tex[key] = t; onProgress?.(++done / jobs.length); }));
  for (const n of ['paving', 'cobble', 'rubble', 'plaster', 'limestone', 'wood', 'clay', 'ground', 'fabric']) { get(n, n + '_c.webp', true); get(n + 'N', n + '_n.jpg'); }
  get('foliage', 'foliage.webp', true); get('noise', 'noise.png'); await Promise.all(jobs); shared.uNoise.value = tex.noise; return tex;
}
// Our normal maps hold x, y and roughness. baked: vertices carry precomputed bounce light and far-away sun shadow.
export function surface(tex, name, { baked = false, scale = 1, normal = 1, foliage = false, terrain = false, ...rest } = {}) {
  const map = tex[name], nm = tex[name + 'N'], s = (t) => { if (!t || scale === 1) return t; const c = t.clone(); c.repeat.setScalar(1 / scale); c.needsUpdate = true; return c; };
  const m = new THREE.MeshStandardMaterial({ map: s(map), normalMap: s(nm) || null, vertexColors: true, roughness: 1, metalness: 0, ...rest }); if (nm) m.normalScale.setScalar(normal);
  const packed = !!nm;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = shared.uNoise; sh.uniforms.uRock = { value: tex.rubble };
    if (baked) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 bake; varying vec4 vBake;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = vec4(bake.rgb * bake.rgb * 8., bake.a);');
    if (terrain) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWN = normal;');
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uNoise, uRock;${baked ? 'varying vec4 vBake;' : ''}${terrain ? 'varying vec3 vWN;' : ''}`);
    f = f.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 wp = cameraPosition + vFogRel; ${foliage ? '' : `{ float a = texture2D(uNoise, (wp.xz + wp.y * .7) * .031).r, b = texture2D(uNoise, (wp.zx - wp.y) * .23).g; diffuseColor.rgb *= .74 + .36 * a + .18 * b; }`}
      ${terrain ? 'float rk = smoothstep(.80, .62, vWN.y + (texture2D(uNoise, wp.xz * .05).g - .5) * .3); vec3 aw = abs(vWN); vec3 rc = texture2D(uRock, (aw.x > aw.z ? wp.zy : wp.xy) * .11).rgb * vec3(1.05, .92, .78); diffuseColor.rgb = mix(diffuseColor.rgb, rc, rk);' : ''}`);
    if (packed) {
      f = f.replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.z = sqrt(saturate(1. - dot(mapN.xy, mapN.xy))); mapN.xy *= normalScale;'));
      f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= texture2D(normalMap, vNormalMapUv).b;');
    }
    if (baked) {
      let l = THREE.ShaderChunk.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );', 'irradiance += vBake.rgb * 1.3;').replace('radiance += iblRadiance;', 'radiance += iblRadiance * saturate(dot(vBake.rgb, vec3(.25)));');
      f = f.replace('#include <lights_fragment_maps>', l);
      let b = THREE.ShaderChunk.lights_fragment_begin; const at = b.indexOf('directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap'), end = b.indexOf(';', at); const expr = b.slice(at, end + 1);
      f = f.replace('#include <lights_fragment_begin>', b.replace(expr, expr.replace('directLight.color *=', 'float shd =') + ' directLight.color *= mix(shd, vBake.a, smoothstep(52., 64., length(vFogRel)));'));
    }
    if (foliage) { // leaves glow when the sun is behind them, and keep their puffy shading on both sides
      f = f.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
      f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{ float b = pow(saturate(dot(normalize(vFogRel), SUN) * .5 + .5), 5.); totalEmissiveRadiance += diffuseColor.rgb * vec3(${SUN_COLOR.r}, ${SUN_COLOR.g}, ${SUN_COLOR.b}) * b * 1.15; }`);
    }
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => [name, baked, foliage, terrain, packed].join(); return m;
}
