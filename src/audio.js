// Early sound: wind, tyres, freewheel, stairs, landings and crashes, all synthesised. The full mix comes in stage 4.
import { clamp } from './track.js';
export function createAudio() {
  let c, out, wind, tyre, skid, buf, last = 0, tick = 0;
  const loop = (type, f, Q) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(0, Math.random() * 2); return { f: b.frequency, g: g.gain }; };
  const burst = (type, f, Q, vol, len, to = f) => { if (!c) return; const t = c.currentTime, s = c.createBufferSource(); s.buffer = buf; const b = c.createBiquadFilter(); b.type = type; b.Q.value = Q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len); const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(b).connect(g).connect(out); s.start(t, Math.random() * 2, len + .05); };
  const thump = (f, to, vol, len) => { if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len); };
  return {
    start() { if (c) { c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; c = new C(); const k = c.createDynamicsCompressor(); out = c.createGain(); out.gain.value = .8; out.connect(k).connect(c.destination); buf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; wind = loop('bandpass', 300, .5); tyre = loop('lowpass', 200, .6); skid = loop('bandpass', 1500, 2.2); },
    mute(on) { if (c) out.gain.setTargetAtTime(on ? 0 : .8, c.currentTime, .05); },
    update(r, quiet) { if (!c) return; const t = c.currentTime, set = (p, v) => p.setTargetAtTime(v, t, .06), v = r.crashed || quiet ? 0 : r.speed, k = clamp(v / 15, 0, 1.2); set(wind.g, .015 + k * k * .55 + (r.ground ? 0 : k * .1)); set(wind.f, 260 + k * 900); set(tyre.g, r.ground ? k * .5 : 0); set(tyre.f, 110 + k * 420); set(skid.g, r.ground && v > 1 ? r.skid * .2 : 0);
      if (v > 1 && !r.pedal && t > tick) { burst('highpass', 3800, 1, .028, .014); tick = t + Math.max(.022, .34 / v); }
      if (r.ground && r.stairs && v > 0) { const q = r.track.stairAt(r.s), n = q ? q.tread : 1, a = r.s - (q ? q.from : 0), s = Math.floor((a + .62) / n) + Math.floor((a - .1) / n); if (s !== last) { thump(105, 46, .10 + k * .30, .09); burst('bandpass', 700, .8, .05 + k * .12, .05, 260); last = s; } } },
    land(hit) { const k = clamp(hit / 7, .1, 1); thump(120, 34, .5 + k * .45, .24); burst('lowpass', 900, .7, .5 * k, .2, 140); burst('bandpass', 2600, 3, .10 * k, .12, 1700); },
    scrape() { burst('bandpass', 1900, 1.5, .18, .14, 900); }, crash() { thump(95, 28, 1, .4); burst('lowpass', 2400, .6, .9, .4, 160); for (const [d, f] of [[.09, 2100], [.24, 1500], [.41, 2700]]) setTimeout(() => burst('bandpass', f, 9, .3, .2), d * 1000); },
  };
}
