import * as THREE from 'three';
import { buildCourse } from './track.js'; import { createRide, DT } from './physics.js'; import { botInput, plans } from './bot.js';
import { loadTextures } from './materials.js'; import { createSky, shared } from './sky.js'; import { buildWorld } from './world.js'; import { createBike } from './bike.js'; import { createView } from './camera.js'; import { createPost } from './post.js'; import { createAudio } from './audio.js'; import { createAssist } from './assist.js'; import { createRecords, SPLITS, clock, gapText } from './records.js'; import { createRecorder } from './tape.js'; import { createGhost } from './ghost.js';
const $ = (q) => document.querySelector(q), track = buildCourse(), ride = createRide(track), audio = createAudio(), keys = new Set();
const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: false, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(76, 1, .06, 5000), view = createView(cam), post = createPost(renderer); scene.add(cam);
let world, bike, mode = 'loading', acc = 0, prev = 0, time = 0, scale = 1, slow = 0, frames = 0, wreck = null, gradeDark = 0, flash = 0, steadyT = 0, splitT = 0, expo = 1;
let store = null; try { store = window.localStorage; } catch { /* storage blocked: records last until the tab closes */ }
const help = createAssist(track), records = createRecords(store || { getItem: () => null, setItem() { throw new Error('storage blocked'); } }), tape = createRecorder(), prefs = { mode: 'assisted', ghost: true, steady: false, ...records.prefs.load() }, NAMES = ['Clifftop', 'Old town', 'Hillside', 'Harbour'], run = { live: false, splits: [], best: null };
if (!['assisted', 'manual'].includes(prefs.mode)) prefs.mode = 'assisted'; view.s.steady = !!prefs.steady; let ghost;
const G = { ride, track, view, cam, scene, renderer, post, manual: false, prefs, records, run, get mode() { return mode; }, get ghost() { return ghost; }, get scale() { return scale; } }; window.STAIRFALL = G;

