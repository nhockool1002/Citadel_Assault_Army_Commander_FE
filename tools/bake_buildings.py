"""Bakes the game's named buildings from the plain house sprites: each gets the things that make it
what it is (a barracks has weapon racks and banners, a storehouse its crates, a stable its horses),
and more of them at each level. Run: python3 tools/bake_buildings.py
Writes public/assets/sprites/buildings/<type>_<level>.png and adds them to sprites.json."""
import json, os
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets')
MANIFEST = os.path.join(ROOT, 'sprites', 'sprites.json')
manifest = json.load(open(MANIFEST))
load = lambda name: Image.open(os.path.join(ROOT, 'sprites', manifest[name]['file'])).convert('RGBA')
INK = (38, 26, 40, 255)
RED, RED_D, GOLD, GOLD_D = (184, 53, 42, 255), (140, 36, 38, 255), (255, 217, 106, 255), (201, 160, 58, 255)
WOOD, WOOD_D, WOOD_L = (122, 84, 51, 255), (90, 61, 44, 255), (190, 143, 82, 255)
STRAW, STRAW_D, IRON, IRON_L = (214, 176, 96, 255), (168, 132, 66, 255), (100, 88, 102, 255), (168, 149, 140, 255)
CLOTH, CLOTH_D, WATER, FIRE, EMBER, SMOKE = (217, 210, 192, 255), (168, 149, 140, 255), (63, 115, 132, 255), (255, 217, 106, 255), (220, 90, 52, 255), (201, 179, 156, 200)
PAD_X, PAD_TOP, PAD_BOTTOM = 48, 70, 40

class Sheet:
    """A building being dressed: the base sprite on a roomier canvas, addressed in tiles from its far corner."""
    def __init__(self, base):
        self.def_ = manifest[base]; src = load(base)
        self.im = Image.new('RGBA', (src.width + PAD_X * 2, src.height + PAD_TOP + PAD_BOTTOM)); self.im.alpha_composite(src, (PAD_X, PAD_TOP))
    def at(self, x, y, z=0):
        """Tile (x, y) at height z px -> pixel on this canvas."""
        return (round((x - y) * 32 - self.def_['ax']) + PAD_X, round((x + y) * 16 - self.def_['ay']) + PAD_TOP - z)
    def layer(self, draw):
        """Draw onto a clear layer, rim it with ink like the rest of the art, and lay it over the building."""
        layer = Image.new('RGBA', self.im.size); draw(layer.load()); px = layer.load(); out = layer.copy(); op = out.load(); w, h = layer.size
        for y in range(h):
            for x in range(w):
                if px[x, y][3]: continue
                if any(0 <= x + a < w and 0 <= y + b < h and px[x + a, y + b][3] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))): op[x, y] = INK
        self.im.alpha_composite(out)
    def paste(self, image, x, y, foot=(0.5, 1.0)):
        """Stand another sprite on tile (x, y): `foot` is where its base is within its own image."""
        p = self.at(x, y); self.im.alpha_composite(image, (round(p[0] - image.width * foot[0]), round(p[1] - image.height * foot[1])))
    def save(self, name):
        box = self.im.getbbox(); out = self.im.crop(box)
        out.save(os.path.join(ROOT, 'sprites', 'buildings', name + '.png'))
        d = self.def_
        manifest[name] = {'file': f'buildings/{name}.png', 'category': 'buildings', 'w': out.width, 'h': out.height, 'ax': d['ax'] - PAD_X + box[0], 'ay': d['ay'] - PAD_TOP + box[1], 'fw': d['fw'], 'fh': d['fh']}

def rect(px, x0, y0, x1, y1, c):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1): px[x, y] = c

# ----- small props, each drawn with its base at (x, y) -----
def banner(px, x, y, cloth=RED, tall=34):
    rect(px, x, y - tall, x, y, WOOD_D); rect(px, x - 1, y - tall - 1, x + 1, y - tall - 1, GOLD)
    for i in range(14):
        w = 9 if i < 10 else 9 - (i - 9) * 2
        rect(px, x + 1, y - tall + 1 + i, x + max(1, w), y - tall + 1 + i, cloth if i % 5 else RED_D)
    rect(px, x + 4, y - tall + 5, x + 5, y - tall + 6, GOLD)
