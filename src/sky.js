// Sunset sky, clouds, haze and sea. sky() here must match sky() in tools/blender/bake.py so baked light and visible light agree.
import * as THREE from 'three';
import { SUN } from './level.js';
export const SUN_DIR = new THREE.Vector3(...SUN), SUN_COLOR = new THREE.Color(1.0, 0.74, 0.50), SUN_POWER = 11;
export const shared = { uTime: { value: 0 }, uNoise: { value: null }, uSky: { value: null }, uHaze: { value: null }, uFrame: { value: 0 } };
// The sky is a photograph, turned so its glow sits on the game's sun (tools/blender/sky.py). uHaze is the same sky heavily blurred: distance haze and rough reflections.
export const SKY_GLSL = /* glsl */ `
  const vec3 SUN = vec3(${SUN.map((v) => v.toFixed(5)).join(',')}); uniform sampler2D uHaze;
  vec2 skyUV(vec3 d) { return vec2(atan(d.x, -d.z) * .15915494 + .5, asin(clamp(d.y, 0., 1.)) * .63661977); }
  vec3 skyBase(vec3 d) { return textureLod(uHaze, skyUV(d), 0.).rgb; }`;
const CLOUDS = /* glsl */ `
  uniform sampler2D uNoise, uSky; uniform float uTime;
  vec3 skyFull(vec3 d) { float s = max(dot(d, SUN), 0.); return textureLod(uSky, skyUV(d), 0.).rgb + vec3(2.2, 1.5, .8) * pow(s, 700.) + vec3(60., 42., 24.) * smoothstep(.99988, .99994, s); }`;
// Every fogged material gets the same warm distance haze, coloured by the sky behind it.
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogRel;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogRel = mvPosition.xyz * mat3(viewMatrix);\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vFogRel;\n${SKY_GLSL}\nvec3 haze(vec3 c, vec3 rel) { float d = length(rel); vec3 r = rel / d; float f = 1. - exp(-pow(d * .00135, 1.2)); return mix(c, skyBase(normalize(vec3(r.x, abs(r.y) * .3 + .02, r.z))) * .9, f); }\n#endif`;
THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb = haze(gl_FragColor.rgb, vFogRel);\n#endif';

THREE.Material.prototype.onBeforeCompile = function (sh) { sh.uniforms.uHaze = shared.uHaze; }; // materials with their own onBeforeCompile add it themselves
export function createSky(scene, renderer) {
  const mat = new THREE.ShaderMaterial({ uniforms: shared, side: THREE.BackSide, depthWrite: false, depthTest: true, vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }', fragmentShader: `varying vec3 vD; ${SKY_GLSL} ${CLOUDS} void main() { vec3 d = normalize(vD); vec3 c = skyFull(vec3(d.x, max(d.y, 0.), d.z)); gl_FragColor = vec4(c, 1.); }` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat); dome.frustumCulled = false; dome.renderOrder = 10;
  const es = new THREE.Scene(), em = mat.clone(); em.uniforms = shared; em.fragmentShader = `varying vec3 vD; ${SKY_GLSL} void main() { vec3 d = normalize(vD); gl_FragColor = vec4(d.y < 0. ? vec3(.17, .15, .125) : skyBase(d), 1.); }`; em.vertexShader = 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }'; es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), em));
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, 0.1, 200).texture; scene.fog = new THREE.Fog(0xffffff, 1, 1000); scene.add(dome);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: shared, vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vW; ${SKY_GLSL} ${CLOUDS}
      vec2 g(vec2 p) { return texture2D(uNoise, p).gb - .5; }
      void main() {
        vec3 rel = vW - cameraPosition; float d = length(rel); vec3 v = rel / d; vec2 p = vW.xz; float t = uTime;
        float far = smoothstep(40., 1200., d); vec2 n = (g(p * .012 + t * .004) * .9 + g(p.yx * .031 - t * .009) * .8 + g(p * .11 + vec2(t * .02, -t * .013)) * .6 + g(p.yx * .37 - t * .03) * .35 * (1. - far)) * mix(.34, .12, far);
        vec3 N = normalize(vec3(n.x, 1., n.y)), r = reflect(v, N); r.y = abs(r.y) + .02; r = normalize(r); float f = .02 + .98 * pow(1. - max(dot(-v, N), 0.), 5.); f = mix(f, .42, far * .6);
        vec3 deep = vec3(.010, .045, .058) + vec3(.012, .040, .036) * smoothstep(.1, .5, n.x + n.y); vec3 c = mix(deep, mix(skyBase(r), textureLod(uSky, skyUV(r), 0.).rgb, .35), clamp(f, 0., 1.));
        float sp = max(dot(r, SUN), 0.); c += vec3(1., .74, .46) * (pow(sp, 900.) * 22. + pow(sp, 90.) * .5);
        float fz = 1. - exp(-pow(d * .00055, 1.3)); c = mix(c, skyBase(normalize(vec3(v.x, .015, v.z))), fz); gl_FragColor = vec4(c, 1.);
      }` }));
  sea.position.set(0, 0, -400); scene.add(sea); return { dome, sea };
}
