"""Generates every texture from maths (numpy). Each surface gets <name>_c.webp (colour) and <name>_n.jpg (normal x, normal y, roughness).
Run: python3 tools/textures.py [name ...]"""
import sys, os, numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
from PIL import Image, ImageDraw, ImageFile
ImageFile.MAXBLOCK = 2 ** 25
OUT = os.path.join(os.path.dirname(__file__), '../public/assets/tex')
S = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
L = lambda a, b, t: a + (b - a) * t
blur = lambda h, s: gaussian_filter(h, s, mode='wrap')
def noise(n, beta=2.0, seed=0, lo=1, stretch=(1, 1)):
    """Tileable fractal noise in 0..1."""
    r = np.random.default_rng(seed); f = np.fft.fft2(r.standard_normal((n, n)))
    ky, kx = np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n, indexing='ij'); k = np.hypot(kx * stretch[0], ky * stretch[1])
    a = np.where(k >= lo, np.maximum(k, 1e-6) ** (-(beta + .85) / 2), 0); x = np.fft.ifft2(f * a).real
    return np.clip(0.5 + (x - x.mean()) / (x.std() * 5), 0, 1)
def warp(a, dx, dy, order=1):
    n = a.shape[0]; y, x = np.mgrid[0:n, 0:n]; return map_coordinates(a, [y + dy, x + dx], order=order, mode='grid-wrap')
def cells(n, count, seed, jitter=0.5, aspect=1.0):
    """Toroidal Voronoi: distance to nearest, distance to the cell border, cell id."""
    r = np.random.default_rng(seed); gy = int(count); gx = int(count * aspect); y, x = np.mgrid[0:gy, 0:gx]
    off = (y % 2) * 0.5; p = np.stack([((x + 0.5 + off + r.uniform(-jitter, jitter, x.shape)) / gx) % 1, ((y + 0.5 + r.uniform(-jitter, jitter, y.shape)) / gy) % 1], -1).reshape(-1, 2)
    t = cKDTree(p, boxsize=1.0); yy, xx = np.mgrid[0:n, 0:n]; q = np.stack([(xx + 0.5) / n, (yy + 0.5) / n], -1).reshape(-1, 2)
    d, i = t.query(q, k=2, workers=-1); a, b = p[i[:, 0]], p[i[:, 1]]
    w = lambda v: v - np.round(v); m = w(b - a); e = np.abs((w((a + m / 2) - q) * m).sum(1)) / np.maximum(np.hypot(m[:, 0], m[:, 1]), 1e-9)
    return d[:, 0].reshape(n, n), e.reshape(n, n), i[:, 0].reshape(n, n), len(p)
def masonry(n, rows, seed, wide=(0.8, 2.2), vary=0.35, wob=0.012, gap=0.012, rnd=0.35):
    """Tileable courses of stones of random length. Returns edge distance (in tile units), stone id, local u, v."""
    r = np.random.default_rng(seed); hs = 1 + r.uniform(-vary, vary, rows); ys = np.concatenate([[0], np.cumsum(hs / hs.sum())])
    yy, xx = np.mgrid[0:n, 0:n] / n; a, b = noise(n, 2.6, seed + 1, 2) - .5, noise(n, 2.6, seed + 2, 2) - .5
    a2, b2 = noise(n, 2.2, seed + 3, 10) - .5, noise(n, 2.2, seed + 4, 10) - .5
    u = (xx + a * wob * 3 + a2 * wob) % 1; v = (yy + b * wob * 3 + b2 * wob) % 1
    row = np.clip(np.searchsorted(ys, v, side='right') - 1, 0, rows - 1); ed = np.zeros((n, n)); ident = np.zeros((n, n), int); lu = np.zeros((n, n)); lv = np.zeros((n, n)); k = 0
    for j in range(rows):
        h = ys[j + 1] - ys[j]; m = max(2, round(1 / (h * np.mean(wide)))); w = r.uniform(*wide, m); c = np.concatenate([[0], np.cumsum(w / w.sum())]); o = r.uniform()
        s = row == j; uu = (u[s] + o) % 1; i = np.clip(np.searchsorted(c, uu, side='right') - 1, 0, m - 1)
        hw, hh = (c[i + 1] - c[i]) / 2 - gap / 2, h / 2 - gap / 2; px, py = uu - (c[i] + c[i + 1]) / 2, v[s] - (ys[j] + ys[j + 1]) / 2
        rad = np.minimum(hw, hh) * rnd * (0.6 + 0.8 * r.uniform(size=m)[i]); qx, qy = np.abs(px) - hw + rad, np.abs(py) - hh + rad
        ed[s] = -(np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - rad)
        ident[s] = k + i; lu[s] = px / hw; lv[s] = py / hh; k += m
    return ed, ident, lu, lv, k
