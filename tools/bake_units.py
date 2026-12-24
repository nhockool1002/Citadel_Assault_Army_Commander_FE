"""Bakes the war-horse walk strip and the two cannon views as pixel sprites.
Run: python3 tools/bake_units.py  (writes public/assets/units/ and adds the cannons to sprites.json)"""
import json, os
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets')
OUTLINE = (38, 26, 40, 255)
COAT, COAT_DARK, COAT_LIGHT, MANE, HOOF = (122, 84, 51, 255), (90, 61, 44, 255), (150, 108, 66, 255), (42, 28, 44, 255), (61, 42, 38, 255)
SADDLE, GIRTH = (184, 53, 42, 255), (92, 26, 34, 255)
BRONZE, BRONZE_DARK, BRONZE_LIGHT = (201, 160, 58, 255), (140, 104, 44, 255), (234, 200, 110, 255)
WOOD, WOOD_DARK, IRON = (122, 84, 51, 255), (90, 61, 44, 255), (100, 88, 102, 255)

def outline(im):
    """Dark one-pixel rim around everything drawn, like the rest of the art."""
    w, h = im.size; src = im.load(); out = im.copy(); dst = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3]: continue
            if any(0 <= x + dx < w and 0 <= y + dy < h and src[x + dx, y + dy][3] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))): dst[x, y] = OUTLINE
    return out

def rect(px, x0, y0, x1, y1, c):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1): px[x, y] = c

# Horse, side view facing right. Cell 40x30, hooves on row 27. Four walk frames.
HW, HH, HFOOT, HFRAMES = 40, 30, 27, 4
LEGS = [  # per frame: (x offset of hoof, lift) for hind-far, hind-near, fore-far, fore-near
    [(0, 0), (0, 0), (0, 0), (0, 0)], [(-2, 0), (2, 2), (2, 2), (-2, 0)], [(0, 0), (0, 0), (0, 0), (0, 0)], [(2, 2), (-2, 0), (-2, 0), (2, 2)]]
