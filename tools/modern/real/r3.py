"""A small physically-minded renderer for the game's pictures.

Models are meshes with smooth normals and a texture-space position at every vertex. They are drawn from the game's
fixed camera into buffers of depth, normal, position and material; every pixel is then shaded: a procedural material
gives its colour (camouflage, cloth, steel, concrete, glass...), a sun with real cast shadows and a sky light it,
creases are darkened, and the shadow the model throws on the ground is kept as part of the picture."""
import ctypes, math, os
import numpy as np, cv2
from PIL import Image

_lib = ctypes.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rasterg.so'))
_lib.fill_g.argtypes = [ctypes.c_void_p] * 3 + [ctypes.c_int] * 3 + [ctypes.c_void_p] * 3
NA, UNIT, OUT, SS = 9, 64, 2, 3
SUN = np.array([-0.22, 0.38, 0.90]); SUN /= np.linalg.norm(SUN)          # toward the sun: high, from the viewer's upper left
TEAM = (200, 46, 40)                                                      # the marker red the game repaints per country

# ---------------------------------------------------------------- meshes
class Mesh:
    def __init__(self): self.p, self.n, self.t, self.m = [], [], [], []
    def add(self, p, n, t, m):
        p = np.asarray(p, np.float32).reshape(-1, 3, 3); self.p.append(p); self.n.append(np.asarray(n, np.float32).reshape(-1, 3, 3)); self.t.append(np.asarray(t, np.float32).reshape(-1, 3, 3)); self.m.append(np.full(len(p), m, np.int16)); return self
    def extend(self, o): self.p += o.p; self.n += o.n; self.t += o.t; self.m += o.m; return self
    def arrays(self): return np.concatenate(self.p), np.concatenate(self.n), np.concatenate(self.t), np.concatenate(self.m)
    def moved(self, R=None, t=(0, 0, 0)):
        """A copy turned by R and shifted by t. Texture positions stay where they were, so patterns move with the part."""
        o = Mesh(); R = np.eye(3) if R is None else np.asarray(R, float); t = np.asarray(t, np.float32)
        o.p = [(p @ R.T).astype(np.float32) + t for p in self.p]; o.n = [(n @ R.T).astype(np.float32) for n in self.n]; o.t = list(self.t); o.m = list(self.m); return o

_seed = [0]
def _tex(p):   # texture space: the part's own coordinates, moved to a place of its own in the pattern
    _seed[0] += 1; r = np.random.RandomState(_seed[0] * 7919 % 100003); return p + r.uniform(-40, 40, 3).astype(np.float32)
def reset_tex(): _seed[0] = 0

def _frame(ax):
    ax = ax / np.linalg.norm(ax); a = np.cross(ax, [0, 0, 1.0]); a = np.cross(ax, [0, 1.0, 0]) if np.linalg.norm(a) < 1e-4 else a; a /= np.linalg.norm(a); return ax, a, np.cross(ax, a)

def _quads(V, Nn):
    """Triangles joining each ring of points to the next."""
    a, b, c, d = V[:-1], np.roll(V[:-1], -1, 1), np.roll(V[1:], -1, 1), V[1:]; na, nb, nc, ndd = Nn[:-1], np.roll(Nn[:-1], -1, 1), np.roll(Nn[1:], -1, 1), Nn[1:]
    P = np.concatenate([np.stack([a, b, c], 2).reshape(-1, 3, 3), np.stack([a, c, d], 2).reshape(-1, 3, 3)]); N = np.concatenate([np.stack([na, nb, nc], 2).reshape(-1, 3, 3), np.stack([na, nc, ndd], 2).reshape(-1, 3, 3)]); return P, N

