"""Bakes soft sky light and bounced sunlight onto every vertex of the course. Reads out/level.*, writes public/assets/light.bin (RGB light, A sun visibility)."""
import bpy, sys, os, json, math, time, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '../..'); T0 = time.time(); SAMPLES = 160; SUNI = 11.0; RANGE = 8.0
SUNC = np.array((1.0, .66, .38)); ALB = dict(paving=(.36, .29, .20), limestone=(.46, .39, .28), cobble=(.18, .15, .10), wood=(.35, .23, .13), rubble=(.23, .18, .115), plaster=(.60, .54, .46), terrain=(.27, .21, .08))
bpy.ops.wm.read_factory_settings(use_empty=True); meta = json.load(open(ROOT + '/out/level.json')); raw = open(ROOT + '/out/level.bin', 'rb').read(); g2b = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1); sun = np.array(meta['sun'])
def sky(d):  # must match sky() in src/sky.js
    y = np.maximum(d[..., 1], 0); s = np.clip(d @ sun, 0, 1); q = (d @ sun * .5 + .5) ** 2
    hz = np.array((.50, .45, .60)) * (1 - q)[..., None] + np.array((1.25, .66, .34)) * q[..., None]; k = (1 - np.exp(-y * 4.2))[..., None]
    c = hz * (1 - k) + np.array((.17, .29, .52)) * k + np.array((1.0, .5, .2)) * (s ** 8)[..., None] * .7; return np.where(d[..., 1:2] < 0, np.array((.20, .22, .27)), c)
W, H = 512, 256; v, u = np.mgrid[0:H, 0:W]; ph = (.5 - (u + .5) / W) * 2 * math.pi; th = ((v + .5) / H - .5) * math.pi; db = np.stack([np.cos(th) * np.cos(ph), np.cos(th) * np.sin(ph), np.sin(th)], -1); dg = np.stack([db[..., 0], db[..., 2], -db[..., 1]], -1)
img = bpy.data.images.new('sky', W, H, float_buffer=True); img.colorspace_settings.name = 'Non-Color'; img.pixels.foreach_set(np.concatenate([sky(dg), np.ones((H, W, 1))], -1).astype(np.float32).ravel()); img.update()
sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = next(n for n in nt.nodes if n.type == 'BACKGROUND'); en = nt.nodes.new('ShaderNodeTexEnvironment'); en.image = img; nt.links.new(en.outputs[0], bg.inputs[0])
L = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); L.data.angle = math.radians(1.2); L.data.color = SUNC; L.data.energy = SUNI; sb = np.array((sun[0], -sun[2], sun[1])); from mathutils import Vector; L.rotation_euler = Vector(sb).to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(L)
def mat(name, col, use_vc=True):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0; b.inputs['Base Color'].default_value = (*col, 1)
    if use_vc: a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; mx = t.nodes.new('ShaderNodeVectorMath'); mx.operation = 'MULTIPLY'; mx.inputs[1].default_value = col; t.links.new(a.outputs[0], mx.inputs[0]); t.links.new(mx.outputs[0], b.inputs['Base Color'])
    return m
objs = []
for e in meta['parts']:
    if e['name'] == 'terrainFar': continue
    n, t, o = e['verts'], e['tris'], e['off']; P = np.frombuffer(raw, np.float32, n * 3, o).reshape(-1, 3); N = np.frombuffer(raw, np.float32, n * 3, o + n * 12).reshape(-1, 3); C = np.frombuffer(raw, np.float32, n * 3, o + n * 24).reshape(-1, 3); I = np.frombuffer(raw, np.uint32, t * 3, o + n * 36).reshape(-1, 3)
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); bad = ((fn * N[I[:, 0]]).sum(1) < 0).mean(); print('WINDING', e['name'], 'flipped share', round(float(bad), 4))
    me = bpy.data.meshes.new(e['name']); me.vertices.add(n); me.vertices.foreach_set('co', g2b(P).ravel()); me.loops.add(t * 3); me.loops.foreach_set('vertex_index', I.ravel().astype(np.int32)); me.polygons.add(t); me.polygons.foreach_set('loop_start', np.arange(t) * 3); me.polygons.foreach_set('use_smooth', [e['name'] == 'terrain'] * t); me.update()
    for nm in ('Col', 'bake'): me.color_attributes.new(nm, 'FLOAT_COLOR', 'POINT')
    me.color_attributes['Col'].data.foreach_set('color', np.concatenate([C, np.ones((n, 1), np.float32)], 1).ravel()); me.color_attributes.active_color = me.color_attributes['bake']; me.materials.append(mat(e['name'], ALB[e['name']])); ob = bpy.data.objects.new(e['name'], me); sc.collection.objects.link(ob); ob['N'] = 0; objs.append((ob, N))
