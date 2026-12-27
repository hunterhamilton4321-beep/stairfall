"""The bike, gloves and sleeves as seen by the rider. Run: Blender -b --factory-startup -P tools/blender/bike.py"""
import sys, os, math, numpy as np; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from kit import *
import openvdb
reset()
BLACK, DARK, GREY, SILVER = (.018, .018, .02), (.05, .05, .055), (.25, .25, .26), (.72, .72, .74)
FRAME, CREAM, BRASS, GOLD, CORAL = (.012, .17, .18), (.82, .74, .56), (.80, .52, .18), (.52, .33, .13), (.80, .13, .06)
R = .37; AX = np.array((0, .62, R)); RA = np.array((0, -.60, R)); H = math.radians(64); axis = np.array((0, -math.cos(H), math.sin(H))); fwd = np.array((0, math.sin(H), math.cos(H)))
P0 = AX - fwd * .045; on = lambda t, f=0, x=0: P0 + axis * t + fwd * f + np.array((x, 0, 0))
STEER = Matrix.Translation(Vector(P0)) @ Matrix(((1, 0, 0), tuple((0, fwd[1], axis[1])), tuple((0, fwd[2], axis[2])))).to_4x4()
def empty(name, world, parent=None):
    o = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(o); o.matrix_world = world; bpy.context.view_layer.update()
    if parent: o.parent = parent; o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o
def adopt(o, parent): bpy.context.view_layer.update(); o.parent = parent; o.matrix_parent_inverse = parent.matrix_world.inverted()