def weapon_rack(px, x, y):
    rect(px, x - 9, y - 11, x - 8, y, WOOD_D); rect(px, x + 8, y - 11, x + 9, y, WOOD_D); rect(px, x - 9, y - 9, x + 9, y - 8, WOOD)
    for i, dx in enumerate((-6, -2, 2, 6)):
        rect(px, x + dx, y - 22, x + dx, y - 1, WOOD_L); rect(px, x + dx - 1, y - 25, x + dx + 1, y - 23, IRON_L); px[x + dx, y - 26] = CLOTH
def dummy(px, x, y):
    rect(px, x, y - 18, x + 1, y, WOOD_D); rect(px, x - 6, y - 14, x + 7, y - 13, WOOD_D)
    rect(px, x - 3, y - 16, x + 4, y - 7, STRAW); rect(px, x - 3, y - 11, x + 4, y - 11, STRAW_D); rect(px, x - 2, y - 22, x + 3, y - 17, STRAW); rect(px, x - 2, y - 19, x + 3, y - 19, STRAW_D)
def target(px, x, y):
    for dx, dy in ((-6, 0), (6, 0)): 
        for i in range(10): px[x + dx - (dx // 6) * (i // 3), y - i] = WOOD_D
    for r, c in ((7, CLOTH), (5, RED), (3, CLOTH), (1, RED)):
        for yy in range(-r, r + 1):
            for xx in range(-r, r + 1):
                if xx * xx + yy * yy <= r * r + 1: px[x + xx, y - 14 + yy] = c
def drum(px, x, y):
    rect(px, x - 5, y - 4, x - 4, y, WOOD_D); rect(px, x + 4, y - 4, x + 5, y, WOOD_D)
    rect(px, x - 6, y - 13, x + 6, y - 4, RED); rect(px, x - 6, y - 12, x + 6, y - 11, GOLD_D); rect(px, x - 6, y - 6, x + 6, y - 5, GOLD_D); rect(px, x - 5, y - 15, x + 5, y - 14, CLOTH)
def brazier(px, x, y):
    rect(px, x - 1, y - 6, x + 1, y, IRON); rect(px, x - 5, y - 9, x + 5, y - 6, IRON)
    rect(px, x - 3, y - 13, x + 3, y - 10, EMBER); rect(px, x - 2, y - 16, x + 1, y - 13, FIRE); rect(px, x, y - 18, x, y - 16, FIRE)
def hay(px, x, y, stack=1):
    for i in range(stack):
        b = y - i * 8; rect(px, x - 7 + i * 2, b - 8, x + 7 - i * 2, b, STRAW)
        rect(px, x - 7 + i * 2, b - 5, x + 7 - i * 2, b - 5, STRAW_D); rect(px, x - 2, b - 8, x - 2, b, STRAW_D); rect(px, x + 3, b - 8, x + 3, b, STRAW_D)
def trough(px, x, y):
    rect(px, x - 10, y - 5, x + 10, y, WOOD); rect(px, x - 10, y - 1, x + 10, y, WOOD_D); rect(px, x - 8, y - 5, x + 8, y - 4, WATER)
def sack(px, x, y):
    rect(px, x - 4, y - 7, x + 4, y, CLOTH); rect(px, x - 3, y - 9, x + 3, y - 8, CLOTH); rect(px, x - 1, y - 11, x + 1, y - 10, CLOTH_D); rect(px, x - 4, y - 1, x + 4, y, CLOTH_D)
def anvil(px, x, y):
    rect(px, x - 3, y - 4, x + 3, y, WOOD_D); rect(px, x - 2, y - 7, x + 2, y - 5, IRON); rect(px, x - 6, y - 10, x + 5, y - 8, IRON); rect(px, x - 8, y - 10, x - 6, y - 9, IRON_L); rect(px, x - 6, y - 10, x + 5, y - 10, IRON_L)
def timber(px, x, y):
    for row, n in enumerate((4, 3, 2)):
        for i in range(n):
            cx = x - (n - 1) * 3 + i * 6; cy = y - row * 5
            rect(px, cx - 2, cy - 4, cx + 2, cy, WOOD); rect(px, cx - 1, cy - 3, cx + 1, cy - 1, WOOD_L); px[cx, cy - 2] = WOOD_D
def wheel(px, x, y, r=8):
    for yy in range(-r, r + 1):
        for xx in range(-r, r + 1):
            d = xx * xx + yy * yy
            if r * r - 2 * r <= d <= r * r + 1 or abs(xx) == 0 or abs(yy) == 0 or abs(xx) == abs(yy): 
                if d <= r * r + 1: px[x + xx, y - r + yy] = WOOD_D if d < r * r - 2 * r else WOOD
    rect(px, x - 1, y - r - 1, x + 1, y - r + 1, IRON)
def chimney(px, x, y, lit=True):
    rect(px, x - 4, y - 16, x + 4, y, (140, 72, 58, 255)); rect(px, x - 4, y - 12, x + 4, y - 12, RED_D); rect(px, x - 4, y - 6, x + 4, y - 6, RED_D); rect(px, x - 5, y - 18, x + 5, y - 17, IRON)
    if lit:
        rect(px, x - 2, y - 20, x + 2, y - 19, EMBER)
        for i, (dx, r) in enumerate(((1, 3), (3, 4), (6, 5))):
            for yy in range(-r, r + 1):
                for xx in range(-r, r + 1):
                    if xx * xx + yy * yy <= r * r: px[x + dx + xx, y - 27 - i * 9 + yy] = SMOKE
def lantern(px, x, y):
    rect(px, x, y - 7, x, y - 6, WOOD_D); rect(px, x - 2, y - 5, x + 2, y, RED); rect(px, x - 2, y - 5, x + 2, y - 5, GOLD); rect(px, x - 1, y + 1, x + 1, y + 1, GOLD)
def plaque(px, x, y):
    rect(px, x - 9, y - 6, x + 9, y, WOOD_D); rect(px, x - 8, y - 5, x + 8, y - 1, GOLD_D); rect(px, x - 6, y - 4, x + 6, y - 2, GOLD)
def pot(px, x, y):
    rect(px, x - 2, y - 3, x + 2, y, (140, 72, 58, 255)); rect(px, x - 3, y - 7, x + 3, y - 4, (95, 111, 56, 255)); px[x - 1, y - 8] = (242, 184, 188, 255); px[x + 2, y - 6] = (242, 184, 188, 255)

crate, barrel, cart = load('crate'), load('barrel'), load('cart')
horse = Image.open(os.path.join(ROOT, 'units', 'horse.png')).convert('RGBA').crop((0, 0, 40, 30))
cannon = load('cannon_sw')

ROOF = {(0x6e,0x5a,0x58), (0x52,0x43,0x4c), (0x8c,0x74,0x66), (0x3a,0x30,0x40), (0x3b,0x2a,0x3a), (0x8a,0x6a,0x5a), (0x4a,0x3f,0x4f), (0x5c,0x46,0x36)}
# Glazed tiles for the hall: the plain roof colours, re-fired in deep blue-green.
GLAZE = {(0x8c,0x74,0x66): (0x58,0x7a,0x78), (0x8a,0x6a,0x5a): (0x4a,0x68,0x68), (0x6e,0x5a,0x58): (0x45,0x60,0x6a), (0x52,0x43,0x4c): (0x34,0x48,0x5a), (0x4a,0x3f,0x4f): (0x2c,0x3c,0x4c), (0x5c,0x46,0x36): (0x3a,0x50,0x58)}
STONE, STONE_L, STONE_D = (168, 149, 140, 255), (217, 214, 204, 255), (100, 88, 102, 255)

def glaze(image):
    """Re-tile the roof (everything from the top of each column down to the eave) and edge the eave in gold."""
    px = image.load(); w, h = image.size
    for x in range(w):
        y = 0
        while y < h and not px[x, y][3]: y += 1
        top = y
        while y < h and px[x, y][3] and px[x, y][:3] in ROOF: y += 1
        if y - top < 3: continue
        for yy in range(top, y):
            c = GLAZE.get(px[x, yy][:3])
            if c: px[x, yy] = c + (255,)
        px[x, y - 1] = GOLD_D; px[x, y - 2] = GOLD; px[x, y - 3] = GOLD
        px[x, top] = INK
    return image

def tier(sheet, scale, lift):
    """An upper storey for the hall: the building again, smaller, sitting on the roof with its base cut to the roof's lines."""
    d = sheet.def_; src = glaze(load('teahouse')); small = src.resize((round(src.width * scale), round(src.height * scale)), Image.NEAREST)
    apex = sheet.at(d['fw'] / 2, d['fh'] / 2)  # centre of the footprint on the ground
    cx = apex[0]; base_y = apex[1] - lift       # where the small building's front corner would stand
    left = cx - small.width // 2 - 2; top = base_y - round(small.height * 0.93)
    px = small.load()
    for y in range(small.height):
        for x in range(small.width):
            # keep the roof and a short band of wall; below that, follow the 2:1 lines of the roof it sits on
            limit = small.height * 0.62 - abs(x - small.width / 2) * 0.5 + small.width * 0.12
            if y > limit: px[x, y] = (0, 0, 0, 0)
    sheet.im.alpha_composite(small, (left, top))
    return (cx, top)

def hall(level, name='leader_hall', walls=None):
    """The seat of the city's ruler: glazed roof edged in gold, red pillars, a stone terrace with steps, plaque and lanterns."""
    s = Sheet('teahouse'); fw, fh = 4, 4.1
    base = Image.new('RGBA', s.im.size); base.alpha_composite(glaze(load('teahouse')), (PAD_X, PAD_TOP)); s.im = base
    px = s.im.load(); w, h = s.im.size
    # Stone terrace: the foot of both walls becomes dressed stone, standing a little proud of the wall
    bottoms = {}
    for x in range(w):
        ys = [y for y in range(h) if px[x, y][3]]
        if ys: bottoms[x] = max(ys)
    roofish = ROOF | set(GLAZE.values()) | {GOLD[:3], GOLD_D[:3], INK[:3]}
    walled = {x for x, yb in bottoms.items() if px[x, yb - 2][:3] not in roofish and px[x, yb - 6][:3] not in roofish}
    for x, yb in bottoms.items():
        if x not in walled: continue
        for y in range(yb - 9, yb + 1): px[x, y] = STONE
        px[x, yb - 9] = STONE_L; px[x, yb - 8] = STONE_L; px[x, yb - 4] = STONE_D if x % 12 < 1 else STONE; px[x, yb] = INK
        if x % 12 == 0:
            for y in range(yb - 7, yb): px[x, y] = STONE_D
        for y in range(yb + 1, yb + 4): px[x, y] = STONE_D if y < yb + 3 else INK  # the terrace edge below
    # Door on the left face: find it, widen it into double doors with gold studs
    tall = [x for x in range(w) if sum(1 for y in range(h // 2, h) if px[x, y][:3] == (0x9c, 0x6f, 0x3e)) >= 18]
    dx0, dx1 = min(tall), max(tall); dy0 = min(y for y in range(h // 2, h) if px[dx0, y][:3] == (0x9c, 0x6f, 0x3e))
    print('door', dx0, dx1, dy0)
    for x in range(dx0 - 5, dx1 + 6):
        foot = bottoms[x] - 9; head = dy0 - 9 + round((x - dx0) * 0.5)
        for y in range(head, foot): px[x, y] = RED_D if x not in (dx0 - 5, dx1 + 5, (dx0 + dx1) // 2) else INK
        px[x, head] = GOLD; px[x, head - 1] = GOLD_D
        if (x - dx0) % 5 == 2:
            for y in range(head + 6, foot - 3, 8): px[x, y] = GOLD; px[x, y + 1] = GOLD_D
    for dxr in (-2, 2):  # ring handles
        x = (dx0 + dx1) // 2 + dxr; y = bottoms[x] - 26
        for a, b in ((0, 0), (0, 1), (0, 2), (-1 if dxr < 0 else 1, 1)): px[x + a, y + b] = GOLD
    def deco(q):
        # Steps down from the door, following the slope of the wall
        for i in range(3):
            for x in range(dx0 - 8 - i * 2, dx1 + 9 - i * 2):
                if x + i * 2 not in walled: continue
                y = bottoms[x + i * 2] + 1 + i * 3 - i
                q[x - i * 3, y] = STONE_L; q[x - i * 3, y + 1] = STONE; q[x - i * 3, y + 2] = STONE_D
        # Pillars at the three corners and either side of the door
        def pillar(tile_x, tile_y, shift=0):
            x, yb = s.at(tile_x, tile_y); x += shift
            top = yb - 58
            rect(q, x - 2, top, x + 2, yb - 10, RED_D); rect(q, x - 2, top, x - 2, yb - 10, RED); rect(q, x + 2, top, x + 2, yb - 10, (0x5c, 0x1a, 0x22, 255))
            rect(q, x - 3, top - 2, x + 3, top, GOLD); rect(q, x - 3, top + 1, x + 3, top + 1, GOLD_D); rect(q, x - 3, yb - 12, x + 3, yb - 10, GOLD_D)
        pillar(fw, fh); pillar(0, fh, 4); pillar(fw, 0, -4); pillar(fw * 0.25, fh); pillar(fw * 0.75, fh); pillar(fw, fh * 0.33); pillar(fw, fh * 0.67)
        # The name board over the door, and lanterns
        bx, by = (dx0 + dx1) // 2, dy0 - 16 + round(((dx0 + dx1) // 2 - dx0) * 0.5)
        rect(q, bx - 13, by - 9, bx + 13, by, INK); rect(q, bx - 12, by - 8, bx + 12, by - 1, (31, 39, 64, 255)); rect(q, bx - 12, by - 8, bx + 12, by - 8, GOLD); rect(q, bx - 12, by - 1, bx + 12, by - 1, GOLD)
        for i in range(-8, 9, 4): rect(q, bx + i, by - 6, bx + i + 1, by - 3, GOLD)
        lantern(q, dx0 - 12, bottoms[dx0 - 12] - 36); lantern(q, dx1 + 12, bottoms[dx1 + 12] - 36)
        if level >= 2:
            banner(q, *s.at(fw + 0.15, fh + 0.5), tall=40); banner(q, *s.at(-0.1, fh + 0.75), tall=40)
        if level >= 3:
            banner(q, *s.at(fw + 0.15, 0.3), cloth=GOLD_D, tall=44); banner(q, *s.at(fw * 0.5, fh + 0.8), cloth=GOLD_D, tall=44)
            brazier(q, *s.at(fw + 0.5, fh * 0.35)); brazier(q, *s.at(fw + 0.5, fh * 0.72))
    s.layer(deco)
    peak = None
    if level >= 2: peak = tier(s, 0.56, 108)
    if level >= 3: peak = tier(s, 0.34, 168)
    # A gold finial on the very top
    px = s.im.load(); cx = s.at(fw / 2, fh / 2)[0]
    top = min(y for y in range(h) if px[cx, y][3])
    def finial(q):
        rect(q, cx - 1, top - 12, cx + 1, top - 1, GOLD); rect(q, cx - 3, top - 8, cx + 3, top - 5, GOLD); rect(q, cx - 3, top - 5, cx + 3, top - 5, GOLD_D); rect(q, cx, top - 16, cx, top - 12, GOLD); rect(q, cx - 2, top - 2, cx + 2, top - 1, GOLD_D)
    s.layer(finial)
    floor = s.at(fw, fh)[1] + 24  # nothing belongs below the terrace and its steps
    s.im.paste((0, 0, 0, 0), (0, floor, w, h))
    if walls:  # another regime, another colour of wall
        q = s.im.load()
        for y in range(h):
            for x in range(w):
                c = walls.get(q[x, y][:3])
                if c and q[x, y][3]: q[x, y] = c + (255,)
    s.save(f'{name}_{level}')

def barracks(level):
    s = Sheet('barn'); fw, fh = 7.4, 3.8
    def deco(px):
        weapon_rack(px, *s.at(1.2, fh + 0.12)); dummy(px, *s.at(2.6, fh + 0.15)); banner(px, *s.at(fw + 0.3, fh - 0.1))
        if level >= 2:
            weapon_rack(px, *s.at(5.6, fh + 0.12)); target(px, *s.at(6.9, fh + 0.15)); drum(px, *s.at(fw + 0.3, 1.2)); banner(px, *s.at(0.1, fh + 0.15))
        if level >= 3:
            dummy(px, *s.at(4.4, fh + 0.15)); brazier(px, *s.at(fw + 0.35, 2.4)); brazier(px, *s.at(3.6, fh + 0.18)); banner(px, *s.at(fw + 0.3, 0.3), cloth=GOLD_D, tall=40)
    s.layer(deco); s.save(f'barracks_{level}')

def storehouse(level):
    s = Sheet('house_wood_b'); fw, fh = 5.4, 3.2
    spots = [(0.7, 3.75, crate), (1.3, 3.7, barrel), (2.0, 3.8, crate)]
    if level >= 2: spots += [(2.6, 3.72, barrel), (3.0, 3.85, barrel), (0.3, 3.55, crate), (5.75, 1.0, crate), (5.75, 1.7, barrel)]
    if level >= 3: spots += [(5.8, 2.5, crate), (1.05, 3.45, crate), (2.3, 3.5, crate)]
    for x, y, image in sorted(spots, key=lambda q: q[0] + q[1]): s.paste(image, x, y, (0.5, 0.92))
    if level >= 3: s.paste(crate, 0.72, 3.74 - 0.0, (0.5, 1.55)); s.paste(crate, 2.02, 3.79, (0.5, 1.55))  # a second layer
    if level >= 2: s.paste(cart, 4.2, 3.85, (0.45, 0.85))
    def deco(px):
        sack(px, *s.at(3.5, 3.5)); sack(px, *s.at(3.75, 3.62))
        if level >= 2: sack(px, *s.at(5.7, 0.45)); lantern(px, *s.at(fw, fh * 0.62, 30))
        if level >= 3: sack(px, *s.at(3.62, 3.56, 7)); sack(px, *s.at(5.8, 3.0)); timber(px, *s.at(5.0, 3.85))
    s.layer(deco); s.save(f'storehouse_{level}')

def stable(level):
    s = Sheet('house_stable'); fw, fh = 4.5, 3.1
    def deco(px):
        hay(px, *s.at(0.6, 3.75), stack=1 if level < 3 else 2); trough(px, *s.at(3.5, 3.8))
        if level >= 2: hay(px, *s.at(1.25, 3.85)); hay(px, *s.at(4.85, 0.6), stack=2)
        if level >= 3: hay(px, *s.at(4.85, 2.6)); wheel(px, *s.at(4.75, 3.3), r=6)
    s.layer(deco)
    s.paste(horse, 2.3, 3.72, (0.5, 0.9))
    if level >= 2: s.paste(horse.transpose(Image.FLIP_LEFT_RIGHT), 4.9, 1.6, (0.5, 0.9))
    if level >= 3: s.paste(horse, 1.45, 3.5, (0.5, 0.9))
    s.save(f'stable_{level}')

def workshop(level):
    s = Sheet('house_shop'); fw, fh = 4.4, 3.1
    def deco(px):
        chimney(px, *s.at(1.1, 1.0, 74), lit=True); anvil(px, *s.at(2.6, 3.7)); timber(px, *s.at(0.8, 3.8))
        if level >= 2: wheel(px, *s.at(3.8, 3.85)); timber(px, *s.at(4.85, 0.7)); brazier(px, *s.at(3.2, 3.55))
        if level >= 3: wheel(px, *s.at(4.9, 2.3)); chimney(px, *s.at(3.0, 0.9, 80)); weapon_rack(px, *s.at(1.7, 3.6))
    s.layer(deco)
    if level >= 2: s.paste(cannon, 4.85, 1.5, (0.5, 0.86))
    if level >= 3: s.paste(cannon, 4.2, 3.7, (0.5, 0.86))
    s.save(f'workshop_{level}')

def house(name, base, level):
    """Houses keep their own shapes; higher levels gain a lantern by the door and flowers."""
    s = Sheet(base); d = s.def_
    def deco(px):
        if level >= 2: lantern(px, *s.at(d['fw'], d['fh'] * 0.5, 30))
        if level >= 3: pot(px, *s.at(d['fw'] + 0.12, d['fh'] * 0.25)); pot(px, *s.at(d['fw'] + 0.12, d['fh'] * 0.8)); pot(px, *s.at(d['fw'] * 0.3, d['fh'] + 0.12))
    s.layer(deco); s.save(name)

# One hall for each power: the roof tiles and the walls say whose it is.
BASE_GLAZE = dict(GLAZE)
POWERS = {
    'trieu_dinh': ({(0x8c,0x74,0x66): (0xe8,0xb8,0x4a), (0x8a,0x6a,0x5a): (0xd0,0x9c,0x38), (0x6e,0x5a,0x58): (0xc0,0x8a,0x30), (0x52,0x43,0x4c): (0x96,0x66,0x28), (0x4a,0x3f,0x4f): (0x7a,0x52,0x24), (0x5c,0x46,0x36): (0xa8,0x78,0x2c)}, None),
    'thuong_hoi': (BASE_GLAZE, {(0x8c,0x24,0x26): (0xd9,0xd0,0xb8), (0xb8,0x35,0x2a): (0xf0,0xe8,0xd0), (0x5c,0x1a,0x22): (0xa8,0x9c,0x88)}),
    'nghia_quan': ({(0x8c,0x74,0x66): (0xc8,0xa8,0x5c), (0x8a,0x6a,0x5a): (0xb4,0x94,0x50), (0x6e,0x5a,0x58): (0xa0,0x80,0x44), (0x52,0x43,0x4c): (0x7c,0x62,0x38), (0x4a,0x3f,0x4f): (0x66,0x50,0x30), (0x5c,0x46,0x36): (0x8c,0x70,0x3c)}, {(0x8c,0x24,0x26): (0x7a,0x54,0x33), (0xb8,0x35,0x2a): (0x9c,0x6f,0x3e), (0x5c,0x1a,0x22): (0x5a,0x3d,0x2c)}),
    'quan_phiet': ({(0x8c,0x74,0x66): (0x4a,0x44,0x54), (0x8a,0x6a,0x5a): (0x40,0x3a,0x4a), (0x6e,0x5a,0x58): (0x38,0x32,0x42), (0x52,0x43,0x4c): (0x2a,0x24,0x34), (0x4a,0x3f,0x4f): (0x22,0x1c,0x2c), (0x5c,0x46,0x36): (0x30,0x2a,0x3a)}, {(0x8c,0x24,0x26): (0x5c,0x1a,0x22), (0xb8,0x35,0x2a): (0x8c,0x24,0x26), (0x5c,0x1a,0x22): (0x3a,0x10,0x18)}),
}
for power, (tiles, walls) in POWERS.items():
    GLAZE.clear(); GLAZE.update(tiles)
    for level in (1, 2, 3): hall(level, f'hall_{power}', walls)
GLAZE.clear(); GLAZE.update(BASE_GLAZE)
for level in (1, 2, 3):
    hall(level); barracks(level); storehouse(level); stable(level); workshop(level)
HOUSES = {1: ['cottage_a', 'cottage_b', 'cottage_c'], 2: ['house_wood_a', 'cottage_d'], 3: ['house_plaster_a', 'house_plaster_c']}
for level, bases in HOUSES.items():
    for i, base in enumerate(bases): house(f'house_{level}_{"abc"[i]}', base, level)
json.dump(manifest, open(MANIFEST, 'w'), indent=1)
print('ok')