bpy.ops.import_scene.gltf(filepath=ROOT + '/out/houses.glb'); src = {o.name: o for o in bpy.data.objects if o.name.endswith('_far')}; alb = dict(plaster=(.6, .5, .38), clay=(.35, .15, .08), wood=(.2, .13, .08), limestone=(.46, .39, .28), glass=(.03, .03, .04), paint=(.1, .15, .15), foliage=(.1, .15, .05), lamp=(.5, .4, .2), brass=(.5, .35, .1))
for h in meta['houses']:
    o = src[h['v'] + '_far'].copy(); sc.collection.objects.link(o); o.rotation_mode = 'XYZ'; o.location = (h['x'], -h['z'], h['y']); o.rotation_euler = (0, 0, h['ry']); o.hide_render = False
for o in list(bpy.data.objects):
    if o.name in src or (o.type == 'MESH' and o.name.endswith('_near')): bpy.data.objects.remove(o)
for m in bpy.data.materials:
    if m.name in alb and m.name not in ALB or m.name.split('.')[0] in alb and '.' in m.name:
        m.use_nodes = True; b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if b: [m.node_tree.links.remove(l) for l in list(b.inputs['Base Color'].links)]; b.inputs['Base Color'].default_value = (*alb[m.name.split('.')[0]], 1)
sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices(); [setattr(d, 'use', d.type == 'METAL') for d in p.devices]; sc.cycles.device = 'GPU'; sc.cycles.samples = SAMPLES; sc.cycles.max_bounces = 5; sc.cycles.diffuse_bounces = 4; sc.render.bake.target = 'VERTEX_COLORS'; sc.cycles.use_adaptive_sampling = False
def bake(filt, sunE, skyE, samples):
    L.data.energy = sunE; bg.inputs[1].default_value = skyE; sc.cycles.samples = samples; res = []
    for o, N in objs:
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='DIFFUSE', pass_filter=filt); a = np.empty(len(o.data.vertices) * 4, np.float32); o.data.color_attributes['bake'].data.foreach_get('color', a); print('NAN', o.name, int(np.isnan(a).sum())) if np.isnan(a).any() else None; a = np.nan_to_num(a, posinf=0, neginf=0); res.append(a.reshape(-1, 4)[:, :3].copy())
    print('BAKED', filt, round(time.time() - T0, 1), 's'); return res
ind = bake({'INDIRECT'}, SUNI, 1, SAMPLES); direct = bake({'DIRECT'}, 0, 1, SAMPLES); sunv = bake({'DIRECT'}, SUNI, 0, 32); out = bytearray(); info = []
for (o, N), a, b, c in zip(objs, ind, direct, sunv):
    E = (a + b) * math.pi; nl = N @ sun; vis = np.where(nl > .04, np.clip(c[:, 0] * math.pi / np.maximum(SUNI * nl, 1e-3), 0, 1), 0); q = np.concatenate([np.sqrt(np.clip(E / RANGE, 0, 1)), vis[:, None]], 1); info.append({'name': o.name, 'verts': len(q), 'off': len(out)}); out += (q * 255 + .5).astype(np.uint8).tobytes(); print('LIGHT', o.name, 'mean', E.mean(0).round(2), 'max', E.max().round(2), 'sunlit', round(float(vis.mean()), 2))
open(ROOT + '/public/assets/light.bin', 'wb').write(out); json.dump(info, open(ROOT + '/public/assets/light.json', 'w')); print('DONE', len(out) // 1024, 'KB', round(time.time() - T0, 1), 's')
