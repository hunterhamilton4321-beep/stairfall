"""Small mesh-building kit for Blender. Units are metres, Z up, Y forward (which becomes -Z in the game)."""
import bpy, math, numpy as np
from mathutils import Matrix, Vector
COL = {}
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def material(name):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); return m
class Mesh:
    """Collects vertices, faces, per-corner uv, per-vertex colour and per-face material."""
    def __init__(s): s.v, s.f, s.uv, s.c, s.m = [], [], [], [], []
    def add(s, verts, faces, mat, col=(1, 1, 1), uvs=None):
        o = len(s.v); s.v += [tuple(p) for p in verts]; s.c += [tuple(col)] * len(verts) if not hasattr(col[0], '__len__') else [tuple(c) for c in col]
        for k, f in enumerate(faces): s.f.append([o + i for i in f]); s.m.append(mat); s.uv.append(uvs[k] if uvs is not None else None)
        return o
    def quad(s, a, b, c, d, mat, col=(1, 1, 1), uv=None): s.add([a, b, c, d], [(0, 1, 2, 3)], mat, col, [uv] if uv else None)
    def box(s, c, size, mat, col=(1, 1, 1), rot=None, bevel=0.0):
        """Box with chamfered edges, so corners catch the light."""
        h = np.array(size) / 2; b = min(bevel, h.min() * .9); V = []; ident = {}
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    for ax in range(3):
                        p = np.array([sx, sy, sz]) * (h - b); p[ax] = [sx, sy, sz][ax] * h[ax]; ident[(sx, sy, sz, ax)] = len(V); V.append(p)
        F = []
        for ax in range(3):
            u, w = (ax + 1) % 3, (ax + 2) % 3
            for sg in (-1, 1):
                q = []
                for a, d in ((-1, -1), (1, -1), (1, 1), (-1, 1)): k = [0, 0, 0]; k[ax] = sg; k[u] = a; k[w] = d; q.append(ident[(*k, ax)])
                F.append(q if sg > 0 else q[::-1])
            if b > 0:
                for a in (-1, 1):
                    for d in (-1, 1):
                        k = lambda e: tuple([{ax: e, u: a, w: d}[i] for i in range(3)]); q = [ident[(*k(-1), u)], ident[(*k(1), u)], ident[(*k(1), w)], ident[(*k(-1), w)]]; F.append(q if a * d > 0 else q[::-1])
        if b > 0:
            for sx in (-1, 1):
                for sy in (-1, 1):
                    for sz in (-1, 1): q = [ident[(sx, sy, sz, i)] for i in range(3)]; F.append(q if sx * sy * sz > 0 else q[::-1])
        R = np.array(rot.to_3x3()) if rot is not None else np.eye(3); s.add([R @ p + np.array(c) for p in V], F, mat, col)
    def tube(s, pts, rad, mat, col=(1, 1, 1), n=12, caps=True, squash=1.0, up=(0, 0, 1)):
        """Swept circle along points. rad and col may vary per point; squash flattens it along the up direction."""
        P = np.array(pts, float); m = len(P); rad = np.broadcast_to(rad, m); V = []; C = []; side = None
        for i in range(m):
            t = P[min(i + 1, m - 1)] - P[max(i - 1, 0)]; t /= np.linalg.norm(t) + 1e-12
            if side is None: a = np.cross(t, up); a = np.cross(t, (1, 0, 0)) if np.linalg.norm(a) < 1e-3 else a
            else: a = side - t * (side @ t)
            a /= np.linalg.norm(a); side = a; b = np.cross(a, t)
            for k in range(n): q = 2 * math.pi * k / n; V.append(P[i] + rad[i] * (a * math.cos(q) + b * squash * math.sin(q))); C.append(col[i] if hasattr(col[0], '__len__') else col)
        F = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(m - 1) for k in range(n)]
        if caps: F += [tuple(range(n))[::-1], tuple(range((m - 1) * n, m * n))]
        s.add(V, F, mat, C)
    def lathe(s, c, axis, prof, mat, col=(1, 1, 1), n=24, closed=False):
        """prof is a list of (distance along axis, radius)."""
        t = np.array(axis, float); t /= np.linalg.norm(t); a = np.cross(t, (0, 0, 1)); a = np.array((1., 0, 0)) if np.linalg.norm(a) < 1e-3 else a / np.linalg.norm(a); b = np.cross(a, t); m = len(prof)
        V = [np.array(c) + t * h + r * (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n)) for h, r in prof for k in range(n)]
        F = [(i * n + k, i * n + (k + 1) % n, ((i + 1) % m) * n + (k + 1) % n, ((i + 1) % m) * n + k) for i in range(m if closed else m - 1) for k in range(n)]; s.add(V, F, mat, col)
    def build(s, name, sharp=38, world=None):
        me = bpy.data.meshes.new(name); V = np.array(s.v); 
        if world is not None: inv = np.array(world.inverted()); V = V @ inv[:3, :3].T + inv[:3, 3]
        me.from_pydata(V.tolist(), [], s.f); names = list(dict.fromkeys(s.m)); [me.materials.append(material(q)) for q in names]
        me.polygons.foreach_set('material_index', [names.index(q) for q in s.m])
        uv = me.uv_layers.new(name='UVMap'); raw = np.array(s.v); flat = []
        for f, u in zip(s.f, s.uv):
            if u is None:  # box projection in metres
                p = raw[f]; nr = np.abs(np.cross(p[1] - p[0], p[-1] - p[0])); ax = int(np.argmax(nr)); a, b = ((1, 2), (0, 2), (0, 1))[ax]; u = [(q[a], q[b]) for q in p]
            flat += [c for q in u for c in q]
        uv.data.foreach_set('uv', flat); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.concatenate([np.array(s.c, float), np.ones((len(s.c), 1))], 1).ravel())
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(sharp)); me.validate(); me.update()
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
        if world is not None: o.matrix_world = world
        return o
