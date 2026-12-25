"""A soldier with a skeleton: the same body dressed, armed and posed from a description.
Measures are in metres on a 1.78 m man and scaled to the game at the end. He faces +x; y is his left; z is up."""
import math
import numpy as np
from r3 import Mesh, capsule, ball, box, tube, mat, rot_y, rot_z, rot_x

S = 0.30                                    # game units per metre (a slightly heroic scale, so a man reads at 70 px)
def V(*v): return np.array(v, float)

# ---- materials every figure shares
SKIN = mat('skin'); BOOT = mat('rubber', c=(44, 38, 34)); GLOVE = mat('cloth', c=(58, 60, 52)); GUNM = mat('metal', c=(52, 54, 58), spec=0.45, gloss=30.0); WOODM = mat('wood', c=(124, 78, 44))
POLY = mat('flat', c=(46, 48, 44)); STRAP = mat('cloth', c=(64, 62, 50)); TEAMM = mat('team'); GLASSM = mat('glass'); STEELM = mat('metal', c=(150, 154, 150), spec=0.6); BLACKC = mat('cloth', c=(34, 36, 40))
TUBEG = mat('metal', c=(82, 96, 66), spec=0.2, gloss=14.0); SKYB = mat('metal', c=(120, 140, 170), spec=0.3); YEL = mat('metal', c=(214, 176, 60), spec=0.3); STRAW = mat('wood', c=(208, 182, 122)); WHITEC = mat('cloth', c=(226, 226, 218))

def ik(sh, target, a, b, pole):
    """Elbow position for an arm from shoulder to target with bones a and b, bent toward `pole`."""
    d = target - sh; L = np.linalg.norm(d); L = min(max(L, abs(a - b) + 1e-3), a + b - 1e-3); along = d / np.linalg.norm(d); x = (a * a - b * b + L * L) / (2 * L); h = math.sqrt(max(a * a - x * x, 0)); p = pole - along * np.dot(pole, along); p /= np.linalg.norm(p); return sh + along * x + p * h, sh + along * L