def capsule(p0, p1, r0, r1=None, mat=0, n=12, caps=True, squash=1.0, side=None):
    """A limb: a round bar from p0 to p1, of radius r0 at one end and r1 at the other, with rounded ends."""
    r1 = r0 if r1 is None else r1; p0, p1 = np.array(p0, float), np.array(p1, float); ax, a, b = _frame(p1 - p0)
    if side is not None: a = np.asarray(side, float) - ax * np.dot(side, ax); a /= np.linalg.norm(a); b = np.cross(ax, a)
    L = np.linalg.norm(p1 - p0); rings = [(-1.0, 0.0)] if caps else []
    if caps: rings += [(-math.sin(u), math.cos(u)) for u in (1.0, 0.5)]
    rings += [(0.0, 1.0)]
    V, Nn = [], []; th = np.arange(n) * (2 * math.pi / n); ct, st = np.cos(th)[:, None], np.sin(th)[:, None]; dirs = a * ct + b * st * squash; nd = a * ct * squash + b * st; nd /= np.linalg.norm(nd, axis=1, keepdims=True)
    def ring(c, r, nz):   # nz: how far the normal leans along the axis
        V.append(c + dirs * r); v = nd * math.sqrt(max(0, 1 - nz * nz)) + ax * nz; Nn.append(v / np.linalg.norm(v, axis=1, keepdims=True))
    slope = (r0 - r1) / max(L, 1e-6)
    for off, k in rings: ring(p0 + ax * off * r0, r0 * k, off if off < 0 else slope * 0.7)
    for off, k in reversed(rings): ring(p1 - ax * off * r1, r1 * k, -off if off < 0 else slope * 0.7)
    V, Nn = np.array(V), np.array(Nn); P, NN = _quads(V, Nn)
    if not caps:
        for c, ring_i, nz in ((p0, 0, -1), (p1, len(V) - 1, 1)):
            r_ = V[ring_i]; fan = np.stack([np.broadcast_to(c, r_.shape), r_, np.roll(r_, -1, 0)], axis=1); P = np.concatenate([P, fan]); NN = np.concatenate([NN, np.broadcast_to(ax * nz, fan.shape)])
    P = np.array(P, np.float32); return Mesh().add(P, NN, _tex(P), mat)

def ball(c, r, mat=0, n=12, m=7, top=1.0, bottom=-1.0):
    """An ellipsoid (r may be three radii), optionally only a slice of it between two heights (a dome, a bowl)."""
    r = np.array([r, r, r], float) if np.isscalar(r) else np.array(r, float); c = np.array(c, float); V, Nn = [], []
    for j in range(m + 1):
        z = bottom + (top - bottom) * j / m; rr = math.sqrt(max(0, 1 - z * z)); row, nrow = [], []
        for i in range(n):
            th = 2 * math.pi * i / n; d = np.array([math.cos(th) * rr, math.sin(th) * rr, z]); row.append(c + d * r); nn = d / r; nrow.append(nn / max(np.linalg.norm(nn), 1e-9))
        V.append(row); Nn.append(nrow)
    V, Nn = np.array(V), np.array(Nn); P, NN = _quads(V, Nn)
    if bottom > -1:
        cz = c + np.array([0, 0, bottom]) * r; r_ = V[0]; fan = np.stack([np.broadcast_to(cz, r_.shape), np.roll(r_, -1, 0), r_], axis=1); P = np.concatenate([P, fan]); NN = np.concatenate([NN, np.broadcast_to(np.array([0, 0, -1.0]), fan.shape)])
    P = np.array(P, np.float32); return Mesh().add(P, NN, _tex(P), mat)

def box(c, size, mat=0, taper=0.0, R=None, bevel=0.0):
    """A block centred on c (its base at c's height when given as (x, y, z0) with size (sx, sy, sz)). Flat faces; taper pulls the top in."""
    cx, cy, cz = c; sx, sy, sz = size; hx, hy = sx / 2, sy / 2; tx, ty = hx * (1 - taper), hy * (1 - taper)
    v = np.array([[-hx, -hy, 0], [hx, -hy, 0], [hx, hy, 0], [-hx, hy, 0], [-tx, -ty, sz], [tx, -ty, sz], [tx, ty, sz], [-tx, ty, sz]], float)
    if R is not None: v = v @ np.asarray(R, float).T
    v += [cx, cy, cz]; P, NN = [], []
    for q in ((0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)):
        a, b, cc, d = v[list(q)]; nn = np.cross(b - a, cc - a); ln = np.linalg.norm(nn)
        if ln < 1e-12: continue
        nn /= ln; P += [[a, b, cc], [a, cc, d]]; NN += [[nn] * 3, [nn] * 3]
    P = np.array(P, np.float32); return Mesh().add(P, NN, _tex(P), mat)