def outwards(make):
    """Tubes and turned shapes must face out whichever way they were drawn, or the game shows their insides."""
    def go(s, *a, **k):
        f0 = len(s.f); r = make(s, *a, **k); F = s.f[f0:]; ids = sorted({i for f in F for i in f}); c = np.mean([s.v[i] for i in ids], 0); t = 0
        for f in F:
            P = np.array([s.v[i] for i in f]); n = sum(np.cross(P[j] - P[0], P[j + 1] - P[0]) for j in range(1, len(f) - 1)); t += n @ (P.mean(0) - c)
        if t < 0:
            s.f[f0:] = [f[::-1] for f in F]; s.uv[f0:] = [u[::-1] if u is not None else None for u in s.uv[f0:]]
        return r
    return go
Mesh.tube, Mesh.lathe = outwards(Mesh.tube), outwards(Mesh.lathe)
def ao(objs, samples=48, dist=1.2, strength=.85, floor=.12):
    """Bakes soft contact shadow into the vertex colours."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.device = 'CPU'; w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = dist; sc.render.bake.target = 'VERTEX_COLORS'
    for o in objs:
        me = o.data; me.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = me.color_attributes['AO']; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO'); n = len(me.vertices); a = np.empty(n * 4, np.float32); me.color_attributes['AO'].data.foreach_get('color', a); c = np.empty(n * 4, np.float32); me.color_attributes['Col'].data.foreach_get('color', c)
        k = np.clip(1 - strength * (1 - a.reshape(-1, 4)[:, :1]), floor, 1); c = c.reshape(-1, 4); c[:, :3] *= k; me.color_attributes['Col'].data.foreach_set('color', c.ravel()); me.color_attributes.remove(me.color_attributes['AO']); me.color_attributes.active_color = me.color_attributes['Col']; me.color_attributes.render_color_index = 0
def export(path): bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_yup=True, export_apply=True)
def shot(path, eye, target, lens=28, size=(1200, 800), samples=24, tint=None):
    """A quick look at the model with a warm key light."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; p = bpy.context.preferences; p.addons['cycles'].preferences.compute_device_type = 'METAL'; p.addons['cycles'].preferences.get_devices(); [setattr(d, 'use', True) for d in p.addons['cycles'].preferences.devices]; sc.cycles.device = 'GPU'
    sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = size; cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); cam.data.lens = lens; cam.data.clip_start = .01
    cam.location = eye; cam.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); sc.camera = cam; sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 4; sun.data.color = (1, .8, .6); sun.rotation_euler = (math.radians(50), 0, math.radians(35)); sc.collection.objects.link(sun)
    w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.45, .55, .75, 1); bg.inputs[1].default_value = .8
    look = dict(chrome=(1, .25), steel=(1, .35), brass=(1, .25), paint=(.0, .35), rubber=(0, .8), alloy=(1, .3), glass=(0, .05))
    for m in bpy.data.materials:
        m.use_nodes = True; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; nt.links.new(a.outputs[0], b.inputs['Base Color']); me, ro = look.get(m.name, (0, .8)); b.inputs['Metallic'].default_value = me; b.inputs['Roughness'].default_value = ro
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)