const size = () => { const pr = Math.min(devicePixelRatio, 1.75) * scale, w = Math.round(innerWidth * pr), h = Math.round(innerHeight * pr); renderer.setSize(w, h, false); post.resize(w, h); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; addEventListener('resize', size);
const show = (id, on) => $(id).classList.toggle('on', on), toast = (t) => { $('#toast').textContent = t; show('#toast', true); clearTimeout(steadyT); steadyT = setTimeout(() => show('#toast', false), 1500); };
const message = (h, p, go) => { const m = $('#msg'); m.children[0].textContent = h; m.children[1].textContent = p; m.children[2].textContent = go; show('#msg', true); };
const reset = () => { ride.reset(); bike.reset(ride, track); view.reset(ride); post.cut(); expo = world.exposure(track, ride.s); acc = 0; wreck = null; gradeDark = flash = 0; show('#msg', false); show('#done', false); show('#split', false); tape.reset(); run.live = false; run.splits = []; run.best = records.get(prefs.mode).best; ghost.load(run.best?.tape); hud(true); $('#clock small').textContent = `${prefs.mode === 'manual' ? 'Manual' : 'Assisted'}${run.best ? ', best ' + clock(run.best.time) : ''}`; mode = 'ride'; };
const hud = (on) => { $('#speed').style.opacity = $('#clock').style.opacity = on ? 1 : 0; };
const delta = (el, d) => { el.textContent = gapText(d); el.className = d < 0 ? 'fast' : 'late'; };
const WHY = { wall: ['Into the wall', 'Brake before the corner, not in it.'], wallHelp: ['Into the wall', 'Turn in a little earlier. The brakes are handled for you.'], short: ['Came up short', 'You need more speed at the ramp.'], hard: ['Landed too hard', 'A little less speed off the ramp.'], sideways: ['Landed sideways', 'Point the bike where you are going before you land.'] };
const crashed = (e) => { view.crash(ride, e.why); audio.crash(); flash = .5; bike.hands.forEach((h) => { h.visible = false; }); const b = bike.root, k = e.why === 'wall' || e.why === 'short' ? -.16 : .7; wreck = { v: new THREE.Vector3(ride.vx * k, 1.3, ride.vz * k), roll: ride.d > 0 ? -1 : 1, a: 0, q: b.quaternion.clone() }; const [h, p] = WHY[e.why === 'wall' && prefs.mode === 'assisted' ? 'wallHelp' : e.why]; $('#assist').classList.remove('on'); setTimeout(() => { if (ride.crashed) message(h, p, 'Press R to retry'); }, G.manual ? 0 : 650); };
const pause = (on) => { if (ride.finished) return; if (on && mode === 'ride') { mode = 'pause'; audio.mute(true); } else if (!on && mode === 'pause') { mode = 'ride'; prev = 0; audio.mute(false); } show('#pause', mode === 'pause'); };

const GAME = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
const save = () => records.prefs.save(prefs), labels = () => { $('[data-do=ghost]').textContent = `Ghost: ${prefs.ghost ? 'on' : 'off'} (G)`; $('[data-do=steady]').textContent = `Steady camera: ${prefs.steady ? 'on' : 'off'} (C)`; };
const choose = (m) => { prefs.mode = m; save(); for (const b of document.querySelectorAll('[data-mode]')) { const on = b.dataset.mode === m, t = records.get(b.dataset.mode).times[0]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.lastElementChild.textContent = t ? `Best ${clock(t)}` : 'No time yet'; } };
const begin = () => { if (mode !== 'ready') return; audio.start(); audio.mute(false); show('#start', false); reset(); };
const menu = () => { reset(); hud(false); show('#pause', false); ghost.load(null); choose(prefs.mode); show('#start', true); mode = 'ready'; };
const retry = () => { if (mode === 'pause') pause(false); reset(); };
const ACT = { retry, menu, resume: () => pause(false), ghost: () => { prefs.ghost = !prefs.ghost; save(); labels(); toast(prefs.ghost ? 'Ghost on' : 'Ghost off'); }, steady: () => { view.s.steady = prefs.steady = !prefs.steady; save(); labels(); toast(prefs.steady ? 'Steady camera on' : 'Steady camera off'); } };
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.target.closest?.('button') && (e.code === 'Enter' || e.code === 'Space')) return; // a focused button answers for itself
  if (GAME.includes(e.code)) e.preventDefault(); keys.add(e.code); if (e.repeat || mode === 'loading') return;
  if (mode === 'ready') { if (['KeyA', 'ArrowLeft'].includes(e.code)) choose('assisted'); else if (['KeyD', 'ArrowRight'].includes(e.code)) choose('manual'); else if (['KeyW', 'ArrowUp', 'Space', 'Enter'].includes(e.code)) begin(); return; }
  if (e.code === 'Escape') { if (ride.finished) menu(); else pause(mode !== 'pause'); } else if (e.code === 'KeyC') ACT.steady(); else if (e.code === 'KeyG') ACT.ghost(); else if (e.code === 'KeyR') retry(); else if (e.code === 'KeyM' && (mode === 'pause' || ride.finished || ride.crashed)) menu();
});
document.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || mode === 'loading') return; b.blur(); if (b.dataset.mode) choose(b.dataset.mode); else if (b.id === 'go') begin(); else ACT[b.dataset.do]?.(); });
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); if (!G.manual && !ride.finished && !ride.crashed) pause(true); });
const input = () => ({ steer: (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0), pedal: keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0, brake: keys.has('KeyS') || keys.has('ArrowDown') || keys.has('Space') ? 1 : 0 });

