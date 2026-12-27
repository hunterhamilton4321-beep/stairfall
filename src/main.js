import * as THREE from 'three';
import { buildCourse } from './track.js'; import { createRide, DT } from './physics.js'; import { botInput, plans } from './bot.js';
import { loadTextures } from './materials.js'; import { createSky, shared } from './sky.js'; import { buildWorld } from './world.js'; import { createBike } from './bike.js'; import { createView } from './camera.js'; import { createPost } from './post.js'; import { createAudio } from './audio.js';
const $ = (q) => document.querySelector(q), track = buildCourse(), ride = createRide(track), audio = createAudio(), keys = new Set();
const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: false, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(76, 1, .06, 5000), view = createView(cam), post = createPost(renderer); scene.add(cam);
let world, bike, mode = 'loading', acc = 0, prev = 0, time = 0, scale = 1, slow = 0, frames = 0, wreck = null, gradeDark = 0, flash = 0, steadyT = 0, expo = 1;
const G = { ride, track, view, cam, scene, renderer, post, manual: false, get mode() { return mode; }, get scale() { return scale; } }; window.STAIRFALL = G;

const size = () => { const pr = Math.min(devicePixelRatio, 1.75) * scale, w = Math.round(innerWidth * pr), h = Math.round(innerHeight * pr); renderer.setSize(w, h, false); post.resize(w, h); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; addEventListener('resize', size);
const show = (id, on) => $(id).classList.toggle('on', on), toast = (t) => { $('#toast').textContent = t; show('#toast', true); clearTimeout(steadyT); steadyT = setTimeout(() => show('#toast', false), 1500); };
const message = (h, p, go) => { const m = $('#msg'); m.children[0].textContent = h; m.children[1].textContent = p; m.children[2].textContent = go; show('#msg', true); };
const reset = () => { ride.reset(); bike.reset(ride, track); view.reset(ride); post.cut(); expo = world.exposure(track, ride.s); acc = 0; wreck = null; gradeDark = flash = 0; show('#msg', false); $('#speed').style.opacity = 1; mode = 'ride'; };
const WHY = { wall: ['Into the wall', 'Brake before the corner, not in it.'], short: ['Came up short', 'You need more speed at the ramp.'], hard: ['Landed too hard', 'A little less speed off the ramp.'], sideways: ['Landed sideways', 'Point the bike where you are going before you land.'] };
const crashed = (e) => { view.crash(ride, e.why); audio.crash(); flash = .5; bike.hands.forEach((h) => { h.visible = false; }); const b = bike.root, k = e.why === 'wall' || e.why === 'short' ? -.16 : .7; wreck = { v: new THREE.Vector3(ride.vx * k, 1.3, ride.vz * k), roll: ride.d > 0 ? -1 : 1, a: 0, q: b.quaternion.clone() }; const [h, p] = WHY[e.why]; setTimeout(() => { if (ride.crashed) message(h, p, 'Press R to retry'); }, G.manual ? 0 : 650); };
const pause = (on) => { if (on && mode === 'ride') { mode = 'pause'; audio.mute(true); } else if (!on && mode === 'pause') { mode = 'ride'; prev = 0; audio.mute(false); } show('#pause', mode === 'pause'); };

const GAME = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
const begin = () => { audio.start(); show('#start', false); reset(); };
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; if (GAME.includes(e.code)) e.preventDefault(); keys.add(e.code); if (e.repeat || mode === 'loading') return;
  if (mode === 'ready') { if (GAME.includes(e.code) || e.code === 'Enter') begin(); return; }
  if (e.code === 'Escape') pause(mode !== 'pause'); else if (e.code === 'KeyC') { view.s.steady = !view.s.steady; toast(view.s.steady ? 'Steady camera on' : 'Steady camera off'); } else if (e.code === 'KeyR') { if (mode === 'pause') pause(false); reset(); }
});
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); if (!G.manual) pause(true); });
$('#start').addEventListener('click', () => mode === 'ready' && begin()); $('#pause').addEventListener('click', () => pause(false));
const input = () => ({ steer: (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0), pedal: keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0, brake: keys.has('KeyS') || keys.has('ArrowDown') || keys.has('Space') ? 1 : 0 });

