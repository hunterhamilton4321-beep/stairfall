// The course as a centreline: position, heading, height and width at any distance s. Pure maths, no Three.js.
// Heading 0 looks along -Z (out to sea). d is the sideways offset from the centreline, positive to the left.
export const DS = 0.25;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// len in metres, turn in degrees over the segment (positive left), grade = rise / run, w = half width.
export const TEST_SLOPE = {
  start: { x: 0, y: 60, z: 0, heading: 0 },
  spawn: 4,
  finish: 152,
  segments: [
    { len: 10, grade: -0.07, w: 2.3 },
    { len: 6, grade: -0.15, w: 2.0 },
    { len: 11, turn: 30, grade: -0.16, w: 1.95 },
    { len: 4, grade: -0.16, w: 1.95 },
    { len: 13, turn: -34, grade: -0.15, w: 1.95 },
    { len: 5, turn: 4, grade: -0.12, w: 1.9 },
    { len: 30, grade: -0.27, w: 1.85, stairs: 1 },
    { len: 11, grade: -0.1, w: 2.0 },
    { len: 3.5, grade: 0.17, w: 2.0, ramp: true },
    { len: 6, gap: true, drop: 1.35, w: 2.0 },
    { len: 6, grade: -0.26, w: 2.1, ramp: true },
    { len: 6, grade: -0.13, w: 2.2 },
    { len: 9.5, turn: 90, grade: -0.06, w: 2.1 },
    { len: 31, grade: -0.13, w: 2.1 },
    { len: 24, grade: -0.02, w: 2.6 },
  ],
};

export function buildTrack(def) {
  const segs = []; let s = 0;
  for (const g of def.segments) { segs.push({ grade: 0, turn: 0, ...g, from: s, to: s + g.len }); s += g.len; }
  const length = s, n = Math.round(length / DS) + 1;
  const A = () => new Float64Array(n);
  const X = A(), Y = A(), Z = A(), TH = A(), K = A(), G = A(), W = A();
  const segAt = (v) => segs.find((q) => v < q.to) || segs[segs.length - 1];
  const gaps = segs.filter((q) => q.gap).map((q) => ({ from: q.from, to: q.to, drop: q.drop }));
  const stairs = segs.filter((q) => q.stairs).map((q) => ({ from: q.from, to: q.to, tread: q.stairs }));
  // Averages a per-segment value over a window, never reading across a gap edge, so lips stay crisp.
  const blur = (key, r) => (v) => {
    let lo = Math.max(0, v - r), hi = Math.min(length - 1e-6, v + r);
    for (const g of gaps) { if (v <= g.from) hi = Math.min(hi, g.from - 1e-6); if (v >= g.to) lo = Math.max(lo, g.to); }
    let t = 0; const m = 12; for (let i = 0; i < m; i++) t += key(segAt(lo + ((hi - lo) * (i + 0.5)) / m)); return t / m;
  };
  const kap = blur((q) => (q.turn * Math.PI) / 180 / q.len, 1.5), gra = blur((q) => q.grade, 1.1), wid = blur((q) => q.w, 1.5);
  for (let i = 0; i < n; i++) { const v = Math.min(i * DS, length); K[i] = kap(v); G[i] = gra(v); W[i] = wid(v); }
  X[0] = def.start.x; Y[0] = def.start.y; Z[0] = def.start.z; TH[0] = def.start.heading;
  const inGapCell = (i) => gaps.find((g) => (i + 0.5) * DS > g.from && (i + 0.5) * DS < g.to);
  for (let i = 1; i < n; i++) {
    TH[i] = TH[i - 1] + ((K[i - 1] + K[i]) / 2) * DS;
    const th = (TH[i] + TH[i - 1]) / 2;
    X[i] = X[i - 1] - Math.sin(th) * DS; Z[i] = Z[i - 1] - Math.cos(th) * DS;
    const g = inGapCell(i - 1);
    Y[i] = Y[i - 1] + (g ? (-g.drop / (g.to - g.from)) * DS : ((G[i - 1] + G[i]) / 2) * DS);
  }
  const cell = (v) => { const u = clamp(v / DS, 0, n - 1.000001), i = Math.floor(u); return [i, u - i]; };
  const gapAt = (v) => gaps.find((g) => v > g.from && v < g.to);
  const height = (v) => { const [i, t] = cell(v); if (gapAt(v)) return lerp(Y[i], Y[i + 1], t); return Y[i] + DS * (G[i] * t + ((G[i + 1] - G[i]) * t * t) / 2); };
  const slope = (v) => { const [i, t] = cell(v); return lerp(G[i], G[i + 1], t); };
  const width = (v) => { const [i, t] = cell(v); return lerp(W[i], W[i + 1], t); };
  const heading = (v) => { const [i, t] = cell(v); return lerp(TH[i], TH[i + 1], t); };
  const curvature = (v) => { const [i, t] = cell(v); return lerp(K[i], K[i + 1], t); };
  const stairAt = (v) => stairs.find((q) => v >= q.from && v < q.to);
  // The surface you see: on stairs, flat treads hanging below the line that joins the step edges.
  const surface = (v) => {
    const q = stairAt(v); if (!q) return height(v);
    const b = q.from + (Math.floor((v - q.from) / q.tread + 1e-6) + 1) * q.tread;
    return height(Math.min(b, q.to)) + 0.035 * (b - v);
  };
  const at = (v, d = 0) => { const [i, t] = cell(v), th = heading(v); return { x: lerp(X[i], X[i + 1], t) - Math.cos(th) * d, y: height(v), z: lerp(Z[i], Z[i + 1], t) + Math.sin(th) * d, th }; };
  // Nearest point on the centreline, searched around a hint so it can never jump to another part of the course.
  const project = (x, z, hint, reach = 3) => {
    const a = Math.max(0, Math.floor((hint - reach) / DS)), b = Math.min(n - 2, Math.ceil((hint + reach) / DS)); let best = 1e9, bs = hint;
    for (let i = a; i <= b; i++) {
      const dx = X[i + 1] - X[i], dz = Z[i + 1] - Z[i], t = clamp(((x - X[i]) * dx + (z - Z[i]) * dz) / (dx * dx + dz * dz), 0, 1);
      const px = X[i] + dx * t - x, pz = Z[i] + dz * t - z, q = px * px + pz * pz; if (q < best) { best = q; bs = (i + t) * DS; }
    }
    const p = at(bs); return { s: bs, d: -(x - p.x) * Math.cos(p.th) + (z - p.z) * Math.sin(p.th), th: p.th };
  };
  return { def, segs, gaps, stairs, length, n, X, Y, Z, TH, height, slope, width, heading, curvature, surface, at, project, gapAt, stairAt, segAt, spawn: def.spawn, finish: def.finish };
}
