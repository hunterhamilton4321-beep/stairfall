"""Fishing-town houses: near versions with full detail, lighter far versions, and mini ones for the distant town (three materials, no small parts). Run: Blender -b --factory-startup -P tools/blender/houses.py"""
import sys, os, math, random, numpy as np; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from kit import *
STONE, IRON, GLASS, RAFT = (1, 1, 1), (.03, .03, .035), (.03, .04, .05), (.17, .10, .055)
SHUT = dict(sea=(.03, .20, .20), green=(.05, .16, .07), blue=(.05, .13, .29), brick=(.34, .07, .035), cream=(.55, .47, .33))
MINI = False
class Few(Mesh):
    """A mesh that turns every small-part material into plain paint of the same average colour."""
    AVG = dict(limestone=(.47, .37, .26), wood=(.29, .25, .20), glass=(2.6, 2.6, 2.6))
    def add(s, V, F, mat, col=(1, 1, 1), uv=None):
        if mat == 'foliage': return
        if mat in s.AVG: k = s.AVG[mat]; col = [tuple(a * b for a, b in zip(c, k)) for c in col] if isinstance(col, list) else tuple(a * b for a, b in zip(col, k)); mat = 'paint'
        return super().add(V, F, mat, col, uv)
def wall(m, o, u, w, z0, z1, holes, depth=.2, step=.9):
    """A plastered wall from z0 to z1 with openings cut out and their reveals built."""
    if MINI: step = 99
    o, u = np.array(o, float), np.array(u, float); nrm = np.array((u[1], -u[0], 0)); cut = lambda a, b, ks: sorted({round(q, 4) for c in [sorted({a, b, *ks})] for p, r in zip(c, c[1:]) for q in np.linspace(p, r, max(1, math.ceil((r - p) / step)) + 1)})
    us, zs = cut(0, w, [q for h in holes for q in (h[0], h[0] + h[2])]), cut(z0, z1, [q for h in holes for q in (h[1], h[1] + h[3])] + [.15, .6, z1 - .25]); P = lambda a, z, d=0: o + u * a - nrm * d + np.array((0, 0, z)); uv = lambda a, z: ((a + o[0] + o[1] * 1.7) / 4, z / 4)
    V = [P(a, z) for z in zs for a in us]; C = [(lambda k: (k, k * .98, k * .94))(1 - .28 * max(0, 1 - max(0, z) / .9)) for z in zs for a in us]; n = len(us); F, UV = [], []
    for j in range(len(zs) - 1):
        for i in range(n - 1):
            a, z = (us[i] + us[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2
            if any(h[0] < a < h[0] + h[2] and h[1] < z < h[1] + h[3] for h in holes): continue
            F.append((j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i)); UV.append([uv(us[i], zs[j]), uv(us[i + 1], zs[j]), uv(us[i + 1], zs[j + 1]), uv(us[i], zs[j + 1])])
    m.add(V, F, 'plaster', C, UV)
    for a, z, b, h, *_ in holes:
        for p, q, r, s in (((a, z, 0), (a, z, depth), (a, z + h, depth), (a, z + h, 0)), ((a + b, z, depth), (a + b, z, 0), (a + b, z + h, 0), (a + b, z + h, depth)), ((a, z + h, depth), (a + b, z + h, depth), (a + b, z + h, 0), (a, z + h, 0)), ((a, z, 0), (a + b, z, 0), (a + b, z, depth), (a, z, depth))): m.quad(P(*p), P(*q), P(*r), P(*s), 'plaster', (.8, .78, .74), [(k[0] / 4 + k[2], k[1] / 4) for k in (p, q, r, s)])
    return P
def bx(m, P, u, a, z, d, size, mat, col, bevel=.006, ry=0):
    """Box placed on a wall: size is (along, out, up), d is metres in front of the wall."""
    m.box(P(a, z, -d), size, mat, col, Matrix.Rotation(math.atan2(u[1], u[0]) + ry, 4, 'Z'), 0 if MINI else bevel)
def window(m, P, u, h, shut, near, rnd):
    a, z, w, t = h[:4]; c = a + w / 2; m.quad(P(a, z, .17), P(a + w, z, .17), P(a + w, z + t, .17), P(a, z + t, .17), 'glass', GLASS); fr = (.55, .5, .4)
    for x in () if MINI else (a + .03, c, a + w - .03): bx(m, P, u, x, z + t / 2, -.145, (.055, .05, t), 'paint', fr, .008)
    for y in () if MINI else (z + .03, z + t * .62, z + t - .03): bx(m, P, u, c, y, -.145, (w, .045, .05), 'paint', fr, .008)
    bx(m, P, u, c, z - .045, .05, (w + .24, .26, .09), 'limestone', STONE, .015)
    if near: bx(m, P, u, c, z + t + .08, .012, (w + .3, .06, .16), 'limestone', STONE, .012); [bx(m, P, u, x, z + t / 2, .008, (.13, .045, t), 'limestone', STONE, .01) for x in (a - .065, a + w + .065)]
    state = rnd.random(); sw = w / 2; closed = state < .18
    for s in (-1, 1):
        ang = 0 if closed else (math.pi - rnd.uniform(.02, .10)) if state < .8 else rnd.uniform(1.7, 2.7); hinge = a if s < 0 else a + w; ca, sa = math.cos(ang), math.sin(ang)
        def Q(k, y, off=0): return P(hinge - s * (k * ca) - s * off * sa * 0, y, -(.05 + k * sa + off * abs(ca)))
        ry = (-1 if s < 0 else 1) * -ang; mid = Q(sw / 2, z + t / 2); R = Matrix.Rotation(math.atan2(u[1], u[0]) + (ang if s > 0 else -ang) * -1, 4, 'Z')
        if not near: m.box(mid, (sw, .035, t), 'paint', shut, R, 0); continue
        for k in (.035, sw - .035): m.box(Q(k, z + t / 2), (.07, .038, t), 'paint', shut, R, .006)
        for y in (z + .045, z + t * .5, z + t - .045): m.box(Q(sw / 2, y), (sw, .036, .09), 'paint', shut, R, .006)
        for lo, hi in ((z + .09, z + t * .5 - .045), (z + t * .5 + .045, z + t - .09)):
            k = max(1, int((hi - lo) / .062))
            for i in range(k): m.box(Q(sw / 2, lo + (i + .5) * (hi - lo) / k), (sw - .13, .008, .062), 'paint', shut, R @ Matrix.Rotation(.62, 4, 'X'), 0)
def cards(m, c, r, n, tile, rnd, col=(1, 1, 1), flat=.7):
    """Leafy clump made of crossed cards; tile picks the foliage picture."""
    tx, ty = (tile % 2) * .5, .5 - (tile // 2) * .5
    for _ in range(n):
        q = np.array([rnd.gauss(0, 1) for _ in range(3)]); q /= np.linalg.norm(q) + 1e-9; p = np.array(c) + q * np.array(r) * rnd.uniform(.35, 1); s = max(r) * rnd.uniform(.55, .95); R = np.array(Matrix.Rotation(rnd.uniform(0, 6.3), 3, 'Z') @ Matrix.Rotation(rnd.uniform(.5, 1.5), 3, 'X')); b = rnd.uniform(.7, 1.1) * (.6 + .4 * max(0, q[2] + .4))
        V = [p + R @ np.array((x * s, y * s, 0)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; m.quad(*V, 'foliage', tuple(min(1, b * k) for k in col), [(tx + .01, ty + .01), (tx + .49, ty + .01), (tx + .49, ty + .49), (tx + .01, ty + .49)])
def roof(m, W, D, z, near, rnd, hip, over=.45, pitch=.36):
    hw, hd = W / 2 + over, D / 2 + over; ridge = hd * pitch; cy = D / 2; zb = z - over * pitch * .0
    def H(x, y): h = (hd - abs(y - cy)) * pitch; return z + min(h, (hw - abs(x)) * pitch) if hip else z + h
    for s in (-1, 1):  # under-surface
        a = [(-hw, cy + s * hd, z), (hw, cy + s * hd, z), ((hw - hd) if hip else hw, cy, z + ridge), (-(hw - hd) if hip else -hw, cy, z + ridge)]; a = a if s < 0 else a[::-1]; m.quad(*a, 'clay', (.55, .5, .48)); m.quad(*[(p[0], p[1], p[2] - .06) for p in a[::-1]], 'wood', (.4, .33, .28))
        if hip: b = [(s * hw, cy - s * hd, z), (s * hw, cy + s * hd, z), (s * (hw - hd), cy, z + ridge)]; m.add(b, [(0, 1, 2)], 'clay', (.55, .5, .48)); m.add([(p[0], p[1], p[2] - .06) for p in b], [(2, 1, 0)], 'wood', (.4, .33, .28))
    if not hip:
        for s in (-1, 1): b = [(s * W / 2, 0, z - .05), (s * W / 2, D, z - .05), (s * W / 2, cy, z + (D / 2 + over) * pitch - .05)]; m.add(b if s > 0 else b[::-1], [(0, 1, 2)], 'plaster', STONE, [[(p[1] / 4, p[2] / 4) for p in (b if s > 0 else b[::-1])]])
    seg, pit, tl = (6, .235, .40) if near else (2, .50, 99) if MINI else (3, .30, 99)
    def run(x, y0, dx, dy, length):
        """One column of barrel tiles climbing from the eave."""
        L = np.array((dx, dy, pitch)); hl = math.hypot(dx, dy); L = L / np.linalg.norm(L); sd = np.array((-dy, dx, 0)) / hl; up = np.cross(sd, L); up = up if up[2] > 0 else -up; T = length * math.sqrt(1 + pitch * pitch); k = max(1, round(T / tl)) if tl < 50 else 1
        for i in range(k):
            a, b = T * i / k - .02, T * (i + 1) / k + (.05 if near else 0); j = rnd.uniform(-.008, .008) if near else 0; tone = rnd.uniform(.72, 1.12) if near else rnd.uniform(.85, 1.05); col = (min(1, tone), tone * rnd.uniform(.88, 1.0), tone * rnd.uniform(.8, 1.0)); V = []
            for e, (t, r, l) in enumerate(((a, .118, .030), (b, .100, .004))):
                for q in range(seg + 1): g = math.pi * q / seg; V.append(np.array((x, y0, z)) + L * t + sd * (math.cos(g) * r * pit / .235 + j) + up * (math.sin(g) * r * .8 + l * near))
            m.add(V, [(q, q + 1, seg + 2 + q, seg + 1 + q) if np.dot(np.cross(V[q + 1] - V[q], V[seg + 1 + q] - V[q]), up) > 0 else (q, seg + 1 + q, seg + 2 + q, q + 1) for q in range(seg)] + ([tuple(range(seg + 1)), tuple(range(seg + 1))[::-1]] if near and i == 0 else []), 'clay', col)
    n = int(2 * hw / pit)
    for i in range(n):
        x = -hw + (i + .5) * 2 * hw / n; ln = min(hd, hw - abs(x)) if hip else hd
        if ln > .15: run(x, cy - hd, 0, 1, ln); run(x, cy + hd, 0, -1, ln)
    if hip:
        n = int(2 * hd / pit)
        for i in range(n):
            y = cy - hd + (i + .5) * 2 * hd / n; ln = hd - abs(y - cy)
            if ln > .15: run(-hw, y, 1, 0, ln); run(hw, y, -1, 0, ln)
    rx = hw - hd if hip else hw; lines = [((-rx, cy, z + ridge), (rx, cy, z + ridge))] + ([((s * hw, cy + t * hd, z), (s * rx, cy, z + ridge)) for s in (-1, 1) for t in (-1, 1)] if hip else [])
    for a, b in lines:
        a, b = np.array(a), np.array(b); k = max(2, int(np.linalg.norm(b - a) / .42)) if near else 1
        for i in range(k): t = rnd.uniform(.8, 1.1); m.tube([a + (b - a) * i / k + (0, 0, .06), a + (b - a) * (i + 1.08) / k + (0, 0, .05)], [.13, .115], 'clay', (min(1, t), t * .93, t * .88), 8 if near else 5, near)
    if near:
        for i in range(int(2 * hw / .62)):
            x = -hw + .3 + i * .62
            for s in (-1, 1): m.box((x, cy + s * (hd - .24), z - .10 + .24 * pitch * .4), (.09, .52, .11), 'wood', RAFT, Matrix.Rotation(-s * math.atan(pitch), 4, 'X'), .008)
        g = [(-hw, cy - hd - .06, z - .0), (hw, cy - hd - .06, z - .03)]; m.tube(g, .065, 'paint', (.22, .13, .08), 8); m.tube([(hw - .7, cy - hd - .06, z - .04), (W / 2 - .18, -.07, z - .45), (W / 2 - .18, -.07, .1)], .042, 'paint', (.22, .13, .08), 8)
    for x, y in ((-W * .28, D * .66),) + (((W * .3, D * .4),) if W > 6.5 else ()): h = H(x, y); m.box((x, y, h + .35), (.62, .48, 1.5), 'plaster', (.85, .83, .8), None, .02); m.box((x, y, h + 1.13), (.76, .62, .09), 'limestone', STONE, None, .015); [None if MINI else m.tube([(x + k * .16, y, h + 1.15), (x + k * .16, y, h + 1.42)], .09, 'clay', (.8, .7, .65), 8) for k in (-1, 1)]
def balcony(m, P, u, a, z, w, near, rnd):
    bx(m, P, u, a + w / 2, z - .08, .42, (w, .92, .14), 'limestone', STONE, .02); d = .84; pts = [P(a + .04, z, 0), P(a + .04, z, -d), P(a + w - .04, z, -d), P(a + w - .04, z, 0)]
    for h in (.08, .98): m.tube([p + (0, 0, h) for p in pts], .018, 'paint', IRON, 6)
    for p, q in zip(pts, pts[1:]):
        k = max(1, int(np.linalg.norm(q - p) / (.115 if near else 2 if MINI else .3))); [m.tube([p + (q - p) * i / k + (0, 0, .08), p + (q - p) * i / k + (0, 0, .98)], .0075, 'paint', IRON, 4, False) for i in range(k + 1)]
    for s in (.15, .85): bx(m, P, u, a + w * s, z - .28, .25, (.1, .42, .24), 'limestone', STONE, .02)
def house(name, W, D, floors, shut, seed, near, hip=False, balc=None, door=1):
    rnd = random.Random(seed); m = Few() if MINI else Mesh(); fh = 2.95; H = floors * fh + .35; base = -7.0; cols = max(2, int(W / 2.15)); sp = W / cols
    faces = [((-W / 2, 0, 0), (1, 0, 0), W, 0), ((W / 2, 0, 0), (0, 1, 0), D, 1), ((W / 2, D, 0), (-1, 0, 0), W, 2), ((-W / 2, D, 0), (0, -1, 0), D, 3)]
    for o, u, w, k in faces:
        n = cols if k % 2 == 0 else max(1, int(w / 3)); sp = w / n; holes, kinds = [], []
        for f in range(floors):
            for i in range(n):
                c = (i + .5) * sp
                if k == 0 and f == 0 and i == door % n: holes.append((c - .55, 0.0, 1.1, 2.3)); kinds.append('door'); continue
                if k and rnd.random() < .3: continue
                bal = k == 0 and balc == (f, i); holes.append((c - .48, f * fh + (.05 if bal else .95), .96, 2.2 if bal else 1.42)); kinds.append('bal' if bal else 'win')
        P = wall(m, o, u, w, base, H, holes)
        for h, kd in zip(holes, kinds):
            if kd == 'door':
                a, z, dw, dh = h; m.quad(P(a, z, .16), P(a + dw, z, .16), P(a + dw, z + dh, .16), P(a, z + dh, .16), 'wood', tuple(q * 1.6 for q in shut), [(z / 2, a / 2), (z / 2, (a + dw) / 2), ((z + dh) / 2, (a + dw) / 2), ((z + dh) / 2, a / 2)])
                for x in (a - .12, a + dw + .12): bx(m, P, u, x, dh / 2, .03, (.24, .12, dh), 'limestone', STONE, .02)
                bx(m, P, u, a + dw / 2, dh + .14, .04, (dw + .6, .16, .28), 'limestone', STONE, .025); bx(m, P, u, a + dw / 2, -.06, .16, (dw + .5, .5, .16), 'limestone', STONE, .02)
                if near: m.lathe(P(a + dw - .14, 1.05, .15), (0, -1, 0) if k == 0 else (1, 0, 0), [(0, .03), (.03, .03), (.05, .022), (.05, 0)], 'brass', (.7, .45, .16), 12); L = P(a - .45, 2.35, -.02); m.tube([L, L + (0, -.28, .1), L + (0, -.34, .02)], .011, 'paint', IRON, 6); m.lathe(L + (0, -.34, -.27), (0, 0, 1), [(0, .055), (.2, .095), (.21, .12), (.28, .02), (.29, 0)], 'lamp', (1, .75, .4), 6)
            else:
                window(m, P, u, h, shut, near, rnd)
                if kd == 'bal': balcony(m, P, u, h[0] - .55, h[1] - .02, h[2] + 1.1, near, rnd); c = P(h[0] + h[2] / 2, h[1] + .85, -.92); [cards(m, c + np.array((x, -.05, -.05)), (.32, .16, .22), 14 if near else 6, 1, rnd) for x in (-.6, 0, .6)]
                elif k == 0 and rnd.random() < .5: c = h[0] + h[2] / 2; bx(m, P, u, c, h[1] + .07, .16, (.85, .17, .16), 'clay', (.9, .8, .75), .01); [cards(m, P(c + x, h[1] + .24, -.18), (.22, .13, .15), 10 if near else 5, rnd.choice((0, 1, 1)), rnd) for x in (-.22, .22)]
        bx(m, P, u, w / 2, H - .09, .05, (w + .12, .14, .16), 'limestone', STONE, .02)
        if floors > 1: bx(m, P, u, w / 2, fh + .35, .02, (w + .05, .08, .13), 'limestone', STONE, .015)
        if k == 0: bx(m, P, u, w / 2, .02, .02, (w + .06, .1, .9), 'limestone', (.8, .77, .72), .02) if False else None
    roof(m, W, D, H, near, rnd, hip); o = m.build(name, 40); return o
SPEC = [('a', 6.6, 7.0, 2, 'sea', 3, False, (1, 1), 1), ('b', 8.6, 7.4, 2, 'green', 8, True, None, 2), ('c', 5.4, 6.6, 3, 'brick', 12, False, (2, 0), 0), ('d', 7.4, 6.2, 1, 'blue', 21, True, None, 1)]
if __name__ == '__main__':
    reset(); objs = []; tris = {}
    for k, (n, W, D, f, sh, seed, hip, bal, door) in enumerate(SPEC):
        for i, kind in enumerate(('near', 'far', 'mini')): MINI = kind == 'mini'; o = house(f'{n}_{kind}', W, D, f, SHUT[sh], seed, kind == 'near', hip, bal, door); o.location = (k * 20, i * 40, 0); objs.append(o); tris[o.name] = sum(len(p.vertices) - 2 for p in o.data.polygons)
    bpy.context.view_layer.update(); ao(objs, 20, 1.6, .75, .2); print('TRIS', tris); locs = [tuple(o.location) for o in objs]
    for o in objs: o.location = (0, 0, 0)
    out = os.path.join(HERE, '../../out/houses.glb'); export(out); print('HOUSES', os.path.getsize(out) // 1024, 'KB')
    if '--shot' in sys.argv:
        for o, l in zip(objs, locs): o.location = (l[0] * .55, l[1] * .5, 0)
        shot(sys.argv[sys.argv.index('--shot') + 1] + '/houses.png', (9, -21, 6), (15, 0, 3.2), 26, (1500, 800), 20)
