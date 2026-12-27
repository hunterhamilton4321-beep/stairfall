"""Turns a sunset sky photo into the game's sky: glow moved onto the game's sun, the sun itself removed (the game adds its own), haze map for distance fog.
Run: Blender -b --factory-startup -P tools/blender/sky.py -- wasteland_clouds_puresky"""
import bpy, sys, os, math, json, numpy as np
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'); name = sys.argv[-1]; im = bpy.data.images.load(f'{ROOT}/out/scans/{name}.hdr'); W, H = im.size; a = np.empty(W * H * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(H, W, 4)[..., :3]  # row 0 is the bottom
L = a @ np.array((.2126, .7152, .0722), np.float32); up = L[H // 2:]; hot = up >= np.quantile(up, .99995); ys, xs = np.nonzero(hot); sx, sy = np.median(xs), np.median(ys) + H // 2; el0 = (sy / H - .5) * math.pi; print('SUN in photo: elevation', round(math.degrees(el0), 1), 'column', sx / W, 'peak', L.max())
AZ, EL = math.radians(38), math.radians(17); sun = (-math.sin(AZ) * math.cos(EL), math.sin(EL), -math.cos(AZ) * math.cos(EL))
def sample(u, v):
    x = (u * W - .5) % W; y = np.clip(v * H - .5, 0, H - 1.001); x0 = np.floor(x).astype(int); y0 = y.astype(int); fx, fy = (x - x0)[..., None], (y - y0)[..., None]; x1 = (x0 + 1) % W; x0 %= W; return (a[y0, x0] * (1 - fx) + a[y0, x1] * fx) * (1 - fy) + (a[y0 + 1, x0] * (1 - fx) + a[y0 + 1, x1] * fx) * fy
def warp(el):  # raise the photo's low sun to the game's sun height, easing back to the true sky overhead
    return np.where(el < EL, el / EL * el0, el0 + (el - EL) / (math.pi / 2 - EL) * (math.pi / 2 - el0))
def make(w, h, lo, hi):  # u: azimuth atan2(x, -z) / 2pi + .5, v: elevation
    v, u = np.meshgrid((np.arange(h) + .5) / h, (np.arange(w) + .5) / w, indexing='ij'); az = (u - .5) * 2 * math.pi; el = lo + v * (hi - lo); d = az - math.atan2(sun[0], -sun[2]); return sample((sx + .5) / W + d / (2 * math.pi), warp(np.maximum(el, .004)) / math.pi + .5), az, el
def save(px, path):
    h, w = px.shape[:2]; o = bpy.data.images.new('o', w, h, float_buffer=True); o.colorspace_settings.name = 'Non-Color'; o.pixels.foreach_set(np.concatenate([px, np.ones((h, w, 1))], -1).astype(np.float32).ravel()); o.update(); s = bpy.context.scene.render.image_settings; s.file_format = 'OPEN_EXR'; s.color_mode = 'RGB'; s.color_depth = '16'; s.exr_codec = 'DWAA'; bpy.context.scene.view_settings.view_transform = 'Raw'; o.save_render(path); print(os.path.basename(path), w, h, os.path.getsize(path) // 1024, 'KB')
big, az, el = make(4096, 1024, 0, math.pi / 2); cosd = np.cos(el) * np.cos(az - math.atan2(sun[0], -sun[2])) * math.cos(EL) + np.sin(el) * math.sin(EL); ang = np.degrees(np.arccos(np.clip(cosd, -1, 1)))
w = np.cos(el); mean = (big * w[..., None])[ang > 25].sum(0) / w[ang > 25].sum(); gain = .40 / (mean @ np.array((.2126, .7152, .0722))); big *= gain; big = np.minimum(big, 6); print('sky mean', (mean * gain).round(3), 'gain', gain, 'near sun', big[(ang < 6)].mean(0).round(2), 'horizon opposite', big[:40, :].mean((0, 1)).round(2))
save(big, f'{ROOT}/public/assets/sky.exr')
k = 16; low = big.reshape(1024 // k, k, 4096 // k, k, 3).mean((1, 3))  # 256 x 64, upper half
def blur(x, s):
    r = int(s * 3); g = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); g /= g.sum(); x = sum(np.roll(x, i, 1) * g[i + r] for i in range(-r, r + 1)); p = np.pad(x, ((r, r), (0, 0), (0, 0)), 'edge'); return sum(p[r + i:p.shape[0] - r + i] * g[i + r] for i in range(-r, r + 1))
np.save(f'{ROOT}/out/sky.npy', low.astype(np.float32)); save(blur(low, 5), f'{ROOT}/public/assets/haze.exr')