def horse(frame):
    im = Image.new('RGBA', (HW, HH)); px = im.load()
    bob = 1 if frame % 2 else 0
    for i, base in enumerate((11, 14, 25, 28)):  # legs behind the body first
        dx, lift = LEGS[frame][i]; far = i % 2 == 0; c = COAT_DARK if far else COAT
        top, foot = 18 + bob, HFOOT - 1 - lift
        for y in range(top, foot + 1):
            x = base + round(dx * (y - top) / max(1, foot - top))
            rect(px, x, y, x + 1, y, c)
        rect(px, base + dx, foot, base + dx + 1, foot, HOOF)
    rect(px, 9, 10 + bob, 30, 18 + bob, COAT); rect(px, 10, 9 + bob, 29, 9 + bob, COAT_LIGHT); rect(px, 9, 17 + bob, 30, 18 + bob, COAT_DARK)
    for i in range(6): rect(px, 28 + i // 2, 5 + bob + i - 1, 32 + i // 3, 5 + bob + i, COAT)  # neck
    rect(px, 31, 2 + bob, 37, 6 + bob, COAT); rect(px, 35, 5 + bob, 38, 7 + bob, COAT_DARK); px[35, 3 + bob] = OUTLINE  # head, muzzle, eye
    rect(px, 31, 0 + bob, 32, 1 + bob, COAT_DARK)  # ear
    for i in range(7): rect(px, 27 + i // 2, 3 + bob + i, 28 + i // 2, 4 + bob + i, MANE)
    rect(px, 6, 10 + bob, 8, 12 + bob, MANE); rect(px, 5, 12 + bob, 7, 19 + bob + (frame % 2), MANE)  # tail
    rect(px, 16, 9 + bob, 23, 11 + bob, SADDLE); rect(px, 19, 12 + bob, 20, 18 + bob, GIRTH)
    return outline(im)

def cannon(toward_viewer):
    """Bronze barrel on a wooden carriage. toward_viewer: muzzle points down-left (from a wall); otherwise up-right (at a wall)."""
    w, h = 40, 30; im = Image.new('RGBA', (w, h)); px = im.load()
    cx, cy = 20, 19
    rect(px, cx - 8, cy + 1, cx + 8, cy + 4, WOOD); rect(px, cx - 8, cy + 4, cx + 8, cy + 5, WOOD_DARK)
    s = -1 if toward_viewer else 1
    def wheels():
        for wx in (cx - 7, cx + 7):
            for dy in range(-4, 5):
                half = [1, 3, 4, 4, 4, 4, 4, 3, 1][dy + 4] // 2 + 1
                rect(px, wx - half, cy + 4 + dy, wx + half, cy + 4 + dy, WOOD_DARK)
            rect(px, wx - 1, cy + 3, wx + 1, cy + 5, IRON)
    if toward_viewer: wheels()  # the muzzle comes forward over the wheels
    for i in range(-3, 15):  # barrel along the 2:1 iso axis
        x = cx + s * i
        y = cy - 2 - round(i / 2) if not toward_viewer else cy - 2 + round(i / 2)
        t = 2 if i > 10 else 3
        rect(px, x, y - t, x, y + 1, BRONZE); px[x, y - t] = BRONZE_LIGHT; px[x, y + 1] = BRONZE_DARK
    mx = cx + s * 14; my = cy - 2 - 7 if not toward_viewer else cy - 2 + 7
    rect(px, mx, my - 4, mx, my + 2, BRONZE_DARK)
    if toward_viewer: rect(px, mx - 1, my - 3, mx - 1, my + 1, OUTLINE); rect(px, mx - 2, my - 3, mx - 2, my + 1, BRONZE_DARK)
    for i in (2, 9): x = cx + s * i; y = cy - 2 - round(i / 2) if not toward_viewer else cy - 2 + round(i / 2); rect(px, x, y - 4, x, y + 2, BRONZE_DARK)  # bands
    if not toward_viewer: wheels()
    return outline(im)

def horse_facing(frame, front):
    """The horse seen head-on (walking towards the viewer) or from behind."""
    im = Image.new('RGBA', (HW, HH)); px = im.load()
    bob = 1 if frame % 2 else 0
    lift = [(0, 0), (2, 0), (0, 0), (0, 2)][frame]
    for x, up in ((15, lift[0]), (23, lift[1])):  # the pair of legs on the far end, darker
        rect(px, x, 19 + bob, x + 1, HFOOT - 2 - up, COAT_DARK)
    rect(px, 14, 8 + bob, 25, 20 + bob, COAT); rect(px, 14, 8 + bob, 15, 20 + bob, COAT_LIGHT); rect(px, 24, 9 + bob, 25, 20 + bob, COAT_DARK)
    rect(px, 15, 7 + bob, 24, 7 + bob, COAT_LIGHT); rect(px, 16, 9 + bob, 23, 11 + bob, SADDLE)
    for x, up in ((16, lift[1]), (22, lift[0])):  # the near pair
        rect(px, x, 20 + bob, x + 1, HFOOT - 1 - up, COAT); rect(px, x, HFOOT - 1 - up, x + 1, HFOOT - 1 - up, HOOF)
    if front:
        rect(px, 17, 12 + bob, 22, 20 + bob, COAT_LIGHT)  # chest
        rect(px, 16, 1 + bob, 23, 10 + bob, COAT); rect(px, 17, 9 + bob, 22, 13 + bob, COAT); rect(px, 18, 11 + bob, 21, 13 + bob, COAT_DARK)  # head, muzzle
        rect(px, 19, 1 + bob, 20, 6 + bob, MANE); px[17, 5 + bob] = OUTLINE; px[22, 5 + bob] = OUTLINE  # forelock, eyes
        rect(px, 15, 0 + bob, 16, 2 + bob, COAT_DARK); rect(px, 23, 0 + bob, 24, 2 + bob, COAT_DARK)  # ears
    else:
        rect(px, 17, 2 + bob, 22, 7 + bob, COAT); rect(px, 19, 1 + bob, 20, 8 + bob, MANE)  # back of the head and mane
        rect(px, 16, 1 + bob, 17, 3 + bob, COAT_DARK); rect(px, 22, 1 + bob, 23, 3 + bob, COAT_DARK)
        rect(px, 16, 12 + bob, 23, 20 + bob, COAT_DARK)  # rump
        rect(px, 19, 11 + bob, 20, 23 + bob + (frame % 2), MANE); rect(px, 18, 14 + bob, 21, 20 + bob, MANE)  # tail
    return outline(im)

# Three rows: side view (facing right, flipped for left), head-on, from behind.
os.makedirs(os.path.join(ROOT, 'units'), exist_ok=True)
strip = Image.new('RGBA', (HW * HFRAMES, HH * 3))
for f in range(HFRAMES):
    strip.paste(horse(f), (f * HW, 0)); strip.paste(horse_facing(f, True), (f * HW, HH)); strip.paste(horse_facing(f, False), (f * HW, HH * 2))
strip.save(os.path.join(ROOT, 'units', 'horse.png'))
json.dump({'horse': {'cell': [HW, HH], 'footY': HFOOT, 'frames': HFRAMES}}, open(os.path.join(ROOT, 'units', 'units.json'), 'w'), indent=1)

manifest_path = os.path.join(ROOT, 'sprites', 'sprites.json'); manifest = json.load(open(manifest_path))
for name, toward in (('cannon_sw', True), ('cannon_ne', False)):
    im = cannon(toward); im.save(os.path.join(ROOT, 'sprites', 'siege', name + '.png'))
    manifest[name] = {'file': f'siege/{name}.png', 'category': 'siege', 'w': im.width, 'h': im.height, 'ax': -20, 'ay': -11, 'fw': 0.8, 'fh': 0.8}
json.dump(manifest, open(manifest_path, 'w'), indent=1)
print('ok')
