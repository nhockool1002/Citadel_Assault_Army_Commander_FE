# Pictures for the 300 national troops: the common soldier, dressed and armed from each row of troops_src.
import json, sys, time, numpy as np
from PIL import Image
from build_all import soldier, box, cyl, prism, render, TEAM, DARK, WHITE, STEEL, SKIN, GUN, GLASS, BOOT
from troops_src import rows, PAL
WOODK, BLACK = (150, 96, 60), (34, 36, 40)

def hat_of(h, c):
    if h == 'beret': return prism(0.0, 0.014, 0.456, 0.072, 0.03, c, 10, 1, 0.2) + prism(0.0, 0, 0.452, 0.058, 0.012, BLACK, 10) + box(0.05, 0.03, 0.468, 0.012, 0.024, 0.024, (220, 190, 80))   # worn full and pulled to one side, with a cap badge
    if h == 'kepi': return prism(0, 0, 0.462, 0.05, 0.046, c, 10) + box(0.05, 0, 0.462, 0.05, 0.07, 0.008, BLACK) + prism(0, 0, 0.462, 0.052, 0.01, BLACK, 10)
    if h == 'bearskin': return prism(0, 0, 0.455, 0.064, 0.13, c, 10, 1, 0.18) + box(0.03, 0, 0.44, 0.05, 0.1, 0.012, (200, 170, 70))
    if h == 'slouch': return prism(0, 0, 0.46, 0.1, 0.008, c, 12) + prism(0, 0, 0.468, 0.054, 0.036, c, 10, 1, 0.12) + box(0, 0.085, 0.47, 0.1, 0.012, 0.045, c) + prism(0, 0, 0.468, 0.056, 0.008, (60, 50, 40), 10)
    if h == 'plume': return prism(0, 0, 0.462, 0.066, 0.03, (86, 98, 66), 10, 1, 0.12) + prism(0, 0, 0.492, 0.058, 0.022, (86, 98, 66), 10, 1, 0.5) + sum((cyl((0, -0.05, 0.5), (-0.03 - i * 0.02, -0.11 - i * 0.008, 0.46 - i * 0.012), 0.014, c, 4) for i in range(4)), [])
    if h == 'alpine': return prism(0, 0, 0.46, 0.082, 0.008, c, 12) + prism(0, 0, 0.468, 0.052, 0.04, c, 10, 1, 0.2) + cyl((-0.01, 0.05, 0.49), (-0.05, 0.06, 0.63), 0.007, BLACK, 4)
    if h == 'ushanka': return prism(0, 0, 0.452, 0.068, 0.05, c, 10, 1, 0.1) + box(0, 0.062, 0.42, 0.06, 0.02, 0.05, c) + box(0, -0.062, 0.42, 0.06, 0.02, 0.05, c) + box(0.055, 0, 0.475, 0.02, 0.05, 0.02, tuple(max(0, v - 30) for v in c))
    if h == 'balaclava': return prism(0.004, 0, 0.405, 0.057, 0.09, c, 10) + box(0.05, 0, 0.455, 0.012, 0.07, 0.014, SKIN)
    if h == 'mask': return prism(0.004, 0, 0.405, 0.058, 0.092, c, 10) + box(0.052, 0, 0.45, 0.02, 0.085, 0.034, (70, 170, 200)) + cyl((0.05, 0.03, 0.42), (0.0, 0.07, 0.52), 0.008, (240, 200, 60), 4)
    if h == 'shemagh': return prism(0, 0, 0.45, 0.066, 0.046, c, 10, 1, 0.3) + box(-0.04, 0, 0.36, 0.05, 0.13, 0.1, c, 0.2) + prism(0, 0, 0.482, 0.056, 0.008, BLACK, 10)
    if h == 'peaked': return prism(0, 0, 0.462, 0.05, 0.02, c, 10) + prism(0, 0, 0.482, 0.068, 0.016, c, 12, 1, -0.15) + box(0.055, 0, 0.462, 0.05, 0.08, 0.008, BLACK) + prism(0, 0, 0.462, 0.052, 0.008, (200, 170, 70), 10)
    return None

