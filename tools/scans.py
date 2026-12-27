"""Packs the photo scans from out/scans into the game's textures: <name>_c.webp (colour, with a little baked crevice shade) and <name>_n.jpg (normal x, normal y, roughness).
Average colours are nudged towards LOOK so the baked light, the paint tints and the scans agree. Run: python3 tools/scans.py [name ...]"""
import sys, os, numpy as np
from PIL import Image, ImageFile
from scipy.ndimage import gaussian_filter
from textures import noise, S, OUT
ImageFile.MAXBLOCK = 2 ** 25; D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../out/scans')
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - .055)
def load(k, kind, n):
    p = f'{D}/{k}_{kind}.jpg'
    if not os.path.exists(p): return None
    im = Image.open(p); a = np.asarray(im.convert('L' if kind in ('rough', 'ao', 'disp') else 'RGB').resize((n, n), Image.LANCZOS), np.float32) / 255; return a
class Scan:
    def __init__(s, k, n, reps=1):
        t = lambda a: a if reps == 1 or a is None else np.tile(a, (reps, reps) + (1,) * (a.ndim - 2)); m = n // reps
        s.c, s.n, s.r = t(lin(load(k, 'diff', m))), t(load(k, 'nor', m)[..., :2] * 2 - 1), t(load(k, 'rough', m)); a = load(k, 'ao', m); s.a = t(a if a is not None else np.ones((m, m), np.float32)); d = load(k, 'disp', m); s.h = t(d if d is not None else np.zeros((m, m), np.float32))
def tone(c, look, keep=.35, sat=1):
    """Match the average colour (linear) to look; keep = how much of the scan's own hue survives."""
    m = c.reshape(-1, 3).mean(0); look = np.array(look); w = np.array((.2126, .7152, .0722)); hue = m * (look @ w) / (m @ w); c = c * ((look * (1 - keep) + hue * keep) / m); g = (c @ w)[..., None]; return np.clip(g + (c - g) * sat, 0, 1)
