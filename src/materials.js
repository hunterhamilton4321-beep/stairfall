import * as THREE from 'three';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js'; import { shared, SUN_COLOR } from './sky.js';
const T = import.meta.env.BASE_URL + 'assets/tex/';
// Photo scans cover a different patch of wall than the texture coordinates assume: metres assumed / metres photographed.
const TILE = { paving: 3 / 2, cobble: 1.6 / 1.5, rubble: 3 / 2, limestone: 1.5 / 3, wood: 2 / 1.5, clay: 1 / 2, ground: 5 / 2, soil: 1 };
export async function loadTextures(aniso, onProgress) {
  const ld = new THREE.TextureLoader(), tex = {}, jobs = []; let done = 0;
  const get = (key, file, srgb) => jobs.push(ld.loadAsync(T + file).then((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, aniso); t.repeat.setScalar(TILE[key.replace(/N$/, '')] || 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; tex[key] = t; onProgress?.(++done / jobs.length); }));
  for (const n of ['paving', 'cobble', 'rubble', 'plaster', 'limestone', 'wood', 'clay', 'ground', 'soil', 'bark', 'fabric']) { get(n, n + '_c.webp', true); get(n + 'N', n + '_n.jpg'); }
  get('foliage', 'foliage.webp', true); get('noise', 'noise.png'); for (const [k, u] of [['sky', 'uSky'], ['haze', 'uHaze']]) jobs.push(new EXRLoader().loadAsync(import.meta.env.BASE_URL + `assets/${k}.exr`).then((t) => { t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; shared[u].value = t; onProgress?.(++done / jobs.length); })); await Promise.all(jobs); shared.uNoise.value = tex.noise; return tex;
}
// Our normal maps hold x, y and roughness. baked: vertices carry precomputed bounce light and far-away sun shadow.
export function surface(tex, name, { baked = false, scale = 1, normal = 1, foliage = false, terrain = false, ...rest } = {}) {
  const map = tex[name], nm = tex[name + 'N'], s = (t) => { if (!t || scale === 1) return t; const c = t.clone(); c.repeat.copy(t.repeat).multiplyScalar(1 / scale); c.needsUpdate = true; return c; };
  const m = new THREE.MeshStandardMaterial({ map: s(map), normalMap: s(nm) || null, vertexColors: true, roughness: 1, metalness: 0, ...rest }); if (nm) m.normalScale.setScalar(normal);
  const packed = !!nm;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = shared.uNoise; sh.uniforms.uHaze = shared.uHaze; sh.uniforms.uFrame = shared.uFrame; sh.uniforms.uRock = { value: tex.rubble }; sh.uniforms.uSoil = { value: tex.soil };
    if (baked) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 bake; varying vec4 vBake;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = vec4(bake.rgb * bake.rgb * 8., bake.a);');
    if (terrain) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWN = normal;');
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uFrame; uniform sampler2D uNoise, uRock, uSoil;${baked ? 'varying vec4 vBake;' : ''}${terrain ? 'varying vec3 vWN;' : ''}`);
    f = f.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 wp = cameraPosition + vFogRel; ${foliage ? '' : `{ float a = texture2D(uNoise, (wp.xz + wp.y * .7) * .031).r, b = texture2D(uNoise, (wp.zx - wp.y) * .23).g; diffuseColor.rgb *= .74 + .36 * a + .18 * b; }`}
      ${terrain ? '{ float sl = smoothstep(.42, .62, texture2D(uNoise, wp.xz * .021).r * .6 + texture2D(uNoise, wp.zx * .17).g * .4); vec3 so = texture2D(uSoil, wp.xz * .83).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, so * 1.1, sl * .8); float sg = texture2D(uNoise, wp.xz * .057).g * .55 + texture2D(uNoise, wp.zx * .19).r * .3 + texture2D(uNoise, wp.xz * .61).g * .25; float sb = texture2D(uNoise, wp.xz * .0043).r * .6 + texture2D(uNoise, wp.zx * .013).g * .4, sd = length(vFogRel); sg = mix(smoothstep(.54, .66, sg + (sb - .5) * .5), smoothstep(.40, .62, sb) * .55, smoothstep(90., 260., sd)) * smoothstep(9., 34., sd); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .085, .038) * (.55 + so * 2.2), sg * .85); } float rk = smoothstep(.80, .62, vWN.y + (texture2D(uNoise, wp.xz * .05).g - .5) * .3); vec3 aw = abs(vWN); vec3 rc = texture2D(uRock, (aw.x > aw.z ? wp.zy : wp.xy) * .31).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, rc, rk);' : ''}`);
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
    if (foliage) { // cards seen edge-on fade away instead of showing as slabs; leaf edges are dithered and the frame blending turns that into soft edges
      f = f.replace('#include <alphatest_fragment>', 'vec3 gn = normalize(cross(dFdx(vFogRel), dFdy(vFogRel))); float ed = smoothstep(.04, .24, abs(dot(gn, normalize(vFogRel)))), dz = fract(52.9829189 * fract(dot(gl_FragCoord.xy + mod(uFrame, 32.) * 5.588238, vec2(.06711056, .00583715)))); if (diffuseColor.a * ed < .28 + .40 * dz) discard; diffuseColor.a = 1.;'); // leaves glow when the sun is behind them, and keep their puffy shading on both sides
      f = f.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); { vec3 tv = normalize(vViewPosition); normal = normalize(normal + tv * max(0., .25 - dot(normal, tv)) * 1.1); } vec3 nonPerturbedNormal = normal;');
      f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{ float b = pow(saturate(dot(normalize(vFogRel), SUN) * .5 + .5), 5.); totalEmissiveRadiance += diffuseColor.rgb * vec3(${SUN_COLOR.r}, ${SUN_COLOR.g}, ${SUN_COLOR.b}) * b * 1.15; }`);
    }
    if (foliage) f = f.replace('#include <aomap_fragment>', 'reflectedLight.directSpecular *= .22; reflectedLight.indirectSpecular *= .3;');
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => [name, baked, foliage, terrain, packed].join(); return m;
}
