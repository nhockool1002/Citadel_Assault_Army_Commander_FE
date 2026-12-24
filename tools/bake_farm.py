"""Draws the farm pixel art by code: animals (2 walk frames each, facing right) and crops (3 growth stages).
Usage: python3 bake_farm.py <out_dir>   (needs Pillow)"""
import json, sys
from PIL import Image, ImageDraw

OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
K = (26, 20, 32, 255)
def c(h): h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4)) + (255,)
W, H, FOOT = 34, 24, 22

def outline(im):
    px = im.load(); out = im.copy(); op = out.load()
    for y in range(im.height):
        for x in range(im.width):
            if px[x, y][3]: continue
            for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
                X, Y = x+dx, y+dy
                if 0 <= X < im.width and 0 <= Y < im.height and px[X, Y][3]: op[x, y] = K; break
    return out

def legs(d, xs, top, col, frame, step=1):
    for i, x in enumerate(xs):
        lift = 1 if (i + frame) % 2 else 0
        shift = step if (i + frame) % 2 else 0
        d.rectangle([x + shift, top, x + shift + 1, FOOT - 1 - lift], fill=col)

def chicken(d, f, body='#be8f52', wing='#9c6f3e'):
    legs(d, [14, 17], 18, c('#f08a2c'), f, 0)
    d.polygon([(8, 11), (11, 13), (11, 17)], fill=c(wing))                 # tail
    d.ellipse([10, 11, 20, 19], fill=c(body)); d.ellipse([12, 13, 17, 17], fill=c(wing))
    d.ellipse([17, 7, 22, 12], fill=c(body)); d.rectangle([18, 5, 20, 6], fill=c('#b8352a')); d.point((21, 6), fill=c('#b8352a'))
    d.rectangle([23, 9, 24, 10], fill=c('#f7b23e')); d.point((20, 9), fill=K); d.point((22, 12), fill=c('#b8352a'))

def duck(d, f):
    legs(d, [14, 17], 19, c('#f08a2c'), f, 0)
    d.ellipse([8, 12, 21, 20], fill=c('#f4efe2')); d.polygon([(7, 13), (10, 12), (10, 16)], fill=c('#f4efe2'))
    d.ellipse([11, 14, 17, 18], fill=c('#d9d6cc'))
    d.rectangle([19, 9, 21, 14], fill=c('#f4efe2')); d.ellipse([18, 6, 23, 11], fill=c('#f4efe2'))
    d.rectangle([24, 9, 26, 10], fill=c('#f08a2c')); d.point((21, 8), fill=K)

def goose(d, f):
    legs(d, [13, 17], 19, c('#f08a2c'), f, 0)
    d.ellipse([6, 11, 21, 20], fill=c('#f4efe2')); d.polygon([(5, 12), (9, 11), (9, 16)], fill=c('#d9d6cc'))
    d.ellipse([9, 13, 16, 18], fill=c('#d9d6cc'))
    d.rectangle([19, 5, 21, 14], fill=c('#f4efe2')); d.ellipse([18, 2, 23, 7], fill=c('#f4efe2'))
    d.rectangle([24, 4, 26, 5], fill=c('#f08a2c')); d.point((22, 3), fill=c('#f08a2c')); d.point((21, 4), fill=K)

def pig(d, f):
    legs(d, [9, 12, 19, 22], 18, c('#d68494'), f)
    d.ellipse([5, 9, 25, 19], fill=c('#f2b8bc')); d.ellipse([8, 15, 22, 19], fill=c('#d68494'))
    d.ellipse([20, 8, 28, 16], fill=c('#f2b8bc')); d.rectangle([27, 11, 29, 14], fill=c('#d68494')); d.point((29, 12), fill=K)
    d.polygon([(21, 8), (23, 5), (24, 9)], fill=c('#d68494')); d.point((25, 11), fill=K)
    d.point((4, 12), fill=c('#d68494')); d.point((3, 11), fill=c('#d68494')); d.point((4, 10), fill=c('#d68494'))

def goat(d, f):
    legs(d, [9, 12, 19, 22], 16, c('#d9d6cc'), f)
    d.ellipse([6, 8, 24, 17], fill=c('#f4efe2')); d.ellipse([8, 13, 20, 17], fill=c('#d9d6cc'))
    d.rectangle([21, 6, 23, 11], fill=c('#f4efe2')); d.ellipse([21, 3, 28, 9], fill=c('#f4efe2'))
    d.line([(22, 3), (20, 0)], fill=c('#86767a')); d.line([(24, 3), (23, 0)], fill=c('#86767a'))
    d.point((26, 5), fill=K); d.rectangle([26, 9, 27, 12], fill=c('#d9d6cc')); d.point((28, 7), fill=c('#d68494'))
    d.rectangle([4, 9, 5, 11], fill=c('#f4efe2'))

def cow(d, f, body='#be8f52', shade='#9c6f3e', horn='#f4efe2'):
    legs(d, [6, 9, 20, 23], 15, c(shade), f)
    d.rectangle([4, 6, 25, 15], fill=c(body)); d.ellipse([3, 5, 9, 12], fill=c(body)); d.rectangle([5, 13, 24, 16], fill=c(shade))
    d.rectangle([13, 16, 16, 17], fill=c('#f2b8bc'))                        # udder
    d.rectangle([23, 4, 30, 11], fill=c(body)); d.rectangle([28, 9, 31, 12], fill=c('#f2b8bc')); d.point((30, 10), fill=K)
    d.point((27, 6), fill=K); d.rectangle([22, 2, 23, 4], fill=c(horn)); d.rectangle([27, 1, 28, 3], fill=c(horn))
    d.rectangle([2, 7, 2, 14], fill=c(shade)); d.point((2, 15), fill=K)       # tail