def out(name, c, n, r, q=84, half=False):
    im = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); nr = np.concatenate([n * .5 + .5, np.clip(r, .05, 1)[..., None]], -1)
    if half: h = nr.shape[0] // 2; nr = nr.reshape(h, 2, h, 2, 3).mean((1, 3))
    im(srgb(c)).save(f'{OUT}/{name}_c.webp', quality=q, method=5); im(nr).save(f'{OUT}/{name}_n.jpg', quality=80, subsampling=0, optimize=True); print(name.ljust(10), 'mean', c.reshape(-1, 3).mean(0).round(3), 'rough', r.mean().round(2), sum(os.path.getsize(f'{OUT}/{name}{e}') for e in ('_c.webp', '_n.jpg')) // 1024, 'KB')
def simple(name, k, n, look, ao=.8, keep=.35, sat=1, rough=1, half=False, q=84):
    s = Scan(k, n); out(name, tone(s.c * (s.a ** ao)[..., None], look, keep, sat), s.n, s.r * rough, q, half)
def plaster(n=2048):  # 4 m: painted render, stained and streaked, broken away to the stones beneath
    p, w, st = Scan('painted_plaster_wall', n, 2), Scan('red_plaster_weathered', n, 2), Scan('medieval_blocks_05', n, 2); W = np.array((.2126, .7152, .0722))
    v = (w.c @ W); v = v / v.mean(); b = (p.c @ W); b = b / b.mean(); stain = np.clip(v ** 1.1 * b, .3, 1.7)[..., None] * np.array((.74, .70, .63))
    big, mid, fine = noise(n, 2.5, 31, 2), noise(n, 1.8, 32, 6), noise(n, 1.1, 33, 40); stain *= (.86 + .28 * noise(n, 2.2, 34, 2))[..., None]
    f = big * .80 + mid * .16 + fine * .05 + (st.h - .5) * .03; e0 = np.quantile(f, .935); hole = S(e0, e0 + .008, f); lip = np.exp(-((f - e0 + .004) / .007) ** 2); scratch = S(.70, .74, mid * .5 + fine * .5) * .6
    under = tone(st.c * (st.a ** .8)[..., None], (.36, .29, .20), .6); c = stain * (1 - scratch * .22)[..., None] * (1 + lip * .25)[..., None]; c = c * (1 - hole)[..., None] + under * hole[..., None] * (.62 + .38 * S(e0 + .008, e0 + .045, f))[..., None]
    h = gaussian_filter(1 - hole, 1.2, mode='wrap') * 9; e = np.stack([-(np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2], -1); nr = (p.n * .7 + w.n * .8) * (1 - hole)[..., None] + st.n * hole[..., None] + e * .55
    l = np.maximum(1, np.linalg.norm(nr, axis=-1, keepdims=True) / .95); out('plaster', np.clip(c, 0, 1), nr / l, (p.r * .5 + w.r * .5) * (1 - hole) + st.r * hole, 82)
def bark():
    p = lambda e: np.asarray(Image.open(f'{D}/island_tree_01_branches_{e}.jpg').convert('L' if e == 'rough' else 'RGB').resize((512, 512), Image.LANCZOS), np.float32) / 255; out('bark', tone(lin(p('diff')), (.16, .13, .095), .4), p('nor_gl')[..., :2] * 2 - 1, p('rough'))
def cutouts(k, d, a, lo, hi, aspect=(1, 99), n=2048, box=(0, 0, 1, 1)):
    """Cuts single leaves out of a scan sheet, stood upright by their long axis."""
    from scipy.ndimage import label, find_objects
    f = lambda m: next(f'{D}/{k}_{m}.{e}' for e in ('png', 'jpg') if os.path.exists(f'{D}/{k}_{m}.{e}')); c = Image.open(f(d)).convert('RGB').resize((n, n), Image.LANCZOS); al = Image.open(f(a)).convert('L').resize((n, n), Image.LANCZOS); m = np.asarray(al) > 128; lb, cnt = label(m); r = []
    for i, sl in enumerate(find_objects(lb)):
        q = lb[sl] == i + 1; ar = q.sum() / n / n; cy, cx = (sl[0].start + sl[0].stop) / 2 / n, (sl[1].start + sl[1].stop) / 2 / n
        if not lo < ar < hi or not (box[0] < cx < box[2] and box[1] < cy < box[3]): continue
        y, x = np.nonzero(q); w, v = np.linalg.eigh(np.cov(np.stack([x, y]))); asp = np.sqrt(w[1] / w[0])
        if not aspect[0] <= asp <= aspect[1]: continue
        s = Image.fromarray(np.dstack([np.asarray(c)[sl], np.where(q, np.asarray(al)[sl], 0).astype(np.uint8)])); t = np.degrees(np.arctan2(v[1, 1], v[0, 1])); s = s.rotate(t + 90, expand=True, resample=Image.BICUBIC); r.append(s.crop(s.getchannel('A').getbbox()))
    print('  ', k, len(r), 'cutouts'); return r
def foliage(n=1024):  # 2 x 2 sheet of branches built from single scanned leaves: climber, bougainvillea, olive, cypress
    from PIL import ImageDraw, ImageEnhance
    R = np.random.default_rng(3); heart = cutouts('shrub_03', 'Diffuse', 'Alpha', .004, .06, (1, 1.8)) + cutouts('shrub_01', 'Diffuse', 'Alpha', .006, .06, (1, 2)); slim = cutouts('shrub_02', 'Diffuse', 'Alpha', .003, .05, (3, 12)); twig = cutouts('fir_tree_01', 'twig_diff', 'twig_alpha', .002, .05, (1, 9), box=(.14, 0, 1, .8))
    def paint(s, look, sat=1):  # recolour a cutout to an average linear colour, keeping its veins and blemishes
        a = np.asarray(s, np.float32) / 255; c = lin(a[..., :3]); w = a[..., 3:] + 1e-4; m = (c * w).sum((0, 1)) / w.sum(); r = c / np.maximum(m, .004); y = r.mean(-1, keepdims=True); c = np.clip(r, y * .6, y * 1.5) * np.array(look); g = c.mean(-1, keepdims=True); return Image.fromarray((np.dstack([srgb(np.clip(g + (c - g) * sat, 0, 1)), a[..., 3]]) * 255).astype(np.uint8), 'RGBA')
    def put(im, s, x, y, size, ang, k):
        r = size / max(s.size); q = s.resize((max(2, int(s.width * r)), max(2, int(s.height * r))), Image.LANCZOS).rotate(ang, expand=True, resample=Image.BICUBIC); a = q.getchannel('A'); q = ImageEnhance.Brightness(q.convert('RGB')).enhance(k); q.putalpha(a); b = Image.new('RGBA', im.size); b.paste(q, (int(x - q.width / 2), int(y - q.height / 2))); im.alpha_composite(b)
    def climber(leaves, count, lo, hi, under=None):
        im = Image.new('RGBA', (n, n)); 
        for i in range(count):
            t = i / count; a, r = R.uniform(0, 6.28), np.sqrt(R.uniform()) * (.43 - .05 * np.sin(5 * R.uniform(0, 6))); s = under if under and (t < .3 or R.uniform() < .06) else leaves; put(im, s[R.integers(len(s))], n * (.5 + np.cos(a) * r), n * (.5 + np.sin(a) * r), R.uniform(lo, hi), R.uniform(-70, 70) + 180, (.42 + .62 * t) * R.uniform(.85, 1.12))
        return im
    def olive():
        im = Image.new('RGBA', (n, n)); d = ImageDraw.Draw(im); items = []
        for b in range(26):
            y0 = n * (.95 - .70 * b / 26); x0 = n * .5 + 30 * np.sin(b * .5); sd = 1 if b % 2 else -1; an = sd * R.uniform(.45, 1.15) if b < 25 else 0; ln = n * R.uniform(.24, .42) * (1 - .35 * b / 26); x, y = x0, y0
            for j in range(13):
                x1, y1 = x + np.sin(an) * ln / 13, y - np.cos(an) * ln / 13; an *= .97; d.line([x, y, x1, y1], fill=(96, 84, 62, 255), width=max(2, 6 - j // 2)); x, y = x1, y1
                for q in (-1, 1): items.append((x + q * 14 * np.cos(an), y + q * 14 * np.sin(an) - 12, -np.degrees(an) - q * R.uniform(22, 60)))
        d.line([(n * .5 + 30 * np.sin(b * .5), n * (.98 - .73 * b / 26)) for b in range(26)], fill=(88, 76, 56, 255), width=9); R.shuffle(items)
        for i, (x, y, a) in enumerate(items): put(im, ol[R.integers(len(ol))], x, y, R.uniform(58, 92), a, (.5 + .6 * i / len(items)) * R.uniform(.85, 1.15))
        return im
    def cypress():
        im = Image.new('RGBA', (n, n))
        for i in range(120): t = i / 120; u = R.uniform(-1, 1); y = R.uniform(.10, .90); put(im, cy[R.integers(len(cy))], n * (.5 + u * .36 * np.sin(np.pi * min(.97, y * .9 + .12))), n * y, R.uniform(190, 330), -u * 34 + R.uniform(-14, 14), (.38 + .75 * t) * R.uniform(.85, 1.15))
        return im
    gr = [paint(s, (R.uniform(.07, .12), R.uniform(.13, .19), R.uniform(.025, .045)), 1) for s in heart for _ in range(3)]; mg = [paint(s, c, 1.05) for s in heart for c in ((.52, .035, .19), (.60, .055, .26), (.44, .025, .15), (.66, .10, .33))]; ol = [paint(s, (.155 * k, .185 * k, .10 * k)) for s in slim for k in (.65, .9, 1.25)]; cy = [paint(s, (.045 * k, .075 * k, .026 * k)) for s in twig for k in (.8, 1.1, 1.4)]
    at = Image.new('RGBA', (2 * n, 2 * n)); [at.paste(t, p) for t, p in ((climber(gr, 230, 95, 150), (0, 0)), (climber(mg, 420, 58, 92, gr), (n, 0)), (olive(), (0, n)), (cypress(), (n, n)))]
    a = np.asarray(at, np.float32) / 255; w = a[..., 3:]; c = a[..., :3] * w; fill = c.copy(); ww = w.copy()  # leaf colour continues under the transparent parts, so far leaves do not get dark rims
    for s in (3, 12, 48): b = gaussian_filter(c, (s, s, 0)); bw = gaussian_filter(w, (s, s, 0)); k = np.clip(1 - ww * 1.5, 0, 1); fill += b * k; ww += bw * k
    rgb = np.where(w > .98, a[..., :3], fill / np.maximum(ww, 1e-4)); Image.fromarray((np.clip(np.dstack([rgb, w]), 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{OUT}/foliage.webp', quality=84, method=5, exact=True); print('foliage    covered', [round(float(w[y:y + n, x:x + n].mean()), 2) for y in (0, n) for x in (0, n)], os.path.getsize(f'{OUT}/foliage.webp') // 1024, 'KB')
JOBS = {
    'bark': bark, 'foliage': foliage,
    'paving': lambda: simple('paving', 'cobblestone_floor_08', 2048, (.34, .285, .215), ao=.9, keep=.45), 'cobble': lambda: simple('cobble', 'cobblestone_floor_04', 2048, (.21, .175, .125), ao=.9, keep=.5, half=True),
    'rubble': lambda: simple('rubble', 'stone_wall', 2048, (.27, .215, .145), ao=.9, keep=.6), 'plaster': plaster, 'limestone': lambda: simple('limestone', 'beige_wall_002', 1024, (.44, .38, .29), ao=.6),
    'wood': lambda: simple('wood', 'wood_planks_grey', 1024, (.30, .245, .185), ao=.8, keep=.4), 'clay': lambda: simple('clay', 'red_plaster_weathered', 1024, (.36, .165, .085), keep=.25), 'ground': lambda: simple('ground', 'withered_grass', 2048, (.27, .21, .11), keep=.35, half=True),
    'soil': lambda: simple('soil', 'grass_path_2', 1024, (.23, .19, .11), keep=.5) }
if __name__ == '__main__':
    for k in sys.argv[1:] or JOBS: JOBS[k]()