def weapon(kind):
    """A weapon lying along +x with its grip at the origin. Returns the mesh and how far ahead the left hand holds it."""
    m = Mesh(); lh = 0.30
    if kind in ('ak', 'rifle', 'carbine', 'bullpup', 'smg', 'sniper', 'mg', 'satchel'):
        L = {'ak': 0.50, 'rifle': 0.52, 'carbine': 0.42, 'bullpup': 0.34, 'smg': 0.26, 'sniper': 0.72, 'mg': 0.66, 'satchel': 0.46}[kind]; wood = kind in ('ak', 'satchel')
        m.extend(box((0.04, 0, -0.02), (0.26, 0.045, 0.075), GUNM)); m.extend(tube((0.15, 0, 0.03), (L, 0, 0.03), 0.014 if kind != 'mg' else 0.02, GUNM, 8))
        m.extend(box((0.26, 0, -0.005), (0.2 if kind != 'smg' else 0.1, 0.05, 0.055), WOODM if wood else POLY))                       # handguard
        if kind == 'bullpup': m.extend(box((-0.16, 0, -0.03), (0.22, 0.05, 0.1), POLY)); m.extend(box((-0.1, 0, -0.14), (0.045, 0.03, 0.12), GUNM, R=rot_y(0.2)))
        else:
            m.extend(box((-0.2, 0, -0.03), (0.26, 0.04, 0.07), WOODM if wood else POLY, taper=0.2, R=rot_y(-0.08)))                 # stock
            m.extend(box((0.02, 0, -0.16), (0.045, 0.03, 0.15), GUNM, R=rot_y(0.3 if wood else 0.1)))                               # magazine: curved forward on an AK
        m.extend(box((-0.02, 0, -0.11), (0.035, 0.035, 0.1), POLY, R=rot_y(-0.25)))                                                  # pistol grip
        if kind == 'sniper': m.extend(tube((0.0, 0, 0.085), (0.2, 0, 0.085), 0.022, GUNM, 8)); m.extend(tube((0.5, 0, 0.03), (0.62, -0.04, -0.2), 0.006, GUNM, 4)); m.extend(tube((0.5, 0, 0.03), (0.62, 0.04, -0.2), 0.006, GUNM, 4)); lh = 0.34
        if kind == 'mg': m.extend(box((0.06, -0.06, -0.14), (0.14, 0.09, 0.12), mat('metal', c=(76, 88, 60), spec=0.2))); m.extend(tube((0.5, 0, 0.03), (0.6, -0.05, -0.22), 0.007, GUNM, 4)); m.extend(tube((0.5, 0, 0.03), (0.6, 0.05, -0.22), 0.007, GUNM, 4)); lh = 0.36
        if kind in ('rifle', 'carbine'): m.extend(box((0.06, 0, 0.055), (0.08, 0.03, 0.04), GUNM))                                    # optic
        m.extend(tube((L - 0.04, 0, 0.03), (L, 0, 0.03), 0.02, GUNM, 8))                                                               # muzzle
        if kind == 'smg': lh = 0.2
        if kind == 'bullpup': lh = 0.22
    elif kind in ('rpg', 'manpads', 'rpo'):
        c = {'rpg': TUBEG, 'manpads': SKYB, 'rpo': TUBEG}[kind]; r = {'rpg': 0.04, 'manpads': 0.045, 'rpo': 0.055}[kind]
        m.extend(tube((-0.55, 0, 0.0), (0.55, 0, 0.0), r, c, 10)); m.extend(box((0.0, 0, -0.14), (0.04, 0.035, 0.12), POLY)); m.extend(box((0.22, 0, -0.12), (0.04, 0.035, 0.1), POLY))
        if kind == 'rpg': m.extend(capsule((0.55, 0, 0), (0.78, 0, 0), 0.062, 0.02, mat('metal', c=(70, 84, 54), spec=0.2), 10)); m.extend(capsule((-0.55, 0, 0), (-0.68, 0, 0), 0.04, 0.07, GUNM, 10, caps=False))
        if kind == 'manpads': m.extend(box((0.3, 0, 0.04), (0.16, 0.09, 0.09), mat('metal', c=(70, 84, 110), spec=0.3))); m.extend(ball((0.56, 0, 0), 0.05, GLASSM, 8, 4))
        lh = 0.22
    elif kind == 'flame':
        m.extend(tube((-0.05, 0, 0), (0.5, 0, 0), 0.018, GUNM, 8)); m.extend(box((0.0, 0, -0.1), (0.035, 0.035, 0.1), POLY)); m.extend(capsule((0.5, 0, 0), (0.58, 0, 0), 0.03, 0.022, GUNM, 8)); lh = 0.28
    elif kind == 'mortar': m.extend(tube((0.0, 0, 0.0), (0.62, 0, 0.0), 0.04, mat('metal', c=(80, 86, 80), spec=0.3), 10)); m.extend(ball((0.0, 0, 0), (0.03, 0.1, 0.1), GUNM, 8, 3)); lh = 0.3
    elif kind == 'tool': m.extend(box((0.1, 0, -0.16), (0.26, 0.12, 0.16), mat('metal', c=(60, 90, 150), spec=0.3))); m.extend(tube((0.0, 0, -0.02), (0.2, 0, -0.02), 0.012, GUNM, 5)); lh = 0.2
    elif kind == 'medic': m.extend(box((0.1, 0, -0.16), (0.24, 0.12, 0.16), WHITEC)); m.extend(box((0.1, 0.062, -0.1), (0.1, 0.004, 0.03), mat('flat', c=(30, 150, 80)))); m.extend(box((0.1, 0.062, -0.135), (0.03, 0.004, 0.1), mat('flat', c=(30, 150, 80)))); lh = 0.2
    elif kind == 'binoc': m.extend(box((0.02, 0, 0.0), (0.1, 0.11, 0.05), GUNM)); lh = 0.05
    elif kind == 'bayonet':   # a rifle carried upright at the shoulder, bayonet fixed
        m.extend(box((0.0, 0, -0.03), (0.6, 0.04, 0.06), WOODM)); m.extend(tube((0.2, 0, 0.02), (0.72, 0, 0.02), 0.012, GUNM, 8)); m.extend(capsule((0.72, 0, 0.02), (0.95, 0, 0.02), 0.008, 0.002, STEELM, 6)); lh = 0.25
    return m, lh

def aim_matrix(d, roll=0.0):
    """Turns +x to direction d, keeping the weapon upright."""
    x = d / np.linalg.norm(d); y = np.cross([0, 0, 1.0], x); y /= np.linalg.norm(y); z = np.cross(x, y); return np.stack([x, y, z], axis=1) @ rot_x(roll)

