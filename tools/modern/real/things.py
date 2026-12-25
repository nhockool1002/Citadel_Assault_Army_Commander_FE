"""Vehicles, buildings and scenery for the new look: a main battle tank, a barracks, trees and rocks."""
import math
import numpy as np
from r3 import Mesh, capsule, ball, box, tube, mat, rot_y, rot_z, rot_x, TEAM

def V(*v): return np.array(v, float)
def scaled(m, s): o = Mesh(); o.p = [q * s for q in m.p]; o.n = m.n; o.t = [q * s for q in m.t]; o.m = m.m; return o

# ---------------------------------------------------------------- a main battle tank (T-90 family), in metres
def tank(turret=0.0, camo=None, scale=0.215, parts=False, pal=None):
    pal = pal or [(98, 116, 70), (64, 80, 50), (134, 136, 92)]; C = mat('camo', pal=pal, style='blob', scale=2.6)
    CT = mat('camo', pal=pal, style='blob', scale=2.6)                                        # the turret's own paint, so it can be drawn as a separate layer
    TRACK = mat('rubber', c=(40, 38, 36)); WHEEL = mat('metal', c=(70, 78, 60), spec=0.2); STEEL = mat('metal', c=(96, 100, 96), spec=0.5); DARK = mat('metal', c=(40, 42, 40), spec=0.3); ERA = mat('metal', c=(88, 104, 66), spec=0.12, gloss=10.0)
    RUBB = mat('rubber', c=(52, 54, 48)); TEAMM = mat('team'); GLASS = mat('glass'); DRUM = mat('metal', c=(78, 92, 60), spec=0.25); LOG = mat('wood', c=(110, 80, 50))
    hull = Mesh()
    for sd in (-1, 1):
        y = sd * 1.42
        hull.extend(capsule((-3.0, y, 0.48), (3.0, y, 0.48), 0.46, 0.46, TRACK, 10, squash=0.62, side=(0, 0, 1)))                       # the track run
        for i in range(6): hull.extend(tube((-2.55 + i * 1.02, y - sd * 0.02, 0.42), (-2.55 + i * 1.02, y + sd * 0.3, 0.42), 0.37, WHEEL, 12)); hull.extend(tube((-2.55 + i * 1.02, y + sd * 0.3, 0.42), (-2.55 + i * 1.02, y + sd * 0.33, 0.42), 0.16, DARK, 8))
        hull.extend(tube((3.15, y, 0.62), (3.15, y + sd * 0.3, 0.62), 0.3, DARK, 10)); hull.extend(tube((-3.15, y, 0.6), (-3.15, y + sd * 0.3, 0.6), 0.32, DARK, 10))   # idler and sprocket
        hull.extend(box((0.0, y + sd * 0.02, 0.86), (6.5, 0.72, 0.07), C))                                                                 # fender
        for i in range(5): hull.extend(box((1.9 - i * 1.02, y + sd * 0.36, 0.56), (0.96, 0.05, 0.36), RUBB if i > 2 else ERA))              # skirts: armour blocks forward, rubber aft
        hull.extend(box((-1.4, y + sd * 0.02, 0.93), (2.2, 0.5, 0.26), C)); hull.extend(box((1.0, y + sd * 0.02, 0.93), (1.4, 0.46, 0.2), C))   # stowage and fuel cells on the fenders
    hull.extend(box((-0.2, 0, 0.5), (6.3, 2.3, 0.52), C)); hull.extend(box((2.55, 0, 0.72), (1.6, 2.3, 0.34), C, R=rot_y(0.42)))            # hull and sloped glacis
    for i in range(4): hull.extend(box((2.62, -0.8 + i * 0.53, 1.0), (0.9, 0.46, 0.09), ERA, R=rot_y(0.42)))                                # reactive armour on the glacis
    hull.extend(box((-2.3, 0, 1.02), (1.9, 2.1, 0.1), C)); [hull.extend(box((-2.75 + i * 0.3, 0, 1.12), (0.16, 1.7, 0.03), DARK)) for i in range(5)]  # engine deck and louvres
    for sd in (-1, 1): hull.extend(capsule((-3.5, sd * 0.2, 1.0), (-3.5, sd * 1.05, 1.0), 0.29, 0.29, DRUM, 12))                             # fuel drums
    hull.extend(capsule((-3.3, -1.25, 0.75), (-3.3, 1.25, 0.75), 0.13, 0.13, LOG, 8))                                                       # the unditching log
    hull.extend(box((3.2, 0, 0.72), (0.12, 1.2, 0.2), DARK)); hull.extend(ball((2.2, 0.55, 1.05), (0.16, 0.2, 0.08), GLASS, 8, 3, bottom=0.0))  # driver's periscope
    tur = Mesh()
    tur.extend(ball((0.1, 0, 1.02), (1.72, 1.55, 0.62), CT, 20, 7, bottom=0.0))                                                              # the low rounded turret
    for a in (-0.95, -0.55, -0.18, 0.18, 0.55, 0.95):                                                                                        # wedge armour round its front
        tur.extend(box((0.1 + math.cos(a) * 1.52, math.sin(a) * 1.4, 1.1), (0.5, 0.5, 0.32), ERA, R=rot_z(a) @ rot_y(0.5)))
    tur.extend(box((-1.75, 0, 1.2), (0.7, 1.9, 0.36), CT)); tur.extend(box((1.55, 0, 1.2), (0.5, 0.7, 0.42), DARK))                           # stowage bin, mantlet
    tur.extend(tube((1.6, 0, 1.42), (5.9, 0, 1.42), 0.075, STEEL, 12)); tur.extend(tube((1.7, 0, 1.42), (3.2, 0, 1.42), 0.1, CT, 12)); tur.extend(tube((3.5, 0, 1.42), (4.1, 0, 1.42), 0.125, CT, 12)); tur.extend(tube((4.4, 0, 1.42), (5.3, 0, 1.42), 0.1, CT, 12))   # gun, thermal sleeve, fume extractor
    tur.extend(tube((-0.2, 0.55, 1.55), (-0.2, 0.55, 1.82), 0.34, CT, 12)); tur.extend(ball((-0.2, 0.55, 1.82), (0.34, 0.34, 0.08), DARK, 12, 3, bottom=0.0))   # commander's cupola
    tur.extend(tube((-0.2, 0.55, 1.95), (1.0, 0.62, 2.05), 0.035, DARK, 6)); tur.extend(box((-0.2, 0.55, 1.88), (0.3, 0.14, 0.14), DARK))    # anti-aircraft machine gun
    tur.extend(ball((0.2, -0.6, 1.58), (0.3, 0.3, 0.1), DARK, 10, 3, bottom=0.0)); tur.extend(box((0.75, -0.62, 1.52), (0.28, 0.3, 0.26), DARK)); tur.extend(ball((0.9, -0.62, 1.65), (0.03, 0.11, 0.09), GLASS, 6, 3))   # gunner's hatch and sight
    for sd in (-1, 1):
        for i in range(4): a = sd * (1.25 + i * 0.16); tur.extend(tube((0.1 + math.cos(a) * 1.6, math.sin(a) * 1.46, 1.3), (0.1 + math.cos(a) * 1.95, math.sin(a) * 1.75, 1.52), 0.06, DARK, 6))   # smoke dischargers
    tur.extend(box((-0.75, 0, 1.63), (1.0, 0.9, 0.02), TEAMM))                                                                               # the identification panel in the country's colour
    tur.extend(tube((-1.5, -0.7, 1.5), (-1.6, -0.75, 3.3), 0.015, DARK, 4)); tur.extend(box((-1.6, -0.75, 2.9), (0.4, 0.01, 0.26), TEAMM))    # aerial and pennant
    if parts: return scaled(hull, scale), scaled(tur, scale)
    m = Mesh().extend(hull).extend(tur.moved(rot_z(turret), (0, 0, 0)) if turret else tur); return scaled(m, scale)

