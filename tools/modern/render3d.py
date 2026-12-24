"""A tiny software renderer: builds simple 3D models from boxes and cylinders and renders them from the
game's fixed camera at several facings, supersampled so edges come out smooth (the pre-rendered look)."""
import numpy as np, math
from PIL import Image

S = 4            # supersampling
UNIT = 64        # screen px (final) for one tile along the map's x axis is (32,16); see project()
LIGHT = np.array([0.22, 0.5, 0.84]); LIGHT /= np.linalg.norm(LIGHT)   # from the upper left front: both faces the camera sees are lit, the left one more

def box(cx, cy, cz, sx, sy, sz, col, taper=0.0):
    """Box centred at (cx,cy) standing from cz to cz+sz. taper pulls the top face in (0..0.5)."""
    hx, hy = sx / 2, sy / 2; tx, ty = hx * (1 - taper), hy * (1 - taper)
    v = np.array([[cx-hx,cy-hy,cz],[cx+hx,cy-hy,cz],[cx+hx,cy+hy,cz],[cx-hx,cy+hy,cz],[cx-tx,cy-ty,cz+sz],[cx+tx,cy-ty,cz+sz],[cx+tx,cy+ty,cz+sz],[cx-tx,cy+ty,cz+sz]], float)
    f = [(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)]
    return [(v[list(q[:3])], col) for q in f] + [(v[[q[0],q[2],q[3]]], col) for q in f]
def cyl(p0, p1, r, col, n=12):
    """Cylinder between two points."""
    p0, p1 = np.array(p0, float), np.array(p1, float); ax = p1 - p0; ax /= np.linalg.norm(ax)
    a = np.cross(ax, [0, 0, 1]); a = np.cross(ax, [0, 1, 0]) if np.linalg.norm(a) < 1e-3 else a; a /= np.linalg.norm(a); b = np.cross(ax, a)
    tris = []
    for i in range(n):
        t0, t1 = 2*math.pi*i/n, 2*math.pi*(i+1)/n; o0 = (a*math.cos(t0)+b*math.sin(t0))*r; o1 = (a*math.cos(t1)+b*math.sin(t1))*r
        tris += [(np.array([p0+o0,p0+o1,p1+o1]), col), (np.array([p0+o0,p1+o1,p1+o0]), col), (np.array([p1,p1+o0,p1+o1]), col), (np.array([p0,p0+o1,p0+o0]), col)]
    return tris
def prism(cx, cy, cz, r, h, col, n=8, squash=1.0, taper=0.0):
    tris = []
    for i in range(n):
        t0, t1 = 2*math.pi*(i+.5)/n, 2*math.pi*(i+1.5)/n
        b0 = np.array([cx+math.cos(t0)*r, cy+math.sin(t0)*r*squash, cz]); b1 = np.array([cx+math.cos(t1)*r, cy+math.sin(t1)*r*squash, cz])
        u0 = np.array([cx+math.cos(t0)*r*(1-taper), cy+math.sin(t0)*r*squash*(1-taper), cz+h]); u1 = np.array([cx+math.cos(t1)*r*(1-taper), cy+math.sin(t1)*r*squash*(1-taper), cz+h])
        tris += [(np.array([b0,b1,u1]), col), (np.array([b0,u1,u0]), col), (np.array([[cx,cy,cz+h],u0,u1]), col)]
    return tris

