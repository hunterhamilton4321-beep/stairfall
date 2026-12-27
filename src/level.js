// Builds the course geometry from the track as plain arrays, so the game and the Blender light bake see exactly the same vertices.
import { clamp, lerp, smooth, buildCourse } from './track.js';

export const SUN = (() => { const az = (38 * Math.PI) / 180, el = (17 * Math.PI) / 180; return [-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]; })();
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export const vnoise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b); };
export const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

class Part {
  constructor(name) { this.name = name; this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = []; }
  vert(p, n, u, v, c) { this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.uv.push(u, v); this.col.push(c[0], c[1], c[2]); return this.pos.length / 3 - 1; }
  quad(a, b, c, d, uv, col = [1, 1, 1]) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1, m = n.map((q) => q / l);
    const i = [a, b, c, d].map((p, k) => this.vert(p, m, uv[k][0], uv[k][1], col)); this.idx.push(i[0], i[1], i[2], i[0], i[2], i[3]);
  }
}
// What stands beside each lane: walls, or rows of houses with walls in the spaces between them. Openings for shortcuts are cut automatically.
const OCHRE = [1, .74, .46], PEACH = [1, .80, .58], ROSE = [1, .72, .60], CREAM = [.98, .86, .72];
const w = (from, to, h, mat, tint) => ({ from, to, h, cap: true, mat, tint }), hs = (from, to, seed) => ({ from, to, row: seed });
export const SIDES = {
  main: {
    left: [w(0, 48.6, 1), { from: 48.6, to: 77, row: 1 }, w(77, 111.5, .95), w(111.5, 119, .8), w(119, 128, 2.5), hs(128, 143.5, 5), w(143.5, 152.5, 2.6, 'plaster', OCHRE), hs(152.5, 172.5, 9), w(172.5, 188, 1.0), w(188, 193, .9), w(193, 207, 1.3), w(207, 221, 1.5), w(221, 239, 2.4), w(239, 248, 2.3, 'plaster', ROSE), w(248, 264, 2.8, 'plaster', CREAM), w(264, 274, 1.0), w(274, 326, .95), w(326, 340, 1.4), w(340, 354, 2.4), hs(354, 362, 21), w(362, 385, 1.6), w(385, 398.5, 2.5), hs(398.5, 424, 13), w(424, 446, 2.3), hs(446, 491, 17), w(491, 515.5, 2.2, 'plaster', PEACH)],
    right: [w(0, 20, 2.4), w(20, 38, 3.4, 'plaster', OCHRE), w(38, 49.5, 2.6), { from: 49.5, to: 78, row: 2 }, w(78, 93.5, 2.3), w(99.5, 107, 1.5), w(107, 123, 1.25), w(123, 146, .95), w(146, 154, 1.1), hs(154, 172.5, 6), w(172.5, 188, 2.7, 'plaster', PEACH), w(188, 200, 2.4), w(200, 226, 2.6, 'plaster', CREAM), w(226, 240, 2.2), hs(240, 248.5, 11), w(248.5, 262, 2.6), w(262, 275, 1.5), w(275, 302.5, 2.4), w(309.5, 317, 2.0), w(317, 336, 1.25), w(336, 356, 1.1), w(356, 384, 1.3), w(384, 399, 2.2), hs(399, 424, 14), w(424, 447, 1.2), w(447, 515.5, .95)],
  },
  jump: { left: [w(0, 26, 1.5), w(26, 60, 1.6)], right: [w(0, 60, 1.2)] },
  steps: { left: [w(0, 60, 2.8, 'plaster', PEACH)], right: [w(0, 60, 2.9, 'plaster', OCHRE)] },
};
const COVERS = { steps: [[13.5, 18.5], [26, 31]] }; // stretches with a building overhead
const SIZE = { a: [6.6, 7.0], b: [8.6, 7.4], c: [5.4, 6.6], d: [7.4, 6.2] };
const PAINT = [[1, .80, .52], [.99, .66, .50], [1, .92, .78], [1, .87, .62], [1, .72, .44], [.95, .80, .74], [.98, .95, .88], [.90, .60, .46]];
export function buildLevel(course = buildCourse()) {
  const parts = {}, part = (n) => (parts[n] ||= new Part(n)), houses = [], placed = [], lanes = course.all;
  // Coarse points along every lane, for fast "which lane is nearest" questions.
  const pts = []; for (const t of lanes) for (let s = 0; s < t.length; s += 1.5) { const p = t.at(s); pts.push([p.x, p.z, s, t]); }
  const near = (x, z) => { let best = 1e9, q = pts[0]; for (const p of pts) { const a = p[0] - x, b = p[1] - z, e = a * a + b * b; if (e < best) { best = e; q = p; } } const r = q[3].project(x, z, q[2], 2.5); r.t = q[3]; r.dist = Math.hypot(x - q[3].at(r.s).x, z - q[3].at(r.s).z); return r; };
  // Is this spot inside some other lane at about the same height?
  const inside = (t, s, x, z, pad) => { for (const o of lanes) { if (o === t) continue; const b = course.branches.find((q) => q.track === (t === course ? o : t)); if (!b || (t !== course && o !== course)) continue; const f = t === course ? clamp(s - b.from, 0, b.track.length) : 0, g = t === course ? 0 : s < b.track.length / 2 ? b.from + s : b.to - (b.track.length - s); if (t === course && (s < b.from - 4 || s > b.to + 4)) continue; const q = t === course ? (s < (b.from + b.to) / 2 ? o.project(x, z, f, 7) : o.project(x, z, b.track.length - clamp(b.to - s, 0, b.track.length), 9)) : o.project(x, z, g, 9); if (q.s > 0.05 && q.s < o.length - 0.05 && Math.abs(q.d) < o.width(q.s) + pad) return q; } return null; };
  const laneWalls = new Map();

  const layLane = (track) => { const branch = track !== course, SP = SIDES[track.name];
  const W0 = (s, d, y = 0) => { const p = track.at(s, d); return [p.x, p.y + y, p.z]; }; const W = (s, d, y = 0) => { const p = track.at(s, d); if (branch && Math.abs(d) <= track.width(s) + .01 && y > -.1 && y < .05) { const q = inside(track, s, p.x, p.z, 1.6); if (q) { const k = 1 - smooth(-.1, 1.5, Math.abs(q.d) - course.width(q.s)); return [p.x, lerp(p.y + y, course.height(q.s) - .02, k), p.z]; } } return [p.x, p.y + y, p.z]; };
  const up = (s, side = 0) => { const g = track.slope(s), th = track.heading(s), l = Math.hypot(1, g); return [(Math.sin(th) * g) / l, 1 / l, (Math.cos(th) * g) / l]; };
  const left = (s) => { const th = track.heading(s); return [-Math.cos(th), 0, Math.sin(th)]; };
  // Sweep a cross-section along the course. prof(s) gives [d, y] points; each strip between two points gets its own flat normal.
  const sweep = (name, a, b, prof, { step = 0.25, scale = 3, col = () => [1, 1, 1], u0 = 0, flip = false, turn = false } = {}) => {
    const P = part(name), n = Math.max(1, Math.round((b - a) / step)), rows = [];
    for (let i = 0; i <= n; i++) { const s = clamp(a + ((b - a) * i) / n, a + 1e-4, b - 1e-4); rows.push({ s, p: prof(s) }); }
    const m = rows[0].p.length;
    for (let j = 0; j < m - 1; j++) {
      let v = u0; for (let q = 0; q < j; q++) v += Math.hypot(rows[0].p[q + 1][0] - rows[0].p[q][0], rows[0].p[q + 1][1] - rows[0].p[q][1]);
      const first = P.pos.length / 3;
      for (const { s, p } of rows) {
        const [d0, y0] = p[j], [d1, y1] = p[j + 1], w = Math.hypot(d1 - d0, y1 - y0) || 1, nl = -(y1 - y0) / w * (flip ? -1 : 1), nu = ((d1 - d0) / w) * (flip ? -1 : 1), l = left(s), g = up(s), N = [l[0] * nl + g[0] * nu, g[1] * nu, l[2] * nl + g[2] * nu], k = Math.hypot(...N) || 1, nn = N.map((q) => q / k);
        const a = s / scale, b0 = v / scale, b1 = (v + w) / scale; P.vert(W(s, d0, y0), nn, turn ? b0 : a, turn ? -a : b0, col(s, d0, y0, j)); P.vert(W(s, d1, y1), nn, turn ? b1 : a, turn ? -a : b1, col(s, d1, y1, j + 1));
      }
      for (let i = 0; i < n; i++) { const q = first + i * 2; if (!flip) P.idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); else P.idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
  };
  const dirt = (d, w) => { const e = w - Math.abs(d), k = 1 - 0.34 * (1 - smooth(0, 0.35, e)); return [k, k * 0.99, k * 0.95]; };
  const wear = (s, d) => { const k = 0.9 + 0.2 * vnoise(s * 0.35, d * 0.7 + 9), r = 1 + 0.07 * Math.exp(-(d * d) / 0.5); return k * r; };

  // --- riding surface ---
  for (const g of track.segs) {
    if (g.gap || g.stairs) continue;
    const mat = g.ramp ? 'wood' : 'paving';
    if (g.ramp) { sweep('wood', g.from, g.to, (s) => { const w = track.width(s); return [[-w + 0.12, 0.012], [-w + .5, 0.012], [0, 0.012], [w - .5, 0.012], [w - 0.12, 0.012]]; }, { scale: 2, col: (s, d) => { const k = wear(s, d); return [k, k, k]; } }); }
    sweep(mat === 'wood' ? 'cobble' : 'paving', g.from, g.to, (s) => { const w = track.width(s) - (mat === 'wood' ? 0 : 0.5), y = mat === 'wood' ? -0.03 : 0; return [[-w, y], [-w * .6, y], [-w * .2, y], [w * .2, y], [w * .6, y], [w, y]]; }, { scale: mat === 'wood' ? 1.6 : 3, u0: 0.4, turn: true, col: (s, d) => { const k = wear(s, d); return [k, k, k * .98]; } });
    if (mat !== 'wood') for (const sd of [1, -1]) { // cobbled gutters behind a thin limestone line
      const a = (s) => track.width(s) - 0.5, f = sd < 0;
      sweep('limestone', g.from, g.to, (s) => [[sd * a(s), 0.004], [sd * (a(s) + 0.09), 0.004]], { scale: 1.5, flip: f, col: (s) => { const k = .92 + .16 * hash(Math.floor(s / .8), sd); return [k, k, k]; } });
      sweep('cobble', g.from, g.to, (s) => [[sd * (a(s) + 0.09), 0.0], [sd * (a(s) + 0.25), -0.022], [sd * (a(s) + 0.44), -0.012], [sd * (a(s) + 0.5), 0.0]], { scale: 1.6, flip: f, col: (s, d) => dirt(d, track.width(s)) });
    }
  }
  for (const q of track.stairs) { // cobbled treads with worn limestone edges
    const n = Math.round((q.to - q.from) / q.tread);
    for (let i = 0; i < n; i++) {
      const a = q.from + i * q.tread, b = a + q.tread, yb = track.height(b), top = track.height(a), nose = 0.3, S = (s) => yb + 0.035 * (b - s), w = track.width((a + b) / 2), cols = [-w, -w + .1, -w + .45, -w * .4, 0, w * .4, w - .45, w - .1, w];
      const V = (s, d, y) => { const p = track.at(s, d); return [p.x, y, p.z]; }, L = part('limestone'), C = part('cobble'), tone = 0.86 + 0.24 * hash(i, 3);
      for (let j = 0; j < cols.length - 1; j++) {
        const d0 = cols[j], d1 = cols[j + 1], k0 = dirt(d0, w), k1 = dirt(d1, w), dip = (d) => -0.018 * Math.exp(-(d * d) / 0.55) - 0.006 * hash(i, 8), e = b - nose, seam = 1.5, o = hash(i, 5) * 4, k = k0.map((v, z) => ((v + k1[z]) / 2) * tone);
        const strip = (P, s0, s1, y0, y1, sc, c) => P.quad(V(s0, d0, y0(d0)), V(s0, d1, y0(d1)), V(s1, d1, y1(d1)), V(s1, d0, y1(d0)), [[d0 / sc + o, s0 / sc], [d1 / sc + o, s0 / sc], [d1 / sc + o, s1 / sc], [d0 / sc + o, s1 / sc]].map((u) => [u[0], u[1]]), c);
        const rev = (P, ...r) => { const [s0, s1, y0, y1, sc, c] = r; P.quad(V(s1, d0, y1(d0)), V(s1, d1, y1(d1)), V(s0, d1, y0(d1)), V(s0, d0, y0(d0)), [[d0 / sc + o, s1 / sc], [d1 / sc + o, s1 / sc], [d1 / sc + o, s0 / sc], [d0 / sc + o, s0 / sc]], c); };
        const dark = k.map((v) => v * 0.8);
        rev(C, a, a + .12, () => S(a) - .01, () => S(a + .12) - .01, 1.6, dark.map((v) => v * .85)); rev(C, a + .12, e, () => S(a + .12) - .01, () => S(e) - .01, 1.6, k);
        rev(L, e, b - .025, (d) => S(e) + .004, (d) => S(b) + dip(d) + .002, seam, k.map((v) => v * 1.06)); rev(L, b - .025, b + .002, (d) => S(b) + dip(d) + .002, (d) => S(b) + dip(d) - .024, seam, k.map((v) => v * 1.2));
        const yn = i < n - 1 ? track.height(Math.min(b + q.tread, q.to)) + 0.035 * q.tread - .02 : S(b) - .3; L.quad(V(b, d1, S(b) - .02), V(b, d0, S(b) - .02), V(b, d0, yn), V(b, d1, yn), [[d1 / seam + o, .2], [d0 / seam + o, .2], [d0 / seam + o, 0], [d1 / seam + o, 0]], k.map((v) => v * .78));
      }
    }
  }
  // Rows of houses: pack them along straight stretches where they fit, and wall up what is left.
  const fits = (x, z, W2, D, ry, t) => { const c = Math.cos(ry), n = Math.sin(ry); for (const [u, v] of [[-.5, .02], [0, .02], [.5, .02], [-.5, .5], [.5, .5], [-.5, 1], [0, 1], [.5, 1]]) { const lx = u * W2, lz = -v * D, px = x + lx * c + lz * n, pz = z - lx * n + lz * c, q = near(px, pz); if (q.dist < q.t.width(q.s) + (v < .1 ? .08 : .9)) return false; if (q.t !== t && q.dist < q.t.width(q.s) + 1) return false; if (placed.some((h) => h.near && Math.hypot(h.cx - px, h.cz - pz) < h.r)) return false; } return true; };
  const feet = []; // stone footings, where the street falls away under a house front
  const row = (q, sd) => {
    const out = [], R = rng(q.row * 97 + 5); let s = q.from, at = q.from; const wall = (a, b) => { if (b - a > .25) out.push({ from: a, to: b, h: 2.3 + R() * .5, cap: true, ...(R() < .5 ? { mat: 'plaster', tint: PAINT[Math.floor(R() * 5)] } : {}) }); };
    while (s < q.to) {
      const order = ['a', 'b', 'c', 'd'].sort(() => R() - .5); let ok = null;
      for (const v of order) { const [hw, D] = SIZE[v], m = s + hw / 2 + .15; if (s + hw + .15 > q.to || Math.abs(track.curvature(m)) > .004 || Math.abs(track.curvature(s)) > .02 || Math.abs(track.curvature(s + hw)) > .02) continue; const p = track.at(m, sd * (Math.max(track.width(s), track.width(m), track.width(s + hw)) + .13)), ry = p.th + sd * Math.PI / 2; if (!fits(p.x, p.z, hw, D, ry, track) || inside(track, m, p.x, p.z, 4)) continue; ok = { v, hw, D, m, p, ry }; break; }
      if (!ok) { s += .5; continue; }
      wall(at, s + .05); feet.push({ from: s + .02, to: s + ok.hw + .28, sd, d: Math.max(track.width(s), track.width(ok.m), track.width(s + ok.hw)) + .1, top: track.surface(ok.m) + .1 }); const c = Math.cos(ok.ry), n = Math.sin(ok.ry); houses.push({ v: ok.v, near: true, x: ok.p.x, y: track.surface(ok.m) + .06, z: ok.p.z, ry: ok.ry, tint: PAINT[Math.floor(R() * PAINT.length)] }); placed.push({ near: true, x: ok.p.x, z: ok.p.z, cx: ok.p.x - n * ok.D / 2, cz: ok.p.z - c * ok.D / 2, r: Math.min(ok.hw, ok.D) / 2 + .3 }); s += ok.hw + .3; at = s - .05; if (R() < .55) s += .8 + R() * 1.6;
    }
    wall(at, q.to); return out;
  };
  // Cut walls at gaps and wherever another lane passes through.
  const finish = (list, sd) => { const out = []; for (const q of list) for (const p of q.row ? row(q, sd) : [q]) { let a = null; const end = Math.min(p.to, track.length), st = .25; for (let s = p.from; s <= end + 1e-6; s += st) { const m = Math.min(s + st / 2, track.length - .01), c = track.at(m, sd * (track.width(m) + .05)), bad = s >= end - 1e-6 || track.gapAt(m) || inside(track, m, c.x, c.z, -.02); if (!bad && a === null) a = s; if (bad && a !== null) { const e = Math.min(s, end); if (e - a > .3) out.push({ ...p, from: a, to: e }); a = null; } } if (a !== null && end - a > .2) out.push({ ...p, from: a, to: end }); } return out; };
  // --- walls ---
  for (const [name, list] of Object.entries(SP).map(([k, l]) => [k, finish(l, k === 'left' ? 1 : -1)])) {
    (laneWalls.get(track) || laneWalls.set(track, {}).get(track))[name] = list;
    const sd = name === 'left' ? 1 : -1;
    for (const q of list) {
      const T = 0.42, W = W0, mat = q.mat || 'rubble', sc = mat === 'plaster' ? 4 : 3, tint = q.tint || [1, 1, 1], face = [0, .06, .22, .6, 1.2, 2, 2.9].filter((v) => v < q.h - .1);
      const shade = (y, k) => { const m = 1 - 0.42 * (1 - smooth(-0.02, 0.5, y)); return [tint[0] * m * k, tint[1] * m * k * (1 + .03 * (1 - m)), tint[2] * m * k * (.92 + .08 * m)]; };
      const prof = (s) => { const w = track.width(s); return [[sd * w, -0.45], ...face.map((y) => [sd * w, y]), [sd * w, q.h]]; };
      sweep(mat, q.from, q.to, prof, { scale: sc, flip: sd < 0, col: (s, d, y) => shade(y, .92 + .16 * vnoise(s * .4 + sd * 7, y * .5)) });
      sweep(mat, q.from, q.to, (s) => { const w = track.width(s) + T; return [[sd * w, q.h], [sd * w, 0], [sd * w, -2.2], [sd * w, -6]]; }, { scale: sc, step: .5, flip: sd < 0, col: () => tint });
      if (q.cap) { const c = (s, d, y, j) => { const k = (.9 + .2 * hash(Math.floor(s / 1.1), sd * 3)) * (Math.abs((s / 1.1) % 1 - .5) > .47 ? .62 : 1); return [k, k, k]; }, o = .055, H = q.h; sweep('limestone', q.from - .04, q.to + .04, (s) => { const w = track.width(clamp(s, 0, track.length)); return [[sd * (w - o), H - .02], [sd * (w - o), H + .075], [sd * (w - o + .025), H + .1], [sd * (w + T + o - .025), H + .1], [sd * (w + T + o), H + .075], [sd * (w + T + o), H - .02]]; }, { scale: 1.5, flip: sd < 0, col: c }); }
      for (const [s, dir] of [[q.from, -1], [q.to, 1]]) { const w = track.width(clamp(s, 0, track.length - .01)), e = 1e-3 * dir, a = sd * w, b = sd * (w + T), y0 = -6, H = q.h, p = [W(s - e, a, y0), W(s - e, b, y0), W(s - e, b, H), W(s - e, a, H)], uv = [[0, y0 / sc], [T / sc, y0 / sc], [T / sc, H / sc], [0, H / sc]]; if (sd * dir < 0) part(mat).quad(p[1], p[0], p[3], p[2], [uv[1], uv[0], uv[3], uv[2]], tint); else part(mat).quad(p[0], p[1], p[2], p[3], uv, tint); }
    }
  }
  for (const f of feet) sweep('rubble', f.from, f.to, (s) => { const h = Math.max(.02, f.top - track.height(s)); const w = track.width(s), x = f.d - w > .125 ? w - .04 : f.d - .015; return [[x, -.45], [x, .07], [f.d, .075], ...[.33, .66, 1].map((k) => [f.d, .08 + k * Math.max(.01, h - .08)])].map(([d, y]) => [f.sd * d, y]); }, { scale: 3, flip: f.sd < 0, col: (s, d, y) => { const m = 1 - .35 * (1 - smooth(-.02, .5, y)); return [m, m, m * .97]; } });
  for (const g of track.gaps) { // the two faces of the gap, a timber lip, and the sunken alley below
    const deep = 4.3, floor = track.height(g.from) - deep, W = W0;
    for (const [s, dir] of [[g.from, 1], [g.to, -1]]) {
      const w = track.width(s) + .42, y = track.height(s) - .03, q = (d, h) => { const p = track.at(s, d); return [p.x, h, p.z]; };
      for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const d0 = lerp(-w, w, i / 6), d1 = lerp(-w, w, (i + 1) / 6), y0 = lerp(floor - .3, y, j / 4), y1 = lerp(floor - .3, y, (j + 1) / 4), uv = [[d0 / 3, y0 / 3], [d1 / 3, y0 / 3], [d1 / 3, y1 / 3], [d0 / 3, y1 / 3]]; if (dir < 0) part('rubble').quad(q(d1, y0), q(d0, y0), q(d0, y1), q(d1, y1), [uv[1], uv[0], uv[3], uv[2]]); else part('rubble').quad(q(d0, y0), q(d1, y0), q(d1, y1), q(d0, y1), uv); }
      const wl = track.width(s) - .1, V = (ds, d, h) => { const p = track.at(s, d), th = p.th; return [p.x - Math.sin(th) * ds, h, p.z - Math.cos(th) * ds]; }, f = dir * .035, yy = y + .045, B = part('wood'), n = 8;
      for (let i = 0; i < n; i++) { const d0 = lerp(-wl, wl, i / n), d1 = lerp(-wl, wl, (i + 1) / n), uv = [[0, d0 / 2], [0, d1 / 2], [.1, d1 / 2], [.1, d0 / 2]], p = [V(f, d0, yy - .2), V(f, d1, yy - .2), V(f, d1, yy), V(f, d0, yy)], c = i % 2 ? [1.25, 1.2, 1.1] : [1.1, .34, .2]; if (dir < 0) B.quad(p[1], p[0], p[3], p[2], uv, c); else B.quad(p[0], p[1], p[2], p[3], uv, c); }
    }
    const F = part('cobble'), q = (s, d) => { const t = track.at(clamp(s, g.from, g.to), d); return [t.x, floor - .1 * d * .5, t.z]; };
    for (let i = 0; i < 6; i++) for (let d = g.reach[0]; d < g.reach[1]; d++) { const s0 = lerp(g.from, g.to, i / 6), s1 = lerp(g.from, g.to, (i + 1) / 6), p = [q(s0, d), q(s1, d), q(s1, d + 1), q(s0, d + 1)]; F.quad(p[0], p[1], p[2], p[3], [[s0 / 1.6, d / 1.6], [s1 / 1.6, d / 1.6], [s1 / 1.6, (d + 1) / 1.6], [s0 / 1.6, (d + 1) / 1.6]]); }
  }
  for (const [a, b] of COVERS[track.name] || []) { // a room bridging the lane
    const m = (a + b) / 2, y0 = track.height(m) + 3.15, y1 = y0 + 3.3, P = part('plaster'), tint = [1, .84, .62], n = 5, V = (s, d, y) => { const p = track.at(s, d); return [p.x, y, p.z]; }, wd = track.width(m) + .42, C = [.62, .5, .4], B = part('wood');
    for (let i = 0; i < n; i++) { const s0 = lerp(a, b, i / n), s1 = lerp(a, b, (i + 1) / n), uv = (p) => p.map((q) => [q[0] / 4, q[1] / 4]); B.quad(V(s0, -wd, y0), V(s0, wd, y0), V(s1, wd, y0), V(s1, -wd, y0), [[0, s0 / 2], [wd, s0 / 2], [wd, s1 / 2], [0, s1 / 2]], C); part('clay').quad(V(s1, -wd - .2, y1), V(s1, wd + .2, y1), V(s0, wd + .2, y1), V(s0, -wd - .2, y1), [[0, s1], [2 * wd, s1], [2 * wd, s0], [0, s0]], [1, 1, 1]); P.quad(V(s1, wd, y0), V(s0, wd, y0), V(s0, wd, y1), V(s1, wd, y1), uv([[s1, y0], [s0, y0], [s0, y1], [s1, y1]]), tint); P.quad(V(s0, -wd, y0), V(s1, -wd, y0), V(s1, -wd, y1), V(s0, -wd, y1), uv([[s0, y0], [s1, y0], [s1, y1], [s0, y1]]), tint); }
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const d0 = lerp(-wd, wd, i / 6), d1 = lerp(-wd, wd, (i + 1) / 6), h0 = lerp(y0, y1, j / 4), h1 = lerp(y0, y1, (j + 1) / 4), k = j ? 1 : .8, c = tint.map((v) => v * k), uv = [[d0 / 4, h0 / 4], [d1 / 4, h0 / 4], [d1 / 4, h1 / 4], [d0 / 4, h1 / 4]]; P.quad(V(b, d0, h0), V(b, d1, h0), V(b, d1, h1), V(b, d0, h1), uv, c); P.quad(V(a, d1, h0), V(a, d0, h0), V(a, d0, h1), V(a, d1, h1), [uv[1], uv[0], uv[3], uv[2]], c); }
    for (const [s, e] of [[a, -.09], [b, .09]]) { const L = part('limestone'), t = track.at(s), F = (d, y, o) => { const p = track.at(s, d); return [p.x - Math.sin(t.th) * o, y, p.z - Math.cos(t.th) * o]; }, y = y0 - .3, h = y0 + .16, q = [F(-wd, y, e), F(wd, y, e), F(wd, h, e), F(-wd, h, e)], uv = [[0, 0], [2 * wd / 1.5, 0], [2 * wd / 1.5, .3], [0, .3]]; if (e > 0) L.quad(...q, uv); else L.quad(q[1], q[0], q[3], q[2], [uv[1], uv[0], uv[3], uv[2]]); L.quad(F(-wd, y, -e), F(wd, y, -e), F(wd, y, e), F(-wd, y, e), [[0, 0], [2, 0], [2, .2], [0, .2]], [.7, .66, .6]); }
  }
  };
  for (const t of lanes) layLane(t);
  // --- hillside ---
  const Y0 = course.def.start.y - .8;
  const base = (x, z) => {
    let h = Y0 + z * 0.184 + x * 0.045 + Math.max(0, x - 46) * .42 + (vnoise(x * .03, z * .03) - .5) * 6 + (vnoise(x * .11, z * .11) - .5) * 1.4;
    if (z > 5) h += (z - 5) * .12; h = Math.max(h, 2.6 + (vnoise(x * .2, z * .2)) * .6);
    const shore = z + 372 + (vnoise(x * .02 + 4, 2) - .5) * 20 + clamp(-x - 95, 0, 400) * -1.1 + clamp(x - 60, 0, 300) * .5; h = lerp(-9, h, smooth(-10, 7, shore + (vnoise(x * .09, z * .09) - .5) * 9)); // down to the harbour, with a bay to the left
    const cove = clamp((-x - 95) / 130, 0, 1); return lerp(h, Math.min(h, 3 + vnoise(x * .05, z * .05) * 3 + Math.max(0, z + 110) * .26), cove);
  };
  const ground = (x, z) => {
    let h = base(x, z), low = 1e9; for (const o of houses) if (o.near) { const dx = x - o.x, dz = z - o.z, c = Math.cos(o.ry), n = Math.sin(o.ry), v = dx * n + dz * c; if (v < .6 && v > 1 - SIZE[o.v][1] && Math.abs(dx * c - dz * n) < SIZE[o.v][0] / 2 + .25) low = Math.min(low, o.y - 1.9); } // buried under a house, so it cannot show in front of it
    const p = near(x, z), t = p.t, w = t.width(p.s), H = t.height(p.s), list = laneWalls.get(t)?.[p.d > 0 ? 'left' : 'right'], wall = list?.find((q) => p.s >= q.from - .3 && p.s <= q.to + .3), tall = wall ? wall.h : 2;
    h = lerp(H + clamp(h - H, -1.1, tall > 1.45 ? Math.min(tall - .35, 2) : -1.1), h, smooth(1, 15, p.dist - w));
    for (const o of lanes) { const q = o === t ? p : p.dist < 14 ? (() => { let b = 1e9, k = null; for (const v of pts) if (v[3] === o) { const e = (v[0] - x) ** 2 + (v[1] - z) ** 2; if (e < b) { b = e; k = v; } } if (b > 400) return null; const r = o.project(x, z, k[2], 2.5), c = o.at(r.s); r.dist = Math.hypot(c.x - x, c.z - z); return r; })() : null; if (!q) continue;
      if (q.dist < o.width(q.s) + .55) low = Math.min(low, o.height(q.s) - 1.2); const g = o.gaps.find((k) => q.s > k.from - .8 && q.s < k.to + .8); if (g && q.d > g.reach[0] - .7 && q.d < g.reach[1]) low = Math.min(low, o.height(g.from) - 5.2 - .05 * q.d); }
    if (t === course && p.d < 0 && p.s > 428) h = lerp(h, -5, smooth(.9, 3.2, p.dist - w) * smooth(428, 440, p.s)); // the quay drops straight into the harbour
    h = Math.min(h, low); if (p.s < .5 && z > 0) h = Math.min(h, H + .2 + z * .1);
    return h;
  };
  const grid = (name, x0, x1, z0, z1, st, skip) => {
    const P = part(name), nx = Math.round((x1 - x0) / st), nz = Math.round((z1 - z0) / st), H = new Float32Array((nx + 3) * (nz + 3)), h = (i, j) => H[(j + 1) * (nx + 3) + i + 1];
    for (let j = -1; j <= nz + 1; j++) for (let i = -1; i <= nx + 1; i++) H[(j + 1) * (nx + 3) + i + 1] = name === 'terrainFar' ? base(x0 + i * st, z0 + j * st) : ground(x0 + i * st, z0 + j * st);
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * st, z = z0 + j * st, n = [h(i - 1, j) - h(i + 1, j), 2 * st, h(i, j - 1) - h(i, j + 1)], l = Math.hypot(...n), k = .82 + .36 * vnoise(x * .05 + 3, z * .05); P.vert([x, h(i, j), z], n.map((q) => q / l), x / 5, z / 5, [k, k, k]); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (skip && skip(x0 + (i + .5) * st, z0 + (j + .5) * st)) continue; const a = j * (nx + 1) + i; P.idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
  };
  const box = [-92, 72, -384, 18]; grid('terrain', ...box, 1); grid('terrainFar', -420, 300, -480, 150, 6, (x, z) => x > box[0] + 6 && x < box[1] - 6 && z > box[2] + 6 && z < box[3] - 6);

  // --- the rest of the town ---
  const R = rng(42), put = (n, fx, gapM, clear) => { for (let k = 0, c = 0; k < n * 40 && c < n; k++) { const [x, z] = fx(), y = base(x, z); if (y < 2.4) continue; const p = near(x, z); if (p.t === course && p.d < 0 && p.s > 425) continue; if (p.dist < clear || placed.some((o) => Math.hypot((o.cx ?? o.x) - x, (o.cz ?? o.z) - z) < gapM)) continue; const g = p.t.gaps.find((q) => p.s > q.from - 5 && p.s < q.to + 5); if (g && p.dist < 22) continue; placed.push({ x, z }); c++; houses.push({ v: 'abcd'[Math.floor(R() * 4)], near: false, x, y: Math.min(y, base(x - 3, z - 3), base(x + 3, z - 3)) + 1.2, z, ry: Math.PI + (R() - .5) * .9 + (x < -120 ? -.5 : 0), tint: PAINT[Math.floor(R() * PAINT.length)] }); } };
  put(75, () => [-88 + R() * 155, 4 - R() * 372], 10.5, 11); put(26, () => [60 + R() * 60, 0 - R() * 360], 12, 13); put(42, () => [-92 - R() * 130, -30 - R() * 150], 9.5, 14); put(14, () => [-230 - R() * 150, 0 - R() * 110], 14, 14);
  return { track: course, parts, houses, placed, ground, base, near, box, laneWalls };
}
