// Sunset sky, clouds, haze and sea. sky() here must match sky() in tools/blender/bake.py so baked light and visible light agree.
import * as THREE from 'three';
import { SUN } from './level.js';
export const SUN_DIR = new THREE.Vector3(...SUN), SUN_COLOR = new THREE.Color(1.0, 0.66, 0.38), SUN_POWER = 11;
export const shared = { uTime: { value: 0 }, uNoise: { value: null } };
export const SKY_GLSL = /* glsl */ `
  const vec3 SUN = vec3(${SUN.map((v) => v.toFixed(5)).join(',')});
  vec3 skyBase(vec3 d) {
    float c = dot(d, SUN), s = clamp(c, 0., 1.), q = c * .5 + .5; q *= q; float y = max(d.y, 0.);
    vec3 hz = mix(vec3(.50, .45, .60), vec3(1.25, .66, .34), q);
    return mix(hz, vec3(.17, .29, .52), 1. - exp(-y * 4.2)) + vec3(1., .5, .2) * pow(s, 8.) * .7;
  }`;
const CLOUDS = /* glsl */ `
  uniform sampler2D uNoise; uniform float uTime;
  float cd(vec2 p) { float a = texture2D(uNoise, p * .05).r, b = texture2D(uNoise, p * .17 + .3).g, c = texture2D(uNoise, p * .61).g; return a * .62 + b * .28 + c * .10; }
  vec3 skyFull(vec3 d) {
    vec3 col = skyBase(d); float s = max(dot(d, SUN), 0.);
    if (d.y > .012) {
      vec2 p = d.xz / (d.y + .10) * vec2(1.0, 1.7) + uTime * .004, l = normalize(SUN.xz) * .55; float n = cd(p), a = smoothstep(.50, .70, n) * smoothstep(.012, .11, d.y);
      float lit = clamp((n - cd(p + l)) * 5. + .55, 0., 1.), edge = 1. - smoothstep(.5, .72, n);
      vec3 cl = mix(vec3(.36, .30, .42), vec3(1.6, .84, .50), lit) * (.62 + .5 * pow(s, 2.)) + vec3(2.6, 1.3, .6) * edge * pow(s, 10.);
      vec2 w = d.xz / (d.y + .22) * vec2(.5, 2.4); float ci = smoothstep(.52, .8, texture2D(uNoise, w * .06 + .5).r * .6 + texture2D(uNoise, w * vec2(.1, .5)).g * .4);
      col = mix(col, vec3(1.35, .78, .62) * (.6 + .5 * s), ci * .4 * smoothstep(.03, .2, d.y)); col = mix(col, cl, a * .85);
    }
    return col + vec3(1.6, .95, .5) * pow(s, 90.) * 1.1 + vec3(30., 17., 8.) * smoothstep(.99986, .99992, s);
  }`;
// Every fogged material gets the same warm distance haze, coloured by the sky behind it.
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogRel;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogRel = mvPosition.xyz * mat3(viewMatrix);\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vFogRel;\n${SKY_GLSL}\nvec3 haze(vec3 c, vec3 rel) { float d = length(rel); vec3 r = rel / d; float f = 1. - exp(-pow(d * .0017, 1.25)); return mix(c, skyBase(normalize(vec3(r.x, abs(r.y) * .3 + .02, r.z))) * .92, f); }\n#endif`;
THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb = haze(gl_FragColor.rgb, vFogRel);\n#endif';

export function createSky(scene, renderer) {
  const mat = new THREE.ShaderMaterial({ uniforms: shared, side: THREE.BackSide, depthWrite: false, depthTest: true, vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }', fragmentShader: `varying vec3 vD; ${SKY_GLSL} ${CLOUDS} void main() { vec3 d = normalize(vD); vec3 c = skyFull(vec3(d.x, max(d.y, 0.), d.z)); gl_FragColor = vec4(c, 1.); }` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat); dome.frustumCulled = false; dome.renderOrder = 10;
  const es = new THREE.Scene(), em = mat.clone(); em.uniforms = shared; em.fragmentShader = `varying vec3 vD; ${SKY_GLSL} void main() { vec3 d = normalize(vD); gl_FragColor = vec4(d.y < 0. ? vec3(.20, .19, .18) : skyBase(d), 1.); }`; em.vertexShader = 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }'; es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), em));
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, 0.1, 200).texture; scene.fog = new THREE.Fog(0xffffff, 1, 1000); scene.add(dome);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: shared, vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vW; ${SKY_GLSL} ${CLOUDS}
      vec2 g(vec2 p) { return texture2D(uNoise, p).gb - .5; }
      void main() {
        vec3 rel = vW - cameraPosition; float d = length(rel); vec3 v = rel / d; vec2 p = vW.xz; float t = uTime;
        vec2 n = (g(p * .012 + t * .004) * 1.1 + g(p.yx * .031 - t * .009) * .8 + g(p * .11 + vec2(t * .02, -t * .013)) * .55) * mix(.36, .10, smoothstep(60., 900., d));
        vec3 N = normalize(vec3(n.x, 1., n.y)), r = reflect(v, N); r.y = abs(r.y) + .01; float f = .02 + .98 * pow(1. - max(dot(-v, N), 0.), 5.); f = mix(f, .55, smoothstep(300., 2400., d) * .5);
        vec3 deep = vec3(.012, .085, .105) + vec3(.02, .07, .06) * smoothstep(.1, .5, n.x + n.y); vec3 c = mix(deep, skyBase(normalize(r)), clamp(f, 0., 1.));
        float sp = max(dot(normalize(r), SUN), 0.); c += vec3(1., .62, .32) * (pow(sp, 420.) * 14. + pow(sp, 50.) * .55);
        float fz = 1. - exp(-pow(d * .00075, 1.3)); c = mix(c, skyBase(normalize(vec3(v.x, .015, v.z))), fz); gl_FragColor = vec4(c, 1.);
      }` }));
  sea.position.set(0, 0, -400); scene.add(sea); return { dome, sea };
}
