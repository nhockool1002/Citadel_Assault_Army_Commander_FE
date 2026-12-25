"""Bakes what the game needs to paint the ground itself: seamless textures of each kind of ground, laid out in world space
(one texture covers 4 x 4 tiles and repeats), a large faint map of light and dark to hide the repeat, and ragged soft-edged
stamps that let one kind of ground run into the next."""
import sys, math
import numpy as np, cv2
from PIL import Image
out = sys.argv[1]; N = 512; T = 4                                           # pixels across, tiles across

def pnoise(u, v, period, seed=0):
    """Value noise that repeats every `period` cells: u, v in cells."""
    iu = np.floor(u).astype(np.int64); iv = np.floor(v).astype(np.int64); fu = u - iu; fv = v - iv; fu = fu * fu * (3 - 2 * fu); fv = fv * fv * (3 - 2 * fv)
    def h(a, b): a = a % period; b = b % period; x = (a * 374761393 + b * 668265263 + seed * 1442695041) & 0xffffffff; x = ((x ^ (x >> 13)) * 1274126177) & 0xffffffff; return ((x ^ (x >> 16)) & 0xffff) / 65535.0
    return (h(iu, iv) * (1 - fu) + h(iu + 1, iv) * fu) * (1 - fv) + (h(iu, iv + 1) * (1 - fu) + h(iu + 1, iv + 1) * fu) * fv
yy, xx = np.mgrid[0:N, 0:N].astype(np.float64); X = xx / N * T; Y = yy / N * T          # world position in tiles
def n(cells, octaves=1, seed=0):   # `cells` lattice cells across the whole texture
    a, s, tot = 0, 1.0, 0.0
    for o in range(octaves): c = cells * 2 ** o; a = a + pnoise(X / T * c, Y / T * c, c, seed + o * 7) * s; tot += s; s *= 0.5
    return a / tot
def mix(c0, c1, t): return np.asarray(c0, float) / 255 * (1 - t[..., None]) + np.asarray(c1, float) / 255 * t[..., None]
def lit(img, seed, k=1.6):   # a little relief, lit from the sun's side
    hmap = n(6, 3, seed); gx = np.roll(hmap, -2, 1) - np.roll(hmap, 2, 1); gy = np.roll(hmap, -2, 0) - np.roll(hmap, 2, 0); return img * (1 + (gx * 0.4 - gy * 1.3) * k)[..., None]
def save(name, img): Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8), 'RGB').save(f'{out}/{name}.jpg', quality=88); print(name)
mid, grain, fine = n(9, 3, 1), n(128, 1, 2), n(64, 2, 3)
blades = pnoise((X * 0.9 + Y * 0.3) / T * 256, (X * 0.1 - Y * 0.25) / T * 64, 64, 5)
# grass: lush and dry patches, clumps, the fine streaking of blades
g = mix((84, 124, 58), (118, 146, 72), np.clip(n(3, 2, 11) * 1.6 - 0.3, 0, 1)) * (0.80 + 0.26 * mid + 0.16 * (blades - 0.5) + 0.12 * (grain - 0.5))[..., None]; g[..., 0] += 0.05 * np.clip(mid - 0.6, 0, 1) * 3; save('g_grass', lit(g, 20))
peb = np.clip(n(100, 1, 4) - 0.74, 0, 1) * 4; d = mix((126, 98, 68), (160, 132, 94), np.clip(mid * 1.5 - 0.2, 0, 1)) * (0.84 + 0.2 * n(3, 2, 12) + 0.14 * (grain - 0.5))[..., None] + peb[..., None] * 0.22; save('g_dirt', lit(d, 21))
rip = np.sin((X * 0.75 + Y) / T * 2 * math.pi * 14 + mid * 6); s = mix((204, 186, 140), (226, 212, 170), n(3, 2, 13)) * (0.93 + 0.035 * rip + 0.09 * (grain - 0.5))[..., None]; save('g_sand', lit(s, 22, 0.8))
drift = np.sin((X + Y * 0.6) / T * 2 * math.pi * 6 + mid * 5); sn = mix((226, 232, 238), (246, 248, 250), n(4, 2, 14)) * (0.95 + 0.03 * drift + 0.05 * (grain - 0.5))[..., None]; sn[..., 2] += 0.02; save('g_snow', lit(sn, 23, 1.2))
crack = np.clip(1 - np.abs(n(14, 3, 15) - 0.5) * 60, 0, 1) * 0.5; r = np.full((N, N, 3), 0.33) * (0.86 + 0.22 * mid + 0.18 * (grain - 0.5))[..., None] * np.array([0.98, 1.0, 1.04]) - crack[..., None] * 0.12; save('g_road', r)
swell = pnoise((X - Y) / T * 8, (X + Y) / T * 32, 32, 6); w = mix((52, 108, 142), (34, 84, 128), n(3, 2, 16)) * (0.92 + 0.12 * mid)[..., None] + (np.clip(swell - 0.62, 0, 1) * 1.5)[..., None] * np.array([0.42, 0.52, 0.56]); save('g_water', w)
plank = (np.floor(X * 6) % 2) * 0.06 + (np.abs((X * 6) % 1.0 - 0.5) > 0.46) * -0.16; b = mix((150, 146, 136), (176, 172, 160), mid) * (0.94 + plank + 0.1 * (grain - 0.5))[..., None]; save('g_bridge', b)
# the big map of light and dark, covering 32 x 32 tiles
M = 512; yy, xx = np.mgrid[0:M, 0:M].astype(np.float64); big = sum(pnoise(xx / M * c, yy / M * c, c, 30 + c) * wgt for c, wgt in ((4, 0.5), (8, 0.3), (16, 0.2))); Image.fromarray((np.clip(0.5 + (big - 0.5) * 1.5, 0, 1) * 255).astype(np.uint8), 'L').convert('RGB').save(f'{out}/g_big.jpg', quality=80)
# the stamps: a tile-shaped patch of white whose edge wanders and fades, eight of them side by side (2x: a tile is 128 x 64, a stamp 256 x 128)
SW, SH = 256, 128; sheet = np.zeros((SH, SW * 8), np.uint8); rs = np.random.RandomState(7)
for k in range(8):
    y2, x2 = np.mgrid[0:SH, 0:SW].astype(np.float64); dx = np.abs(x2 - SW / 2) / 64.0; dy = np.abs(y2 - SH / 2) / 32.0; dist = dx + dy                     # 1 on the tile's edge
    ang = np.arctan2((y2 - SH / 2) * 2, x2 - SW / 2); wob = sum(rs.uniform(0.04, 0.12) * np.sin(ang * f + rs.uniform(0, 6.28)) for f in (2, 3, 5, 7, 11)); edge = 1.16 + wob + (cv2.GaussianBlur(rs.rand(SH, SW), (0, 0), 3) - 0.5) * 0.9
    a = np.clip((edge - dist) / 0.3, 0, 1); a = a * a * (3 - 2 * a); a *= np.clip((2.0 - dist) * 4, 0, 1); sheet[:, k * SW:(k + 1) * SW] = (a * 255).astype(np.uint8)
im = Image.new('RGBA', (SW * 8, SH), (255, 255, 255, 0)); im.putalpha(Image.fromarray(sheet)); im.save(f'{out}/g_stamps.png'); print('stamps')
