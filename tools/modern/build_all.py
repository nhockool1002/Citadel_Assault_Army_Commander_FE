"""Draws every unit, building, terrain tile and pickup for the modern game: models from boxes and cylinders,
rendered from the game camera. Units: a strip of 8 facings. Writes PNGs + manifest.json, and contact sheets."""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from render3d import box, cyl, prism, render
import pose

OUT = sys.argv[1] if len(sys.argv) > 1 else 'out'
for d in ('units', 'buildings', 'terrain'): os.makedirs(f'{OUT}/{d}', exist_ok=True)
TEAM = (200, 46, 40)
OLIVE, OLIVE_D, TAN, TAN_D, GREY, GREY_D, FOREST, FOREST_D, NAVY, NAVY_D = (112,126,78), (84,96,60), (176,156,110), (142,124,86), (134,140,142), (100,106,110), (70,98,62), (50,74,46), (84,100,128), (60,74,98)
STEEL, DARK, RUBBER, GLASS, WHITE, YELLOW, CONC, CONC_D, BRICK, ROOF = (150,154,150), (56,58,54), (40,40,42), (96,150,176), (232,232,224), (228,186,60), (170,168,160), (132,130,124), (150,96,74), (160,39,35)
BODY, BODY_D = (182, 44, 39), (136, 33, 30)   # hull and uniform paint: repainted per country in the game
CAMO = {k: (BODY, BODY_D) for k in ('olive', 'tan', 'grey', 'forest', 'navy')}
lift = lambda tris, dz: [(t + np.array([0, 0, dz]), c) for t, c in tris]
move = lambda tris, dx, dy=0.0: [(t + np.array([dx, dy, 0]), c) for t, c in tris]

# ---------------- infantry ----------------
SKIN, BOOT, GUN = (222,178,138), (46,42,40), (52,52,56)
def soldier(cloth=(118,132,84), dark=(88,102,62), hat='helmet', hatcol=None, weapon='rifle', pack=None, extra=None, vest=None):
    red = lambda c: c[0] > c[1] * 1.6 and c[0] > c[2] * 1.6   # reds would be repainted with the uniform: keep kit in other colours
    cloth, dark = BODY, BODY_D; hatcol = hatcol if hatcol and not red(hatcol) else ((60, 64, 58) if hat != 'helmet' else dark); t = []
    if pack and red(pack[0]): pack = ((70, 66, 58), pack[1])
    vest = vest or dark
    for sd, fx in ((-1, 0.035), (1, -0.035)):   # a stride: one leg forward, one back
        t += box(fx + 0.012, sd*0.05, 0, 0.09, 0.062, 0.05, BOOT) + cyl((fx, sd*0.05, 0.05), (0, sd*0.045, 0.235), 0.036, dark, 7)
    t += prism(0, 0, 0.215, 0.098, 0.185, cloth, 8, 0.8, 0.1) + prism(0, 0, 0.268, 0.106, 0.118, vest, 8, 0.82, 0.1) + box(0, 0, 0.222, 0.125, 0.175, 0.022, (52, 46, 40))
    t += box(0.0, 0.1, 0.372, 0.07, 0.05, 0.03, TEAM) + box(0.0, -0.1, 0.372, 0.07, 0.05, 0.03, TEAM)
    if pack: t += box(-0.095, 0, 0.235, 0.075, 0.15, pack[1], pack[0], 0.1)
    for sd in (-1, 1):
        t += cyl((0.0, sd*0.108, 0.375), (0.055, sd*0.112, 0.285), 0.031, cloth, 7) + cyl((0.055, sd*0.112, 0.285), (0.135, sd*0.045, 0.3), 0.026, cloth, 6) + prism(0.14, sd*0.04, 0.287, 0.022, 0.03, SKIN, 6)
    t += prism(0, 0, 0.395, 0.03, 0.02, SKIN, 6) + prism(0.004, 0, 0.412, 0.052, 0.078, SKIN, 10)
    if hat == 'helmet': t += prism(0, 0, 0.462, 0.066, 0.03, hatcol, 10, 1, 0.12) + prism(0, 0, 0.492, 0.058, 0.022, hatcol, 10, 1, 0.5) + prism(0, 0, 0.456, 0.074, 0.012, hatcol, 10)
    elif hat == 'beret': t += prism(0.01, 0.01, 0.465, 0.06, 0.022, hatcol, 10, 1, 0.1)
    elif hat == 'cap': t += prism(0, 0, 0.462, 0.052, 0.03, hatcol, 10) + box(0.05, 0, 0.462, 0.05, 0.07, 0.008, hatcol)
    elif hat == 'pith': t += prism(0, 0, 0.452, 0.085, 0.012, hatcol, 12) + prism(0, 0, 0.464, 0.055, 0.04, hatcol, 10, 1, 0.45)
    elif hat == 'boonie': t += prism(0, 0, 0.458, 0.095, 0.008, hatcol, 12) + prism(0, 0, 0.466, 0.05, 0.03, hatcol, 10, 1, 0.15)
    elif hat == 'cone': t += prism(0, 0, 0.452, 0.11, 0.05, hatcol, 12, 1, 0.92)
    elif hat == 'hood': t += prism(0, 0, 0.44, 0.07, 0.06, hatcol, 10, 1, 0.35) + box(-0.04, 0, 0.22, 0.05, 0.2, 0.2, hatcol, 0.2)
    w = weapon
    if w == 'rifle': t += cyl((0.02, -0.05, 0.28), (0.22, 0.03, 0.33), 0.014, GUN, 6) + box(0.06, -0.02, 0.255, 0.03, 0.02, 0.05, GUN)
    elif w == 'mg': t += cyl((-0.02, -0.05, 0.27), (0.36, 0.02, 0.30), 0.024, GUN, 7) + box(0.10, -0.03, 0.2, 0.08, 0.07, 0.07, (86, 98, 66)) + cyl((0.2, 0, 0.3), (0.36, 0.02, 0.3), 0.032, DARK, 7) + cyl((0.26, 0.01, 0.30), (0.28, 0.05, 0.16), 0.006, GUN, 4) + cyl((0.26, 0.01, 0.30), (0.28, -0.03, 0.16), 0.006, GUN, 4)
    elif w == 'rpg': t += cyl((-0.2, 0.09, 0.40), (0.2, 0.09, 0.425), 0.03, (96,110,72), 8) + cyl((-0.26, 0.09, 0.396), (-0.2, 0.09, 0.4), 0.042, DARK, 8) + cyl((0.2, 0.09, 0.425), (0.3, 0.09, 0.432), 0.048, (60,74,48), 8) + cyl((0.3, 0.09, 0.432), (0.37, 0.09, 0.436), 0.02, (60,74,48), 6)
    elif w == 'sniper': t += cyl((0.0, -0.05, 0.29), (0.36, 0.02, 0.33), 0.011, GUN, 6) + cyl((0.08, -0.03, 0.325), (0.18, -0.01, 0.335), 0.016, DARK, 6)
    elif w == 'mortar': t += cyl((0.16, 0.0, 0.0), (0.28, 0.0, 0.36), 0.036, (80,84,80), 8) + prism(0.14, 0, 0, 0.09, 0.014, DARK, 8) + cyl((0.24, 0, 0.22), (0.32, 0.07, 0.0), 0.007, GUN, 4) + cyl((0.24, 0, 0.22), (0.32, -0.07, 0.0), 0.007, GUN, 4)
    elif w == 'flame': t += cyl((-0.11, 0.05, 0.2), (-0.11, 0.05, 0.44), 0.042, (236,160,40), 8) + cyl((-0.11, -0.05, 0.2), (-0.11, -0.05, 0.44), 0.042, (236,160,40), 8) + cyl((-0.11, 0, 0.44), (0.0, -0.05, 0.3), 0.01, DARK, 4) + cyl((0.02, -0.05, 0.28), (0.24, 0.02, 0.30), 0.012, GUN, 6) + prism(0.26, 0.025, 0.285, 0.02, 0.03, (240,150,50), 6)
    elif w == 'manpads': t += cyl((-0.16, 0.09, 0.41), (0.3, 0.09, 0.45), 0.026, (120,140,170), 8) + box(0.16, 0.09, 0.455, 0.1, 0.07, 0.06, (70,84,110)) + box(0.08, 0.09, 0.355, 0.05, 0.03, 0.06, DARK) + cyl((0.3, 0.09, 0.45), (0.33, 0.09, 0.452), 0.034, DARK, 8)
    elif w == 'tool': t += box(0.11, -0.07, 0.17, 0.12, 0.07, 0.09, (60,90,150)) + cyl((0.05, 0.09, 0.24), (0.2, 0.09, 0.42), 0.014, STEEL, 5) + box(0.2, 0.09, 0.4, 0.05, 0.02, 0.05, STEEL)
    elif w == 'medic': t += box(0.11, -0.07, 0.18, 0.11, 0.07, 0.09, WHITE) + box(0.11, -0.07, 0.271, 0.07, 0.02, 0.004, (30,150,80)) + box(0.11, -0.07, 0.271, 0.02, 0.05, 0.004, (30,150,80)) + box(0.062, 0, 0.3, 0.004, 0.07, 0.02, (30,150,80)) + box(0.062, 0, 0.285, 0.004, 0.02, 0.05, (30,150,80))
    elif w == 'smg': t += cyl((0.03, -0.04, 0.29), (0.16, 0.02, 0.31), 0.016, GUN, 6) + box(0.07, -0.01, 0.24, 0.025, 0.02, 0.05, GUN)
    elif w == 'satchel': t += cyl((0.03, -0.04, 0.29), (0.16, 0.02, 0.31), 0.014, GUN, 6) + box(0.03, 0.10, 0.20, 0.07, 0.04, 0.07, (120,96,60))
    elif w == 'binoc': t += box(0.07, 0, 0.42, 0.04, 0.07, 0.025, DARK) + cyl((-0.02, -0.08, 0.22), (0.02, -0.08, 0.44), 0.012, GUN, 5)
    if extra == 'chute': t += prism(0, 0, 0.62, 0.20, 0.07, WHITE, 12, 1, 0.5) + cyl((0, 0.15, 0.62), (0, 0.06, 0.40), 0.004, DARK, 3) + cyl((0, -0.15, 0.62), (0, -0.06, 0.40), 0.004, DARK, 3)
    if extra == 'ghillie': t += box(-0.03, 0, 0.16, 0.2, 0.3, 0.26, (74,96,54), 0.35) + prism(0, 0, 0.44, 0.1, 0.07, (86,108,60), 7, 1, 0.5) + sum((box(-0.06 + i * 0.04, s_ * 0.15, 0.1, 0.05, 0.04, 0.12, (60,82,46)) for i in range(3) for s_ in (-1, 1)), [])
    if extra == 'belt': t += cyl((0.06, -0.09, 0.26), (0.03, 0.09, 0.39), 0.018, (200,170,70), 5) + box(-0.1, 0, 0.24, 0.07, 0.16, 0.14, (86,98,66), 0.1)
    if extra == 'rockets': t += sum((cyl((-0.1, y, 0.24), (-0.1, y, 0.47), 0.022, (96,110,72), 6) + prism(-0.1, y, 0.47, 0.03, 0.05, (60,74,48), 6, 1, 0.9) for y in (-0.05, 0.02)), [])
    if extra == 'shells': t += box(-0.1, 0, 0.23, 0.07, 0.17, 0.16, (120,110,84)) + sum((prism(-0.1, y, 0.39, 0.02, 0.05, (200,170,70), 5, 1, 0.8) for y in (-0.05, 0, 0.05)), [])
    if extra == 'nvg': t += box(0.05, 0, 0.445, 0.03, 0.07, 0.022, (30,30,34)) + box(0.068, 0.018, 0.448, 0.006, 0.02, 0.016, (90,230,120)) + box(0.068, -0.018, 0.448, 0.006, 0.02, 0.016, (90,230,120))
    if extra == 'radio': t += cyl((-0.07, 0.05, 0.37), (-0.07, 0.05, 0.62), 0.005, DARK, 3)
    return t

