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

def render(tris, facing, size=96, scale=1.0, origin=(0.5, 0.72)):
    """facing in degrees about the vertical. Returns an RGBA image `size` px square."""
    W = size * S; col = np.zeros((W, W, 3)); alpha = np.zeros((W, W)); zbuf = np.full((W, W), -1e9)
    c, s = math.cos(math.radians(facing)), math.sin(math.radians(facing)); R = np.array([[c,-s,0],[s,c,0],[0,0,1]])
    k = UNIT / 2 * S * scale
    def project(p): return np.stack([(p[:,0]-p[:,1])*k + W*origin[0], (p[:,0]+p[:,1])*k/2 - p[:,2]*k*0.82 + W*origin[1]], 1), p[:,0]+p[:,1]+p[:,2]*0.8
    # soft ground shadow first
    yy, xx = np.mgrid[0:W, 0:W]
    pts = np.concatenate([t for t, _ in tris]) @ R.T; ground = pts.copy(); ground[:,2] = 0; g2, _ = project(ground + np.array([0.06, 0.06, 0]))
    cxs, cys = g2[:,0].mean(), g2[:,1].mean(); rx, ry = (g2[:,0].max()-g2[:,0].min())/2*1.02, (g2[:,1].max()-g2[:,1].min())/2*1.02
    sh = np.clip(1.25 - ((xx-cxs)/max(rx,1))**2 - ((yy-cys)/max(ry,1))**2, 0, 1) * 0.42
    for t, colr in tris:
        p = t @ R.T; n = np.cross(p[1]-p[0], p[2]-p[0]); ln = np.linalg.norm(n)
        if ln < 1e-9: continue
        n /= ln
        if n @ np.array([1, 1, 0.8]) < 0: n = -n   # face the camera
        shade = 0.46 + 0.6 * max(0.0, float(n @ LIGHT)) + 0.06 * max(0.0, n[2]); shade *= 0.86 + 0.14 * min(1, p[:,2].mean() / 0.5)  # a little darker near the ground
        q, d = project(p); x0, x1 = int(max(0, math.floor(q[:,0].min()))), int(min(W-1, math.ceil(q[:,0].max()))); y0, y1 = int(max(0, math.floor(q[:,1].min()))), int(min(W-1, math.ceil(q[:,1].max())))
        if x1 < x0 or y1 < y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1+1)+.5, np.arange(y0, y1+1)+.5)
        den = (q[1,1]-q[2,1])*(q[0,0]-q[2,0]) + (q[2,0]-q[1,0])*(q[0,1]-q[2,1])
        if abs(den) < 1e-9: continue
        a = ((q[1,1]-q[2,1])*(gx-q[2,0]) + (q[2,0]-q[1,0])*(gy-q[2,1]))/den; b = ((q[2,1]-q[0,1])*(gx-q[2,0]) + (q[0,0]-q[2,0])*(gy-q[2,1]))/den; cc = 1-a-b
        inside = (a >= -1e-4) & (b >= -1e-4) & (cc >= -1e-4); z = a*d[0]+b*d[1]+cc*d[2]
        sub = zbuf[y0:y1+1, x0:x1+1]; m = inside & (z > sub)
        sub[m] = z[m]; col[y0:y1+1, x0:x1+1][m] = np.clip(np.array(colr) * shade, 0, 255); alpha[y0:y1+1, x0:x1+1][m] = 1
    rgba = np.zeros((W, W, 4)); rgba[..., :3] = col * alpha[..., None]; rgba[..., 3] = np.maximum(alpha, sh * (1 - alpha)) * 255
    rgba[..., :3] = np.where(alpha[..., None] > 0, col, 18)
    return Image.fromarray(rgba.astype(np.uint8), 'RGBA').resize((size, size), Image.LANCZOS)

OLIVE, OLIVE_D, STEEL, DARK, RUBBER, TEAM = (104,118,72), (78,90,56), (128,132,128), (52,54,50), (38,38,40), (196,48,40)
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