import ctypes, os
_lib = ctypes.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'raster.so'))
_lib.fill.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p]
OUT = 2          # sprite pixels per game pixel: sharp on dense screens
def render(tris, facing, size=96, scale=1.0, origin=(0.5, 0.72)):
    """facing in degrees about the vertical. Returns an RGBA image size*OUT px square, with inked edges."""
    SS = 3; W = size * OUT * SS; c, s = math.cos(math.radians(facing)), math.sin(math.radians(facing)); R = np.array([[c,-s,0],[s,c,0],[0,0,1]])
    k = UNIT / 2 * OUT * SS * scale
    P = np.stack([t for t, _ in tris]) @ R.T                                  # n x 3 x 3
    N = np.cross(P[:,1]-P[:,0], P[:,2]-P[:,0]); L = np.linalg.norm(N, axis=1); ok = L > 1e-9; P, N, L = P[ok], N[ok], L[ok]; N /= L[:,None]
    C = np.array([cl for (t, cl), o in zip(tris, ok) if o], float)
    N[(N @ np.array([1, 1, 0.8])) < 0] *= -1
    shade = 0.40 + 0.66 * np.clip(N @ LIGHT, 0, None) + 0.10 * np.clip(N[:,2], 0, None); shade *= 0.84 + 0.16 * np.clip(P[:,:,2].mean(1) / 0.5, 0, 1)
    C = np.clip(C * shade[:,None] * np.where(N[:,2:3] > 0.7, [1.04, 1.03, 0.98], [0.97, 0.99, 1.04]), 0, 255).astype(np.uint8)
    Q = np.empty((len(P), 3, 3), np.float32); Q[:,:,0] = (P[:,:,0]-P[:,:,1])*k + W*origin[0]; Q[:,:,1] = (P[:,:,0]+P[:,:,1])*k/2 - P[:,:,2]*k*0.82 + W*origin[1]; Q[:,:,2] = P[:,:,0]+P[:,:,1]+P[:,:,2]*0.8
    col = np.zeros((W, W, 3), np.uint8); alpha = np.zeros((W, W), np.uint8); zb = np.full((W, W), -1e9, np.float32)
    Qc = np.ascontiguousarray(Q.reshape(-1, 9)); Cc = np.ascontiguousarray(C)
    _lib.fill(Qc.ctypes.data, Cc.ctypes.data, len(Qc), W, col.ctypes.data, alpha.ctypes.data, zb.ctypes.data)
    # ink: a dark line round the outline and a softer one wherever one part stands in front of another
    a = alpha.astype(bool); colf = col.astype(np.float32); e = SS
    inner = a.copy(); far = np.zeros((W, W), bool); zz = np.where(a, zb, 0)
    for dy, dx in ((e,0),(-e,0),(0,e),(0,-e)):
        sh = np.roll(a, (dy, dx), (0, 1)); inner &= sh; far |= (np.abs(zz - np.roll(zz, (dy, dx), (0, 1))) > 0.11) & sh
    colf[a & far] *= 0.62; colf[a & ~inner] *= 0.34
    # soft ground shadow
    g = P.reshape(-1, 3).copy(); gx = (g[:,0]-g[:,1]+0.0)*k + W*origin[0]; gy = (g[:,0]+g[:,1]+0.12)*k/2 + W*origin[1]
    yy, xx = np.mgrid[0:W, 0:W]; rx, ry = max((gx.max()-gx.min())/2*1.02, 1), max((gy.max()-gy.min())/2*1.02, 1)
    sh = np.clip(1.25 - ((xx-gx.mean())/rx)**2 - ((yy-gy.mean())/ry)**2, 0, 1) * 0.42
    rgba = np.zeros((W, W, 4), np.float32); rgba[..., :3] = np.where(a[..., None], colf, 14); rgba[..., 3] = np.maximum(a, sh * (1 - a)) * 255
    return Image.fromarray(rgba.astype(np.uint8), 'RGBA').resize((size * OUT, size * OUT), Image.LANCZOS)

