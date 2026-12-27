"""Downloads the photo scans (Poly Haven, CC0: free for any use, no credit needed) that tools/scans.py packs for the game. Files go to out/scans, which is not committed.
Run: python3 tools/fetch-scans.py"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../out/scans'); os.makedirs(D, exist_ok=True)
TEX = ['cobblestone_floor_08', 'cobblestone_floor_04', 'stone_wall', 'medieval_blocks_05', 'painted_plaster_wall', 'red_plaster_weathered', 'white_rough_plaster', 'beige_wall_002', 'wood_planks_grey', 'withered_grass', 'grass_path_2', 'clay_floor_001', 'rock_tile_floor']
SKY = ['kloppenheim_06_puresky']
LEAF = {'shrub_01': ['Diffuse', 'Alpha'], 'shrub_02': ['Diffuse', 'Alpha'], 'shrub_03': ['Diffuse', 'Alpha'], 'fir_tree_01': ['twig_diff', 'twig_alpha'], 'island_tree_01': ['branches_diff', 'branches_nor_gl', 'branches_rough']}  # only the leaf and bark pictures; the plants themselves are built in code
def curl(url, out):
    if not os.path.exists(out): subprocess.run(['curl', '-sf', '-A', 'asset-downloader/1.0', url, '-o', out + '.part'], check=True); os.rename(out + '.part', out)
def files(k):
    p = f'{D}/{k}.json'; curl(f'https://api.polyhaven.com/files/{k}', p); return json.load(open(p))
def tex(k):
    f = files(k)
    for m, n in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('Rough', 'rough'), ('AO', 'ao'), ('Displacement', 'disp')):
        if m in f: curl(f[m]['2k']['jpg']['url'], f'{D}/{k}_{n}.jpg')
        else: print(k, 'has no', m, list(f)[:12])
def leaf(k):
    f = files(k)
    for m in LEAF[k]: v = f[m]['2k']; e = 'png' if 'png' in v and 'lpha' in m else 'jpg'; curl(v[e]['url'], f'{D}/{k}_{m}.{e}')
def sky(k): curl(files(k)['hdri']['4k']['hdr']['url'], f'{D}/{k}.hdr')
with ThreadPoolExecutor(6) as e: list(e.map(tex, TEX)); list(e.map(sky, SKY)); list(e.map(leaf, LEAF))
print('ready', sum(os.path.getsize(f'{D}/{f}') for f in os.listdir(D)) // 2 ** 20, 'MB')
