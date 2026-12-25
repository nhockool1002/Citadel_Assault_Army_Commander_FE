"""The sample: a stretch of ground with every new kind of picture on it, as it would stand in the game at twice the screen's dots."""
import math, time, sys
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
from r3 import render, reset_tex, mat
from ground import paint
from things import tank, barracks, tree, rock
from figure import soldier
import try_vn
t0 = time.time(); TW, TH = 20, 15; W, H = 2600, 1500; PX = 128; ox, oy = W * 0.40, -40
tiles = np.zeros((TH, TW), np.uint8)
for y in range(TH):
    for x in range(TW):
        r = x + 0.9 * math.sin(y * 0.5)
        if r < 3.2: tiles[y, x] = 1
        elif r < 4.3: tiles[y, x] = 3
        if 11 <= x <= 12 and tiles[y, x] == 0: tiles[y, x] = 5
        if 4 <= y <= 5 and x > 4: tiles[y, x] = 5
        if 13 <= x <= 17 and 7 <= y <= 11: tiles[y, x] = 2
import os
if os.path.exists('/tmp/r_ground.npy'): g = np.load('/tmp/r_ground.npy')
else: g, info = paint(W, H, ox, oy, tiles, PX); np.save('/tmp/r_ground.npy', g)
canvas = Image.fromarray((g * 255).astype(np.uint8), 'RGB').convert('RGBA'); print('ground', round(time.time() - t0), 's')
def at(x, y): return ox + (x - y) * PX / 2, oy + (x + y) * PX / 4
items = []
def put(im, x, y, origin, depth=None): sx, sy = at(x, y); items.append((x + y if depth is None else depth, im, int(sx - im.width * origin[0]), int(sy - im.height * origin[1])))
def fig(look, pose, ph, f, x, y): reset_tex(); put(render(soldier(look, pose, ph), f * 45, 88, 2.7, (0.44, 0.74)), x, y, (0.44, 0.74))
reset_tex(); put(render(barracks(), 0, 288, 1.0, (0.46, 0.62)), 15.2, 9.2, (0.46, 0.62), 15.2 + 9.2 + 1.2)
reset_tex(); put(render(tank(0.0), 45, 128, 1.0, (0.5, 0.62)), 11.6, 9.0, (0.5, 0.62)); reset_tex(); put(render(tank(0.9), 0, 128, 1.0, (0.5, 0.62)), 8.5, 4.6, (0.5, 0.62)); reset_tex(); put(render(tank(-0.6), 315, 128, 1.0, (0.5, 0.62)), 14.5, 13.0, (0.5, 0.62))
rs = np.random.RandomState(4)
for i in range(46):
    x, y = rs.uniform(4.6, 19.5), rs.uniform(0.3, 14.5)
    if tiles[int(y), int(x)] != 0 or (12.3 < x < 18 and 6.3 < y < 12) or (6 < x < 11 and 6.5 < y < 13.5): continue
    reset_tex(); put(render(tree(i, 'palm' if i % 5 == 0 else 'broad'), rs.randint(360), 96, 1.0, (0.45, 0.78)), x, y, (0.45, 0.78))
for i in range(9):
    x, y = rs.uniform(5, 19), rs.uniform(1, 14)
    if tiles[int(y), int(x)] in (0, 3): reset_tex(); put(render(rock(i), rs.randint(360), 64, 1.0, (0.45, 0.7)), x, y, (0.45, 0.7))
# the ten Vietnamese troops in a rank, named; a section on the march along the road; two firing across the river
ROW = [((37.5 + (-9.5 + 2.55 * i)) / 2, (37.5 - (-9.5 + 2.55 * i)) / 2) for i in range(10)]
for i, (uid, name, look) in enumerate(try_vn.VN): fig(look, 'idle', 0, 7, *ROW[i])
for i in range(6): fig(try_vn.VN[0][2] if i % 2 else try_vn.VN[4][2], 'walk', (i * 0.23) % 1, 0, 11.5 + (i % 2) * 0.45, 1.2 + i * 0.5)
fig(try_vn.VN[5][2], 'fire', 0, 4, 5.6, 2.4); fig(try_vn.VN[0][2], 'fire', 0, 4, 5.9, 3.3); fig(try_vn.VN[8][2], 'walk', 0.25, 2, 13.4, 12.6); fig(try_vn.VN[3][2], 'fire', 0, 6, 9.2, 12.4)
for d, im, x, y in sorted(items, key=lambda t: t[0]):
    if 0 <= x < W and 0 <= y < H: canvas.alpha_composite(im, (max(x, 0), max(y, 0)))
try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 22)
except Exception: font = ImageFont.load_default()
dr = ImageDraw.Draw(canvas)
for i, (uid, name, look) in enumerate(try_vn.VN):
    sx, sy = at(*ROW[i]); ty = sy + 30 + (i % 2) * 30; dr.text((sx - dr.textlength(name, font=font) / 2, ty), name, fill=(255, 255, 255, 255), font=font, stroke_width=3, stroke_fill=(20, 26, 20, 255))
# for comparison: the same things as they are drawn in the game today
OLD = '/home/claude/citadel_assault_army_commander_fe/public/assets/modern/'; px, py = W - 1050, H - 270; dr.rounded_rectangle([px - 16, py - 46, px + 1010, py + 226], 14, fill=(98, 132, 63, 255), outline=(255, 255, 255, 255), width=3); dr.text((px, py - 40), 'HIỆN NAY TRONG GAME (cùng tỉ lệ)', fill=(255, 255, 255, 255), font=font, stroke_width=3, stroke_fill=(20, 26, 20, 255))
ids = ['t_vn_hqdb', 't_vn_dcn', 't_vn_bp', 't_vn_tsdn', 't_vn_cb', 't_vn_igla', 't_vn_hh', 't_vn_dqtv', 't_vn_csdc', 't_vn_cv']
for k, u in enumerate(ids): im = Image.open(OLD + f'units/{u}.png').convert('RGBA'); c = im.height; canvas.alpha_composite(im.crop((7 * c, 0, 8 * c, c)), (px + k * 62, py + 90))
im = Image.open(OLD + 'units/mbt.png').convert('RGBA'); c = im.height; canvas.alpha_composite(im.crop((7 * c, 0, 8 * c, c)), (px + 600, py - 20))
im = Image.open(OLD + 'buildings/barracks.png').convert('RGBA'); im = im.resize((int(im.width * 0.62), int(im.height * 0.62)), Image.LANCZOS); canvas.alpha_composite(im, (px + 690, py - 60))
canvas.convert('RGB').save(sys.argv[1] if len(sys.argv) > 1 else '/tmp/r_scene.png'); print('scene', round(time.time() - t0), 's')
