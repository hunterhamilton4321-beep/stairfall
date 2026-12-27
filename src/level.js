// Builds the course geometry from the track as plain arrays, so the game and the Blender light bake see exactly the same vertices.
import { clamp, lerp, smooth, buildTrack, TEST_SLOPE } from './track.js';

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
export const WALLS = {
  left: [
    { from: 0, to: 48.6, h: 1.0, cap: true }, { from: 48.6, to: 50, h: 2.7, mat: 'plaster', cap: true, tint: [1, .80, .58] }, { from: 56.8, to: 59.4, h: 2.4, cap: true }, { from: 68.2, to: 70, h: 2.5, cap: true, mat: 'plaster', tint: [.98, .86, .72] },
    { from: 75.6, to: 93.5, h: 0.95, cap: true }, { from: 99.5, to: 107, h: 0.95, cap: true }, { from: 107, to: 116, h: 0.8, cap: true }, { from: 116, to: 146, h: 2.5, cap: true }, { from: 146, to: 171, h: 1.6, cap: true },
  ],
  right: [
    { from: 0, to: 20, h: 2.4, cap: true }, { from: 20, to: 38, h: 3.4, cap: true, mat: 'plaster', tint: [1, .74, .46] }, { from: 38, to: 51, h: 2.6, cap: true }, { from: 59.8, to: 62, h: 2.7, cap: true }, { from: 67.6, to: 70.6, h: 2.6, cap: true, mat: 'plaster', tint: [1, .72, .60] },
    { from: 77.4, to: 93.5, h: 2.3, cap: true }, { from: 99.5, to: 105.5, h: 1.5, cap: true }, { from: 105.5, to: 117, h: 1.25, cap: true }, { from: 117, to: 171, h: 0.95, cap: true },
  ],
};
// Houses that front the staircase, then the ones scattered over the hillside. side: 1 left, -1 right.
const LANE_HOUSES = [
  { v: 'a', s: 53.4, side: 1, tint: [1, .80, .52] }, { v: 'b', s: 63.8, side: 1, tint: [.99, .66, .50] }, { v: 'c', s: 72.8, side: 1, tint: [1, .90, .74] },
  { v: 'b', s: 55.4, side: -1, tint: [1, .87, .66] }, { v: 'c', s: 64.8, side: -1, tint: [1, .70, .42] }, { v: 'a', s: 74.0, side: -1, tint: [.96, .80, .74] },
];
export function buildLevel(track = buildTrack(TEST_SLOPE)) {
  const parts = {}, part = (n) => (parts[n] ||= new Part(n)), W = (s, d, y = 0) => { const p = track.at(s, d); return [p.x, p.y + y, p.z]; };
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
  // --- walls ---
  for (const [name, list] of Object.entries(WALLS)) {
    const sd = name === 'left' ? 1 : -1;
    for (const q of list) {
      const T = 0.42, mat = q.mat || 'rubble', sc = mat === 'plaster' ? 4 : 3, tint = q.tint || [1, 1, 1], face = [0, .06, .22, .6, 1.2, 2, 2.9].filter((v) => v < q.h - .1);
      const shade = (y, k) => { const m = 1 - 0.42 * (1 - smooth(-0.02, 0.5, y)); return [tint[0] * m * k, tint[1] * m * k * (1 + .03 * (1 - m)), tint[2] * m * k * (.92 + .08 * m)]; };
      const prof = (s) => { const w = track.width(s); return [[sd * w, -0.45], ...face.map((y) => [sd * w, y]), [sd * w, q.h]]; };
      sweep(mat, q.from, q.to, prof, { scale: sc, flip: sd < 0, col: (s, d, y) => shade(y, .92 + .16 * vnoise(s * .4 + sd * 7, y * .5)) });
      sweep(mat, q.from, q.to, (s) => { const w = track.width(s) + T; return [[sd * w, q.h], [sd * w, 0], [sd * w, -2.2], [sd * w, -6]]; }, { scale: sc, step: .5, flip: sd < 0, col: () => tint });
      if (q.cap) { const c = (s, d, y, j) => { const k = (.9 + .2 * hash(Math.floor(s / 1.1), sd * 3)) * (Math.abs((s / 1.1) % 1 - .5) > .47 ? .62 : 1); return [k, k, k]; }, o = .055, H = q.h; sweep('limestone', q.from - .04, q.to + .04, (s) => { const w = track.width(clamp(s, 0, track.length)); return [[sd * (w - o), H - .02], [sd * (w - o), H + .075], [sd * (w - o + .025), H + .1], [sd * (w + T + o - .025), H + .1], [sd * (w + T + o), H + .075], [sd * (w + T + o), H - .02]]; }, { scale: 1.5, flip: sd < 0, col: c }); }
      for (const [s, dir] of [[q.from, -1], [q.to, 1]]) { const w = track.width(clamp(s, 0, track.length - .01)), e = 1e-3 * dir, a = sd * w, b = sd * (w + T), y0 = -6, H = q.h, p = [W(s - e, a, y0), W(s - e, b, y0), W(s - e, b, H), W(s - e, a, H)], uv = [[0, y0 / sc], [T / sc, y0 / sc], [T / sc, H / sc], [0, H / sc]]; if (sd * dir < 0) part(mat).quad(p[1], p[0], p[3], p[2], [uv[1], uv[0], uv[3], uv[2]], tint); else part(mat).quad(p[0], p[1], p[2], p[3], uv, tint); }
    }
  }
  for (const g of track.gaps) { // the two faces of the gap, a timber lip, and the sunken alley below
    const deep = 4.3, floor = track.height(g.from) - deep;
    for (const [s, dir] of [[g.from, 1], [g.to, -1]]) {
      const w = track.width(s) + .42, y = track.height(s) - .03, q = (d, h) => { const p = track.at(s, d); return [p.x, h, p.z]; };
      for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const d0 = lerp(-w, w, i / 6), d1 = lerp(-w, w, (i + 1) / 6), y0 = lerp(floor - .3, y, j / 4), y1 = lerp(floor - .3, y, (j + 1) / 4), uv = [[d0 / 3, y0 / 3], [d1 / 3, y0 / 3], [d1 / 3, y1 / 3], [d0 / 3, y1 / 3]]; if (dir < 0) part('rubble').quad(q(d1, y0), q(d0, y0), q(d0, y1), q(d1, y1), [uv[1], uv[0], uv[3], uv[2]]); else part('rubble').quad(q(d0, y0), q(d1, y0), q(d1, y1), q(d0, y1), uv); }
      const wl = track.width(s) - .1, V = (ds, d, h) => { const p = track.at(s, d), th = p.th; return [p.x - Math.sin(th) * ds, h, p.z - Math.cos(th) * ds]; }, f = dir * .035, yy = y + .045, B = part('wood'), n = 8;
      for (let i = 0; i < n; i++) { const d0 = lerp(-wl, wl, i / n), d1 = lerp(-wl, wl, (i + 1) / n), uv = [[0, d0 / 2], [0, d1 / 2], [.1, d1 / 2], [.1, d0 / 2]], p = [V(f, d0, yy - .2), V(f, d1, yy - .2), V(f, d1, yy), V(f, d0, yy)], c = i % 2 ? [1.25, 1.2, 1.1] : [1.1, .34, .2]; if (dir < 0) B.quad(p[1], p[0], p[3], p[2], uv, c); else B.quad(p[0], p[1], p[2], p[3], uv, c); }
    }
    const F = part('cobble'), q = (s, d) => { const t = track.at(clamp(s, g.from, g.to), d); return [t.x, floor - .1 * d * .5, t.z]; };
    for (let i = 0; i < 6; i++) for (let d = -11; d < 16; d++) { const s0 = lerp(g.from, g.to, i / 6), s1 = lerp(g.from, g.to, (i + 1) / 6), p = [q(s0, d), q(s1, d), q(s1, d + 1), q(s0, d + 1)]; F.quad(p[0], p[1], p[2], p[3], [[s0 / 1.6, d / 1.6], [s1 / 1.6, d / 1.6], [s1 / 1.6, (d + 1) / 1.6], [s0 / 1.6, (d + 1) / 1.6]]); }
  }
  // --- hillside ---
  const near = (() => { const c = new Map(); return (x, z) => { let best = 1e9, bs = 0; for (let s = 0; s < track.length; s += 2) { const p = track.at(s); const q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < best) { best = q; bs = s; } } return track.project(x, z, bs, 2.5); }; })();
  const base = (x, z) => {
    let h = 59 + z * 0.2 + x * (x > 0 ? 0.42 : 0.1) + (vnoise(x * .03, z * .03) - .5) * 7 + (vnoise(x * .11, z * .11) - .5) * 1.6;
    if (z > 5) h += (z - 5) * .12;
    const shore = z + 158 + (vnoise(x * .018 + 4, 2) - .5) * 46 + clamp(-x - 95, 0, 400) * -.55; h = lerp(-9, h, smooth(-24, 20, shore + (vnoise(x * .09, z * .09) - .5) * 14)); // cliffs into the sea, and a bay to the left
    const cove = clamp((-x - 95) / 130, 0, 1); h = lerp(h, Math.min(h, 3 + (vnoise(x * .05, z * .05)) * 3 + Math.max(0, z + 70) * .30), cove);
    return h;
  };
  const ground = (x, z) => {
    let h = base(x, z); const p = near(x, z), dx = track.at(p.s); let dist = Math.hypot(dx.x - x, dx.z - z); const w = track.width(p.s), side = p.d > 0 ? 1 : -1, H = track.height(p.s);
    const wall = WALLS[side > 0 ? 'left' : 'right'].find((q) => p.s >= q.from && p.s <= q.to), tall = wall ? wall.h : 2; const edge = tall > 1.45 ? H + Math.min(tall - .35, 2) * (side < 0 || p.s > 105 ? 1 : -.6) : H - 1.1;
    h = lerp(edge, h, smooth(1, 16, dist - w)); if (dist < w + .45) h = H - 1.2;
    const g = track.gaps.find((q) => p.s > q.from - .7 && p.s < q.to + .7); if (g && p.d > -11.6 && p.d < 15) h = Math.min(h, track.height(g.from) - 5.2 - .05 * p.d); 
    if (p.s < .5 && z > 0) h = Math.min(h, H + .2 + z * .1);
    return h;
  };
  const grid = (name, x0, x1, z0, z1, st, skip) => {
    const P = part(name), nx = Math.round((x1 - x0) / st), nz = Math.round((z1 - z0) / st), H = new Float32Array((nx + 3) * (nz + 3)), h = (i, j) => H[(j + 1) * (nx + 3) + i + 1];
    for (let j = -1; j <= nz + 1; j++) for (let i = -1; i <= nx + 1; i++) H[(j + 1) * (nx + 3) + i + 1] = name === 'terrainFar' ? base(x0 + i * st, z0 + j * st) : ground(x0 + i * st, z0 + j * st);
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * st, z = z0 + j * st, n = [h(i - 1, j) - h(i + 1, j), 2 * st, h(i, j - 1) - h(i, j + 1)], l = Math.hypot(...n), k = .82 + .36 * vnoise(x * .05 + 3, z * .05); P.vert([x, h(i, j), z], n.map((q) => q / l), x / 5, z / 5, [k, k, k]); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (skip && skip(x0 + (i + .5) * st, z0 + (j + .5) * st)) continue; const a = j * (nx + 1) + i; P.idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
  };
  const box = [-84, 36, -150, 18]; grid('terrain', ...box, 0.75); grid('terrainFar', -420, 240, -300, 150, 6, (x, z) => x > box[0] + 6 && x < box[1] - 6 && z > box[2] + 6 && z < box[3] - 6);

  // --- houses ---
  const houses = LANE_HOUSES.map((q) => { const p = track.at(q.s, q.side * (track.width(q.s) + 0.13)); return { v: q.v, near: true, x: p.x, y: track.surface(q.s) + .06, z: p.z, ry: p.th + (q.side > 0 ? 1 : -1) * Math.PI / 2, tint: q.tint }; });
  const R = rng(42), paints = [[1, .80, .52], [.99, .66, .50], [1, .92, .78], [1, .87, .62], [1, .72, .44], [.95, .80, .74], [.98, .95, .88], [.90, .60, .46]], placed = houses.map((h) => [h.x, h.z]);
  const put = (n, fx, gapM, fn) => { for (let k = 0, c = 0; k < n * 30 && c < n; k++) { const [x, z] = fx(); const y = base(x, z); if (y < 2.2) continue; const p = near(x, z), q = track.at(p.s), dist = Math.hypot(q.x - x, q.z - z); if (dist < 13 || placed.some((o) => Math.hypot(o[0] - x, o[1] - z) < gapM)) continue; if (fn && !fn(x, z, y)) continue; placed.push([x, z]); c++; houses.push({ v: 'abcd'[Math.floor(R() * 4)], near: false, x, y: Math.min(y, base(x - 3, z - 3), base(x + 3, z - 3)) + 1.2, z, ry: Math.PI + (R() - .5) * .9 + (x < -120 ? -.5 : 0), tint: paints[Math.floor(R() * paints.length)] }); } };
  put(16, () => [-20 - R() * 75, -10 - R() * 105], 11); put(13, () => [16 + R() * 60, 10 - R() * 125], 12); put(40, () => [-90 - R() * 130, -10 - R() * 125], 9.5); put(12, () => [-230 - R() * 150, 20 - R() * 100], 14);
  return { track, parts, houses, ground, base, near, box };
}