def buffalo(d, f):
    legs(d, [6, 9, 20, 23], 15, c('#3b2a3a'), f)
    d.rectangle([4, 5, 25, 15], fill=c('#645866')); d.ellipse([3, 4, 9, 12], fill=c('#645866')); d.rectangle([5, 12, 24, 16], fill=c('#4a3f4f'))
    d.rectangle([23, 5, 30, 12], fill=c('#645866')); d.rectangle([28, 9, 31, 12], fill=c('#4a3f4f')); d.point((30, 10), fill=K)
    d.point((27, 7), fill=K)
    d.line([(24, 5), (21, 3), (19, 4)], fill=c('#d9d6cc')); d.line([(28, 4), (30, 1), (31, 2)], fill=c('#d9d6cc'))
    d.rectangle([2, 6, 2, 13], fill=c('#4a3f4f'))

ANIMALS = [('chicken', chicken), ('duck', duck), ('goose', goose), ('pig', pig), ('goat', goat), ('cow', cow), ('buffalo', buffalo)]
atlas = Image.new('RGBA', (W * 2, H * len(ANIMALS)), (0, 0, 0, 0))
for row, (name, fn) in enumerate(ANIMALS):
    for f in (0, 1):
        im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); fn(ImageDraw.Draw(im), f)
        atlas.alpha_composite(outline(im), (f * W, row * H))
atlas.save(f'{OUT}/animals.png')

# Crops: 16×16, three stages (sprout, growing, ripe), roots at y=14
CW = 16
def rice(d, s):
    for x in (3, 6, 9, 12):
        h = (3, 6, 8)[s]; d.line([(x, 14), (x, 14 - h)], fill=c('#8fb552' if s < 2 else '#b3ac55'))
        if s: d.point((x - 1, 14 - h + 2), fill=c('#5f8f3f')); d.point((x + 1, 14 - h + 3), fill=c('#5f8f3f'))
        if s == 2: d.line([(x, 14 - h), (x + 1, 14 - h + 2)], fill=c('#ffd96a'))
def corn(d, s):
    for x in (4, 11):
        h = (3, 7, 10)[s]; d.line([(x, 14), (x, 14 - h)], fill=c('#5f8f3f'))
        if s: d.line([(x, 14 - h + 3), (x - 2, 14 - h + 1)], fill=c('#8fb552')); d.line([(x, 14 - h + 4), (x + 2, 14 - h + 2)], fill=c('#8fb552'))
        if s == 2: d.rectangle([x + 1, 14 - h + 4, x + 2, 14 - h + 7], fill=c('#ffd96a')); d.point((x + 1, 14 - h + 3), fill=c('#f4efe2'))
def cabbage(d, s):
    for x in (4, 11):
        r = (1, 2, 3)[s]; d.ellipse([x - r, 13 - 2 * r, x + r, 13], fill=c('#5f8f3f'))
        if s: d.ellipse([x - r + 1, 13 - 2 * r + 1, x + r - 1, 12], fill=c('#8fb552'))
        if s == 2: d.point((x, 9), fill=c('#f4efe2'))
def sweet_potato(d, s):
    for x in (3, 8, 13):
        d.point((x, 13), fill=c('#5f8f3f'))
        if s: d.line([(x - 1, 12), (x + 1, 12)], fill=c('#8fb552')); d.point((x, 11), fill=c('#8fb552'))
        if s == 2: d.line([(x - 2, 11), (x + 2, 11)], fill=c('#5f8f3f')); d.rectangle([x - 1, 13, x, 14], fill=c('#a8566a'))
CROPS = [('rice', rice), ('corn', corn), ('cabbage', cabbage), ('sweet_potato', sweet_potato)]
crops = Image.new('RGBA', (CW * 3, CW * len(CROPS)), (0, 0, 0, 0))
for row, (name, fn) in enumerate(CROPS):
    for s in range(3):
        im = Image.new('RGBA', (CW, CW), (0, 0, 0, 0)); fn(ImageDraw.Draw(im), s)
        crops.alpha_composite(outline(im) if s else im, (s * CW, row * CW))
crops.save(f'{OUT}/crops.png')
json.dump({'animals': {'cell': [W, H], 'footY': FOOT, 'frames': 2, 'rows': [n for n, _ in ANIMALS]},
           'crops': {'cell': [CW, CW], 'rootY': 14, 'stages': 3, 'rows': [n for n, _ in CROPS]}}, open(f'{OUT}/farm.json', 'w'), indent=1)
pv = Image.new('RGBA', (atlas.width + crops.width + 12, max(atlas.height, crops.height) + 8), (102, 121, 58, 255))
pv.alpha_composite(atlas, (4, 4)); pv.alpha_composite(crops, (atlas.width + 8, 4))
pv.resize((pv.width * 5, pv.height * 5), Image.NEAREST).save(f'{OUT}/../../../tools/farm_preview.png') if False else None
