// Best times, splits and ghosts, kept in this browser. Records belong to one exact set of rules: change the handling or the course and they start fresh.
import { TOWN } from './track.js'; import { TUNE } from './physics.js'; import { ASSIST } from './assist.js';
const hash = (o) => { let h = 2166136261; for (const c of JSON.stringify(o)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(36); };
export const RULES = { manual: hash([TOWN, TUNE]), assisted: hash([TOWN, TUNE, ASSIST]) }, KEEP = 5, SPLITS = [121, 238, 398.5];
export function createRecords(store) {
  const key = (m) => `stairfall.${m}.${RULES[m]}`, blank = () => ({ times: [], best: null });
  const read = (m) => { try { const v = JSON.parse(store.getItem(key(m))); return v && Array.isArray(v.times) && v.times.every(Number.isFinite) ? v : blank(); } catch { return blank(); } }, data = { manual: read('manual'), assisted: read('assisted') };
  return {
    get: (m) => data[m],
    // Files a finished run. Returns where it placed (0 = new best, -1 = outside the list).
    add(m, run) { const d = data[m], old = d.times[0] ?? null; d.times.push(run.time); d.times.sort((a, b) => a - b); const place = d.times.indexOf(run.time); d.times.length = Math.min(d.times.length, KEEP); if (place === 0) d.best = run; let saved = true; try { store.setItem(key(m), JSON.stringify(d)); } catch { saved = false; } return { place: place < KEEP ? place : -1, old, saved }; },
    prefs: { load() { try { return JSON.parse(store.getItem('stairfall.prefs2')) || {}; } catch { return {}; } }, save(p) { try { store.setItem('stairfall.prefs2', JSON.stringify(p)); } catch { /* private browsing: settings last until the tab closes */ } } },
  };
}
export const clock = (t) => { const c = Math.max(0, Math.round(t * 100)), m = Math.floor(c / 6000), s = Math.floor((c % 6000) / 100); return `${m}:${String(s).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };
export const gapText = (d) => { const c = Math.round(Math.abs(d) * 100); return `${d < 0 && c ? '−' : '+'}${Math.floor(c / 100)}.${String(c % 100).padStart(2, '0')}`; };