# ---------------- ground vehicles ----------------
def tracks(L, W, h=0.20):
    t = []
    for s in (-1, 1):
        t += box(0, s*W/2, 0.02, L, 0.18, h, RUBBER, 0.06)
        n = max(4, int(L / 0.17))
        for i in range(n): t += cyl((-L/2+0.08+i*(L-0.16)/(n-1), s*(W/2+0.095), 0.11), (-L/2+0.08+i*(L-0.16)/(n-1), s*(W/2+0.10), 0.11), 0.07, STEEL, 8)
    return t
def wheels(xs, W, r=0.10):
    t = []
    for s in (-1, 1):
        for x in xs: t += cyl((x, s*W/2, r), (x, s*(W/2+0.07), r), r, RUBBER, 10) + cyl((x, s*(W/2+0.07), r), (x, s*(W/2+0.075), r), r*0.5, STEEL, 8)
    return t
def gun(x, z, length, r=0.03, y=0.0, elev=0.0, brake=True):
    end = (x+length*math.cos(elev), y, z+length*math.sin(elev)); t = cyl((x, y, z), end, r, STEEL, 8)
    if brake: t += cyl((x+(length-0.09)*math.cos(elev), y, z+(length-0.09)*math.sin(elev)), end, r*1.45, DARK, 8)
    return t
def stripe(x, z, lx=0.16, ly=0.28): return box(x, 0, z, lx, ly, 0.012, TEAM)
def tank(camo='olive', L=1.04, W=0.60, hull=0.20, tr=0.25, th=0.15, gl=0.62, gr=0.032, twin=False, skirts=False, tx=-0.02):
    c, d = CAMO[camo]; t = tracks(L, W) + box(0, 0, 0.10, L-0.06, W-0.16, hull, c) + box(L/2-0.2, 0, 0.10+hull, 0.34, W-0.18, 0.05, c, 0.25) + box(-L/2+0.16, 0, 0.10+hull, 0.22, W-0.2, 0.07, d)
    for s in (-1, 1): t += box(0, s*W/2, 0.22, L-0.02, 0.24, 0.03, d)
    if skirts:
        for s in (-1, 1): t += box(0, s*(W/2+0.11), 0.08, L-0.1, 0.02, 0.15, d)
    z = 0.10 + hull; t += prism(tx, 0, z, tr, th, c, 10, 0.86, 0.14) + box(tx+tr-0.04, 0, z+0.03, 0.12, 0.16 if not twin else 0.3, th-0.05, d)
    for y in ((-0.07, 0.07) if twin else (0.0,)): t += gun(tx+tr, z+th*0.55, gl, gr, y)
    t += prism(tx-0.06, 0.09, z+th, 0.07, 0.03, d, 8) + stripe(tx-0.18, z+th+0.005) + cyl((tx-0.22, -0.16, z+th), (tx-0.22, -0.16, z+th+0.35), 0.008, DARK, 4)
    t += prism(tx+0.02, -0.1, z+th, 0.05, 0.02, DARK, 8) + box(tx-tr+0.02, 0, z+0.03, 0.1, tr*1.3, th-0.07, d) + cyl((tx+0.04, -0.07, z+th+0.02), (tx+0.2, -0.07, z+th+0.035), 0.012, DARK, 5)   # hatch, stowage bin, machine gun
    for sd in (-1, 1): t += box(L/2-0.05, sd*(W/2-0.14), 0.1+hull, 0.03, 0.06, 0.03, (236, 226, 170)) + box(-L/2+0.06, sd*(W/2-0.12), 0.1+hull+0.07, 0.14, 0.07, 0.035, (60, 56, 50)) + box(0.05, sd*(W/2-0.04), 0.1+hull+0.001, L*0.5, 0.05, 0.03, d)
    return t
def casemate(camo='olive', gl=0.8):   # turretless tank destroyer
    c, d = CAMO[camo]; t = tracks(1.0, 0.58) + box(0, 0, 0.10, 0.96, 0.44, 0.16, c) + box(-0.08, 0, 0.26, 0.62, 0.44, 0.16, c, 0.22) + gun(0.2, 0.33, gl, 0.034) + stripe(-0.14, 0.425)
    for s in (-1, 1): t += box(0, s*0.29, 0.22, 0.98, 0.24, 0.03, d)
    return t