def weapon_of(w):
    if w == 'ak': return cyl((0.0, -0.05, 0.28), (0.24, 0.03, 0.33), 0.014, GUN, 6) + box(0.085, -0.02, 0.245, 0.028, 0.02, 0.06, WOODK) + cyl((-0.06, -0.07, 0.27), (0.02, -0.05, 0.285), 0.02, WOODK, 5) + box(0.15, 0.0, 0.315, 0.06, 0.03, 0.022, WOODK)
    if w == 'bullpup': return cyl((0.06, -0.03, 0.3), (0.2, 0.03, 0.33), 0.014, GUN, 6) + box(0.02, -0.045, 0.285, 0.12, 0.04, 0.05, (70, 78, 66)) + box(-0.01, -0.05, 0.245, 0.03, 0.02, 0.05, GUN) + box(0.06, -0.03, 0.34, 0.06, 0.016, 0.02, DARK)
    if w == 'bayonet': return cyl((0.1, -0.1, 0.12), (0.1, -0.1, 0.56), 0.013, WOODK, 6) + cyl((0.1, -0.1, 0.4), (0.1, -0.1, 0.56), 0.011, GUN, 6) + cyl((0.1, -0.1, 0.56), (0.1, -0.1, 0.68), 0.006, (210, 214, 220), 4)
    if w == 'rpo': return cyl((-0.22, 0.09, 0.40), (0.24, 0.09, 0.43), 0.042, (86, 98, 66), 8) + cyl((0.24, 0.09, 0.43), (0.27, 0.09, 0.432), 0.046, BLACK, 8) + box(0.04, 0.09, 0.35, 0.04, 0.03, 0.06, BLACK)
    return None

def extra_of(e, vest):
    t = []
    if e == 'scuba': t += cyl((-0.1, 0, 0.2), (-0.1, 0, 0.42), 0.045, (230, 190, 50), 8) + prism(-0.1, 0, 0.42, 0.045, 0.025, (150, 154, 150), 8, 1, 0.5) + cyl((-0.1, 0, 0.44), (0.03, 0.04, 0.42), 0.007, BLACK, 4) + sum((box(0.07, s * 0.05, 0.0, 0.14, 0.075, 0.012, BLACK) for s in (-1, 1)), [])
    elif e == 'rope': t += sum((cyl((-0.02 + i * 0.012, 0.1, 0.24), (0.03 + i * 0.012, -0.08, 0.4), 0.012, (200, 170, 110), 5) for i in range(3)), []) + cyl((-0.08, -0.09, 0.14), (-0.08, -0.09, 0.5), 0.008, (150, 154, 150), 4) + box(-0.08, -0.09, 0.5, 0.012, 0.07, 0.014, (150, 154, 150))
    elif e == 'skis': t += sum((box(-0.1, s * 0.035, 0.16, 0.012, 0.03, 0.56, (232, 232, 224)) + box(-0.1, s * 0.035, 0.72, 0.02, 0.03, 0.03, (40, 96, 160)) for s in (-1, 1)), []) + box(-0.09, 0, 0.24, 0.06, 0.15, 0.14, (226, 228, 224), 0.1)
    elif e == 'gasmask': t += box(0.05, 0, 0.42, 0.03, 0.08, 0.06, (60, 70, 60)) + cyl((0.06, 0, 0.42), (0.1, 0, 0.4), 0.022, (40, 44, 40), 6) + box(0.066, 0.02, 0.455, 0.006, 0.022, 0.018, (150, 200, 210)) + box(0.066, -0.02, 0.455, 0.006, 0.022, 0.018, (150, 200, 210))
    elif e == 'shield': t += box(0.17, 0.08, 0.1, 0.02, 0.19, 0.34, (40, 44, 52)) + box(0.182, 0.08, 0.34, 0.004, 0.11, 0.05, (120, 170, 200)) + box(0.182, 0.08, 0.2, 0.004, 0.15, 0.03, WHITE)
    elif e == 'dog':   # a working dog at heel
        c = (150, 110, 70); t += box(0.04, 0.23, 0.1, 0.24, 0.08, 0.09, c) + box(0.19, 0.23, 0.17, 0.09, 0.07, 0.08, c) + box(0.25, 0.23, 0.17, 0.05, 0.04, 0.04, (60, 44, 34)) + sum((cyl((x, 0.23 + s * 0.025, 0.0), (x, 0.23 + s * 0.025, 0.11), 0.014, c, 4) for x in (-0.05, 0.13) for s in (-1, 1)), []) + cyl((-0.08, 0.23, 0.17), (-0.15, 0.23, 0.26), 0.012, c, 4) + sum((box(0.19, 0.23 + s * 0.025, 0.25, 0.02, 0.02, 0.04, (60, 44, 34)) for s in (-1, 1)), []) + cyl((0.12, 0.08, 0.3), (0.17, 0.22, 0.2), 0.004, BLACK, 3)
    elif e == 'armour': t += prism(0, 0, 0.26, 0.125, 0.14, (52, 56, 60), 8, 0.85, 0.05) + box(0.0, 0.11, 0.36, 0.09, 0.06, 0.05, (52, 56, 60)) + box(0.0, -0.11, 0.36, 0.09, 0.06, 0.05, (52, 56, 60)) + box(0.058, 0, 0.44, 0.008, 0.09, 0.05, (130, 170, 190))
    elif e == 'kukri': t += box(-0.02, -0.105, 0.2, 0.1, 0.012, 0.03, (210, 214, 220)) + box(-0.08, -0.105, 0.215, 0.04, 0.014, 0.02, BLACK)
    elif e == 'machete': t += box(0.2, 0.05, 0.3, 0.012, 0.012, 0.2, (210, 214, 220)) + box(0.2, 0.05, 0.27, 0.016, 0.016, 0.04, BLACK)
    return t