def wheel(m, c, rotor):
    n = 64; m.lathe(c, (1, 0, 0), [(math.sin(a) * .0285, R - .036 + math.cos(a) * .0285) for a in np.linspace(-2.5, 2.5, 13)], 'rubber', BLACK, n)
    for i in range(44):  # tread blocks
        for row, x, w, l, tilt in ((0, .0065, .009, .017, 0), (.5, -.0065, .009, .017, 0), (0, .0185, .008, .013, .62), (.5, -.0185, .008, .013, -.62), (.5, .0262, .008, .012, 1.05), (0, -.0262, .008, .012, -1.05)):
            a = 2 * math.pi * (i + row) / 44; rr = R - .036 + math.cos(tilt) * .0305; q = Matrix.Rotation(-a, 4, 'X') @ Matrix.Rotation(tilt, 4, 'Y'); p = np.array(c) + np.array((x * 1.08, math.sin(a) * rr, math.cos(a) * rr)); m.box(p, (w, l, .007), 'rubber', DARK, q, .0015)
    m.lathe(c, (1, 0, 0), [(-.014, .318), (-.015, .306), (-.008, .292), (.008, .292), (.015, .306), (.014, .318)], 'paint', (.03, .03, .032), n); m.lathe(c, (1, 0, 0), [(-.0155, .3115), (-.0156, .3065)], 'paint', CREAM, n); m.lathe(c, (1, 0, 0), [(.0156, .3065), (.0155, .3115)], 'paint', CREAM, n)
    m.lathe(c, (1, 0, 0), [(-.055, .0), (-.055, .012), (-.034, .012), (-.032, .03), (-.026, .03), (-.02, .016), (.02, .016), (.026, .03), (.032, .03), (.034, .012), (.055, .012), (.055, 0)], 'alloy', DARK, 20)
    for i in range(32):
        s = 1 if i % 2 else -1; a = 2 * math.pi * i / 32; b = a + (.55 if (i // 2) % 2 else -.55); m.tube([np.array(c) + (s * .029, math.sin(b) * .029, math.cos(b) * .029), np.array(c) + (s * .003, math.sin(a) * .294, math.cos(a) * .294)], .0011, 'steel', SILVER, 4, False)
    x = rotor; m.lathe(np.array(c) + (x, 0, 0), (1, 0, 0), [(-.001, .100), (.001, .100), (.001, .084), (-.001, .084)], 'steel', SILVER, 48, True)
    for i in range(6): a = i * math.pi / 3; m.tube([np.array(c) + (x, math.sin(a) * .015, math.cos(a) * .015), np.array(c) + (x, math.sin(a + .5) * .086, math.cos(a + .5) * .086)], .003, 'steel', GREY, 5, False)

def frame(m):
    ht0, ht1 = on(.575), on(.70); bb = np.array((0, -.17, .345)); st = np.array((0, -.31, .80)); m.lathe(ht0, axis, [(-.003, .0), (-.003, .029), (.004, .030), (.02, .025), (.105, .024), (.121, .0285), (.128, .0285), (.128, 0)], 'paint', FRAME, 28)
    top = [on(.665, -.018), on(.655, -.10), np.array((0, 0, .80)), st - (0, -.02, .08)]; m.tube(top, [.027, .025, .023, .019], 'paint', [FRAME, FRAME, FRAME, FRAME], 18, squash=1.12); m.tube([on(.60, -.02), on(.55, -.12), (bb + on(.5, -.1)) / 2 + (0, .02, -.02), bb], [.03, .032, .03, .028], 'paint', FRAME, 18, squash=1.15)
    for x in (-.0262, .0262): m.tube([on(.652, -.11, x), np.array((x * .93, .02, .805))], .004, 'paint', CREAM, 6)
    m.tube([bb, st - (0, 0, .02)], [.024, .018], 'paint', FRAME, 14); m.tube([st - (0, 0, .03), st + (0, -.03, .10)], .0155, 'paint', BLACK, 12); m.lathe(bb - (.045, 0, 0), (1, 0, 0), [(0, 0), (0, .03), (.09, .03), (.09, 0)], 'alloy', DARK, 20)
    for x in (-1, 1): m.tube([bb + (x * .03, -.03, .03), np.array((x * .055, -.32, .40)), RA + (x * .065, 0, 0)], [.014, .012, .011], 'paint', FRAME, 10); m.tube([st + (x * .02, -.01, -.12), RA + (x * .065, 0, .01)], [.011, .009], 'paint', FRAME, 10); m.tube([bb + (x * .06, 0, 0), bb + (x * .08, x * .165, 0)], [.014, .011], 'alloy', DARK, 10); m.box(bb + (x * .13, x * .165, 0), (.095, .10, .016), 'alloy', CORAL, None, .004)
    m.lathe(bb + (.05, 0, 0), (1, 0, 0), [(-.002, .05), (-.002, .068), (.002, .068), (.002, .05)], 'steel', GREY, 32, True); sd = st + (0, -.04, .12); m.tube([sd + (0, .15, 0), sd + (0, .05, .004), sd + (0, -.05, .002), sd + (0, -.12, .02)], [.018, .026, .055, .062], 'rubber', DARK, 14, squash=.38)
def lowers(m):
    for x in (-1, 1): m.tube([AX + (x * .066, 0, -.018), AX + (x * .066, 0, .015), on(.10, .0, x * .066), on(.34, 0, x * .066), on(.352, 0, x * .066)], [.014, .0205, .0225, .0225, .0245], 'paint', [BLACK, BLACK, BLACK, BLACK, DARK], 16); m.tube([on(.20, .0228, x * .066), on(.30, .0228, x * .066)], .0045, 'paint', CREAM, 6)
    m.tube([on(.335, .012, -.066), on(.385, .05, -.05), on(.405, .062, 0), on(.385, .05, .05), on(.335, .012, .066)], [.013, .012, .012, .012, .013], 'paint', BLACK, 10); m.lathe(AX - (.085, 0, 0), (1, 0, 0), [(0, 0), (0, .009), (.17, .009), (.17, 0)], 'alloy', GREY, 14); m.box(AX + (-.062, -.075, .07), (.036, .05, .075), 'alloy', DARK, None, .006)
BAR = on(.745, .045); UPS, BACK = math.radians(5), math.radians(8); HW = .385
def barpt(x):
    a = abs(x); s = 1 if x >= 0 else -1; rise = .022 * (1 if a > .13 else 0 if a < .055 else (lambda t: t * t * (3 - 2 * t))((a - .055) / .075)); o = max(0, a - .13); return BAR + np.array((s * a, -o * math.tan(BACK), rise + o * math.tan(UPS)))
GRIP = .325
def cockpit(m):
    for x in (-1, 1): m.tube([on(.33, 0, x * .066), on(.565, 0, x * .066)], .0175, 'alloy', GOLD, 18); m.lathe(on(.548, 0, x * .066), axis, [(0, .0), (0, .0235), (.004, .0255), (.036, .0255), (.04, .0235), (.04, .0)], 'paint', BLACK, 20); m.lathe(on(.588, 0, x * .066), axis, [(0, .017), (.005, .017), (.005, 0)], 'alloy', CORAL if x > 0 else FRAME, 18)
    m.tube([on(.562, .004, -.066), on(.566, -.004, -.035), on(.568, -.008, 0), on(.566, -.004, .035), on(.562, .004, .066)], [.021, .02, .021, .02, .021], 'paint', BLACK, 14)
    m.lathe(on(.705), axis, [(0, .0285), (.004, .0285), (.014, .024), (.0145, .019)], 'alloy', FRAME, 28); m.lathe(on(.72), axis, [(0, 0), (0, .0205), (.002, .0215), (.043, .0215), (.045, .02), (.045, 0)], 'paint', BLACK, 28); m.lathe(on(.765), axis, [(0, .0175), (.004, .0165), (.004, .006), (.001, .0055), (.001, 0)], 'alloy', FRAME, 24)
    rot = Matrix(((1, 0, 0), (0, fwd[1], axis[1]), (0, fwd[2], axis[2]))).to_4x4(); m.box(on(.743, .024), (.046, .042, .034), 'paint', BLACK, rot, .006); m.box(on(.745, .058), (.056, .014, .042), 'paint', DARK, rot, .005)
    for x in (-1, 1):
        for z in (-1, 1): m.lathe(on(.745 + z * .0145, .0655, x * .0205), fwd, [(0, .0042), (.003, .0042), (.0035, .003), (.0015, .0022), (.0015, 0)], 'steel', SILVER, 10)
        m.lathe(on(.733 + .02 * (x > 0), -.019, .012 * x), (x, 0, 0), [(0, .004), (.011, .004), (.012, .003), (.012, 0)], 'steel', SILVER, 10)
    xs = np.concatenate([np.linspace(-HW, -.13, 5), np.linspace(-.12, -.055, 7), [-.04, 0, .04], np.linspace(.055, .12, 7), np.linspace(.13, HW, 5)]); m.tube([barpt(x) for x in xs], [.0111 + .0048 * (1 - min(1, max(0, (abs(x) - .05) / .07))) for x in xs], 'paint', [CREAM if .16 < abs(x) < .20 else BLACK for x in xs], 20, up=(0, 0, 1))
    for s in (-1, 1):
        g = lambda a: barpt(s * a); d = g(.38) - g(.27); d /= np.linalg.norm(d); prof = [(0, .0112), (0, .0165), (.009, .0165), (.0092, .0145)]
        for i in range(26): prof += [(.010 + i * .0046, .0146), (.0112 + i * .0046, .0160), (.0132 + i * .0046, .0160), (.0144 + i * .0046, .0146)]
        prof += [(.1305, .0155), (.1307, .0172), (.139, .0172), (.140, .016), (.140, 0)]; m.lathe(g(.2475), d, prof[:4], 'alloy', FRAME, 24); m.lathe(g(.2475), d, prof[3:-5], 'rubber', (.10, .055, .032), 24); m.lathe(g(.2475), d, prof[-5:], 'alloy', FRAME, 24)
        c = g(.222); m.lathe(c - d * .007, d, [(0, .0115), (0, .0172), (.014, .0172), (.014, .0115)], 'paint', DARK, 20)  # brake clamp, reservoir, lever
        m.tube([c + (0, .014, -.004), c + (s * -.012, .030, -.006), c + (s * -.055, .040, -.004), c + (s * -.072, .040, -.003)], [.0085, .0115, .0105, .0075], 'alloy', DARK, 14); m.lathe(c + (s * -.035, .037, .004), (0, .1, 1), [(0, .0105), (.004, .0105), (.005, .009), (.005, 0)], 'alloy', FRAME, 18)
        m.tube([c + (s * -.004, .034, -.008), c + (s * .02, .051, -.010), c + (s * .055, .056, -.010), c + (s * .088, .052, -.009), c + (s * .098, .056, -.008)], [.0062, .0055, .0055, .0055, .0065], 'alloy', SILVER, 12, squash=1.5); m.lathe(c + (s * -.004, .034, -.017), (0, 0, 1), [(0, 0), (0, .006), (.018, .006), (.018, 0)], 'steel', GREY, 12)
        e = c + (s * -.072, .040, -.003); pts = [e, e + (s * -.045, .025, .006), np.array((s * .06, .405, 1.055)), np.array((s * .012, .40, .985)), on(.60, .055, s * .02), on(.50, .05, s * .035)] ; t = np.linspace(0, 1, 26); from_pts = np.array(pts)
        def cr(u):  # smooth curve through the cable points
            q = u * (len(from_pts) - 1); i = min(int(q), len(from_pts) - 2); f = q - i; p = [from_pts[max(0, min(len(from_pts) - 1, i + k))] for k in (-1, 0, 1, 2)]; return .5 * ((2 * p[1]) + (-p[0] + p[2]) * f + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * f * f + (-p[0] + 3 * p[1] - 3 * p[2] + p[3]) * f ** 3)
        m.tube([cr(u) for u in t], .0026, 'rubber', DARK if s > 0 else FRAME, 8)
    b = barpt(-.165); m.lathe(b - (.006, 0, 0), (1, 0, 0), [(0, .0115), (0, .0145), (.012, .0145), (.012, .0115)], 'alloy', DARK, 16); m.lathe(b + (0, .004, .015), (0, .25, 1), [(0, .004), (.004, .004), (.004, .0215), (.007, .0235), (.013, .0215), (.019, .014), (.0215, .005), (.022, 0)], 'brass', BRASS, 28)

# --- gloves: soft-blended shapes turned into a mesh ---
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def hand(s):
    """Right hand for s=+1, mirrored for -1. The grip runs along x; y is forward, z is up."""
    vs = .0014; lo, hi = np.array((-.075, -.125, -.062)), np.array((.075, .095, .085)); n = np.ceil((hi - lo) / vs).astype(int); X, Y, Z = [lo[i] + np.arange(n[i]) * vs for i in range(3)]; G = np.stack(np.meshgrid(X, Y, Z, indexing='ij'), -1).astype(np.float32)
    def cap(a, b, r0, r1): a, b = np.array(a, np.float32), np.array(b, np.float32); d = b - a; t = np.clip(((G - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(G - a - t[..., None] * d, axis=-1) - (r0 + (r1 - r0) * t)
    def slab(c, h, r, ax, ay): ax, ay = np.array(ax, float), np.array(ay, float); ax /= np.linalg.norm(ax); ay -= ax * (ax @ ay); ay /= np.linalg.norm(ay); az = np.cross(ax, ay); q = np.abs(np.stack([(G - np.array(c, np.float32)) @ v.astype(np.float32) for v in (ax, ay, az)], -1)) - np.array(h) + r; return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
    palm = slab((.0, -.022, .031), (.043, .041, .0145), .0135, (1, 0, 0), (0, 1, .10)); heel = cap((-.018, -.052, .020), (.020, -.054, .020), .017, .016); wrist = cap((0, -.062, .032), (0, -.115, .050), .0255, .0265); d = smin(smin(palm, heel, .014), wrist, .02)
    kn = []
    for i, (x, sc) in enumerate(((-.032, 1.0), (-.0105, 1.06), (.0110, 1.0), (.0315, .88))):
        K = np.array((x, .014, .0335)); r = .0116 * sc
        if i == 0: pts = [K, (x - .001, .050, .0225), (x - .001, .071, .004), (x - .001, .069, -.012)]  # first finger rests on the brake lever
        else: pts = [K, (x, .0365 * sc + .003, .0135), (x, .0300, -.0170), (x, .004, -.0300)]
        f = smin(cap(pts[0], pts[1], r * 1.08, r), smin(cap(pts[1], pts[2], r, r * .95), cap(pts[2], pts[3], r * .95, r * .88), .003), .003); d = smin(d, f, .0062); kn.append((K, pts))
    th = smin(cap((-.028, -.048, .022), (-.047, -.022, .004), .0165, .0135), smin(cap((-.047, -.022, .004), (-.046, .008, -.016), .0130, .0118), cap((-.046, .008, -.016), (-.034, .026, -.021), .0118, .0105), .004), .005); d = smin(d, th, .011)
    pad = 9 * np.ones_like(d)
    for K, pts in kn: a, b = np.array(K), np.array(pts[1]); q = a * .62 + b * .38; pad = np.minimum(pad, np.linalg.norm((G - (a + (0, -.002, .0062))) / np.array((.0088, .0125, .0085)), axis=-1) - 1)
    pad = pad * .0085; bandd = np.abs((G[..., 1] + .078) * .95 - (G[..., 2] - .035) * .3) - .0115; band = np.maximum(d - .0022, bandd); d2 = np.minimum(smin(d, pad, .0012), smin(band, band + 1, .001))
    seam = np.exp(-((G[..., 0] - .0215) / .0011) ** 2) + np.exp(-((G[..., 0] + .0005) / .0011) ** 2) + np.exp(-((G[..., 0] + .0215) / .0011) ** 2); d2 = d2 + np.where((G[..., 2] > .03) & (G[..., 1] < .003) & (G[..., 1] > -.058), seam * .0011, 0)
    wr = (np.sin(G[..., 1] * 520 + G[..., 0] * 90 + 3 * np.sin(G[..., 0] * 160)) * .0005) * np.exp(-((G[..., 1] + .055) / .016) ** 2); d2 = d2 + wr
    grid = openvdb.FloatGrid(); grid.copyFromArray(d2.astype(np.float32)); pts, quads = grid.convertToQuads(0.0); P = pts * vs + lo
    ii = tuple(np.clip(np.round((P - lo) / vs).astype(int), 0, n - 1).T); isp = pad[ii] < d[ii] + .0004; isb = bandd[ii] < .0004
    sand, tan = np.array((.78, .70, .55)), np.array((.20, .11, .055)); C = np.where((P[:, 2] < .012)[:, None], tan, sand); fing = P[:, 1] > .022; C[fing & (P[:, 2] >= .012)] = (.66, .57, .42); C[isp] = CORAL; C[isb] = FRAME
    if s < 0: P = P * (-1, 1, 1); quads = quads[:, ::-1]
    m = Mesh(); m.add(P, [tuple(map(int, q[::-1])) for q in quads], 'fabric', C); return m
def sleeve(s):
    """Jersey sleeve from the wrist back past the elbow and out of view, along -Y."""
    m = Mesh(); N, Kk, EX = 90, 36, 9; V, C = [], []; navy, cream = np.array((.026, .040, .072)), np.array((.74, .66, .50))
    for i in range(N + EX):
        t = i / (N - 1) if i < N else 1 + (i - N + 1) * .14; y = -.004 - t * .338; r0 = .0375 + .016 * t ** .8; cuff = t < .07; c = cream if (.16 < t < .21 or .25 < t < .30 or .34 < t < .39) else navy * (.8 if cuff else 1)
        for k in range(Kk):
            a = 2 * math.pi * k / Kk; w = 0 if cuff else .0022 * math.sin(t * 46 + 1.6 * math.sin(a + s) + a) * math.exp(-t * 1.5) + .0016 * math.sin(t * 27 + 2.2 * math.sin(a * 2 + 1)); r = r0 + w + (.0008 * math.sin(k * math.pi) if cuff else 0) - (.0035 if i == 0 else 0) + (.0015 if .05 < t < .07 else 0); V.append((math.cos(a) * r, y, math.sin(a) * r * .92)); C.append(c)
    F = [(i * Kk + k, (i + 1) * Kk + k, (i + 1) * Kk + (k + 1) % Kk, i * Kk + (k + 1) % Kk) for i in range(N + EX - 1) for k in range(Kk)]; F.append(tuple(range(Kk))); m.add(V, F, 'fabric', C); return m

root = empty('bike', Matrix.Identity(4)); steer = empty('steer', STEER, root); lower = empty('lower', STEER, steer)
mf = Mesh(); frame(mf); of = mf.build('frame'); adopt(of, root); mc = Mesh(); cockpit(mc); oc = mc.build('cockpit', world=STEER); adopt(oc, steer); ml = Mesh(); lowers(ml); ol = ml.build('forkLower', world=STEER); adopt(ol, lower)
wf = empty('wheelF', Matrix.Translation(Vector(AX)), lower); mw = Mesh(); wheel(mw, AX, -.045); ow = mw.build('tyreF', world=Matrix.Translation(Vector(AX))); adopt(ow, wf); wr = empty('wheelR', Matrix.Translation(Vector(RA)), root); mr = Mesh(); wheel(mr, RA, -.045); orr = mr.build('tyreR', world=Matrix.Translation(Vector(RA))); adopt(orr, wr)
hands = []
for s, nm in ((1, 'R'), (-1, 'L')):
    p = barpt(s * GRIP); dx = barpt(s * .37) - barpt(s * .28); dx = dx / np.linalg.norm(dx) * s; y = np.array((0, 1., -.18)); y -= dx * (dx @ y); y /= np.linalg.norm(y); z = np.cross(dx, y); W = Matrix([[dx[i], y[i], z[i], p[i]] for i in range(3)] + [[0, 0, 0, 1]])
    h = hand(s).build('hand' + nm, 60, Matrix.Identity(4)); h.matrix_world = W; mod = h.modifiers.new('d', 'DECIMATE'); mod.ratio = .30; bpy.context.view_layer.objects.active = h; h.select_set(True); bpy.ops.object.modifier_apply(modifier='d'); h.select_set(False); adopt(h, steer); hands.append(h)
    e = empty('wrist' + nm, W @ Matrix.Translation((0, -.098, .044)), steer); a = sleeve(s).build('arm' + nm); a.matrix_world = Matrix.Translation(W @ Vector((0, -.098, .044))); print(nm, 'hand tris', sum(len(q.vertices) - 2 for q in h.data.polygons))
import bmesh
for o in [o for o in bpy.data.objects if o.type == 'MESH']:  # every closed part faces outwards, or the game would show its inside
    bm = bmesh.new(); bm.from_mesh(o.data); before = [f.normal.copy() for f in bm.faces]; bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.normal_update(); n = sum(1 for f, b in zip(bm.faces, before) if f.normal.dot(b) < 0); print('FACING', o.name, 'turned', n, 'of', len(bm.faces)); bm.to_mesh(o.data); bm.free()
bpy.context.view_layer.update(); ao(hands + [oc, of, ol], 40, .12, .8); out = os.path.join(HERE, '../../out/bike.glb'); export(out); print('BIKE', os.path.getsize(out) // 1024, 'KB')
if '--shot' in sys.argv:
    d = sys.argv[sys.argv.index('--shot') + 1]
    shot(d + '/bike_eye.png', (0, -.13, 1.50), (0, 1.1, .75), 17); 
    c = bpy.context.scene.camera; c.location = (.75, .25, 1.45); c.rotation_euler = (Vector((.28, .30, 1.06)) - Vector(c.location)).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = 45; bpy.context.scene.render.filepath = d + '/bike_hand.png'; bpy.ops.render.render(write_still=True)
