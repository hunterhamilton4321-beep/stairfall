"""A crouched rider for the ghost, fitted to the bike in bike.py. Run: Blender -b --factory-startup -P tools/blender/rider.py"""
import sys, os, numpy as np; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from kit import *
import openvdb
reset(); vs = .0075; lo, hi = np.array((-.56, -.66, .26)), np.array((.56, .42, 1.80)); n = np.ceil((hi - lo) / vs).astype(int); G = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * vs for i in range(3)], indexing='ij'), -1).astype(np.float32)
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def cap(a, b, r0, r1): a, b = np.array(a, np.float32), np.array(b, np.float32); d = b - a; t = np.clip(((G - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(G - a - t[..., None] * d, axis=-1) - (r0 + (r1 - r0) * t)
def ell(c, r): r = np.array(r, np.float32); q = np.linalg.norm((G - np.array(c, np.float32)) / r, axis=-1); return (q - 1) * r.min()
def pair(f): return np.minimum(f(1), f(-1))
torso = smin(cap((0, -.42, 1.03), (0, -.20, 1.22), .135, .145), smin(pair(lambda s: cap((s * .06, -.20, 1.22), (s * .11, -.01, 1.36), .125, .10)), pair(lambda s: cap((s * .05, -.02, 1.37), (s * .19, -.0, 1.36), .085, .075)), .06), .07)
arms = pair(lambda s: smin(cap((s * .19, 0, 1.36), (s * .43, .02, 1.23), .064, .046), cap((s * .43, .02, 1.23), (s * .33, .20, 1.09), .046, .034), .025)); hands = pair(lambda s: smin(cap((s * .33, .20, 1.09), (s * .325, .28, 1.09), .036, .04), cap((s * .29, .29, 1.08), (s * .37, .27, 1.08), .034, .032), .02))
def leg(s): knee = (s * .16, .10 if s > 0 else -.02, .74 if s > 0 else .70); foot = (s * .135, -.02 if s > 0 else -.35, .44); return smin(cap((s * .085, -.40, 1.0), knee, .092, .062), cap(knee, foot, .06, .042), .03)
def shoe(s): y = .0 if s > 0 else -.335; return smin(cap((s * .135, y - .07, .395), (s * .135, y + .11, .385), .040, .034), cap((s * .135, y - .03, .45), (s * .135, y, .40), .042, .04), .03)
legs, shoes, hips = pair(leg), pair(shoe), ell((0, -.43, 1.01), (.155, .15, .125)); shell = ell((0, .125, 1.605), (.118, .148, .125)); peak = np.maximum(ell((0, .24, 1.665), (.105, .15, .032)), -(G[..., 1] - .15)); jaw = smin(cap((-.07, .18, 1.52), (0, .265, 1.525), .036, .034), cap((.07, .18, 1.52), (0, .265, 1.525), .036, .034), .02); neck = cap((0, .03, 1.42), (0, .09, 1.52), .06, .06)
helmet = np.minimum(smin(shell, jaw, .03), peak); body = smin(smin(torso, hips, .06), smin(arms, neck, .03), .035); low = smin(legs, body, .035); d = np.minimum(smin(smin(low, hands, .012), shoes, .014), helmet)
grid = openvdb.FloatGrid(); grid.copyFromArray(d.astype(np.float32)); P, Q = grid.convertToQuads(0.0); ii = tuple(np.clip(np.round(P).astype(int), 0, n - 1).T); P = P * vs + lo; parts = np.stack([body[ii], legs[ii], hands[ii], shoes[ii], helmet[ii]], 1); k = parts.argmin(1)
C = np.array([(.022, .04, .085), (.10, .10, .11), (.78, .70, .55), (.80, .13, .06), (.012, .17, .18)])[k]; y = P[:, 1]; st = (k == 0) & (np.abs(P[:, 0]) < .2) & (((P[:, 2] + y * .55) % .11) < .035); C[st] = (.74, .66, .50)
m = Mesh(); m.add(P, [tuple(map(int, q[::-1])) for q in Q], 'fabric', C); o = m.build('rider', 60); mod = o.modifiers.new('d', 'DECIMATE'); mod.ratio = .16; bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.modifier_apply(modifier='d'); out = os.path.join(HERE, '../../out/rider.glb'); export(out); print('RIDER tris', sum(len(p.vertices) - 2 for p in o.data.polygons), os.path.getsize(out) // 1024, 'KB')