def rgb(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
def ramp(t, *cols):
    c = np.array([rgb(q) for q in cols]); x = np.clip(t, 0, 1) * (len(cols) - 1); i = np.clip(x.astype(int), 0, len(cols) - 2); f = (x - i)[..., None]; return c[i] * (1 - f) + c[i + 1] * f
def pick(ident, k, seed, *cols):
    r = np.random.default_rng(seed); c = np.array([rgb(q) for q in cols]); i = r.integers(0, len(cols), k); j = r.integers(0, len(cols), k); t = r.uniform(0, 1, (k, 1)); return (c[i] * t + c[j] * (1 - t))[ident]
def cavity(h, px, amt):
    o = np.zeros_like(h)
    for s, w in ((2, .3), (6, .35), (18, .35)): o += np.clip((blur(h, s * px) - h) * w * amt, 0, 1)
    return 1 - np.clip(o, 0, .8)
def save(name, col, h, rough, depth, tile, q=90):
    """depth and tile in metres: gives physically sized normals."""
    n = h.shape[0]; k = depth * n / tile / 2; nx = -(np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; ny = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    l = np.sqrt(nx * nx + ny * ny + 1); nr = np.stack([nx / l * .5 + .5, ny / l * .5 + .5, np.clip(rough, .04, 1)], -1)
    im = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    if name == 'paving': nr = gaussian_filter(nr, (.8, .8, 0), mode='wrap'); q -= 8
    if name in ('rubble', 'plaster', 'ground', 'limestone'): nr = nr.reshape(n // 2, 2, n // 2, 2, 3).mean((1, 3))
    im(col).save(f'{OUT}/{name}_c.webp', quality=q - 8, method=6); im(nr).save(f'{OUT}/{name}_n.jpg', quality=q - 6, subsampling=0, optimize=True); print(name, col.reshape(-1, 3).mean(0).round(2))

def paving():  # worn limestone slabs, 3 m tile
    n = 2048; ed, i, lu, lv, k = masonry(n, 7, 11, (0.9, 2.1), .22, .005, .004, .14); r = np.random.default_rng(5)
    f, g, m = noise(n, 1.7, 1, 6), noise(n, 2.4, 2, 2), noise(n, 1.1, 3, 40)
    face = S(0, .014, ed); tilt = (r.uniform(-1, 1, k)[i] * lu + r.uniform(-1, 1, k)[i] * lv) * .09
    pits = S(.68, .8, noise(n, 1.0, 9, 60)) * S(.45, .7, g); crack = np.abs(noise(n, 2.5, 14, 3) - .5); crack = S(.006, 0, crack) * (r.uniform(size=k)[i] < .3)
    h = face * (.72 + r.uniform(-.12, .12, k)[i] + tilt) + face * (f - .5) * .28 + (m - .5) * .05 - pits * .13 - crack * .35 * face
    c = pick(i, k, 6, 'b9a88c', 'a8977c', 'c6b597', '9c907c', 'b39c7a', 'a79f90'); c = c * (.78 + .44 * f[..., None]) * (.9 + .2 * g[..., None])
    grime = ramp(g, '4a4033', '6a5b45', '5c5a40'); c = L(grime, c, (S(-.001, .006, ed) * (1 - crack * .8))[..., None]); moss = S(.6, .72, g) * S(.02, 0, ed); c = L(c, rgb('5d6338'), moss[..., None] * .7)
    c = c * cavity(h, 1.4, 1.5)[..., None] * (1 - pits * .35)[..., None]
    save('paving', c, h, L(.92, .5 + (f - .5) * .5, face), .03, 3.0)
def cobble():  # rounded beach stones, 1.6 m tile
    n = 1024; d, e, i, k = cells(n, 14, 3, .24); r = np.random.default_rng(8); f, g = noise(n, 1.8, 5, 8), noise(n, 2.4, 6, 2)
    e = blur(np.minimum(e, .05), 5) - .002; dome = np.sqrt(S(.001, .027, e)); h = dome * (.75 + r.uniform(-.15, .15, k)[i]) + (f - .5) * .12
    c = pick(i, k, 4, '8d8578', 'a39782', '6f6a63', 'b8a98e', '7f7668', '94806a') * (.75 + .5 * f[..., None]); c = L(ramp(g, '3f372b', '5d5138', '4e5230'), c, S(.004, .011, e)[..., None])
    save('cobble', c * cavity(h, 1, 1.5)[..., None], h, L(.95, .55 + (f - .5) * .4, S(.003, .01, e)), .04, 1.6)
def rubble():  # dry-stone wall, 3 m tile
    n = 2048; ed, i, lu, lv, k = masonry(n, 13, 21, (.7, 2.9), .5, .016, .007, .55); r = np.random.default_rng(3)
    f, g, m = noise(n, 1.75, 31, 6), noise(n, 2.4, 32, 2), noise(n, 1.2, 33, 30); face = S(-.001, .011, ed)
    ridge = 1 - np.abs(noise(n, 2.0, 36, 9) - .5) * 5
    h = face * (.55 + r.uniform(-.22, .22, k)[i] + (r.uniform(-1, 1, k)[i] * lu + r.uniform(-1, 1, k)[i] * lv) * .15) + face * ((f - .5) * .55 + ridge * .08) + (m - .5) * .08
    c = pick(i, k, 9, '9a8a72', '857a6a', 'b09a78', '766c5f', 'a58c6a', '8f8a80', 'b8a488', '7d6a54') * (.68 + .64 * f[..., None]) * (.88 + .24 * g[..., None])
    lich = S(.6, .7, noise(n, 1.9, 40, 7)) * S(.45, .65, g); c = L(c, rgb('b9b394'), lich[..., None] * .4); c = L(c, rgb('b07a35'), (S(.68, .76, noise(n, 1.9, 41, 9)) * .4)[..., None])
    c = L(ramp(m, '4d4335', '75684f'), c, S(-.002, .006, ed)[..., None]); save('rubble', c * cavity(h, 1.3, 1.7)[..., None], h, L(.97, .82 + (f - .5) * .3, face), .075, 3.0)
def plaster():  # sun-bleached render with patches fallen away; near white so walls can be tinted; 4 m tile
    n = 2048; f, g, m, big = noise(n, 1.8, 51, 8), noise(n, 2.5, 52, 2), noise(n, 1.0, 53, 50), noise(n, 2.9, 54, 1); trowel = noise(n, 2.0, 55, 5, (1, .35))
    e = big * .75 + noise(n, 2.0, 56, 6) * .25; hole = S(.695, .7, e); rim = S(.68, .697, e) * (1 - hole)
    ed, i, lu, lv, k = masonry(n, 18, 57, (1.2, 2.6), .35, .01, .006, .4); st = S(0, .008, ed)
    crack = S(.004, 0, np.abs(noise(n, 2.3, 58, 3) - .5)) * S(.5, .62, g) * (1 - hole)
    h = L(.85 + (trowel - .5) * .3 + (f - .5) * .12 + (m - .5) * .05, st * .35 + (f - .5) * .15, hole) - crack * .2 + rim * .03
    c = np.ones((n, n, 3)) * rgb('ece4d6') * (.8 + .3 * trowel[..., None]) * (.86 + .28 * g[..., None]); streak = noise(n, 2.0, 60, 2, (.25, 3.0)); c = c * (1 - S(.55, .8, streak) * .2)[..., None]
    c = L(c, rgb('b9a88f') * (.7 + .6 * f[..., None]), (S(.55, .75, noise(n, 2.1, 61, 4)) * .35)[..., None]); inner = pick(i, k, 7, 'a08a6e', '8e7f6c', 'b49a78', '9c7a5c') * (.7 + .6 * f[..., None]); inner = L(rgb('8b7c66') * np.ones_like(c), inner, st[..., None])
    c = L(c, inner, hole[..., None]); c = c * (1 - crack * .5)[..., None] * (1 + rim * .1)[..., None]; save('plaster', c * cavity(h, 1.3, 1.6)[..., None], h, .9 + (f - .5) * .15, .028, 4.0)
def limestone():  # steps, copings, sills; 1.5 m tile
    n = 1024; f, g, m = noise(n, 1.7, 71, 5), noise(n, 2.4, 72, 2), noise(n, .9, 73, 60); pit = S(.66, .8, noise(n, 1.1, 74, 40)); chip = S(.68, .72, noise(n, 1.9, 75, 8))
    h = .7 + (f - .5) * .5 + (m - .5) * .12 - pit * .3 - chip * .3; c = ramp(f * .6 + g * .4, 'a08f74', 'c9b999', 'd8cab0', 'b5a589') * (.88 + .24 * m[..., None]); c = L(c, rgb('6b6350'), (S(.56, .72, g) * .4 + pit * .4)[..., None])
    save('limestone', c * cavity(h, 1, 1.2)[..., None], h, .68 + (f - .5) * .4, .012, 1.5)
def wood():  # weathered planks laid across, 2 m tile
    n = 1024; r = np.random.default_rng(2); P = 10; yy, xx = np.mgrid[0:n, 0:n] / n; j = (yy * P).astype(int) % P; v = (yy * P) % 1; o = r.uniform(size=P)[j]
    gr = noise(n, 1.6, 81, 3, (.12, 1.6)); gr2 = noise(n, 1.2, 82, 8, (.06, 1.5)); sh = (r.integers(0, n, P))[j]; ii = np.mgrid[0:n, 0:n]; gr = gr[ii[0], (ii[1] + sh) % n]; gr2 = gr2[ii[0], (ii[1] + sh) % n]
    e = np.minimum(v, 1 - v); face = S(.0, .07, e); nail = np.zeros((n, n))
    for a in range(P):
        for x in (.06, .56): nail = np.maximum(nail, S(.006, .0045, np.hypot(xx - x - r.uniform(-.01, .01), yy - (a + .5) / P)))
    h = face * (.75 + r.uniform(-.1, .1, P)[j]) + face * (gr - .5) * .35 + (gr2 - .5) * .2; c = L(ramp(gr * .7 + o * .3, '6e5134', 'a57e52', 'c79f6c', '8d6b48'), ramp(gr2, '8a8073', 'b0a48f'), (.2 + .35 * S(.4, .7, noise(n, 2.4, 84, 2)))[..., None])
    c = L(rgb('1d150e') * np.ones_like(c), c, S(0, .05, e)[..., None]); c = L(c, rgb('4b443c'), nail[..., None] * .8); save('wood', c * cavity(h, 1, 1.0)[..., None], h, .72 + (gr - .5) * .4, .012, 2.0)
def clay():  # roof-tile clay, 1 m tile
    n = 512; f, g, m = noise(n, 1.8, 91, 3), noise(n, 2.4, 92, 1), noise(n, 1.0, 93, 30); c = ramp(f * .5 + g * .5, '7d3f26', 'b05f38', 'c97a4a', '9c5232'); c = L(c, rgb('b9ad8d'), (S(.6, .72, noise(n, 1.9, 94, 5)) * .5)[..., None]); c = L(c, rgb('4a4030'), (S(.62, .75, g) * .4)[..., None])
    h = f * .6 + m * .25; save('clay', c * (.85 + .3 * m[..., None]), h, .85 + (f - .5) * .2, .008, 1.0)
def ground():  # dry coastal grass and soil, 5 m tile
    n = 1024; f, g, m = noise(n, 1.5, 101, 6), noise(n, 2.4, 102, 2), noise(n, .7, 103, 40); blades = noise(n, 1.0, 104, 20, (1.5, .25)) * .5 + noise(n, 1.0, 105, 20, (.25, 1.5)) * .5
    c = L(ramp(blades, '5d5a2c', '94863f', 'c4ae63', '7a7a38'), ramp(f, '6b5236', '9b7b52'), S(.52, .68, g)[..., None]); h = blades * .7 + f * .4; save('ground', c * (.75 + .5 * m[..., None]) * cavity(h, 1, .8)[..., None], h, .95 + 0 * f, .06, 5.0)
def fabric():  # woven glove and jersey cloth, 4 cm tile
    n = 256; y, x = np.mgrid[0:n, 0:n] / n * 2 * np.pi * 10; h = .5 + .25 * np.sin(x) * np.sign(np.sin(y / 2 + .01)) + .25 * np.sin(y) ; f = noise(n, 1.5, 301, 2); c = np.ones((n, n, 3)) * (.8 + .16 * h + .14 * (f - .5))[..., None]; save('fabric', c, h + f * .3, .88 + 0 * h, .0006, .04)
def noisemap():  # R soft clouds, G finer billows, B grain; used by sky, sea and to break up tiling
    n = 512; a = np.stack([noise(n, 2.9, 201, 1), noise(n, 2.1, 202, 3), noise(n, 1.2, 203, 6)], -1); a = np.clip((a - .5) * 1.35 + .5, 0, 1); Image.fromarray((a * 255).astype(np.uint8)).save(f'{OUT}/noise.png', optimize=True)

def leaf(d, x, y, a, l, w, col, r, vein=True):
    t = np.linspace(0, 1, 14); prof = np.sin(np.pi * t ** .8) * w; ca, sa = np.cos(a), np.sin(a); P = lambda u, v: (x + ca * u * l - sa * v, y + sa * u * l + ca * v)
    up, dn = [P(u, p) for u, p in zip(t, prof)], [P(u, -p) for u, p in zip(t, prof)]; c = np.array(col)
    d.polygon(up + dn[::-1], fill=tuple(int(q) for q in np.clip(c, 0, 255)) + (255,)); d.polygon(up + [P(1, 0), P(0, 0)], fill=tuple(int(q) for q in np.clip(c * 1.16, 0, 255)) + (255,))
    if vein: d.line([P(0, 0), P(.95, 0)], fill=tuple(int(q) for q in np.clip(c * 1.35, 0, 255)) + (255,), width=max(1, int(w * .12)))
def foliage():  # 2x2 atlas: broad leaves, bougainvillea, olive sprigs, cypress
    n = 512; ss = 3; N = n * ss; r = np.random.default_rng(77); atlas = Image.new('RGBA', (n * 2, n * 2))
    def card(fn):
        im = Image.new('RGBA', (N, N), (0, 0, 0, 0)); fn(ImageDraw.Draw(im)); im = im.resize((n, n), Image.LANCZOS); a = np.asarray(im).astype(float); al = a[..., 3:] / 255
        base = (a[..., :3] * al).sum((0, 1)) / al.sum(); rgbp = a[..., :3] * al; bl, ba = rgbp.copy(), al.copy()
        for s in (2, 6, 20): b = np.stack([gaussian_filter(rgbp[..., i], s) for i in range(3)], -1); w = gaussian_filter(al[..., 0], s)[..., None]; bl = np.where(ba > .5, bl, b); ba = np.where(ba > .5, ba, w)
        out = np.where(al > .99, a[..., :3], np.where(ba > .01, bl / np.maximum(ba, 1e-3), base)); return Image.fromarray(np.concatenate([np.clip(out, 0, 255), al * 255], -1).astype(np.uint8), 'RGBA')
    def disk(m, k=.46): t = r.uniform(0, 2 * np.pi, m); q = np.sqrt(r.uniform(0, 1, m)) * N * k; o = np.argsort(-q); return N / 2 + np.cos(t[o]) * q[o], N / 2 + np.sin(t[o]) * q[o], t[o], q[o] / (N * k)
    def broad(d):
        for x, y, t, q in zip(*disk(260, .4)): c = np.array(L(np.array([38, 62, 24]), np.array([112, 134, 50]), r.uniform() * (1 - q * .3))) * r.uniform(.8, 1.15); leaf(d, x, y, t + r.normal(0, .7), N * r.uniform(.07, .12), N * r.uniform(.022, .034), c, r)
    def boug(d):
        for x, y, t, q in zip(*disk(110, .4)): leaf(d, x, y, t + r.normal(0, .8), N * r.uniform(.06, .1), N * .022, np.array([58, 88, 34]) * r.uniform(.8, 1.2), r)
        for x, y, t, q in zip(*disk(120, .41)):
            c = np.array([206, 40, 112]) * r.uniform(.78, 1.2) + r.uniform(0, 26); a = r.uniform(0, 6.28)
            for k in range(3): leaf(d, x, y, a + k * 2.09, N * .052, N * .021, c * r.uniform(.88, 1.1), r)
            d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(250, 236, 180, 255))
    def olive(d):
        for _ in range(30):
            a = r.uniform(0, 6.28); l = N * r.uniform(.25, .44); x0 = y0 = N / 2; d.line([(x0, y0), (x0 + np.cos(a) * l, y0 + np.sin(a) * l)], fill=(92, 78, 56, 255), width=7)
            for u in np.linspace(.15, 1, 15):
                for s in (-1, 1): leaf(d, x0 + np.cos(a) * l * u, y0 + np.sin(a) * l * u, a + s * r.uniform(.5, 1.0), N * r.uniform(.055, .08), N * .011, L(np.array([74, 88, 48]), np.array([150, 158, 108]), r.uniform()), r)
    def cyp(d):
        for _ in range(150):
            x = N / 2 + r.normal(0, N * .15); y = N * r.uniform(.06, .8); a = np.pi / 2 + r.normal(0, .3) + np.pi; c = L(np.array([28, 44, 24]), np.array([78, 92, 42]), r.uniform())
            for k in range(9): leaf(d, x + np.cos(a) * k * N * .012, y + N * .16 + np.sin(a) * k * N * .017, a + (-1) ** k * .55, N * .045, N * .009, c * r.uniform(.8, 1.2), r, False)
    for k, fn in enumerate((broad, boug, olive, cyp)): atlas.paste(card(fn), ((k % 2) * n, (k // 2) * n))
    atlas.save(f'{OUT}/foliage.webp', quality=88, method=6, exact=True)
ALL = dict(paving=paving, cobble=cobble, rubble=rubble, plaster=plaster, limestone=limestone, wood=wood, clay=clay, ground=ground, fabric=fabric, noise=noisemap, foliage=foliage)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for k in sys.argv[1:] or ALL: ALL[k]()