def tube(p0, p1, r, mat=0, n=10): return capsule(p0, p1, r, r, mat, n, caps=False)
def rot_z(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.0]])
def rot_y(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1.0, 0], [-s, 0, c]])
def rot_x(a): c, s = math.cos(a), math.sin(a); return np.array([[1.0, 0, 0], [0, c, -s], [0, s, c]])

# ---------------------------------------------------------------- noise
_lib.fbm3.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_double, ctypes.c_int, ctypes.c_void_p]
def fbm(p, freq=1.0, octaves=3):
    """Fractal 3D value noise in 0..1 at points p (N, 3)."""
    q = np.ascontiguousarray(p, np.float32); out = np.empty(len(q), np.float32); _lib.fbm3(q.ctypes.data, len(q), float(freq), int(octaves), out.ctypes.data); return out
def noise(p, freq=1.0): return fbm(p, freq, 1)
def _hash(ix, iy, iz):
    h = (ix * 374761393 + iy * 668265263 + iz * 2147483647) & 0xffffffff; h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; return ((h ^ (h >> 16)) & 0xffff) / 65535.0

# ---------------------------------------------------------------- materials
MATS = []
def mat(kind, **kw): MATS.append(dict(kind=kind, **kw)); return len(MATS) - 1
def _rgb(c): return np.array(c, np.float32) / 255.0
def albedo(m, t, nrm):
    """Colour (N, 3 in 0..1), shininess and a bump on the light for material m at texture positions t."""
    k = m['kind']; n = len(t); spec = np.full(n, m.get('spec', 0.04), np.float32); gloss = m.get('gloss', 12.0)
    if k == 'flat': col = np.tile(_rgb(m['c']), (n, 1)) * (0.94 + 0.12 * fbm(t, m.get('grain', 60.0), 2))[:, None]
    elif k == 'cloth':   # one colour, with the fine unevenness of fabric and a little fading in broad patches
        col = np.tile(_rgb(m['c']), (n, 1)) * (0.9 + 0.14 * noise(t, 260.0) + 0.08 * fbm(t, 14.0, 2) - 0.04)[:, None]
    elif k == 'camo':
        pal = [_rgb(c) for c in m['pal']]; s = m.get('scale', 1.0); style = m.get('style', 'blob'); q = t
        if style == 'digital': q = np.floor(t * (62.0 / s)) / (62.0 / s)                # little squares
        if style == 'tiger': a = np.sin((q[:, 2] * 46.0 + fbm(q, 16.0 / s, 2) * 9.0) / s); b = fbm(q + 5, 20.0 / s, 2)
        elif style == 'fleck': a = fbm(q, 46.0 / s, 2) * 2 - 1; b = fbm(q + 9, 64.0 / s, 2)
        else: a = fbm(q, 15.0 / s, 3) * 2 - 1; b = fbm(q + 31, 23.0 / s, 3)
        col = np.tile(pal[0], (n, 1)); cuts = m.get('cuts', (0.08, 0.6, 0.72))
        if len(pal) > 1: col[a > cuts[0]] = pal[1]
        if len(pal) > 2: col[b > cuts[1]] = pal[2]
        if len(pal) > 3: col[(b < 1 - cuts[2]) & (a < -0.1)] = pal[3]
        col = col * (0.9 + 0.12 * noise(t, 260.0) + 0.06 * fbm(t, 10.0, 2))[:, None]
    elif k == 'skin': col = np.tile(_rgb(m.get('c', (206, 160, 124))), (n, 1)) * (0.96 + 0.08 * fbm(t, 40.0, 2))[:, None]; spec[:] = 0.08
    elif k == 'metal':   # painted or bare steel: scuffs, and a sharp highlight
        w = fbm(t, m.get('grain', 30.0), 3); col = np.tile(_rgb(m['c']), (n, 1)) * (0.82 + 0.3 * w)[:, None]; spec[:] = m.get('spec', 0.5) * (0.6 + 0.8 * w); gloss = m.get('gloss', 40.0)
    elif k == 'rubber': col = np.tile(_rgb(m.get('c', (38, 38, 40))), (n, 1)) * (0.85 + 0.25 * noise(t, 90.0))[:, None]; spec[:] = 0.06
    elif k == 'glass': col = np.tile(_rgb(m.get('c', (40, 70, 92))), (n, 1)); spec[:] = 0.9; gloss = 60.0
    elif k == 'team': col = np.tile(_rgb(TEAM), (n, 1)) * (0.95 + 0.08 * noise(t, 120.0))[:, None]; spec[:] = 0.08
    elif k == 'glow': col = np.tile(_rgb(m['c']), (n, 1))
    elif k == 'concrete':   # poured in panels: seams, stains running down, grime near the ground
        s = m.get('panel', 0.5); u = np.abs(((t[:, 0] + t[:, 1]) / s) % 1.0 - 0.5); v = np.abs((t[:, 2] / s) % 1.0 - 0.5); seam = (np.minimum(u, v) < 0.035) & (np.abs(nrm[:, 2]) < 0.6)
        col = np.tile(_rgb(m.get('c', (168, 166, 158))), (n, 1)) * (0.86 + 0.2 * fbm(t, 6.0, 3) + 0.08 * noise(t, 180.0))[:, None]; streak = fbm(t * np.array([40.0, 40.0, 3.0]), 1.0, 2); col *= (1 - 0.22 * np.clip(streak - 0.55, 0, 1) * 3)[:, None]; col[seam] *= 0.74
    elif k == 'roof':   # ribbed sheet metal: ridges that catch the light, rust at the edges
        rib = np.sin((t[:, 0] * m.get('dir', (1, 0))[0] + t[:, 1] * m.get('dir', (1, 0))[1]) * m.get('ribs', 90.0)); col = np.tile(_rgb(m['c']), (n, 1)) * (0.86 + 0.14 * rib + 0.1 * fbm(t, 8.0, 2))[:, None]; spec[:] = 0.18 + 0.12 * rib; gloss = 24.0
    elif k == 'brick': bx = t[:, 0] + t[:, 1]; row = np.floor(t[:, 2] / 0.045); u = np.abs(((bx + (row % 2) * 0.05) / 0.1) % 1.0 - 0.5); v = np.abs((t[:, 2] / 0.045) % 1.0 - 0.5); col = np.tile(_rgb(m.get('c', (150, 92, 70))), (n, 1)) * (0.8 + 0.3 * _hash(np.floor(bx / 0.1).astype(np.int64), row.astype(np.int64), 3) * 1.0 + 0.1 * noise(t, 200.0))[:, None]; col[(u > 0.44) | (v > 0.42)] = _rgb((120, 116, 108))
    elif k == 'wood': g = np.sin(t[:, 0] * 220.0 + fbm(t, 30.0, 2) * 14.0); col = np.tile(_rgb(m.get('c', (128, 88, 52))), (n, 1)) * (0.86 + 0.1 * g + 0.1 * fbm(t, 12.0, 2))[:, None]
    elif k == 'sandbag': col = np.tile(_rgb(m.get('c', (164, 146, 106))), (n, 1)) * (0.84 + 0.22 * noise(t, 300.0) + 0.1 * fbm(t, 20.0, 2))[:, None]
    elif k == 'foliage': col = np.tile(_rgb(m.get('c', (52, 92, 44))), (n, 1)) * (0.62 + 0.75 * fbm(t, m.get('grain', 60.0), 3))[:, None]; col[:, 1] *= 1.0 + 0.12 * noise(t, 200.0)
    elif k == 'rock': w = fbm(t, 9.0, 4); col = np.tile(_rgb(m.get('c', (118, 112, 104))), (n, 1)) * (0.7 + 0.6 * w)[:, None]
    else: col = np.tile(_rgb(m.get('c', (128, 128, 128))), (n, 1))
    return np.clip(col, 0, 1.6), spec, gloss