PACK = {'para': 0.14, 'mountain': 0.18, 'recon': 0.12, 'ranger': 0.12, 'commando': 0.1, 'marine': 0.12, 'jungle': 0.14, 'desert': 0.1, 'line': 0.1, 'sapper': 0.16, 'at': 0.1}
def troop(r):
    vest, hc = PAL[r['vest']], PAL[r['hatcol']]; base = r['hat'] if r['hat'] in ('helmet', 'cap', 'pith', 'boonie', 'cone', 'hood') else 'none'
    w = r['weapon'] if weapon_of(r['weapon']) is None else 'none'; e = r['extra'] if r['extra'] in ('ghillie', 'belt', 'rockets', 'shells', 'nvg', 'radio') else None   # paratroopers carry the canopy packed on the back, not open over the head
    pack = (tuple(max(0, v - 18) for v in vest), PACK[r['role']]) if r['role'] in PACK and r['extra'] not in ('scuba', 'skis') else None
    t = soldier(hat=base, hatcol=hc, weapon=w, pack=pack, extra=e, vest=vest)
    if r['extra'] == 'chute': t += box(-0.105, 0, 0.22, 0.09, 0.17, 0.2, (96, 104, 70), 0.1) + box(-0.15, 0, 0.3, 0.012, 0.1, 0.05, (200, 170, 70)) + box(0.07, 0, 0.26, 0.03, 0.1, 0.06, (70, 76, 60))   # main on the back, reserve on the belly
    t += hat_of(r['hat'], hc) or []; t += weapon_of(r['weapon']) or []; t += extra_of(r['extra'], vest)
    t += box(0.066, 0, 0.3, 0.004, 0.1, 0.05, tuple(min(255, v + 22) for v in vest))   # chest rig in a lighter tone of the camouflage
    return t

if __name__ == '__main__':
    out = sys.argv[1]; only = sys.argv[2] if len(sys.argv) > 2 else None; man = json.load(open(f'{out}/manifest.json')); t0 = time.time(); n = 0
    for r in rows():
        if only and r['country'] != only: continue
        size, scale, oy = 60, 2.04, 0.78; im = Image.new('RGBA', (size * 2 * 8, size * 2))
        for i in range(8): im.alpha_composite(render(troop(r), i * 45, size, scale, (0.5, oy)), (i * size * 2, 0))
        im = im.quantize(255, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)   # a quarter of the bytes, and nothing the eye can tell at this size
        im.save(f'{out}/units/{r["id"]}.png', optimize=False); man['units'][r['id']] = {'name': r['name'], 'size': size, 'oy': oy, 'facings': 8, 'country': r['country']}; n += 1
    json.dump(man, open(f'{out}/manifest.json', 'w'), ensure_ascii=False, indent=1); print(n, 'troops baked in', round(time.time() - t0), 's')