const tumble = (dt) => { const w = wreck, b = bike.root; w.v.y -= 9.81 * dt; b.position.addScaledVector(w.v, dt); const T = ride.track, p = T.project(b.position.x, b.position.z, ride.s, 5), gap = T.gapAt(p.s), f = (gap ? T.height(gap.from) - 4.3 : T.height(p.s)) + Math.sin(w.a) * .1; if (b.position.y < f) { b.position.y = f; w.v.y = w.v.y < -1.5 ? -w.v.y * .25 : 0; w.v.x *= .8; w.v.z *= .8; } w.a = Math.min(1.42, w.a + dt * (1.2 + w.a * 5)); b.quaternion.copy(w.q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), w.a * w.roll)); };
// The finish: file the time, then show splits against the previous best and the five best times.
const cell = (tr, t, cls = '') => { const c = tr.insertCell(); c.textContent = t; c.className = cls; return c; };
const finish = () => {
  const old = run.best, time = ride.time, splits = [...run.splits, time]; tape.add(ride.x, ride.y, ride.z, ride.yaw, ride.pitch, ride.lean, true); const got = records.add(prefs.mode, { time, splits, tape: tape.pack(), shortcuts: ride.shortcuts.length }), d = $('#done'); run.live = false; $('#assist').classList.remove('on'); $('#clock span').textContent = clock(time); hud(false); show('#split', false); audio.chime(got.place === 0 ? 3 : 2);
  d.children[0].textContent = got.place === 0 ? (old ? 'New best' : 'First time set') : 'Made it to the harbour'; d.children[1].textContent = clock(time);
  d.children[2].textContent = !got.saved ? 'This browser is blocking storage, so times are forgotten when you close the tab.' : got.place === 0 ? (old ? `${gapText(time - old.time).slice(1)} seconds faster. Your ghost will ride this run.` : 'Next time, your ghost will ride this run beside you.') : `${gapText(time - old.time).slice(1)} seconds behind your best.${ride.shortcuts.length < 2 ? ' The red signs mark shortcuts.' : ''}`;
  const A = $('#splits'), B = $('#times'); A.textContent = B.textContent = ''; splits.forEach((t, i) => { const tr = A.insertRow(); cell(tr, NAMES[i]); cell(tr, clock(t)); if (old?.splits?.length === splits.length) delta(cell(tr, ''), t - old.splits[i]); }); records.get(prefs.mode).times.forEach((t, i) => { const tr = B.insertRow(); if (i === got.place) tr.className = 'me'; cell(tr, `${i + 1}`); cell(tr, clock(t)); }); show('#done', true);
};
const step = (inp) => {
  if (!run.live && !ride.finished && !ride.crashed) { if (!inp.pedal) return; run.live = true; } // the clock waits for your first push
  if (prefs.mode === 'assisted') { inp = help(inp, ride); $('#assist').classList.toggle('on', inp.assisting > .15 && !ride.crashed); }
  if (run.live) tape.add(ride.x, ride.y, ride.z, ride.yaw, ride.pitch, ride.lean); ride.step(inp);
  if (run.live && !ride.crashed && run.splits.length < SPLITS.length && ride.progress >= SPLITS[run.splits.length]) { const i = run.splits.push(ride.t) - 1, ref = run.best?.splits?.[i]; $('#split small').textContent = NAMES[i]; if (ref) delta($('#split span'), ride.t - ref); else { $('#split span').textContent = clock(ride.t); $('#split span').className = ''; } show('#split', true); clearTimeout(splitT); splitT = setTimeout(() => show('#split', false), 2200); audio.chime(1); }
  for (const e of ride.events) { if (e.type === 'land') { view.land(e.hit); if (e.air > .2) audio.land(e.hit); } else if (e.type === 'scrape') { audio.scrape(); view.s.shake = Math.max(view.s.shake, .5); } else if (e.type === 'crash') crashed(e); else if (e.type === 'finish') finish(); G.last = e; } ride.events.length = 0;
  if (wreck) tumble(DT); else bike.step(DT, ride, ride.track); view.step(DT, ride, bike, ride.track);
};
const dir = new THREE.Vector3(); let shown = -1;
const titleView = () => { const a = track.at(397, 1), b = track.at(430, 0), k = Math.sin(time * .16); cam.position.set(a.x + k * .45, a.y + 3 + k * .15, a.z); cam.lookAt(b.x, b.y + 1, b.z); cam.fov = 55; cam.updateProjectionMatrix(); };
const draw = (dt) => {
  time += dt; shared.uTime.value = time; if (world.cloth) world.cloth.value = time; if (!wreck) bike.pose(ride); if (mode === 'ready' || mode === 'loading') titleView(); else view.apply(ride, bike.grip); ghost.pose(ride.finished ? 1e9 : ride.t, cam.position, prefs.ghost && mode !== 'ready' && mode !== 'loading' && !ride.finished); cam.updateMatrixWorld(); cam.getWorldDirection(dir); dir.y = 0; dir.normalize(); world.follow(cam.position, dir); world.detail(cam.position);
  gradeDark += ((ride.crashed ? .55 : mode === 'pause' ? .4 : 0) - gradeDark) * (1 - Math.exp(-dt * 3)); flash *= Math.exp(-dt * 9); expo += ((mode === 'ready' ? world.exposure(track, 402) : world.exposure(ride.track, ride.s)) - expo) * (1 - Math.exp(-dt * 2.2)); post.uniforms.expo.value = expo; post.render(scene, cam, { dt, time, dark: gradeDark, flash }); const k = ride.crashed ? 0 : Math.round(ride.speed * 3.6); if (k !== shown) $('#speed span').textContent = shown = k; if (!ride.finished) $('#clock span').textContent = clock(ride.t);
};
// Drop the resolution when frames run slow, and restore it when there is room.
const adapt = (ms) => { if (ms > 100) return; slow += (ms - slow) * .05; if (++frames < 60) return; if (slow > 18.8 && scale > .5) { scale = Math.max(.5, scale * .87); size(); frames = 0; } else if (slow < 11 && scale < 1) { scale = Math.min(1, scale * 1.08); size(); frames = -120; } };
const loop = (now) => { requestAnimationFrame(loop); if (G.manual || mode === 'loading') { prev = now; return; } const ms = prev ? now - prev : 16; prev = now; const dt = Math.min(ms / 1000, .1); if (mode === 'ride') { acc += dt; const i = input(); while (acc >= DT) { step(i); acc -= DT; } } audio.update(ride, mode !== 'ride'); draw(dt); adapt(ms); };
// Used by the headless tests: run the ride without waiting for real time.
G.sim = (sec, fn) => { for (let i = 0, n = Math.round(sec / DT); i < n; i++) step(fn(ride)); }; G.draw = draw; G.reset = reset; G.choose = choose; G.menu = menu; G.bot = (plan) => (r) => botInput(track, r, plan); G.plans = (opt) => plans(track, opt); G.size = size;