# ---------------------------------------------------------------- drawing
def render(mesh, facing, size=96, scale=1.0, origin=(0.5, 0.72), shadow=True, ss=SS, out=OUT, sun=SUN, layer=None):
    """The mesh seen from the game's camera after turning it `facing` degrees: an RGBA picture size*out px square.
    `layer`: a mask over materials, to draw only some of the parts while the rest still cast and receive shadow."""
    W = int(size * out * ss); c, s = math.cos(math.radians(facing)), math.sin(math.radians(facing)); R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.0]], np.float32)
    P0, N0, T0, M0 = mesh.arrays(); P = P0 @ R.T; N = N0 @ R.T; k = UNIT / 2 * out * ss * scale; ox, oy = W * origin[0], W * origin[1]
    Q = np.empty_like(P); Q[..., 0] = (P[..., 0] - P[..., 1]) * k + ox; Q[..., 1] = (P[..., 0] + P[..., 1]) * k / 2 - P[..., 2] * k * 0.82 + oy; Q[..., 2] = P[..., 0] + P[..., 1] + P[..., 2] * 0.8
    A = np.concatenate([N, T0, P], axis=2).astype(np.float32)
    zb = np.full((W, W), -1e9, np.float32); attr = np.zeros((W, W, NA), np.float32); mid = np.full((W, W), -1, np.int16)
    Qc, Ac, Mc = np.ascontiguousarray(Q.reshape(-1, 9)), np.ascontiguousarray(A.reshape(-1, 3 * NA)), np.ascontiguousarray(M0)
    _lib.fill_g(Qc.ctypes.data, Ac.ctypes.data, Mc.ctypes.data, len(Qc), W, W, zb.ctypes.data, attr.ctypes.data, mid.ctypes.data)
    hit = mid >= 0
    # the sun's own view of the model, to know what stands in whose light
    lz = sun.astype(np.float32); lx = np.cross([0, 0, 1.0], lz); lx /= np.linalg.norm(lx); ly = np.cross(lz, lx); B = np.stack([lx, ly, lz]).astype(np.float32)
    allp = P.reshape(-1, 3); ext = np.abs(allp @ B[:2].T).max() * 1.08 + 0.05; SW = 256 if W <= 400 else 512 if W <= 900 else 1024; ks = SW / 2 / ext
    def to_light(p): u = p @ B.T; return u[..., 0] * ks + SW / 2, u[..., 1] * ks + SW / 2, u[..., 2]
    lu, lv, ld = to_light(P); QL = np.stack([lu, lv, ld], axis=2).astype(np.float32); zl = np.full((SW, SW), -1e9, np.float32)
    QLc = np.ascontiguousarray(QL.reshape(-1, 9)); _lib.fill_g(QLc.ctypes.data, None, Mc.ctypes.data, len(QLc), SW, SW, zl.ctypes.data, None, None)
    zl = cv2.dilate(zl, np.ones((2, 2), np.uint8))
    def lit(p, bias):
        u, v, d = to_light(p); f = np.zeros(len(p), np.float32)
        for du, dv in ((-.7, -.7), (.7, -.7), (-.7, .7), (.7, .7), (0, 0)):
            iu = np.clip((u + du).astype(np.int32), 0, SW - 1); iv = np.clip((v + dv).astype(np.int32), 0, SW - 1); f += (zl[iv, iu] <= d + bias)
        return f / 5.0
    img = np.zeros((W, W, 4), np.float32)
    if hit.any():
        a = attr[hit]; nrm = a[:, 0:3]; nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-6); back = (nrm @ np.array([1.0, 1.0, 0.8], np.float32)) < 0; nrm[back] *= -1;   # surfaces are lit on whichever side faces the camera
        tex = a[:, 3:6]; pos = a[:, 6:9]; ids = mid[hit]
        col = np.zeros((len(ids), 3), np.float32); spec = np.zeros(len(ids), np.float32); gloss = np.full(len(ids), 12.0, np.float32); glow = np.zeros(len(ids), bool); team = np.zeros(len(ids), bool)
        for m in np.unique(ids):
            sel = ids == m; cc, sp, gl = albedo(MATS[m], tex[sel], nrm[sel]); col[sel] = cc; spec[sel] = sp; gloss[sel] = gl; glow[sel] = MATS[m]['kind'] == 'glow'; team[sel] = MATS[m]['kind'] == 'team'
        view = np.array([1.0, 1.0, 0.8]); view /= np.linalg.norm(view); nl = nrm @ sun; sh = lit(pos, 0.018) if shadow else 1.0
        direct = np.clip(nl, 0, 1) * sh; wrap = np.clip(nl * 0.5 + 0.5, 0, 1) ** 2
        sky = 0.5 + 0.5 * nrm[:, 2]                                                  # open sky above, warm ground bounce below
        amb = (0.46 + 0.20 * wrap)[:, None] * (np.array([0.80, 0.90, 1.08]) * sky[:, None] + np.array([1.0, 0.86, 0.66]) * (1 - sky[:, None]) * 0.55)
        h = sun + view; h /= np.linalg.norm(h); sp = np.clip(nrm @ h, 0, 1) ** gloss * spec * sh
        rim = np.clip(1 - nrm @ view, 0, 1) ** 3 * 0.10 * sky
        # creases and contact: a pixel that lies deeper than the ones round it gets less of the sky
        zf = np.where(hit, zb, np.nan); zfill = np.where(hit, zb, zb[hit].min()); r1 = max(3, int(W * 0.012)) | 1; r2 = max(5, int(W * 0.04)) | 1
        ao = 1 - np.clip((cv2.GaussianBlur(zfill, (r1, r1), 0) - zfill) * 9.0, 0, 0.42) - np.clip((cv2.GaussianBlur(zfill, (r2, r2), 0) - zfill) * 2.2, 0, 0.3); ao = ao[hit]
        ground = 0.82 + 0.18 * np.clip(pos[:, 2] / 0.25, 0, 1)                         # darker toward the ground
        lightc = direct[:, None] * np.array([1.10, 1.04, 0.92]) * 0.92 + amb * (ao * ground)[:, None]
        rgb = col * lightc + sp[:, None] * np.array([1.0, 0.97, 0.9]) + rim[:, None] * np.array([0.7, 0.85, 1.0])
        rgb[glow] = col[glow]
        # keep the marker red a pure hue however it is lit, so the game can find and repaint it
        if team.any(): lum = (0.55 + 0.6 * direct[team] + 0.25 * (ao * ground)[team]); rgb[team] = _rgb(TEAM) * np.clip(lum, 0.45, 1.12)[:, None]
        rgb = np.clip(rgb, 0, 1) ** (1 / 1.18)
        if layer is not None: keep = layer[ids]; hit2 = np.zeros_like(hit); hit2[hit] = keep; img[hit2, :3] = rgb[keep]; img[hit2, 3] = 1.0; hit = hit2
        else: img[hit, :3] = rgb; img[hit, 3] = 1.0
    if shadow and layer is None:   # the shadow thrown on the ground, where the model itself is not in the way
        yy, xx = np.nonzero(~hit); sx = (xx + 0.5 - ox) / k; sy = (yy + 0.5 - oy) * 2 / k; gp = np.stack([(sx + sy) / 2, (sy - sx) / 2, np.zeros(len(xx))], axis=1).astype(np.float32)
        inside = (np.abs(gp[:, :2]).max(axis=1) < np.abs(allp[:, :2]).max() + 1.0); dark = np.zeros(len(xx), np.float32); dark[inside] = 1 - lit(gp[inside], 0.012)
        sm = np.zeros((W, W), np.float32); sm[yy, xx] = dark; rr = max(3, int(W * 0.02)) | 1; smb = cv2.GaussianBlur(sm, (rr, rr), 0); sm = np.maximum(smb, cv2.GaussianBlur(sm, (3, 3), 0) * 0.7)
        img[~hit, 3] = (sm * 0.42)[~hit]; img[~hit, :3] = np.array([0.03, 0.04, 0.06])
    # a thin dark edge keeps small figures readable against any ground
    al = img[..., 3] >= 0.99; er = cv2.erode(al.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=max(1, ss // 2)).astype(bool); img[al & ~er, :3] *= 0.72
    pm = img.copy(); pm[..., :3] *= pm[..., 3:4]; small = cv2.resize(pm, (size * out, size * out), interpolation=cv2.INTER_AREA); al2 = np.maximum(small[..., 3:4], 1e-6); small[..., :3] /= al2
    return Image.fromarray((np.clip(small, 0, 1) * 255).astype(np.uint8), 'RGBA')