from r3 import MATS
def MATS_OF(i): return MATS[i]['pal']

# ---------------------------------------------------------------- a barracks, in game units (footprint about 2.8 x 2.2 tiles)
def barracks():
    CONC = mat('concrete', c=(176, 172, 160), panel=0.42); WALL = mat('concrete', c=(150, 158, 132), panel=0.5); ROOF = mat('roof', c=(92, 108, 96), ribs=120.0, dir=(0, 1)); GLASS = mat('glass'); DARK = mat('metal', c=(46, 48, 50), spec=0.3)
    PAD = mat('concrete', c=(136, 134, 126), panel=0.7); TEAMM = mat('team'); BAG = mat('sandbag'); WOOD = mat('wood'); STEEL = mat('metal', c=(140, 144, 140), spec=0.5); CRATE = mat('wood', c=(104, 112, 74)); TRIM = mat('flat', c=(214, 210, 196))
    m = Mesh(); m.extend(box((0, 0, 0), (2.9, 2.3, 0.05), PAD))
    m.extend(box((-0.25, 0.12, 0.05), (2.0, 1.25, 0.62), WALL)); m.extend(box((-0.25, 0.12, 0.05), (2.03, 1.28, 0.1), CONC)); m.extend(box((-0.25, 0.12, 0.34), (2.02, 1.27, 0.03), TRIM))   # two storeys on a plinth, a band between them
    for sd in (-1, 1):   # a pitched roof of ribbed sheet
        m.extend(box((-0.25, 0.12 + sd * 0.34, 0.66), (2.14, 0.76, 0.03), ROOF, R=rot_x(-sd * 0.42)))
    m.extend(box((-0.25, 0.12, 0.93), (2.16, 0.07, 0.04), TEAMM))                                                                           # ridge capping in the country's colour
    for sd in (-1, 1): m.extend(box((-0.25 + sd * 1.0, 0.12, 0.67), (0.02, 1.25, 0.001), WALL)); m.extend(box((-0.25 + sd * 1.0, 0.12, 0.67), (0.02, 0.8, 0.14), WALL, taper=1.0))   # gable ends
    for z in (0.2, 0.46):   # rows of windows on the two faces the camera sees
        for i in range(6): m.extend(box((-1.1 + i * 0.34, 0.752, z), (0.2, 0.012, 0.13), GLASS)); m.extend(box((-1.1 + i * 0.34, 0.756, z - 0.012), (0.23, 0.014, 0.012), TRIM))
        for i in range(3): m.extend(box((0.752, -0.26 + i * 0.38, z), (0.012, 0.2, 0.13), GLASS)); m.extend(box((0.756, -0.26 + i * 0.38, z - 0.012), (0.014, 0.23, 0.012), TRIM))
    m.extend(box((0.757, 0.5, 0.05), (0.012, 0.24, 0.3), DARK)); m.extend(box((0.86, 0.5, 0.36), (0.22, 0.34, 0.02), TEAMM, R=rot_y(0.12)))   # door under an awning
    m.extend(box((0.86, 0.5, 0.05), (0.2, 0.3, 0.02), CONC))
    for i in range(2): m.extend(box((-0.9 + i * 0.9, 0.12, 0.93), (0.22, 0.22, 0.09), STEEL)); m.extend(tube((-0.9 + i * 0.9, 0.12, 1.02), (-0.9 + i * 0.9, 0.12, 1.05), 0.08, DARK, 8))   # roof vents
    m.extend(tube((0.4, -0.3, 0.8), (0.4, -0.3, 1.5), 0.012, DARK, 5)); m.extend(tube((0.3, -0.3, 1.38), (0.5, -0.3, 1.38), 0.006, DARK, 4))  # radio mast
    # the yard: parade square lines, sandbag post, crates, a flag
    for i in range(4): m.extend(box((-0.9 + i * 0.5, -0.72, 0.051), (0.03, 0.6, 0.002), TRIM))
    for a in np.linspace(-0.2, math.pi + 0.2, 9): m.extend(capsule((1.12 + math.cos(a) * 0.28, -0.66 + math.sin(a) * 0.28 - 0.05, 0.09), (1.12 + math.cos(a + 0.3) * 0.28, -0.66 + math.sin(a + 0.3) * 0.28 - 0.05, 0.09), 0.06, 0.06, BAG, 7)); m.extend(capsule((1.12 + math.cos(a + 0.15) * 0.28, -0.66 + math.sin(a + 0.15) * 0.28 - 0.05, 0.19), (1.12 + math.cos(a + 0.45) * 0.28, -0.66 + math.sin(a + 0.45) * 0.28 - 0.05, 0.19), 0.055, 0.055, BAG, 7))
    for x, y, s in ((-1.2, -0.55, 0.2), (-1.0, -0.62, 0.16), (-1.15, -0.8, 0.16)): m.extend(box((x, y, 0.05), (s, s, s * 0.8), CRATE))
    m.extend(box((-1.1, -0.6, 0.21), (0.16, 0.16, 0.13), CRATE))
    m.extend(tube((1.25, 0.95, 0.05), (1.25, 0.95, 1.35), 0.014, STEEL, 6)); m.extend(box((1.25, 0.95, 0.05), (0.1, 0.1, 0.03), CONC))
    for i in range(6): m.extend(box((1.25 + 0.035 + i * 0.07, 0.95 + 0.012 * math.sin(i * 1.3), 1.08), (0.072, 0.03, 0.25), TEAMM))                                       # the flag, in a breeze
    m.extend(box((1.25, 0.95, 0.052), (0.5, 0.5, 0.002), TEAMM))
    return m