def tank():
    t = []
    for side in (-1, 1):   # tracks with road wheels
        t += box(0, side*0.30, 0.02, 1.06, 0.20, 0.20, RUBBER, 0.06)
        for i in range(6): t += cyl((-0.42+i*0.168, side*0.405, 0.11), (-0.42+i*0.168, side*0.41, 0.11), 0.075, STEEL, 10)
        t += box(0, side*0.30, 0.22, 1.04, 0.24, 0.03, OLIVE_D)   # mudguards
    t += box(0, 0, 0.10, 0.98, 0.44, 0.20, OLIVE, 0.0) + box(0.30, 0, 0.30, 0.34, 0.42, 0.05, OLIVE, 0.25)   # hull and sloped front plate
    t += box(-0.36, 0, 0.30, 0.22, 0.40, 0.07, OLIVE_D) + box(-0.36, 0.12, 0.37, 0.10, 0.08, 0.02, DARK) + box(-0.36, -0.12, 0.37, 0.10, 0.08, 0.02, DARK)   # engine deck and grilles
    t += prism(-0.02, 0, 0.30, 0.25, 0.15, OLIVE, 10, 0.86, 0.14)   # turret
    t += box(0.20, 0, 0.33, 0.12, 0.16, 0.10, OLIVE_D)   # mantlet
    t += cyl((0.24, 0, 0.385), (0.86, 0, 0.385), 0.032, STEEL, 10) + cyl((0.78, 0, 0.385), (0.88, 0, 0.385), 0.045, DARK, 10)   # gun and muzzle brake
    t += prism(-0.08, 0.09, 0.45, 0.07, 0.03, OLIVE_D, 8) + cyl((-0.08, 0.09, 0.48), (0.10, 0.13, 0.52), 0.014, DARK, 6)   # hatch and machine gun
    t += box(-0.20, 0, 0.455, 0.16, 0.30, 0.012, TEAM) + cyl((-0.24, -0.16, 0.45), (-0.24, -0.16, 0.80), 0.008, DARK, 5)   # side colours and aerial
    return t
SKIN, CLOTH, CLOTH_D, BOOT, GUN = (214,170,130), (92,108,70), (70,84,54), (40,36,34), (46,46,50)
def soldier():
    t = []
    for side in (-1, 1): t += box(0, side*0.045, 0, 0.07, 0.06, 0.05, BOOT) + box(0, side*0.045, 0.05, 0.065, 0.058, 0.17, CLOTH_D)
    t += box(0, 0, 0.22, 0.10, 0.17, 0.17, CLOTH, 0.08) + box(-0.06, 0, 0.24, 0.05, 0.13, 0.12, CLOTH_D)   # torso and pack
    t += box(0.0, 0, 0.385, 0.045, 0.18, 0.012, TEAM)   # shoulder flash
    for side in (-1, 1): t += cyl((0.0, side*0.10, 0.37), (0.07, side*0.07, 0.27), 0.026, CLOTH, 6)
    t += prism(0, 0, 0.40, 0.045, 0.075, SKIN, 8) + prism(0, 0, 0.455, 0.062, 0.04, CLOTH_D, 10, 1, 0.3) + prism(0, 0, 0.45, 0.07, 0.012, CLOTH_D, 10)   # head and helmet
    t += cyl((0.02, -0.05, 0.28), (0.22, 0.03, 0.33), 0.014, GUN, 6) + box(0.06, -0.02, 0.255, 0.03, 0.02, 0.05, GUN)   # rifle
    return t

if __name__ == '__main__':
    sheet = Image.new('RGBA', (8*100+20, 330), (96, 122, 62, 255))
    for i in range(8):
        sheet.alpha_composite(render(tank(), i*45, 96, 0.95), (10+i*100, 10))
        sheet.alpha_composite(render(soldier(), i*45, 64, 1.7, (0.5, 0.8)), (26+i*100, 112))
    big = Image.new('RGBA', (820, 140), (96, 122, 62, 255))
    big.alpha_composite(render(tank(), 20, 192, 1.9).crop((0, 30, 192, 170)), (150, 0)); big.alpha_composite(render(tank(), 200, 192, 1.9).crop((0, 30, 192, 170)), (350, 0)); big.alpha_composite(render(soldier(), 30, 140, 3.6, (0.5, 0.82)), (560, 0))
    sheet.alpha_composite(big, (0, 185)); sheet.save('sample.png'); print('ok')