def spg(camo='olive', gl=0.9, elev=0.45, rockets=0, tracked=True, towed=False):   # artillery and rocket launchers
    c, d = CAMO[camo]
    if towed: t = wheels([0.0], 0.44, 0.13) + cyl((-0.1, 0.10, 0.16), (-0.75, 0.24, 0.03), 0.025, d, 6) + cyl((-0.1, -0.10, 0.16), (-0.75, -0.24, 0.03), 0.025, d, 6) + box(0.02, 0, 0.14, 0.2, 0.3, 0.12, c) + box(0.10, 0, 0.26, 0.03, 0.5, 0.26, d) + gun(0.0, 0.3, gl, 0.036, 0, elev); return t + box(-0.05, 0, 0.265, 0.1, 0.2, 0.01, TEAM)
    t = (tracks(1.0, 0.58) if tracked else wheels([-0.36, -0.08, 0.34], 0.5, 0.11)) + box(0, 0, 0.10 if tracked else 0.12, 0.98, 0.44, 0.16, c)
    if not tracked: t += box(0.33, 0, 0.28, 0.3, 0.44, 0.17, c, 0.12) + box(0.42, 0, 0.33, 0.1, 0.38, 0.08, GLASS)
    if rockets:
        t += box(-0.18, 0, 0.28, 0.2, 0.3, 0.08, d)
        for r in range(rockets // 4):
            ang = 0.05 + pose.RAISE * 0.8
            for k in range(4): t += cyl((-0.42, -0.135+k*0.09, 0.42+r*0.085*math.cos(ang)), (-0.42+0.58*math.cos(ang), -0.135+k*0.09, 0.42+r*0.085*math.cos(ang)+0.58*math.sin(ang)), 0.036, d if (r+k) % 2 else c, 6)
        if pose.RAISE: t += cyl((-0.1, 0.12, 0.3), (-0.05, 0.12, 0.62), 0.016, STEEL, 5) + cyl((-0.1, -0.12, 0.3), (-0.05, -0.12, 0.62), 0.016, STEEL, 5)
        t += stripe(-0.42, 0.27, 0.1, 0.3)
    else: t += box(-0.16, 0, 0.26, 0.5, 0.42, 0.2, c, 0.12) + gun(0.0, 0.40, gl, 0.04, 0, elev) + stripe(-0.2, 0.465)
    return t
def apc(camo='olive', n=4, L=0.96, turret=None, tracked=False, high=False):   # wheeled or tracked carriers
    c, d = CAMO[camo]; xs = [(-L/2+0.14)+i*(L-0.28)/(n-1) for i in range(n)]; z = 0.10
    t = (tracks(L, 0.56) if tracked else wheels(xs, 0.48)) + box(0, 0, z, L, 0.44, 0.2 + (0.06 if high else 0), c) + box(0.02, 0, z+0.2+(0.06 if high else 0), L-0.24, 0.42, 0.09, c, 0.3) + box(L/2-0.1, 0, z+0.22, 0.05, 0.36, 0.05, GLASS)
    top = z + 0.29 + (0.06 if high else 0)
    if turret == 'mg': t += prism(0.05, 0, top, 0.08, 0.05, d, 8) + gun(0.1, top+0.03, 0.26, 0.012, brake=False)
    elif turret == 'cannon': t += prism(0.0, 0, top, 0.15, 0.1, c, 8, 0.9, 0.15) + gun(0.12, top+0.05, 0.42, 0.018) + box(-0.02, 0.17, top+0.02, 0.2, 0.05, 0.06, d)
    elif turret == 'big': t += prism(0.0, 0, top, 0.2, 0.13, c, 10, 0.86, 0.14) + gun(0.18, top+0.07, 0.58, 0.028)
    elif turret == 'aa': t += prism(0.0, 0, top, 0.17, 0.11, c, 8) + gun(0.05, top+0.07, 0.48, 0.012, -0.05, 0.5, False) + gun(0.05, top+0.07, 0.48, 0.012, 0.05, 0.5, False) + gun(0.05, top+0.11, 0.48, 0.012, -0.05, 0.5, False) + gun(0.05, top+0.11, 0.48, 0.012, 0.05, 0.5, False) + prism(-0.14, 0, top+0.11, 0.08, 0.02, GREY, 8)
    elif turret == 'sam':
        t += box(-0.1, 0, top, 0.2, 0.3, 0.1, d)
        ang = 0.08 + pose.RAISE * 0.9
        for k in (-1, 1): e_ = (-0.34 + 0.58*math.cos(ang), k*0.1, top+0.12 + 0.58*math.sin(ang)); t += cyl((-0.34, k*0.1, top+0.12), e_, 0.045, WHITE, 8) + cyl(e_, (e_[0] + 0.08*math.cos(ang), k*0.1, e_[2] + 0.08*math.sin(ang)), 0.03, TEAM, 8)
    elif turret == 'dish': t += cyl((-0.1, 0, top), (-0.1, 0, top+0.2), 0.015, DARK, 5) + prism(-0.1, 0, top+0.2, 0.17, 0.02, GREY, 12, 1, -0.3) + cyl((0.2, 0.12, top), (0.2, 0.12, top+0.45), 0.006, DARK, 3) + cyl((0.2, -0.12, top), (0.2, -0.12, top+0.38), 0.006, DARK, 3)
    elif turret == 'crane': t += cyl((-0.25, 0, top), (0.25, 0, top+0.32), 0.022, YELLOW, 6) + cyl((0.25, 0, top+0.32), (0.25, 0, top+0.12), 0.006, DARK, 3) + box(-0.3, 0, top, 0.2, 0.3, 0.08, YELLOW)
    elif turret == 'bridge': t += box(0.05, 0, top+0.02, L+0.5, 0.3, 0.035, STEEL) + box(0.05, 0, top+0.07, L+0.3, 0.3, 0.035, GREY_D) + box(L/2+0.12, 0, 0.03, 0.05, 0.62, 0.2, DARK, 0.1)
    elif turret == 'flame': t += prism(0.0, 0, top, 0.14, 0.09, c, 8) + gun(0.1, top+0.04, 0.34, 0.03, brake=False) + cyl((-0.3, 0.1, top), (-0.3, 0.1, top+0.16), 0.06, (176,60,44), 8) + cyl((-0.3, -0.1, top), (-0.3, -0.1, top+0.16), 0.06, (176,60,44), 8) + prism(0.47, 0, top+0.02, 0.03, 0.05, (240,150,50), 6)
    elif turret == 'missile':
        ang = 0.06 + pose.RAISE * 1.0; e_ = (-0.42 + 0.8*math.cos(ang), 0, top+0.1 + 0.8*math.sin(ang))
        t += box(-0.1, 0, top, 0.3, 0.3, 0.05, d) + cyl((-0.42, 0, top+0.1), e_, 0.07, WHITE, 10) + cyl(e_, (e_[0] + 0.14*math.cos(ang), 0, e_[2] + 0.14*math.sin(ang)), 0.04, TEAM, 8)
        if pose.RAISE: t += cyl((-0.05, 0, top+0.05), (-0.1, 0, top+0.45), 0.02, STEEL, 5)
    elif turret == 'drone': t += box(-0.1, 0, top, 0.5, 0.3, 0.03, d) + cyl((-0.3, 0, top+0.03), (0.2, 0, top+0.12), 0.012, DARK, 4)
    elif turret == 'harvest': t += box(-0.12, 0, top-0.05, 0.56, 0.42, 0.14, YELLOW, 0.1) + box(-0.12, 0, top+0.09, 0.46, 0.32, 0.02, (120,90,40)) + box(L/2+0.06, 0, 0.03, 0.1, 0.56, 0.16, DARK, 0.2)
    for sd in (-1, 1): t += box(L/2-0.02, sd*0.15, z+0.1, 0.02, 0.07, 0.04, (236, 226, 170)) + box(0.0, sd*0.225, z+0.11, L*0.7, 0.012, 0.025, d) + box(-L/2+0.2, sd*0.226, z+0.03, 0.16, 0.012, 0.14, d)
    t += box(-L/2-0.005, 0, z+0.04, 0.012, 0.26, 0.16, d) + prism(L/2-0.3, 0.12, top, 0.05, 0.015, DARK, 8)
    return t + stripe(-L/2+0.12, top+0.001 if not turret else z+0.21, 0.1, 0.4)

# ---------------- aircraft ----------------
def wing(x, span, chord, z, col, sweep=0.0, taper=0.5):
    t = []
    for s in (-1, 1):
        root = np.array([[x+chord/2, 0, z], [x-chord/2, 0, z]]); tip = np.array([[x+chord/2*taper-sweep, s*span, z], [x-chord/2*taper-sweep, s*span, z]])
        for dz in (0.0, 0.012): t += [(np.array([root[0], root[1], tip[1]]) + [0, 0, dz], col), (np.array([root[0], tip[1], tip[0]]) + [0, 0, dz], col)]
    return t
def fin(x, h, chord, z, col, y=0.0): return [(np.array([[x+chord/2, y, z], [x-chord/2, y, z], [x-chord/2-0.03, y, z+h]]), col), (np.array([[x+chord/2, y, z], [x-chord/2-0.03, y, z+h], [x-chord/4, y, z+h]]), col)]
def heli(camo='olive', big=False, armed=True):
    c, d = CAMO[camo]; Z = 0.55; L = 0.9 if big else 0.7; t = []
    t += prism(0.05, 0, Z, 0.17 if big else 0.13, 0.2, c, 10, 1.0, 0.1); t += cyl((-0.1, 0, Z+0.1), (0.3 if big else 0.22, 0, Z+0.1), 0.15 if big else 0.11, c, 10) + cyl((0.2, 0, Z+0.12), (0.36 if big else 0.3, 0, Z+0.08), 0.09, GLASS, 8)
    t += cyl((-0.1, 0, Z+0.13), (-L, 0, Z+0.18), 0.04, d, 8) + fin(-L+0.03, 0.16, 0.12, Z+0.18, d) + cyl((-L, 0.03, Z+0.26), (-L, 0.05, Z+0.26), 0.09, DARK, 10)
    t += cyl((0.05, 0, Z+0.2), (0.05, 0, Z+0.29), 0.02, DARK, 6) + box(0.05, 0, Z+0.29, 1.24 if big else 1.0, 0.05, 0.008, (64,66,64)) + box(0.05, 0, Z+0.29, 0.05, 1.24 if big else 1.0, 0.008, (64,66,64)) + prism(0.05, 0, Z+0.285, 0.05, 0.02, DARK, 8)
    for s in (-1, 1): t += cyl((-0.1, s*0.13, Z-0.08), (0.25, s*0.13, Z-0.08), 0.012, DARK, 4) + cyl((0.0, s*0.1, Z+0.02), (0.0, s*0.13, Z-0.08), 0.008, DARK, 4)
    if armed:
        for s in (-1, 1): t += box(0.04, s*0.2, Z+0.06, 0.1, 0.14, 0.015, d) + cyl((-0.06, s*0.24, Z+0.04), (0.16, s*0.24, Z+0.04), 0.03, DARK, 6)
    return t + box(-0.3, 0, Z+0.185, 0.14, 0.05, 0.01, TEAM)
def plane(camo='grey', L=0.9, span=0.42, kind='fighter'):
    c, d = CAMO[camo]; Z = 0.7; t = cyl((-L/2, 0, Z), (L/2-0.12, 0, Z), 0.06 if kind != 'cargo' else 0.11, c, 10) + cyl((L/2-0.12, 0, Z), (L/2+0.06, 0, Z-0.01), 0.035 if kind != 'cargo' else 0.07, d, 8) + cyl((L/2-0.3, 0, Z+0.035), (L/2-0.12, 0, Z+0.03), 0.045, GLASS, 8)
    if kind == 'fighter': t += wing(-0.08, span, 0.4, Z, c, 0.2, 0.25) + wing(-L/2+0.06, span*0.45, 0.16, Z, c, 0.08, 0.4) + fin(-L/2+0.08, 0.2, 0.2, Z+0.04, d, 0.05) + fin(-L/2+0.08, 0.2, 0.2, Z+0.04, d, -0.05)
    elif kind == 'attack': t += wing(0.0, span, 0.26, Z-0.02, c, 0.0, 0.8) + wing(-L/2+0.05, span*0.4, 0.14, Z+0.04, c, 0, 0.7) + fin(-L/2+0.08, 0.2, 0.18, Z+0.04, d) + cyl((-0.3, 0.1, Z+0.09), (-0.08, 0.1, Z+0.09), 0.05, d, 8) + cyl((-0.3, -0.1, Z+0.09), (-0.08, -0.1, Z+0.09), 0.05, d, 8)
    elif kind == 'bomber': t += wing(-0.05, span, 0.5, Z, c, 0.3, 0.2) + fin(-L/2+0.1, 0.24, 0.24, Z+0.05, d) + wing(-L/2+0.05, span*0.35, 0.18, Z+0.02, c, 0.05, 0.5)
    elif kind == 'cargo':
        t += wing(0.05, span, 0.24, Z+0.1, c, 0.0, 0.7) + wing(-L/2+0.05, span*0.4, 0.16, Z+0.2, c, 0, 0.7) + fin(-L/2+0.08, 0.28, 0.2, Z+0.08, d)
        for s in (-1, 1):
            for k in (0.3, 0.62): t += cyl((0.0, s*span*k, Z+0.08), (0.2, s*span*k, Z+0.08), 0.035, d, 8) + prism(0.21, s*span*k, Z+0.08, 0.001, 0.001, DARK, 3)
    elif kind == 'drone': t += wing(0.0, span, 0.1, Z+0.02, c, 0.0, 0.8) + fin(-L/2+0.04, 0.1, 0.1, Z+0.02, d, 0.04) + fin(-L/2+0.04, 0.1, 0.1, Z+0.02, d, -0.04) + cyl((-L/2-0.02, 0, Z), (-L/2, 0, Z), 0.07, DARK, 8)
    for s in (-1, 1): t += box(-0.05, s*span*0.55, Z+0.014, 0.1, 0.07, 0.004, TEAM)
    return t

# ---------------- buildings ----------------
def building(kind):
    t = []; B = lambda *a, **k: t.extend(box(*a, **k)); C = lambda *a, **k: t.extend(cyl(*a, **k)); P = lambda *a, **k: t.extend(prism(*a, **k))
    def pad(sx, sy): B(0, 0, 0, sx, sy, 0.05, CONC_D)
    if kind == 'hq': pad(3.6, 3.6); B(0, 0, 0.05, 2.6, 2.6, 0.9, CONC, taper=0.05); B(0, 0, 0.95, 2.0, 2.0, 0.5, CONC, taper=0.08); B(0.2, 0, 1.45, 1.0, 1.2, 0.35, GLASS); B(1.31, 0, 0.05, 0.02, 0.7, 0.6, DARK); C((-0.6, -0.6, 1.45), (-0.6, -0.6, 2.5), 0.03, DARK, 6); t.extend(fin(-0.45, 0.3, 0.4, 2.15, TEAM, -0.6)); B(0, 0, 0.955, 2.64, 2.64, 0.06, ROOF); P(-0.5, 0.6, 1.45, 0.3, 0.03, GREY, 12, 1, -0.3)
    elif kind == 'power': pad(2.8, 2.8); B(-0.5, 0.3, 0.05, 1.4, 1.8, 0.7, BRICK); B(-0.5, 0.3, 0.75, 1.44, 1.84, 0.06, ROOF); P(0.75, -0.6, 0.05, 0.6, 1.3, CONC, 14, 1, 0.3); P(0.75, -0.6, 1.35, 0.44, 0.02, WHITE, 14); C((-0.9, 0.9, 0.75), (-0.9, 0.9, 1.7), 0.09, CONC_D, 8); B(0.6, 0.85, 0.05, 0.7, 0.5, 0.3, YELLOW)
    elif kind == 'refinery': pad(3.6, 2.8); B(-0.7, 0, 0.05, 1.6, 2.0, 0.8, CONC); B(-0.7, 0, 0.85, 1.64, 2.04, 0.06, ROOF); [C((0.75, y, 0.05), (0.75, y, 1.15), 0.34, STEEL, 12) or P(0.75, y, 1.15, 0.34, 0.12, GREY_D, 12, 1, 0.7) for y in (-0.7, 0.2)]; B(0.9, 1.0, 0.05, 1.2, 0.7, 0.06, YELLOW); C((-0.2, 0.6, 0.85), (0.75, 0.2, 1.0), 0.05, DARK, 6); C((-1.2, -0.7, 0.85), (-1.2, -0.7, 1.9), 0.07, CONC_D, 8)
    elif kind == 'barracks': pad(2.8, 2.2); B(0, 0, 0.05, 2.2, 1.5, 0.55, (124,134,96)); B(0, 0, 0.6, 2.3, 1.6, 0.28, ROOF, taper=0.55); B(1.11, 0, 0.05, 0.02, 0.4, 0.42, DARK); C((0.9, 0.95, 0.05), (0.9, 0.95, 1.3), 0.025, DARK, 5); t.extend(fin(1.02, 0.26, 0.3, 1.0, TEAM, 0.95)); [B(x, 0.76, 0.3, 0.3, 0.02, 0.16, GLASS) for x in (-0.6, 0.0, 0.6)]
    elif kind == 'factory': pad(4.2, 3.2); B(-0.2, 0, 0.05, 3.2, 2.4, 0.9, GREY); [B(-1.3+i*0.75, 0, 0.95, 0.7, 2.4, 0.22, ROOF, taper=0.5) for i in range(4)]; B(1.41, 0, 0.05, 0.02, 1.5, 0.7, DARK); B(-0.2, 0, 0.9, 3.24, 2.44, 0.06, ROOF); B(1.75, 0, 0.05, 0.6, 1.6, 0.02, YELLOW); C((-1.5, 1.0, 0.95), (-1.5, 1.0, 1.9), 0.08, CONC_D, 8)
    elif kind == 'airfield': pad(5.0, 3.4); B(0.3, -0.5, 0.05, 4.2, 1.0, 0.02, (70,72,76)); [B(-1.4+i*0.7, -0.5, 0.071, 0.34, 0.06, 0.004, WHITE) for i in range(6)]; B(-1.6, 1.0, 0.05, 1.2, 1.0, 0.5, GREY, taper=0.1); B(-1.6, 1.0, 0.55, 1.24, 1.04, 0.05, ROOF); P(0.6, 1.1, 0.05, 0.22, 1.0, CONC, 8); P(0.6, 1.1, 1.05, 0.34, 0.24, GLASS, 8); P(0.6, 1.1, 1.29, 0.36, 0.04, CONC_D, 8); B(1.7, 1.0, 0.05, 1.0, 0.9, 0.4, ROOF, taper=0.3)
    elif kind == 'radar': pad(2.2, 2.2); B(0, 0, 0.05, 1.4, 1.4, 0.5, CONC); B(0, 0, 0.55, 1.44, 1.44, 0.05, ROOF); C((0, 0, 0.6), (0, 0, 1.2), 0.07, GREY_D, 8); P(0, 0, 1.2, 0.75, 0.06, GREY, 16, 0.5, -0.35); C((0, 0, 1.26), (0.25, 0, 1.6), 0.015, DARK, 4)
    elif kind == 'tech': pad(3.0, 3.0); B(0, 0, 0.05, 2.2, 2.2, 0.5, CONC); B(0, 0, 0.55, 1.8, 1.8, 0.7, GLASS, taper=0.06); B(0, 0, 1.25, 1.3, 1.3, 0.5, GLASS, taper=0.1); B(0, 0, 0.5, 2.24, 2.24, 0.06, ROOF); P(0, 0, 1.75, 0.3, 0.2, WHITE, 12, 1, 0.5); C((0.5, 0.5, 1.75), (0.5, 0.5, 2.5), 0.012, DARK, 4)
    elif kind == 'bunker': P(0, 0, 0, 0.9, 0.42, CONC, 8, 1, 0.22); P(0, 0, 0.42, 0.7, 0.05, ROOF, 8); B(0.72, 0, 0.2, 0.08, 0.5, 0.08, DARK); B(0, 0, 0.47, 0.5, 0.5, 0.012, TEAM); [B(x, y, 0, 0.26, 0.2, 0.14, (160,144,104), taper=0.2) for x, y in ((0.95, 0.5), (0.95, -0.5), (1.0, 0.0))]
    elif kind == 'aa': [B(math.cos(a)*0.8, math.sin(a)*0.8, 0, 0.36, 0.3, 0.2, (160,144,104), taper=0.2) for a in np.linspace(0, 6.283, 9)[:-1]]; P(0, 0, 0, 0.36, 0.2, GREY_D, 10); B(0, 0, 0.2, 0.3, 0.4, 0.14, ROOF); [t.extend(gun(0.0, 0.3, 0.75, 0.02, y, 0.6, False)) for y in (-0.1, 0.1)]; B(-0.1, 0, 0.34, 0.14, 0.3, 0.01, TEAM)
    elif kind == 'wall': B(0, 0, 0, 1.0, 1.0, 0.55, CONC); B(0, 0, 0.55, 1.0, 1.0, 0.04, ROOF); [B(x, y, 0.59, 0.05, 0.05, 0.16, DARK) for x, y in ((-0.45, -0.45), (0.45, -0.45), (-0.45, 0.45), (0.45, 0.45))]
    elif kind == 'gate': B(0, -0.42, 0, 1.0, 0.16, 0.8, CONC); B(0, 0.42, 0, 1.0, 0.16, 0.8, CONC); B(0, 0, 0.66, 1.0, 1.0, 0.14, ROOF); B(0, 0, 0.05, 0.12, 0.66, 0.5, TEAM); B(0, 0, 0.8, 0.4, 0.4, 0.05, YELLOW)
    elif kind == 'silo': pad(2.6, 2.6); P(0, 0, 0.05, 0.95, 0.5, CONC, 14, 1, 0.1); P(0, 0, 0.55, 0.7, 0.04, DARK, 14); C((0, 0, 0.2), (0, 0, 1.5), 0.2, WHITE, 12); P(0, 0, 1.5, 0.2, 0.3, TEAM, 12, 1, 0.95); [t.extend(fin(0.0, 0.25, 0.3, 0.6, GREY_D, y)) for y in (-0.2, 0.2)]; B(-1.0, 0.9, 0.05, 0.5, 0.5, 0.4, YELLOW); [B(math.cos(a)*1.1, math.sin(a)*1.1, 0.05, 0.12, 0.12, 0.3, YELLOW) for a in (0.8, 2.4, 3.9, 5.5)]
    elif kind == 'cloner':
        pad(2.8, 2.8); B(-0.5, 0, 0.05, 1.3, 2.2, 0.7, CONC); B(-0.5, 0, 0.75, 1.36, 2.26, 0.07, ROOF)
        for y in (-0.7, 0.0, 0.7): C((0.65, y, 0.05), (0.65, y, 0.15), 0.3, GREY_D, 12); C((0.65, y, 0.15), (0.65, y, 0.95), 0.25, (120, 230, 170), 12); C((0.65, y, 0.95), (0.65, y, 1.05), 0.3, GREY_D, 12); C((0.65, y, 0.25), (0.65, y, 0.75), 0.09, (40, 120, 80), 6); C((0.0, y, 0.6), (0.6, y, 0.95), 0.03, STEEL, 5)
        C((-0.9, -0.8, 0.82), (-0.9, -0.8, 1.5), 0.02, DARK, 4); P(-0.9, -0.8, 1.5, 0.08, 0.08, (120, 230, 170), 8)
    elif kind == 'academy':
        pad(3.8, 2.8); B(-1.2, 0.6, 0.05, 1.2, 1.4, 0.6, (124, 134, 96)); B(-1.2, 0.6, 0.65, 1.26, 1.46, 0.07, ROOF); B(0.6, -0.2, 0.05, 2.2, 1.9, 0.02, (176, 156, 110))
        for x in (0.0, 0.5, 1.0): B(x, -0.9, 0.07, 0.06, 0.4, 0.3, (120, 96, 60)); B(x, -0.9, 0.37, 0.3, 0.4, 0.03, (120, 96, 60))   # hurdles
        for y in (0.1, 0.5): B(1.5, y, 0.07, 0.04, 0.26, 0.4, WHITE); B(1.52, y, 0.3, 0.012, 0.12, 0.12, (200, 50, 40) if False else (40, 40, 44))   # targets
        for x in (-0.2, 0.3): B(x, 0.5, 0.07, 0.3, 0.2, 0.14, (160, 144, 104), taper=0.2)
        C((0.2, -0.2, 0.07), (0.2, -0.2, 1.0), 0.03, STEEL, 5); C((0.9, -0.2, 0.07), (0.9, -0.2, 1.0), 0.03, STEEL, 5); C((0.2, -0.2, 1.0), (0.9, -0.2, 1.0), 0.03, STEEL, 5)   # climbing frame
        P(-1.2, 0.6, 0.72, 0.2, 0.03, YELLOW, 5)
    elif kind == 'depot': pad(2.4, 2.0); B(0, 0, 0.05, 1.8, 1.4, 0.5, (124,134,96)); B(0, 0, 0.55, 1.9, 1.5, 0.25, ROOF, taper=0.6); B(0.91, 0, 0.05, 0.02, 0.8, 0.4, DARK); B(1.1, 0.6, 0.05, 0.3, 0.3, 0.3, (150,110,60)); B(1.1, -0.55, 0.05, 0.3, 0.3, 0.22, (150,110,60)); B(0, 0, 0.5, 1.84, 1.44, 0.05, ROOF)
    # Whose it is: a flag at the near corner, and a painted panel by the door
    WIN, LIT = (58, 92, 122), (232, 214, 150)
    def wx(x, y0, y1, z, n, h=0.16, col=WIN):   # a row of windows on a wall facing +x
        w = (y1 - y0) / (n * 1.5 + 0.5)
        for i in range(n): B(x + 0.004, y0 + w * (0.5 + i * 1.5) + w / 2, z, 0.016, w, h, LIT if (i * 7 + int(z * 10)) % 5 == 0 else col)
    def wy(y, x0, x1, z, n, h=0.16, col=WIN):   # and on a wall facing +y
        w = (x1 - x0) / (n * 1.5 + 0.5)
        for i in range(n): B(x0 + w * (0.5 + i * 1.5) + w / 2, y + 0.004, z, w, 0.016, h, LIT if (i * 5 + int(z * 10)) % 4 == 0 else col)
    def vents(spots, c=GREY_D):
        for x, y, z in spots: B(x, y, z, 0.24, 0.2, 0.1, c); B(x, y, z + 0.1, 0.16, 0.12, 0.03, DARK)
    if kind == 'hq': wx(1.27, -1.15, 1.15, 0.42, 6); wy(1.27, -1.15, 1.15, 0.42, 6); wx(1.27, -1.15, -0.45, 0.12, 2); wx(1.27, 0.45, 1.15, 0.12, 2); wy(1.27, -1.15, 1.15, 0.12, 6); wx(0.96, -0.8, 0.8, 1.1, 4, 0.2); wy(0.96, -0.8, 0.8, 1.1, 4, 0.2); B(1.55, 0, 0.62, 0.5, 0.9, 0.04, ROOF); C((1.75, 0.4, 0.05), (1.75, 0.4, 0.62), 0.025, DARK, 5); C((1.75, -0.4, 0.05), (1.75, -0.4, 0.62), 0.025, DARK, 5); vents([(-0.7, 0.1, 1.45), (-0.2, -0.75, 1.45)]); B(0.2, 0, 1.8, 0.5, 0.6, 0.03, WHITE)
    elif kind == 'power': wy(1.2, -1.1, 0.1, 0.38, 4); wx(0.2, -0.5, 1.1, 0.38, 4); B(0.21, 0.3, 0.05, 0.016, 0.3, 0.3, DARK); [P(0.75, -0.6, z, 0.6 - (z - 0.05) * 0.14 + 0.01, 0.05, TEAM if z > 1 else CONC_D, 14) for z in (0.5, 1.15)]; C((0.2, 0.9, 0.3), (0.75, 0.9, 0.3), 0.04, STEEL, 6); C((0.75, 0.9, 0.3), (0.75, -0.1, 0.3), 0.04, STEEL, 6); vents([(-0.6, 0.0, 0.81), (-0.4, 0.7, 0.81)])
    elif kind == 'refinery': wy(1.0, -1.4, 0.0, 0.42, 4); wx(0.1, -0.9, 0.9, 0.42, 5); B(0.11, -0.3, 0.05, 0.016, 0.5, 0.42, DARK); [B(0.9 + i * 0.2, 1.0, 0.111, 0.08, 0.7, 0.004, DARK) for i in range(-2, 3)]; [C((0.75 + 0.35, y, 0.05), (0.75 + 0.35, y, 1.15), 0.012, DARK, 4) for y in (-0.7, 0.2)]; vents([(-1.1, 0.5, 0.91), (-0.4, -0.5, 0.91)])
    elif kind == 'barracks': wx(1.1, -0.7, -0.25, 0.3, 1); wx(1.1, 0.25, 0.7, 0.3, 1); [B(x, 0.95, 0.05, 0.34, 0.16, 0.12, (160, 144, 104), taper=0.2) for x in (-0.9, -0.5, -0.1)]; B(-0.3, 0, 0.88, 0.12, 0.12, 0.16, GREY_D)
    elif kind == 'factory': wy(1.2, -1.7, 1.3, 0.5, 9, 0.2); wx(1.4, 0.85, 1.15, 0.5, 1, 0.2); [B(1.415, y, 0.05, 0.01, 0.06, 0.7, YELLOW) for y in (-0.7, 0.7)]; [B(1.416, -0.6 + i * 0.3, 0.75 - 0.001, 0.012, 0.15, 0.06, YELLOW if i % 2 else DARK) for i in range(5)]; vents([(-1.0, -0.6, 1.17), (0.5, 0.6, 1.17), (-0.25, 0.0, 1.17)])
    elif kind == 'airfield': wy(1.5, -2.1, -1.1, 0.22, 3); wx(-1.0, 0.6, 1.4, 0.22, 2); B(2.2, 1.0, 0.05, 0.016, 0.6, 0.3, DARK); [B(-1.6 + i * 0.9, 0.05, 0.071, 0.5, 0.05, 0.004, YELLOW) for i in range(5)]; C((0.6, 1.1, 1.33), (0.6, 1.1, 1.75), 0.012, DARK, 4); t.extend(wing(1.0, 0.3, 0.3, 0.14, GREY, 0.14, 0.3)); C((0.7, -0.5, 0.14), (1.4, -0.5, 0.14), 0.05, GREY, 8); t.extend(fin(0.74, 0.14, 0.14, 0.17, GREY_D, -0.5))
    elif kind == 'radar': wx(0.7, -0.5, 0.5, 0.22, 3); wy(0.7, -0.5, 0.5, 0.22, 3); B(0.71, 0, 0.05, 0.012, 0.2, 0.14, DARK); vents([(-0.4, 0.4, 0.6)])
    elif kind == 'tech': wy(1.1, -0.9, 0.9, 0.18, 5); wx(1.1, -0.9, 0.9, 0.18, 5); [B(0, 0, z, 1.84, 1.84, 0.02, WHITE) for z in (0.78, 1.0)]; [B(0, 0, z, 1.34, 1.34, 0.02, WHITE) for z in (1.42, 1.6)]; B(1.11, 0, 0.05, 0.012, 0.4, 0.34, DARK)
    elif kind == 'cloner': wx(0.15, -0.9, 0.9, 0.35, 4); wy(1.1, -1.0, 0.0, 0.35, 3)
    elif kind == 'academy': wx(-0.6, 0.05, 1.15, 0.28, 3); wy(1.3, -1.7, -0.7, 0.28, 3); B(-0.59, 0.6, 0.05, 0.012, 0.24, 0.3, DARK)
    elif kind == 'depot': wy(0.7, -0.7, 0.7, 0.26, 4); [B(1.15, 0.0 + i * 0.01, 0.05 + i * 0.3, 0.3, 0.3, 0.3, (150, 110, 60)) for i in range(1)]; C((-0.6, 0.85, 0.05), (-0.6, 0.85, 0.35), 0.11, (176, 60, 44), 10); C((-0.35, 0.85, 0.05), (-0.35, 0.85, 0.35), 0.11, (70, 90, 120), 10)
    elif kind == 'silo': [B(math.cos(a_) * 0.95, math.sin(a_) * 0.95, 0.05, 0.1, 0.1, 0.6, DARK) for a_ in (0.4, 2.0, 3.6, 5.2)]; [B(0, 0, 0.56 + 0.002, 1.5, 0.08, 0.004, YELLOW), B(0, 0, 0.56 + 0.002, 0.08, 1.5, 0.004, YELLOW)]
    elif kind == 'bunker': [B(0.6, y, 0.3, 0.3, 0.2, 0.1, (160, 144, 104), taper=0.2) for y in (-0.5, 0.5)]; t.extend(gun(0.7, 0.24, 0.3, 0.014, brake=False))
    elif kind == 'wall': [B(0, y, 0.59, 1.0, 0.04, 0.05, DARK) for y in (-0.45, 0.45)]; B(0.503, 0, 0.15, 0.004, 0.7, 0.04, CONC_D); B(0, 0.503, 0.15, 0.7, 0.004, 0.04, CONC_D)
    corner = {'cloner': 1.15, 'academy': 1.2, 'hq': 1.6, 'power': 1.2, 'refinery': 1.25, 'barracks': 1.0, 'factory': 1.45, 'airfield': 1.5, 'radar': 0.95, 'tech': 1.3, 'depot': 0.9, 'silo': 1.1}.get(kind)
    if corner: C((corner, corner, 0.05), (corner, corner, 1.05), 0.022, DARK, 5); t.extend(fin(corner + 0.17, 0.26, 0.34, 0.78, TEAM, corner)); B(corner - 0.25, corner - 0.25, 0.05, 0.5, 0.5, 0.012, TEAM)
    return t
def prop(kind):
    t = []; G1, G2, G3, TR = (72,118,58), (56,98,48), (92,138,66), (96,70,48)
    if kind == 'tree_a': t += cyl((0, 0, 0), (0, 0, 0.5), 0.045, TR, 6) + prism(0, 0, 0.35, 0.3, 0.3, G2, 9, 1, 0.3) + prism(0.03, 0.02, 0.6, 0.24, 0.25, G1, 9, 1, 0.5) + prism(0, 0, 0.82, 0.14, 0.18, G3, 8, 1, 0.8)
    elif kind == 'tree_b': t += cyl((0, 0, 0), (0, 0, 0.3), 0.04, TR, 6) + prism(0, 0, 0.2, 0.26, 0.4, (48,88,56), 8, 1, 0.75) + prism(0, 0, 0.5, 0.2, 0.36, (58,100,62), 8, 1, 0.8) + prism(0, 0, 0.78, 0.13, 0.3, (70,112,70), 8, 1, 0.95)
    elif kind == 'tree_c': t += cyl((0, 0, 0), (0.04, 0.02, 0.75), 0.035, (120,96,64), 6) + sum((cyl((0.04, 0.02, 0.75), (0.04+math.cos(a)*0.3, 0.02+math.sin(a)*0.3, 0.68), 0.02, G1, 4) + prism(0.04+math.cos(a)*0.2, 0.02+math.sin(a)*0.2, 0.7, 0.1, 0.02, G3, 6) for a in np.linspace(0, 6.283, 8)[:-1]), [])
    elif kind == 'rock': t += prism(0, 0, 0, 0.3, 0.22, (128,124,120), 7, 0.8, 0.35) + prism(0.2, 0.12, 0, 0.16, 0.12, (108,104,100), 6, 1, 0.3)
    elif kind == 'ore': t += sum((prism(math.cos(a)*0.22*(k % 2 + 0.6), math.sin(a)*0.22*(k % 2 + 0.6), 0, 0.09, 0.1 + 0.05*(k % 3), (226,180,60) if k % 2 else (200,150,44), 5, 1, 0.6) for k, a in enumerate(np.linspace(0, 6.283, 9)[:-1])), []) + prism(0, 0, 0, 0.1, 0.2, (240,200,80), 5, 1, 0.7)
    elif kind == 'crate': t += box(0, 0, 0, 0.36, 0.36, 0.3, (164,124,72)) + box(0, 0, 0.3, 0.38, 0.08, 0.012, (110,80,44)) + box(0, 0, 0.3, 0.08, 0.38, 0.012, (110,80,44))
    elif kind == 'crate_money': t += box(0, 0, 0, 0.36, 0.36, 0.3, (70,110,70)) + box(0, 0, 0.3, 0.2, 0.2, 0.012, (226,190,70))
    elif kind == 'crate_medic': t += box(0, 0, 0, 0.36, 0.36, 0.3, WHITE) + box(0, 0, 0.3, 0.26, 0.08, 0.012, TEAM) + box(0, 0, 0.3, 0.08, 0.26, 0.012, TEAM)
    elif kind == 'barrel': t += cyl((0, 0, 0), (0, 0, 0.3), 0.11, (176,60,44), 10) + prism(0, 0, 0.3, 0.11, 0.01, DARK, 10) + cyl((0.2, 0.1, 0), (0.2, 0.1, 0.3), 0.11, (70,90,120), 10)
    elif kind == 'oil': t += box(0, 0, 0, 0.9, 0.9, 0.06, CONC_D) + cyl((0, 0, 0.06), (0, 0, 1.3), 0.03, DARK, 5) + sum((cyl((x, y, 0.06), (0, 0, 1.1), 0.02, STEEL, 4) for x, y in ((0.35, 0.35), (-0.35, 0.35), (0.35, -0.35), (-0.35, -0.35))), []) + box(0.45, 0, 0.06, 0.3, 0.2, 0.2, (176,60,44))
    elif kind == 'bridge': t += box(0, 0, 0.1, 1.0, 1.0, 0.07, CONC) + box(0, -0.47, 0.17, 1.0, 0.05, 0.14, STEEL) + box(0, 0.47, 0.17, 1.0, 0.05, 0.14, STEEL) + cyl((0, -0.35, -0.2), (0, -0.35, 0.1), 0.07, CONC_D, 8) + cyl((0, 0.35, -0.2), (0, 0.35, 0.1), 0.07, CONC_D, 8) + box(0, 0, 0.171, 0.5, 0.03, 0.002, WHITE)
    elif kind == 'house': t += box(0, 0, 0, 1.4, 1.1, 0.5, (206,190,160)) + box(0, 0, 0.5, 1.5, 1.2, 0.3, (98,106,120), taper=0.6) + box(0.705, -0.25, 0.2, 0.012, 0.2, 0.16, (58, 92, 122)) + box(0.1, 0.555, 0.2, 0.3, 0.012, 0.16, (58, 92, 122)) + box(0.71, 0.2, 0, 0.02, 0.22, 0.34, DARK)
    return t

def tile(kind, seed):
    rng = np.random.default_rng(seed); W, H = 64, 32; S = 4; a = np.zeros((H*S, W*S, 4)); yy, xx = np.mgrid[0:H*S, 0:W*S]; m = (np.abs(xx - W*S/2 + .5)/(W*S/2) + np.abs(yy - H*S/2 + .5)/(H*S/2)) <= 1.02
    base = {'grass': (98,132,66), 'grass2': (106,138,70), 'dirt': (140,118,84), 'sand': (196,178,128), 'water': (62,118,150), 'road': (98,98,100), 'ore': (112,128,66), 'snow': (226,230,232)}[kind]
    n = rng.normal(0, 1, (H*S//4+2, W*S//4+2)); n = np.asarray(Image.fromarray(((n - n.min())/(n.max()-n.min())*255).astype(np.uint8)).resize((W*S, H*S), Image.BICUBIC)).astype(float)/255 - 0.5
    fine = rng.normal(0, 0.035, (H*S, W*S)); amp = 0.16 if kind != 'road' else 0.05
    if kind == 'water': n = 0.5*np.sin(yy/5.0 + n*6) * 0.35
    for c in range(3): a[..., c] = np.clip(base[c] * (1 + n*amp*2 + fine), 0, 255)
    if kind == 'road': a[(np.abs(yy - H*S/2 - (xx - W*S/2)*0.5) < 2) & ((xx // 14) % 2 == 0), :3] = 220
    if kind.startswith('grass'):
        for _ in range(26): px, py = rng.integers(8, W*S-8), rng.integers(4, H*S-4); a[py:py+3, px:px+2, :3] = np.clip(np.array(base) * rng.uniform(0.78, 1.2), 0, 255)
    if kind == 'ore':
        for _ in range(16): px, py = rng.integers(40, W*S-40), rng.integers(24, H*S-24); a[py:py+7, px:px+9, :3] = (226,180,60) if rng.random() < 0.6 else (180,136,40)
    a[..., 3] = m*255
    return Image.fromarray(a.astype(np.uint8), 'RGBA').resize((W, H), Image.LANCZOS)

S_ = soldier
UNITS = [  # id, Vietnamese name, model, sprite size, scale
 ('rifleman', 'Lính bộ binh', lambda: S_(), 48, 1.7), ('mg', 'Lính súng máy', lambda: S_(hat='cap', hatcol=(58, 62, 56), weapon='mg', vest=(86, 98, 66), extra='belt'), 56, 1.7), ('antitank', 'Lính chống tăng', lambda: S_(hatcol=(70, 84, 54), weapon='rpg', vest=(70, 84, 54), extra='rockets'), 56, 1.7),
 ('sniper', 'Lính bắn tỉa', lambda: S_(hat='boonie', hatcol=(74, 96, 54), weapon='sniper', extra='ghillie'), 56, 1.7), ('mortar', 'Lính súng cối', lambda: S_(hatcol=(120, 110, 84), weapon='mortar', vest=(120, 110, 84), extra='shells'), 56, 1.7), ('flamer', 'Lính phun lửa', lambda: S_(hat='hood', hatcol=(48, 48, 52), weapon='flame', vest=(56, 56, 60)), 56, 1.7),
 ('manpads', 'Lính phòng không vác vai', lambda: S_(hat='cap', hatcol=(84, 100, 128), weapon='manpads', vest=(84, 100, 128)), 56, 1.7), ('engineer', 'Công binh', lambda: S_(hatcol=YELLOW, weapon='tool', vest=(240, 200, 60)), 48, 1.7), ('medic', 'Quân y', lambda: S_(hatcol=WHITE, weapon='medic', vest=WHITE, pack=(WHITE, 0.16)), 48, 1.7),
 ('scout', 'Trinh sát', lambda: S_(hat='boonie', hatcol=(160, 146, 104), weapon='binoc', vest=(160, 146, 104), extra='radio'), 48, 1.7), ('commando', 'Đặc nhiệm', lambda: S_(hat='hood', hatcol=(30, 32, 36), weapon='smg', vest=(30, 32, 36), pack=((30, 32, 36), 0.12), extra='nvg'), 48, 1.7), ('para', 'Lính dù', lambda: S_(hat='beret', hatcol=(110, 160, 220), pack=((232, 232, 224), 0.2), vest=(110, 160, 220)), 48, 1.7),
 ('harvester', 'Xe khai thác', lambda: apc('tan', 4, 1.05, 'harvest', tracked=True), 104, 0.95), ('recon', 'Xe trinh sát', lambda: apc('olive', 2, 0.74, 'mg'), 88, 1.0), ('apc', 'Xe bọc thép chở quân', lambda: apc('olive', 4, 1.0, 'mg'), 100, 0.95), ('ifv', 'Xe chiến đấu bộ binh', lambda: apc('olive', 4, 1.0, 'cannon', tracked=True), 100, 0.95),
 ('light_tank', 'Xe tăng hạng nhẹ', lambda: tank('olive', 0.9, 0.54, 0.17, 0.21, 0.13, 0.5, 0.025), 96, 0.95), ('mbt', 'Xe tăng chủ lực', lambda: tank(), 104, 0.95), ('heavy_tank', 'Xe tăng hạng nặng', lambda: tank('olive', 1.16, 0.68, 0.23, 0.29, 0.17, 0.7, 0.04, skirts=True), 112, 0.95), ('tank_destroyer', 'Pháo chống tăng tự hành', lambda: casemate(), 112, 0.95),
 ('spg', 'Pháo tự hành', lambda: spg(), 112, 0.95), ('mlrs', 'Pháo phản lực', lambda: spg(rockets=12, tracked=False), 104, 0.95), ('flame_tank', 'Xe phun lửa', lambda: apc('olive', 4, 0.98, 'flame', tracked=True), 104, 0.95), ('spaag', 'Xe phòng không', lambda: apc('olive', 4, 0.96, 'aa', tracked=True), 100, 0.95),
 ('sam', 'Xe tên lửa phòng không', lambda: apc('olive', 4, 1.02, 'sam'), 104, 0.95), ('repair', 'Xe sửa chữa', lambda: apc('olive', 3, 0.96, 'crane'), 100, 0.95), ('bridgelayer', 'Xe rà phá, bắc cầu', lambda: apc('olive', 4, 1.0, 'bridge', tracked=True), 128, 0.9), ('command', 'Xe chỉ huy', lambda: apc('olive', 4, 1.0, 'dish', high=True), 104, 0.95),
 ('mcv', 'Xe nhà chính', lambda: apc('olive', 4, 1.3, None, tracked=True, high=True) + box(-0.12, 0, 0.45, 0.8, 0.5, 0.22, CONC, 0.12) + box(-0.12, 0, 0.67, 0.5, 0.3, 0.1, GLASS) + box(0.5, 0, 0.45, 0.22, 0.4, 0.14, OLIVE_D) + cyl((-0.4, 0.18, 0.67), (-0.4, 0.18, 1.0), 0.012, DARK, 4) + box(-0.12, 0, 0.675, 0.84, 0.54, 0.02, TEAM), 136, 0.95),
 ('uav_scout', 'Máy bay trinh sát không người lái', lambda: plane('grey', 0.5, 0.4, 'drone'), 96, 1.0), ('uav_armed', 'Máy bay không người lái vũ trang', lambda: plane('grey', 0.66, 0.55, 'drone'), 112, 1.0), ('heli_transport', 'Trực thăng vận tải', lambda: heli(big=True, armed=False), 128, 0.95), ('heli_attack', 'Trực thăng vũ trang', lambda: heli(), 120, 0.95),
 ('fighter', 'Tiêm kích', lambda: plane('grey', 0.95, 0.4, 'fighter'), 120, 0.95), ('attacker', 'Cường kích', lambda: plane('olive', 0.95, 0.52, 'attack'), 128, 0.95), ('bomber', 'Máy bay ném bom', lambda: plane('grey', 1.25, 0.62, 'bomber'), 144, 0.9), ('transport_plane', 'Máy bay vận tải thả dù', lambda: plane('olive', 1.3, 0.72, 'cargo'), 152, 0.9),
 # one (Việt Nam: two) of each country's own
 ('vn_dac_cong', 'VN · Đặc công', lambda: S_((62,84,58), (44,62,42), 'boonie', (50,70,46), 'satchel'), 48, 1.7), ('vn_dia_dao', 'VN · Cửa địa đạo', lambda: prism(0, 0, 0, 0.42, 0.1, (110,92,62), 10, 1, 0.3) + prism(0, 0, 0.1, 0.24, 0.02, (30,26,22), 10) + box(0.26, 0, 0.1, 0.3, 0.34, 0.03, (86,110,60)) + box(-0.3, 0.2, 0, 0.1, 0.1, 0.3, TEAM, 0.6), 80, 1.3),
 ('us_airborne', 'Hoa Kỳ · Lính dù', lambda: S_((128,134,96), (98,104,72), 'helmet', pack=((98,104,72), 0.16), extra='chute'), 64, 1.5), ('ru_heavy', 'Nga · Xe tăng hạng nặng', lambda: tank('forest', 1.18, 0.7, 0.2, 0.3, 0.13, 0.76, 0.042, skirts=True), 112, 0.95), ('cn_mlrs', 'Trung Quốc · Pháo phản lực tầm xa', lambda: spg('forest', rockets=16, tracked=False), 112, 0.95),
 ('uk_sas', 'Anh · Lính đặc nhiệm', lambda: S_((70,74,70), (50,54,52), 'beret', (196,180,140), 'smg'), 48, 1.7), ('fr_gun', 'Pháp · Đại pháo cố định', lambda: prism(0, 0, 0, 0.5, 0.16, CONC, 10) + prism(0, 0, 0.16, 0.34, 0.2, OLIVE, 10, 1, 0.15) + gun(0.1, 0.3, 1.0, 0.05, 0, 0.3) + box(-0.1, 0, 0.365, 0.2, 0.3, 0.01, TEAM), 128, 0.9), ('de_td', 'Đức · Pháo chống tăng tự hành', lambda: casemate('grey', 0.95), 120, 0.95),
 ('it_recon', 'Ý · Xe trinh sát bánh lốp', lambda: apc('tan', 4, 0.98, 'big'), 104, 0.95), ('es_legion', 'Tây Ban Nha · Lính lê dương', lambda: S_((150,150,110), (112,112,82), 'cap', (112,112,82), 'rifle', ((112,112,82), 0.12)), 48, 1.7), ('pl_cav', 'Ba Lan · Kỵ binh cơ giới', lambda: apc('forest', 4, 1.04, 'cannon'), 104, 0.95),
 ('se_stank', 'Thuỵ Điển · Xe tăng không tháp pháo', lambda: tracks(1.0, 0.56) + box(0, 0, 0.1, 1.0, 0.44, 0.1, FOREST) + box(-0.05, 0, 0.2, 0.9, 0.44, 0.12, FOREST, 0.2) + gun(0.3, 0.26, 0.74, 0.03) + stripe(-0.2, 0.325), 112, 0.95), ('tr_uav', 'Thổ Nhĩ Kỳ · UAV vũ trang', lambda: plane('grey', 0.7, 0.66, 'drone') + cyl((0, 0.3, 0.68), (0.14, 0.3, 0.68), 0.02, DARK, 5) + cyl((0, -0.3, 0.68), (0.14, -0.3, 0.68), 0.02, DARK, 5), 120, 1.0),
 ('il_intercept', 'Israel · Hệ thống đánh chặn', lambda: apc('tan', 4, 1.04, 'sam') + box(0.3, 0, 0.44, 0.2, 0.3, 0.16, TAN_D), 104, 0.95), ('eg_tank', 'Ai Cập · Xe tăng sa mạc', lambda: tank('tan'), 104, 0.95), ('sa_heavy_apc', 'Ả Rập Xê Út · Xe bọc thép hạng nặng', lambda: apc('tan', 4, 1.08, 'cannon', high=True), 104, 0.95),
 ('ir_missile', 'Iran · Tên lửa đạn đạo tầm ngắn', lambda: apc('tan', 4, 1.1, 'missile'), 120, 0.95), ('in_mountain', 'Ấn Độ · Bộ binh sơn cước', lambda: S_((124,132,110), (92,100,82), 'beret', (60,90,60), 'rifle', ((92,100,82), 0.18)), 48, 1.7), ('pk_gun', 'Pakistan · Pháo kéo hạng nặng', lambda: spg('tan', 0.95, 0.5, towed=True), 128, 0.9),
 ('jp_tank', 'Nhật Bản · Xe tăng công nghệ cao', lambda: tank('forest', 1.0, 0.58, 0.18, 0.26, 0.13, 0.66, 0.03, skirts=True) + box(-0.14, 0.12, 0.42, 0.08, 0.08, 0.06, GLASS), 104, 0.95), ('kr_spg', 'Hàn Quốc · Pháo tự hành bắn loạt', lambda: spg('forest', 1.0, 0.4), 120, 0.95), ('kp_aa', 'Triều Tiên · Pháo cao xạ tự hành', lambda: apc('forest', 4, 0.98, 'aa', tracked=True), 100, 0.95),
 ('th_hauler', 'Thái Lan · Xe kéo hạng nặng', lambda: apc('forest', 4, 1.12, 'crane', high=True), 108, 0.95), ('id_marine', 'Indonesia · Lính thuỷ đánh bộ', lambda: S_((96,104,130), (70,78,102), 'beret', (120,60,120), 'rifle'), 48, 1.7), ('sg_ew', 'Singapore · Xe tác chiến điện tử', lambda: apc('forest', 4, 1.0, 'dish', high=True) + prism(0.25, 0, 0.5, 0.1, 0.1, WHITE, 8, 1, 0.5), 104, 0.95),
 ('au_recon', 'Úc · Trinh sát đặc nhiệm', lambda: S_((160,146,104), (120,108,76), 'boonie', (120,108,76), 'sniper'), 56, 1.7), ('ca_sniper', 'Canada · Bắn tỉa tầm cực xa', lambda: S_((150,156,150), (112,118,112), 'hood', (200,204,200), 'sniper'), 56, 1.7), ('br_jungle', 'Brazil · Biệt kích rừng rậm', lambda: S_((60,90,56), (42,66,40), 'boonie', (42,66,40), 'flame'), 56, 1.7),
 ('mx_light', 'Mexico · Xe tấn công hạng nhẹ', lambda: apc('tan', 2, 0.7, 'mg') + cyl((-0.2, 0.2, 0.3), (0.1, 0.2, 0.5), 0.012, DARK, 4), 88, 1.0), ('za_mrap', 'Nam Phi · Xe bọc thép chống mìn', lambda: lift(apc('tan', 2, 0.9, 'mg', high=True), 0.05) + wheels([-0.3, 0.3], 0.5, 0.14), 100, 0.95), ('cu_guerrilla', 'Cuba · Du kích', lambda: S_((110,120,84), (82,90,60), 'cap', (82,90,60), 'rifle'), 48, 1.7),
]
BUILDINGS = [('hq', 'Sở chỉ huy', 352, 1.0), ('power', 'Nhà máy điện', 288, 1.0), ('refinery', 'Nhà máy lọc quặng', 336, 1.0), ('barracks', 'Trại lính', 272, 1.0), ('factory', 'Xưởng xe', 400, 1.0), ('airfield', 'Sân bay', 448, 1.0), ('radar', 'Trạm radar', 256, 1.0), ('tech', 'Trung tâm công nghệ', 320, 1.0), ('depot', 'Kho quân nhu', 240, 1.0), ('bunker', 'Lô cốt', 176, 1.0), ('aa', 'Trận địa phòng không', 176, 1.0), ('wall', 'Tường', 112, 1.0), ('gate', 'Cổng', 112, 1.0), ('silo', 'Bệ phóng tên lửa', 288, 1.0), ('cloner', 'Nhà nhân đôi', 272, 1.0), ('academy', 'Nhà huấn luyện', 336, 1.0)]
PROPS = [('tree_a', 'Cây lá rộng'), ('tree_b', 'Cây thông'), ('tree_c', 'Cây cọ'), ('rock', 'Đá'), ('ore', 'Quặng'), ('oil', 'Giếng dầu'), ('bridge', 'Nhịp cầu'), ('house', 'Nhà dân'), ('crate', 'Thùng tiếp tế'), ('crate_money', 'Thùng tiền'), ('crate_medic', 'Thùng cứu thương'), ('barrel', 'Thùng phuy')]
TILES = ['grass', 'grass2', 'dirt', 'sand', 'water', 'road', 'ore', 'snow']

if __name__ == '__main__':
    only = sys.argv[2] if len(sys.argv) > 2 else 'all'; manifest = {'units': {}, 'buildings': {}, 'terrain': {}}
    if only in ('all', 'units'):
        for uid, name, model, size, scale in UNITS:
            tris = model(); strip = Image.new('RGBA', (size*8, size))
            for i in range(8): strip.alpha_composite(render(tris, i*45, size, scale, (0.5, 0.78 if size <= 64 else 0.7)), (i*size, 0))
            strip.save(f'{OUT}/units/{uid}.png'); manifest['units'][uid] = {'name': name, 'size': size, 'facings': 8}
    if only in ('all', 'rest'):
        for bid, name, size, scale in BUILDINGS: render(building(bid), 0, size, scale, (0.5, 0.62)).save(f'{OUT}/buildings/{bid}.png'); manifest['buildings'][bid] = {'name': name, 'size': size}
        for pid, name in PROPS: render(prop(pid), 20, 96, 1.0, (0.5, 0.75)).save(f'{OUT}/terrain/{pid}.png'); manifest['terrain'][pid] = {'name': name, 'size': 96}
        for k in TILES:
            for v in range(3): tile(k, hash(k) % 1000 + v).save(f'{OUT}/terrain/tile_{k}_{v}.png')
            manifest['terrain'][f'tile_{k}'] = {'variants': 3, 'w': 64, 'h': 32}
    json.dump(manifest, open(f'{OUT}/manifest_{only}.json', 'w'), ensure_ascii=False, indent=1); print('done', only)
