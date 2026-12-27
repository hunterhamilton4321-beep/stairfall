// Records a ride 20 times a second in a few kilobytes, and plays it back smoothly for the ghost.
import { DT } from './physics.js'; import { clamp, lerp, wrap } from './track.js';
const EVERY = 6, N = 6, OFF = [0, 0, 180, 0, 0, 0], MUL = [150, 150, 150, 10000, 10000, 10000];
export function createRecorder() {
  let a = [], n = 0;
  return { reset() { a = []; n = 0; }, add(x, y, z, yaw, pitch, lean, force) { if (n++ % EVERY && !force) return; const v = [x, y, z, wrap(yaw), pitch, lean]; for (let i = 0; i < N; i++) a.push(clamp(Math.round((v[i] + OFF[i]) * MUL[i]), -32768, 32767)); },
    pack() { const b = new Uint8Array(Int16Array.from(a).buffer); let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); return btoa(s); } };
}
export function createTape(text) {
  const s = atob(text), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); const a = new Int16Array(b.buffer), n = a.length / N, g = (k, i) => a[k * N + i] / MUL[i] - OFF[i];
  return { length: (n - 1) * EVERY * DT, at(t, out) { const u = clamp(t / (EVERY * DT), 0, n - 1), k = Math.min(n - 2, Math.floor(u)), f = u - k; for (let i = 0; i < 3; i++) out[i] = lerp(g(k, i), g(k + 1, i), f); for (let i = 3; i < N; i++) { const q = g(k, i); out[i] = q + wrap(g(k + 1, i) - q) * f; } return out; } };
}