def soldier(look, pose='idle', phase=0.0):
    """look: dict(uniform, vest, helmet/hat, weapon, pack, extras...). pose: idle, walk (phase 0..1), fire, swim."""
    U, VEST = look['uniform'], look.get('vest'); hat = look.get('hat', 'helmet'); HATM = look.get('hatmat', U); wk = look.get('weapon', 'rifle'); ex = set(look.get('extra', ())); m = Mesh()
    walk = pose == 'walk'; fire = pose == 'fire'; p = phase * 2 * math.pi
    lean = 0.09 if walk else 0.16 if fire else 0.04
    # The gait is driven by where each foot is, not by swinging stiff legs: a foot stays planted and slides back under the
    # body for six tenths of the stride, then lifts, swings through in an arc and comes down heel first. The hips drop a
    # little each time the weight is on both feet, shift toward the standing leg, and turn with the leg that swings; the
    # chest turns the other way and the head stays level, as when a man really walks.
    L1, L2 = 0.44, 0.44; stride, lift = 0.60, 0.13
    def foot(u):
        u %= 1.0
        if u < 0.6: return stride * (0.5 - u / 0.6), 0.0, 0.0                      # planted
        s_ = (u - 0.6) / 0.4; e = s_ * s_ * (3 - 2 * s_); return stride * (-0.5 + e), lift * math.sin(math.pi * s_) ** 0.85, 0.75 * math.sin(math.pi * min(s_ * 1.6, 1.0)) * (1 - s_) - 0.25 * max(0, s_ - 0.75) * 4
    if walk: bob = -0.022 * math.cos(2 * p) - 0.006; sway = 0.022 * math.sin(p); yaw = 0.13 * math.sin(p + 0.6); base = 0.865
    elif fire: bob, sway, yaw, base = 0.0, 0.0, -0.18, 0.80
    else: bob, sway, yaw, base = 0.0, 0.006, 0.05, 0.905
    pel = V(0, sway, base + 0.085 + bob); cy, sy_ = math.cos(yaw), math.sin(yaw)
    for sd, ph in ((1, phase), (-1, phase + 0.5)):
        if walk: fx, fz, pitch = foot(ph + 0.3)
        elif fire: fx, fz, pitch = (0.26, 0.0, 0.0) if sd == 1 else (-0.30, 0.0, 0.0)
        else: fx, fz, pitch = (0.06, 0.0, 0.0) if sd == 1 else (-0.05, 0.0, 0.0)
        hip = pel + V(-sy_ * sd * 0.095, cy * sd * 0.095, 0); ank = V(fx, sd * (0.085 if walk else 0.11), 0.085 + fz + (0.05 * max(0, pitch)))
        knee, ank = ik(hip, ank, L1, L2, V(1.0, sd * 0.12, 0.25))
        m.extend(capsule(hip, knee, 0.082, 0.062, U, 10)); m.extend(capsule(knee, ank, 0.06, 0.046, U, 10))
        if 'kneepads' in ex: kd = knee - hip; kd /= np.linalg.norm(kd); m.extend(ball(knee + V(0.04, 0, 0.0), (0.04, 0.055, 0.06), POLY, 8, 4))
        m.extend(capsule(ank + V(-0.03 * math.cos(pitch), 0, -0.03 + 0.03 * math.sin(pitch)), ank + V(0.17 * math.cos(pitch), 0, -0.045 - 0.17 * math.sin(pitch)), 0.05, 0.042, BOOT, 8)); m.extend(capsule(ank + V(0, 0, 0.1), ank + V(0, 0, -0.02), 0.052, 0.055, BOOT, 8))
        if 'fins' in ex and pose == 'swim': m.extend(box(ank + V(0.2, 0, -0.08), (0.34, 0.16, 0.02), BLACKC, taper=-0.3))
    tw = -yaw * 0.7 if walk else yaw * 0.5; ct, st = math.cos(tw), math.sin(tw)                                   # the chest turns against the hips
    chest = pel + V(lean * 0.3, -sway * 0.5, 0.30); neck = pel + V(lean * 0.55, -sway * 0.9, 0.56 - bob * 0.35); head = neck + V(0.02 + lean * 0.15, 0, 0.155 - bob * 0.3)
    m.extend(ball(pel + V(0, 0, 0.03), (0.125, 0.165, 0.12), U, 12, 6))
    m.extend(capsule(pel + V(0, 0, 0.08), neck + V(0, 0, -0.07), 0.112, 0.122, U, 14, squash=1.52, side=(1, 0, 0)))
    m.extend(capsule(pel + V(0, 0, 0.03), pel + V(0, 0, 0.07), 0.132, 0.132, STRAP, 14, squash=1.34, side=(1, 0, 0), caps=False))            # belt
    if VEST is not None:   # plate carrier with pouches across the front
        m.extend(capsule(pel + V(lean * 0.2, 0, 0.17), neck + V(-0.005, 0, -0.11), 0.136, 0.14, VEST, 14, squash=1.34, side=(1, 0, 0)))
        for y in (-0.1, 0.0, 0.1): m.extend(box(pel + V(0.135 + lean * 0.25, y, 0.19), (0.05, 0.075, 0.13), VEST))
        m.extend(box(chest + V(0.12, 0.09, 0.08), (0.03, 0.06, 0.05), POLY))                                                                    # radio
    m.extend(capsule(neck + V(0, 0, -0.03), head + V(0, 0, -0.06), 0.052, 0.05, SKIN, 8))
    hd = ball(head, (0.098, 0.088, 0.118), SKIN if 'balaclava' not in ex and hat != 'mask' else BLACKC, 12, 7); m.extend(hd)
    if 'balaclava' in ex or hat == 'mask': m.extend(box(head + V(0.085, 0, 0.0), (0.02, 0.12, 0.03), SKIN if hat != 'mask' else GLASSM))
    # headgear
    if hat == 'helmet':
        m.extend(ball(head + V(-0.005, 0, 0.025), (0.122, 0.112, 0.118), HATM, 14, 6, bottom=-0.12)); m.extend(ball(head + V(0, 0, 0.012), (0.128, 0.118, 0.02), HATM, 14, 2))
        if 'nvg' in ex: m.extend(box(head + V(0.1, 0, 0.1), (0.05, 0.09, 0.04), POLY)); m.extend(tube(head + V(0.12, 0.022, 0.1), head + V(0.17, 0.022, 0.07), 0.016, GUNM, 6)); m.extend(tube(head + V(0.12, -0.022, 0.1), head + V(0.17, -0.022, 0.07), 0.016, GUNM, 6))
        if 'goggles' in ex: m.extend(box(head + V(0.09, 0, 0.07), (0.03, 0.14, 0.04), GLASSM))
    elif hat == 'pith':     # the Vietnamese sun helmet: a low crown over a broad even brim
        m.extend(ball(head + V(0, 0, 0.055), (0.165, 0.16, 0.016), HATM, 16, 2)); m.extend(ball(head + V(0, 0, 0.06), (0.118, 0.11, 0.095), HATM, 14, 5, bottom=0.0)); m.extend(ball(head + V(0.108, 0, 0.085), (0.012, 0.02, 0.02), YEL, 6, 3))
    elif hat == 'boonie': m.extend(ball(head + V(0, 0, 0.07), (0.17, 0.165, 0.014), HATM, 16, 2)); m.extend(ball(head + V(0, 0, 0.07), (0.105, 0.098, 0.075), HATM, 12, 4, bottom=0.0))
    elif hat == 'cone':     # nón lá: a wide shallow cone of palm leaf
        m.extend(capsule(head + V(0, 0, 0.05), head + V(0, 0, 0.2), 0.24, 0.012, STRAW, 18, caps=False)); m.extend(tube(head + V(0, 0.08, 0.05), head + V(0.02, 0.06, -0.09), 0.006, BLACKC, 4)); m.extend(tube(head + V(0, -0.08, 0.05), head + V(0.02, -0.06, -0.09), 0.006, BLACKC, 4))
    elif hat == 'beret': m.extend(ball(head + V(-0.005, 0.02, 0.085), (0.118, 0.125, 0.045), HATM, 14, 4)); m.extend(ball(head + V(0.09, 0.045, 0.095), (0.012, 0.022, 0.022), YEL, 6, 3))
    elif hat == 'cap': m.extend(ball(head + V(-0.005, 0, 0.06), (0.105, 0.098, 0.075), HATM, 12, 4, bottom=0.0)); m.extend(box(head + V(0.12, 0, 0.062), (0.1, 0.13, 0.012), HATM))
    elif hat == 'peaked':   # a dress cap: wide flat crown, dark visor, gold badge
        m.extend(capsule(head + V(0, 0, 0.07), head + V(-0.01, 0, 0.115), 0.1, 0.135, HATM, 16, caps=False)); m.extend(ball(head + V(-0.01, 0, 0.115), (0.135, 0.135, 0.02), HATM, 16, 3, bottom=0.0)); m.extend(box(head + V(0.115, 0, 0.066), (0.08, 0.15, 0.012), BLACKC)); m.extend(ball(head + V(0.1, 0, 0.1), (0.012, 0.026, 0.026), YEL, 6, 3)); m.extend(capsule(head + V(0, 0, 0.068), head + V(0, 0, 0.082), 0.102, 0.102, TEAMM, 16, caps=False))
    elif hat == 'hood': m.extend(ball(head + V(-0.01, 0, 0.01), (0.115, 0.105, 0.135), HATM, 12, 6)); m.extend(box(head + V(0.088, 0, 0.0), (0.02, 0.11, 0.05), SKIN))
    elif hat == 'kepi': m.extend(tube(head + V(0, 0, 0.065), head + V(0, 0, 0.16), 0.1, HATM, 14)); m.extend(box(head + V(0.11, 0, 0.066), (0.08, 0.14, 0.012), BLACKC)); m.extend(tube(head + V(0, 0, 0.065), head + V(0, 0, 0.085), 0.102, BLACKC, 14))
    elif hat == 'bearskin': m.extend(capsule(head + V(0, 0, 0.05), head + V(-0.01, 0, 0.3), 0.115, 0.1, mat('foliage', c=(34, 32, 34), grain=200.0), 14)); m.extend(tube(head + V(0.06, 0.06, -0.02), head + V(0.07, -0.06, -0.06), 0.008, YEL, 4))
    elif hat == 'slouch': m.extend(ball(head + V(0, 0, 0.07), (0.185, 0.18, 0.014), HATM, 16, 2)); m.extend(ball(head + V(0, 0, 0.07), (0.105, 0.1, 0.085), HATM, 12, 4, bottom=0.0)); m.extend(box(head + V(0, 0.16, 0.07), (0.2, 0.012, 0.09), HATM))
    elif hat == 'plume':    # the Bersaglieri helmet with its fall of black cock feathers
        m.extend(ball(head + V(-0.005, 0, 0.025), (0.122, 0.112, 0.118), U, 14, 6, bottom=-0.12))
        for i in range(7): m.extend(capsule(head + V(0, -0.09, 0.1), head + V(-0.05 - i * 0.02, -0.2 - i * 0.012, 0.0 - i * 0.02), 0.03, 0.008, mat('foliage', c=(30, 34, 32), grain=220.0), 5))
    elif hat == 'alpine': m.extend(ball(head + V(0, 0, 0.07), (0.15, 0.145, 0.014), HATM, 16, 2)); m.extend(ball(head + V(0, 0, 0.07), (0.1, 0.095, 0.09), HATM, 12, 4, bottom=0.0)); m.extend(capsule(head + V(-0.02, 0.09, 0.1), head + V(-0.1, 0.11, 0.36), 0.012, 0.003, BLACKC, 4))
    elif hat == 'ushanka': m.extend(ball(head + V(0, 0, 0.05), (0.128, 0.12, 0.1), HATM, 12, 5, bottom=-0.1)); m.extend(box(head + V(0, 0.11, -0.05), (0.1, 0.03, 0.11), HATM)); m.extend(box(head + V(0, -0.11, -0.05), (0.1, 0.03, 0.11), HATM)); m.extend(box(head + V(0.105, 0, 0.07), (0.03, 0.1, 0.05), HATM))
    elif hat == 'balaclava': m.extend(ball(head, (0.1, 0.09, 0.12), BLACKC, 12, 7)); m.extend(box(head + V(0.085, 0, 0.0), (0.02, 0.12, 0.03), SKIN))
    elif hat == 'shemagh':  # a headcloth held by a black cord, falling over neck and shoulders
        m.extend(ball(head + V(-0.01, 0, 0.03), (0.125, 0.12, 0.11), HATM, 12, 5, bottom=-0.3)); m.extend(box(head + V(-0.07, 0, -0.2), (0.1, 0.26, 0.22), HATM, taper=0.3)); m.extend(tube(head + V(0, 0, 0.085), head + V(0, 0, 0.105), 0.105, BLACKC, 12))
    elif hat == 'mask':     # a diver: hood, mask, mouthpiece
        m.extend(box(head + V(0.088, 0, 0.02), (0.04, 0.15, 0.07), GLASSM)); m.extend(tube(head + V(0.08, 0, -0.05), chest + V(0.1, 0.0, 0.1), 0.014, BLACKC, 6))
    if 'gasmask' in ex: m.extend(ball(head + V(0.07, 0, -0.01), (0.06, 0.075, 0.08), mat('rubber', c=(54, 64, 54)), 10, 5)); m.extend(tube(head + V(0.1, 0.04, -0.05), head + V(0.16, 0.06, -0.07), 0.032, GUNM, 8)); m.extend(ball(head + V(0.115, 0.03, 0.02), (0.012, 0.025, 0.022), GLASSM, 6, 3)); m.extend(ball(head + V(0.115, -0.03, 0.02), (0.012, 0.025, 0.022), GLASSM, 6, 3))
    # the weapon and the arms that hold it
    sh = {sd: neck + V(-st * sd * 0.2, ct * sd * 0.2, -0.045 + (0.008 * sd * math.sin(p) if walk else 0)) for sd in (1, -1)}; gun, lh = weapon(wk); shoulder_fired = wk in ('rpg', 'manpads', 'rpo')
    if wk == 'bayonet' and not fire: grip = sh[-1] + V(0.1, -0.02, -0.42); d = V(0.06, 0.0, 1.0)
    elif wk in ('tool', 'medic'): grip = sh[-1] + V(0.08, -0.03, -0.5 + (0.02 * math.sin(p) if walk else 0)); d = V(1.0, 0.0, 0.0)
    elif wk == 'binoc': grip = head + V(0.12, 0.0, 0.0) if not walk else chest + V(0.16, 0, 0.0); d = V(1.0, 0, 0)
    elif wk == 'mortar': grip = sh[-1] + V(0.0, 0.02, 0.06); d = V(-0.5, 0.1, 0.5) if not fire else V(0.5, 0, 0.9)
    elif shoulder_fired: grip = sh[-1] + V(0.14, 0.0, 0.1 if fire else 0.07); d = V(1.0, 0.04, 0.16 if fire else 0.05)
    elif fire: rc = 0.035 * phase; grip = sh[-1] + V(0.25 - rc, 0.07, -0.02 + rc * 0.3); d = V(1.0, 0.06, rc * 1.2)   # phase 1 = the kick of the shot
    elif pose == 'swim': grip = chest + V(0.24, -0.05, 0.1); d = V(1.0, 0.1, 0.05)
    else: wb = (0.014 * math.sin(2 * p + 0.8), 0.012 * math.sin(p)) if walk else (0, 0); grip = chest + V(0.15 + wb[1], -0.1, -0.1 + wb[0]); d = V(0.8, 0.5 + (0.06 * math.sin(p) if walk else 0), -0.42 + (0.04 * math.sin(2 * p) if walk else 0))   # low ready: across the body, muzzle down
    Rw = aim_matrix(d); m.extend(gun.moved(Rw, grip)); hands = {-1: grip + Rw @ V(-0.02, 0, -0.05), 1: grip + Rw @ V(lh, 0, -0.03)}
    if wk == 'bayonet' and not fire: hands[1] = sh[1] + V(0.06, 0.03, -0.52 + (0.05 * math.sin(p + math.pi) if walk else 0))                        # the free arm swings
    if 'shield' in ex: hands[1] = chest + V(0.3, 0.2, -0.02)
    if wk in ('tool', 'medic'): hands[1] = sh[1] + V(0.08 - (0.1 * math.sin(p) if walk else 0), 0.03, -0.5)
    for sd in (1, -1):
        el, hand = ik(sh[sd], hands[sd], 0.29, 0.27, V(-0.1, sd * 0.8, -1.0)); m.extend(ball(sh[sd], 0.068, VEST if VEST is not None and False else U, 10, 5)); m.extend(capsule(sh[sd], el, 0.056, 0.047, U, 10)); m.extend(capsule(el, hand, 0.046, 0.038, U, 10)); m.extend(ball(hand, 0.043, GLOVE if 'gloves' in ex else SKIN, 8, 5))
        a0 = sh[sd] + (el - sh[sd]) * 0.28; a1 = sh[sd] + (el - sh[sd]) * 0.62; m.extend(capsule(a0, a1, 0.064, 0.06, TEAMM, 10, caps=False))                                  # the armband in the country's colour
    # carried on the back
    back = chest + V(-0.2 - lean * 0.2, 0, 0.0); pk = look.get('pack')
    if pk: h = {'small': 0.26, 'big': 0.42}[pk]; m.extend(box(back + V(0, 0, -0.16), (0.15, 0.26, h), look.get('packmat', U), taper=0.12)); m.extend(box(back + V(0, 0, -0.16 + h), (0.151, 0.262, 0.012), TEAMM, taper=0.12)); m.extend(box(back + V(-0.08, 0, -0.1), (0.03, 0.2, 0.14), look.get('packmat', U)))
    if 'radio' in ex: m.extend(tube(back + V(0, 0.08, 0.2), back + V(-0.04, 0.1, 0.85), 0.006, GUNM, 4))
    if 'tanks' in ex:   # a rebreather or fuel on the back
        c = look.get('tankmat', YEL)
        for y in (-0.07, 0.07): m.extend(capsule(back + V(0.0, y, -0.2), back + V(0.0, y, 0.2), 0.065, 0.065, c, 10))
        m.extend(tube(back + V(0, 0, 0.2), grip, 0.012, BLACKC, 5))
    if 'rocketbag' in ex:
        for y in (-0.06, 0.05): m.extend(capsule(back + V(0, y, -0.1), back + V(-0.03, y, 0.42), 0.035, 0.02, TUBEG, 8))
    if 'ghillie' in ex:   # strips of scrim over head, shoulders and back
        G = look.get('ghilliemat', U)
        for i in range(26): a = i * 2.4; r = 0.1 + 0.11 * ((i * 37) % 10) / 10; base = neck + V(-0.08 + math.cos(a) * r, math.sin(a) * r * 1.4, 0.05 - ((i * 13) % 10) * 0.045); m.extend(capsule(base, base + V(-0.03, 0, -0.16), 0.045, 0.02, G, 6))
        m.extend(ball(head + V(-0.01, 0, 0.05), (0.15, 0.15, 0.1), G, 10, 4))
    if 'shield' in ex: m.extend(box(hands[1] + V(0.03, 0.02, -0.48), (0.03, 0.5, 0.95), mat('metal', c=(40, 44, 52), spec=0.25), taper=0.04)); m.extend(box(hands[1] + V(0.047, 0.02, 0.22), (0.006, 0.3, 0.12), GLASSM)); m.extend(box(hands[1] + V(0.047, 0.02, -0.12), (0.006, 0.4, 0.09), WHITEC))
    if 'satchel' in ex: m.extend(box(pel + V(-0.02, 0.19, -0.02), (0.2, 0.1, 0.24), mat('cloth', c=(122, 104, 66)))); m.extend(tube(sh[-1] + V(0, 0.02, 0.03), pel + V(0, 0.2, 0.2), 0.012, STRAP, 5))
    if 'spade' in ex: m.extend(tube(back + V(-0.09, -0.08, -0.2), back + V(-0.09, -0.08, 0.3), 0.012, WOODM, 5)); m.extend(box(back + V(-0.09, -0.08, 0.3), (0.02, 0.12, 0.16), STEELM))
    if 'rope' in ex:
        for i in range(4): m.extend(capsule(sh[1] + V(0.0, -0.02 - i * 0.012, 0.04), pel + V(0.02 + i * 0.01, -0.17, 0.12), 0.016, 0.016, mat('wood', c=(200, 172, 112)), 5))
        m.extend(tube(back + V(-0.1, 0.1, -0.2), back + V(-0.1, 0.1, 0.3), 0.01, STEELM, 4)); m.extend(box(back + V(-0.1, 0.1, 0.3), (0.02, 0.12, 0.02), STEELM))
    if 'skis' in ex:
        for y in (-0.05, 0.05): m.extend(box(back + V(-0.09, y, -0.35), (0.014, 0.07, 1.25), WHITEC)); m.extend(box(back + V(-0.09, y, 0.9), (0.03, 0.07, 0.06), mat('flat', c=(40, 96, 160))))
    if 'chute' in ex: m.extend(box(back + V(-0.02, 0, -0.2), (0.2, 0.3, 0.42), mat('cloth', c=(98, 104, 74)), taper=0.1)); m.extend(box(chest + V(0.15, 0, -0.14), (0.08, 0.2, 0.14), mat('cloth', c=(84, 90, 66)))); m.extend(box(back + V(-0.02, 0, 0.22), (0.202, 0.302, 0.012), TEAMM, taper=0.1))
    if 'belt' in ex: m.extend(tube(sh[1] + V(0.04, -0.04, 0.02), pel + V(0.1, -0.16, 0.1), 0.02, YEL, 6)); m.extend(tube(sh[-1] + V(0.04, 0.04, 0.02), pel + V(0.1, 0.16, 0.1), 0.02, YEL, 6))
    if 'shells' in ex: m.extend(box(back + V(0, 0, -0.16), (0.16, 0.26, 0.34), mat('cloth', c=(120, 110, 84)))); [m.extend(capsule(back + V(0, y, 0.18), back + V(0, y, 0.3), 0.03, 0.012, YEL, 6)) for y in (-0.08, 0, 0.08)]
    if 'armour' in ex:   # a bomb suit or assault armour: heavy plates, a collar, a visor
        m.extend(capsule(pel + V(0.01, 0, 0.14), neck + V(0, 0, -0.08), 0.15, 0.155, mat('cloth', c=(58, 62, 64)), 14, squash=1.36, side=(1, 0, 0))); m.extend(tube(neck + V(0, 0, -0.06), neck + V(0, 0, 0.05), 0.1, mat('cloth', c=(58, 62, 64)), 12)); m.extend(box(head + V(0.1, 0, -0.01), (0.012, 0.15, 0.1), GLASSM))
        for sd in (1, -1): m.extend(ball(sh[sd] + V(0, sd * 0.02, 0.02), (0.09, 0.09, 0.07), mat('cloth', c=(58, 62, 64)), 8, 4))
    if 'kukri' in ex: m.extend(box(pel + V(-0.06, -0.17, -0.06), (0.26, 0.02, 0.06), STEELM, R=rot_y(0.5))); m.extend(box(pel + V(-0.16, -0.17, 0.04), (0.1, 0.025, 0.035), BLACKC, R=rot_y(0.5)))
    if 'machete' in ex: m.extend(box(pel + V(-0.02, 0.17, -0.3), (0.05, 0.012, 0.42), STEELM)); m.extend(box(pel + V(-0.02, 0.17, 0.12), (0.045, 0.02, 0.1), BLACKC))
    if 'dog' in ex:   # a working dog at heel on the left
        D = mat('foliage', c=(132, 96, 58), grain=240.0); DK = mat('cloth', c=(46, 38, 32)); o = V(0.1, 0.42, 0); _n0 = len(m.p); st_ = 0.1 * math.sin(p) if walk else 0
        m.extend(capsule(o + V(-0.26, 0, 0.5), o + V(0.26, 0, 0.54), 0.13, 0.15, D, 10, squash=0.85, side=(0, 0, 1))); m.extend(capsule(o + V(0.3, 0, 0.6), o + V(0.48, 0, 0.74), 0.09, 0.075, D, 8)); m.extend(capsule(o + V(0.5, 0, 0.74), o + V(0.66, 0, 0.7), 0.06, 0.04, DK, 8))
        for sx_, ph_ in ((0.24, st_), (-0.24, -st_)):
            for sy2 in (-0.07, 0.07): m.extend(capsule(o + V(sx_, sy2, 0.46), o + V(sx_ + ph_ * (1 if sy2 > 0 else -1) * 1.6, sy2, 0.04), 0.045, 0.03, D, 6))
        m.extend(capsule(o + V(-0.3, 0, 0.56), o + V(-0.52, 0, 0.66), 0.035, 0.015, D, 5)); [m.extend(ball(o + V(0.47, sy2, 0.84), (0.03, 0.025, 0.06), DK, 5, 3)) for sy2 in (-0.05, 0.05)]; 
        for q in range(_n0, len(m.p)): m.p[q] = (m.p[q] - o) * 0.62 + o                                                # a dog stands knee-high to its handler
        m.extend(tube(o + V(0.2, 0, 0.42), hands[1], 0.006, BLACKC, 3))
    if 'dress' in ex: m.extend(capsule(pel + V(0, 0, 0.03), pel + V(0, 0, 0.075), 0.134, 0.134, WHITEC, 14, squash=1.34, side=(1, 0, 0), caps=False)); m.extend(tube(sh[1] + V(0.02, 0, 0.03), pel + V(0.1, -0.16, 0.05), 0.012, WHITEC, 5))
    out = Mesh(); out.p = [q * S for q in m.p]; out.n = m.n; out.t = [q * S for q in m.t]; out.m = m.m; return out