const tumble = (dt) => { const w = wreck, b = bike.root; w.v.y -= 9.81 * dt; b.position.addScaledVector(w.v, dt); const T = ride.track, p = T.project(b.position.x, b.position.z, ride.s, 5), gap = T.gapAt(p.s), f = (gap ? T.height(gap.from) - 4.3 : T.height(p.s)) + Math.sin(w.a) * .1; if (b.position.y < f) { b.position.y = f; w.v.y = w.v.y < -1.5 ? -w.v.y * .25 : 0; w.v.x *= .8; w.v.z *= .8; } w.a = Math.min(1.42, w.a + dt * (1.2 + w.a * 5)); b.quaternion.copy(w.q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), w.a * w.roll)); };
const step = (inp) => {
  ride.step(inp); for (const e of ride.events) { if (e.type === 'land') { view.land(e.hit); if (e.air > .2) audio.land(e.hit); } else if (e.type === 'scrape') { audio.scrape(); view.s.shake = Math.max(view.s.shake, .5); } else if (e.type === 'crash') crashed(e); else if (e.type === 'finish') message('Made it to the harbour', ride.shortcuts.length === 2 ? 'And you took both shortcuts.' : 'There are two shortcuts on the way down. Look for the red signs.', 'Press R to ride again'); G.last = e; } ride.events.length = 0;
  if (wreck) tumble(DT); else bike.step(DT, ride, ride.track); view.step(DT, ride, bike, ride.track);
};
const dir = new THREE.Vector3(); let shown = -1;
const titleView = () => { const a = track.at(80.5, -1.1), b = track.at(107, 1.4), k = Math.sin(time * .16); cam.position.set(a.x + k * .5, a.y + 1.75 + k * .12, a.z); cam.lookAt(b.x, b.y + 2.3, b.z); cam.fov = 58; cam.updateProjectionMatrix(); };
const draw = (dt) => {
  time += dt; shared.uTime.value = time; if (world.cloth) world.cloth.value = time; if (!wreck) bike.pose(ride); if (mode === 'ready' || mode === 'loading') titleView(); else view.apply(ride, bike.grip); cam.updateMatrixWorld(); cam.getWorldDirection(dir); dir.y = 0; dir.normalize(); world.follow(cam.position, dir); world.detail(cam.position);
  gradeDark += ((ride.crashed ? .55 : mode === 'pause' ? .4 : 0) - gradeDark) * (1 - Math.exp(-dt * 3)); flash *= Math.exp(-dt * 9); expo += ((mode === 'ready' ? world.exposure(track, 88) : world.exposure(ride.track, ride.s)) - expo) * (1 - Math.exp(-dt * 2.2)); post.uniforms.expo.value = expo; post.render(scene, cam, { dt, time, dark: gradeDark, flash }); const k = ride.crashed ? 0 : Math.round(ride.speed * 3.6); if (k !== shown) $('#speed span').textContent = shown = k;
};
// Drop the resolution when frames run slow, and restore it when there is room.
const adapt = (ms) => { if (ms > 100) return; slow += (ms - slow) * .05; if (++frames < 60) return; if (slow > 18.8 && scale > .5) { scale = Math.max(.5, scale * .87); size(); frames = 0; } else if (slow < 11 && scale < 1) { scale = Math.min(1, scale * 1.08); size(); frames = -120; } };
const loop = (now) => { requestAnimationFrame(loop); if (G.manual || mode === 'loading') { prev = now; return; } const ms = prev ? now - prev : 16; prev = now; const dt = Math.min(ms / 1000, .1); if (mode === 'ride') { acc += dt; const i = input(); while (acc >= DT) { step(i); acc -= DT; } } audio.update(ride, mode !== 'ride'); draw(dt); adapt(ms); };
// Used by the headless tests: run the ride without waiting for real time.
G.sim = (sec, fn) => { for (let i = 0, n = Math.round(sec / DT); i < n; i++) step(fn(ride)); }; G.draw = draw; G.reset = reset; G.bot = (plan) => (r) => botInput(track, r, plan); G.plans = (opt) => plans(track, opt); G.size = size;

(async () => {
  try {
    if (!renderer.capabilities.isWebGL2) throw new Error('WebGL 2 is not available');
    const tex = await loadTextures(renderer.capabilities.getMaxAnisotropy(), (k) => { $('#bar i').style.width = k * 80 + '%'; }); createSky(scene, renderer); world = await buildWorld(scene, tex, track); bike = await createBike(scene, tex); G.world = world; G.bike = bike; $('#bar i').style.width = '92%';
    size(); reset(); mode = 'loading'; $('#speed').style.opacity = 0; await renderer.compileAsync(scene, cam); draw(1 / 60); draw(1 / 60); mode = 'ready'; $('#bar').hidden = true; $('#go').hidden = false; document.body.classList.add('ready');
  } catch (e) { console.error(e); $('#blurb').textContent = `Stairfall could not start: ${e.message}. Try the latest Chrome, Edge, Firefox or Safari.`; $('#bar').hidden = true; }
})(); requestAnimationFrame(loop);
