# Modern fixed defences: ten towers and emplacements, each on a 2x2 pad.
import math, json, sys, numpy as np
from build_all import box, cyl, prism, fin, gun, render, CONC, CONC_D, GREY, ROOF, YELLOW, DARK, TEAM, WHITE, STEEL, GLASS
GREY_D, SAND, OLIVE, COPPER, BOLT, VIOLET, LENS = (104, 108, 110), (160, 144, 104), (100, 112, 78), (196, 124, 62), (150, 214, 255), (150, 130, 222), (60, 220, 255)

def defence(kind):
    t = []; B = lambda *a, **k: t.extend(box(*a, **k)); C = lambda *a, **k: t.extend(cyl(*a, **k)); P = lambda *a, **k: t.extend(prism(*a, **k))
    B(0, 0, 0, 1.8, 1.8, 0.05, CONC_D)                                                        # the pad
    bags = lambda pts: [B(x, y, 0.05, 0.3, 0.24, 0.16, SAND, taper=0.2) for x, y in pts]
    flag = lambda: (B(-0.7, -0.7, 0.05, 0.3, 0.3, 0.012, TEAM), C((-0.7, -0.7, 0.05), (-0.7, -0.7, 0.75), 0.02, DARK, 5), t.extend(fin(-0.56, 0.2, 0.26, 0.55, TEAM, -0.7)))
    if kind == 'turret':
        P(0, 0, 0.05, 0.78, 0.3, CONC, 8, 1, 0.18); P(0, 0, 0.35, 0.6, 0.04, DARK, 8)
        B(-0.05, 0, 0.39, 0.86, 0.72, 0.3, OLIVE, taper=0.22); B(-0.05, 0, 0.69, 0.5, 0.5, 0.02, TEAM); B(-0.3, 0.2, 0.69, 0.16, 0.16, 0.1, GREY_D)
        t.extend(gun(0.3, 0.52, 0.95, 0.045)); bags([(0.8, 0.55), (0.8, -0.55), (0.9, 0)]); flag()
    elif kind == 'flamer':
        P(0, 0, 0.05, 0.62, 0.55, CONC, 8, 1, 0.25); B(0, 0, 0.6, 0.6, 0.6, 0.22, OLIVE, taper=0.15); B(0, 0, 0.82, 0.4, 0.4, 0.02, TEAM)
        [C((-0.55, y, 0.05), (-0.55, y, 0.7), 0.16, YELLOW, 10) or P(-0.55, y, 0.7, 0.16, 0.07, GREY_D, 10, 1, 0.6) for y in (-0.3, 0.3)]; C((-0.55, 0, 0.5), (0, 0, 0.7), 0.035, DARK, 5)
        C((0.25, 0, 0.7), (0.72, 0, 0.74), 0.06, DARK, 8); C((0.72, 0, 0.74), (0.86, 0, 0.75), 0.085, GREY_D, 8); P(0.9, 0, 0.72, 0.05, 0.07, (255, 150, 40), 6); flag()
    elif kind == 'sniper':
        [C((x, y, 0.05), (x * 0.78, y * 0.78, 1.0), 0.035, DARK, 5) for x in (-0.42, 0.42) for y in (-0.42, 0.42)]
        [C((-0.4, y, 0.5), (0.4, -y, 0.55), 0.014, DARK, 3) for y in (-0.38, 0.38)]; C((-0.5, 0, 0.05), (-0.36, 0, 1.0), 0.016, GREY_D, 3)
        B(0, 0, 1.0, 0.82, 0.82, 0.05, CONC_D); B(0, 0, 1.05, 0.7, 0.7, 0.2, SAND); B(0, 0, 1.4, 0.84, 0.84, 0.12, ROOF, taper=0.5)
        [C((x, y, 1.25), (x, y, 1.4), 0.02, DARK, 4) for x in (-0.33, 0.33) for y in (-0.33, 0.33)]; t.extend(gun(0.1, 1.3, 0.72, 0.014, 0.0, 0.0, False)); B(0.05, 0, 1.335, 0.12, 0.03, 0.03, DARK); flag()
    elif kind == 'atgm':
        P(0, 0, 0.05, 0.6, 0.22, CONC, 8, 1, 0.15); C((0, 0, 0.27), (0, 0, 0.5), 0.16, GREY_D, 8); B(0, 0, 0.5, 0.36, 0.86, 0.1, OLIVE)
        for y in (-0.3, 0.3):
            for z in (0.62, 0.8): C((-0.34, y, z), (0.46, y, z + 0.2), 0.075, OLIVE, 8); C((0.46, y, z + 0.2), (0.5, y, z + 0.21), 0.078, DARK, 8)
        B(0.02, 0, 0.92, 0.18, 0.16, 0.12, GLASS); B(-0.1, 0, 0.62, 0.3, 0.3, 0.012, TEAM); bags([(0.82, 0.5), (0.82, -0.5)]); flag()
    elif kind == 'tesla':
        P(0, 0, 0.05, 0.66, 0.24, CONC, 10, 1, 0.2); P(0, 0, 0.29, 0.44, 0.1, GREY_D, 10); [B(math.cos(a) * 0.6, math.sin(a) * 0.6, 0.05, 0.2, 0.2, 0.34, YELLOW) for a in (0.79, 2.36, 3.93, 5.5)]
        C((0, 0, 0.39), (0, 0, 1.22), 0.1, STEEL, 10)
        for z, r in ((0.56, 0.36), (0.78, 0.3), (1.0, 0.24)): P(0, 0, z, r, 0.07, COPPER, 14); P(0, 0, z + 0.07, r * 0.8, 0.02, DARK, 14)
        P(0, 0, 1.22, 0.2, 0.1, GREY_D, 10, 1, -0.2); P(0, 0, 1.32, 0.17, 0.2, BOLT, 10, 1, 0.55); B(0.45, 0, 0.3, 0.14, 0.3, 0.012, TEAM)
    elif kind == 'sonic':
        P(0, 0, 0.05, 0.6, 0.26, CONC, 8, 1, 0.2); B(-0.45, 0.45, 0.05, 0.4, 0.4, 0.4, GREY_D); B(-0.45, 0.45, 0.45, 0.3, 0.3, 0.012, TEAM)
        C((0, 0, 0.31), (0, 0, 0.9), 0.09, STEEL, 8); B(0, 0, 0.9, 0.3, 0.34, 0.2, GREY_D)
        for i, (x, r) in enumerate(((0.16, 0.14), (0.3, 0.24), (0.44, 0.34), (0.58, 0.44))): C((x, 0, 1.0), (x + 0.03, 0, 1.0), r, VIOLET if i % 2 else WHITE, 14)   # the horn: rings widening outward
        C((0.1, 0, 1.0), (0.6, 0, 1.0), 0.05, DARK, 6); C((-0.3, 0, 1.0), (-0.15, 0, 1.0), 0.12, DARK, 8)
    elif kind == 'coastal':
        P(0, 0, 0.05, 0.86, 0.36, CONC, 10, 1, 0.16); P(0, 0, 0.41, 0.7, 0.04, DARK, 10)
        B(-0.1, 0, 0.45, 1.0, 0.86, 0.38, GREY, taper=0.2); B(-0.1, 0, 0.83, 0.6, 0.6, 0.02, TEAM); B(-0.42, -0.24, 0.83, 0.2, 0.2, 0.14, GREY_D); C((-0.3, 0.3, 0.83), (-0.3, 0.3, 1.15), 0.012, DARK, 3)
        t.extend(gun(0.3, 0.62, 1.4, 0.065, 0.0, 0.22)); B(0.42, 0, 0.56, 0.2, 0.3, 0.2, GREY_D); bags([(0.85, 0.6), (0.85, -0.6)])
    elif kind == 'samsite':
        P(0, 0, 0.05, 0.56, 0.2, CONC, 8, 1, 0.15); C((0, 0, 0.25), (0, 0, 0.5), 0.14, GREY_D, 8); B(-0.1, 0, 0.5, 0.7, 0.8, 0.08, OLIVE)
        for y in (-0.28, 0.0, 0.28): C((-0.42, y, 0.56), (0.42, y, 1.12), 0.07, WHITE, 8); P(0.46, y, 1.1, 0.07, 0.14, TEAM, 8, 1, 0.95); [t.extend(fin(-0.36, 0.1, 0.14, 0.6, GREY_D, y + dy)) for dy in (-0.07, 0.07)]
        B(-0.62, -0.6, 0.05, 0.36, 0.36, 0.3, GREY_D); C((-0.62, -0.6, 0.35), (-0.62, -0.6, 0.7), 0.03, DARK, 5); P(-0.62, -0.6, 0.7, 0.24, 0.04, GREY, 12, 0.5, -0.3); B(-0.62, 0.6, 0.05, 0.3, 0.3, 0.012, TEAM)
    elif kind == 'laser':
        P(0, 0, 0.05, 0.62, 0.22, CONC, 8, 1, 0.2); B(0, 0, 0.27, 0.5, 0.5, 0.75, GREY, taper=0.3); [B(0, 0, z, 0.56 - (z - 0.3) * 0.22, 0.56 - (z - 0.3) * 0.22, 0.03, DARK) for z in (0.4, 0.56, 0.72, 0.88)]
        B(0, 0, 1.02, 0.46, 0.4, 0.26, GLASS, taper=0.1); C((0.2, 0, 1.15), (0.5, 0, 1.15), 0.1, GREY_D, 10); C((0.5, 0, 1.15), (0.54, 0, 1.15), 0.085, LENS, 10); B(0, 0, 1.28, 0.3, 0.3, 0.012, TEAM)
        [B(-0.5, y, 0.05, 0.3, 0.26, 0.3, YELLOW) for y in (-0.45, 0.45)]; [C((-0.5, y, 0.3), (-0.2, y * 0.4, 0.5), 0.03, DARK, 4) for y in (-0.45, 0.45)]
    elif kind == 'ciws':
        P(0, 0, 0.05, 0.6, 0.26, CONC, 10, 1, 0.18); C((0, 0, 0.31), (0, 0, 0.5), 0.2, GREY_D, 10); B(0, 0, 0.5, 0.4, 0.5, 0.26, GREY)
        C((-0.02, 0, 0.76), (-0.02, 0, 1.12), 0.2, WHITE, 12); P(-0.02, 0, 1.12, 0.2, 0.16, WHITE, 12, 1, 0.75)                                    # the radome
        [t.extend(gun(0.16, 0.62 + dz, 0.6, 0.014, dy, 0.12, False)) for dy, dz in ((-0.035, 0), (0.035, 0), (0, 0.04), (0, -0.04))]; C((0.6, 0, 0.67), (0.76, 0, 0.69), 0.06, DARK, 8)
        B(0.0, 0.27, 0.56, 0.2, 0.06, 0.12, TEAM); B(-0.55, -0.5, 0.05, 0.34, 0.34, 0.3, GREY_D)
    grow = {'tesla': 1.7, 'laser': 1.45, 'sonic': 1.3, 'ciws': 1.2, 'samsite': 1.15}.get(kind)   # the towers stand tall over a base
    if grow: t = [(np.array([[p[0], p[1], 0.05 + (p[2] - 0.05) * grow if p[2] > 0.05 else p[2]] for p in tri[0]]),) + tuple(tri[1:]) for tri in t]
    return t

DEFENCES = [('turret', 'Tháp pháo', 208), ('flamer', 'Tháp phun lửa', 208), ('sniper', 'Tháp bắn tỉa', 240), ('atgm', 'Bệ tên lửa chống tăng', 208), ('tesla', 'Trụ phóng lôi', 288), ('sonic', 'Trụ sóng âm', 224), ('coastal', 'Pháo bờ biển', 224), ('samsite', 'Trận địa tên lửa tầm xa', 224), ('laser', 'Tháp laser', 272), ('ciws', 'Lá chắn điểm CIWS', 224)]

if __name__ == '__main__':
    out = sys.argv[1]; man = json.load(open(f'{out}/manifest.json'))
    for bid, name, size in DEFENCES: render(defence(bid), 0, size, 1.0, (0.5, 0.62)).save(f'{out}/buildings/{bid}.png'); man['buildings'][bid] = {'name': name, 'size': size}
    json.dump(man, open(f'{out}/manifest.json', 'w'), ensure_ascii=False, indent=1); print('baked', len(DEFENCES))