# ---------------------------------------------------------------- scenery
def tree(seed=0, kind='broad'):
    r = np.random.RandomState(seed); BARK = mat('wood', c=(92, 70, 48)); LEAF = mat('foliage', c=(64 + r.randint(-8, 8), 112 + r.randint(-12, 10), 50), grain=95.0); LEAF2 = mat('foliage', c=(84, 130, 58), grain=120.0); m = Mesh()
    if kind == 'palm':
        pts = [V(0.03 * i * i * 0.3, 0, i * 0.2) for i in range(6)]
        for a, b in zip(pts, pts[1:]): m.extend(capsule(a, b, 0.045 - 0.004 * len(m.p) / 2, 0.04, BARK, 7))
        top = pts[-1]
        for i in range(9): a = i * 0.7 + r.rand() * 0.3; d = V(math.cos(a), math.sin(a), 0); mid = top + d * 0.26 + V(0, 0, 0.08); end = top + d * 0.52 + V(0, 0, -0.12); m.extend(capsule(top, mid, 0.05, 0.06, LEAF, 5, squash=0.25, side=(0, 0, 1))); m.extend(capsule(mid, end, 0.06, 0.012, LEAF2 if i % 2 else LEAF, 5, squash=0.25, side=(0, 0, 1)))
        return m
    h = 0.5 + r.rand() * 0.16; m.extend(capsule((0, 0, 0), (0.02, 0.01, h), 0.055, 0.035, BARK, 8)); m.extend(capsule((0.02, 0.01, h * 0.7), (0.16, 0.08, h + 0.08), 0.028, 0.016, BARK, 6)); m.extend(capsule((0.02, 0.01, h * 0.75), (-0.14, -0.1, h + 0.1), 0.026, 0.016, BARK, 6))
    for i in range(34):   # the crown: many small leafy masses heaped round the branches, so its outline is ragged like a real tree's
        a = r.rand() * 6.28; rr = r.rand() ** 0.7 * 0.27; z = h - 0.02 + r.rand() * 0.34 * (1 - rr * 1.2); s = 0.07 + r.rand() * 0.07; m.extend(ball((math.cos(a) * rr, math.sin(a) * rr, z), (s, s, s * 0.8), LEAF if i % 3 else LEAF2, 7, 4))
    return m
def rock(seed=0):
    r = np.random.RandomState(seed); m = Mesh(); R = mat('rock', c=(124 + r.randint(-10, 10), 118, 108))
    for i in range(3 + r.randint(3)): m.extend(ball((r.uniform(-0.12, 0.12), r.uniform(-0.12, 0.12), 0.02), (r.uniform(0.1, 0.2), r.uniform(0.1, 0.18), r.uniform(0.08, 0.17)), R, 7, 4, bottom=-0.2).moved(rot_z(r.rand() * 3) @ rot_x(r.uniform(-0.3, 0.3))))
    return m