(async () => {
  try {
    if (!renderer.capabilities.isWebGL2) throw new Error('WebGL 2 is not available');
    const tex = await loadTextures(renderer.capabilities.getMaxAnisotropy(), (k) => { $('#bar i').style.width = k * 80 + '%'; }); createSky(scene, renderer); world = await buildWorld(scene, tex, track); [bike, ghost] = await Promise.all([createBike(scene, tex), createGhost(scene)]); G.world = world; G.bike = bike; $('#bar i').style.width = '92%';
    size(); reset(); mode = 'loading'; hud(false); choose(prefs.mode); labels(); await renderer.compileAsync(scene, cam); draw(1 / 60); draw(1 / 60); mode = 'ready'; $('#bar').hidden = true; $('#menu').hidden = false; document.body.classList.add('ready'); { const u = new URL(location.href); if (u.searchParams.has('fresh')) { u.searchParams.delete('fresh'); history.replaceState(null, '', u); } }
  } catch (e) {
    // Straight after an update a browser can still hold part of the old version: fetch the page afresh once before giving up.
    const u = new URL(location.href); if (!u.searchParams.has('fresh')) { u.searchParams.set('fresh', Date.now()); $('#blurb').textContent = 'Stairfall was just updated. Loading the new version.'; location.replace(u); return; }
    console.error(e); $('#blurb').textContent = `Stairfall could not start: ${e.message}. Try the latest Chrome, Edge, Firefox or Safari.`; $('#bar').hidden = true; }
})(); requestAnimationFrame(loop);
