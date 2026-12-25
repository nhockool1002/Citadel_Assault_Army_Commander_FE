"""Brings the older models (lists of flat-coloured triangles) into the new renderer: surfaces are smoothed where they
curve, and each colour is given a real material - camouflage paint for hulls, steel, rubber, glass, concrete, sheet roofing."""
import numpy as np
from r3 import Mesh, mat, _tex
TEAMC = (200, 46, 40); _mats = {}
def _m(key, make):
    if key not in _mats: _mats[key] = make()
    return _mats[key]
def material(c, paint, roof):
    """c: the old colour. paint: the material for what used to be painted in the country's colour. roof: the same for buildings' roofs."""
    c = tuple(int(v) for v in c); r, g, b = c
    if c == TEAMC: return _m('team', lambda: mat('team'))
    if r > g * 1.6 and r > b * 1.6:                                   # the old all-over country colour: hull paint, or a roof
        dark = r < 150
        if c == (160, 39, 35) and roof is not None: return roof
        return paint[1] if dark else paint[0]
    if c in ((96, 150, 176), (58, 92, 122)): return _m('glass', lambda: mat('glass'))
    if c == (40, 40, 42): return _m('rubber', lambda: mat('rubber'))
    if c in ((56, 58, 54), (52, 52, 56), (46, 46, 50), (30, 30, 34)): return _m(('dk', c), lambda: mat('metal', c=c, spec=0.35))
    if c == (150, 154, 150): return _m('steel', lambda: mat('metal', c=c, spec=0.6))
    if c in ((170, 168, 160), (132, 130, 124)): return _m(('conc', c), lambda: mat('concrete', c=c, panel=0.5))
    if c == (150, 96, 74): return _m('brick', lambda: mat('brick'))
    if c == (160, 144, 104): return _m('bag', lambda: mat('sandbag'))
    if c == (222, 178, 138) or c == (214, 170, 130): return _m('skin', lambda: mat('skin'))
    if c == (228, 186, 60): return _m('yellow', lambda: mat('metal', c=c, spec=0.25, gloss=16.0))
    if r > 140 and 90 < g < 140 and b < 90: return _m(('wood', c), lambda: mat('wood', c=c))
    if g > r * 1.15 and g > b * 1.15 and g > 70: return _m(('leaf', c), lambda: mat('foliage', c=c, grain=110.0))
    if abs(r - g) < 14 and abs(g - b) < 18 and r < 140: return _m(('paintg', c), lambda: mat('metal', c=c, spec=0.3, grain=40.0))
    return _m(('flat', c), lambda: mat('flat', c=c))

def convert(tris, paint, roof=None, smooth=50.0):
    """A Mesh from old triangles. Corners shared by faces that meet at less than `smooth` degrees get a shared normal, so cylinders look round and boxes stay crisp."""
    P = np.stack([t for t, _ in tris]).astype(np.float64); C = [tuple(int(v) for v in c) for _, c in tris]
    N = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); L = np.linalg.norm(N, axis=1); ok = L > 1e-10; P, N, L = P[ok], N[ok], L[ok]; C = [c for c, o in zip(C, ok) if o]; N /= L[:, None]
    centre = P.reshape(-1, 3).mean(0)                                   # the old lists wind their faces either way: turn each normal outward as well as can be told
    key = {}; cols = sorted(set(C)); ci = np.array([cols.index(c) for c in C])
    VN = np.repeat(N[:, None, :], 3, axis=1).copy(); q = np.round(P.reshape(-1, 3) * 2000).astype(np.int64); cq = np.repeat(ci, 3)
    order = np.lexsort((q[:, 2], q[:, 1], q[:, 0], cq)); flatN = np.repeat(N, 3, axis=0); cosm = np.cos(np.radians(smooth)); i = 0; out = flatN.copy()
    while i < len(order):
        j = i
        while j + 1 < len(order) and cq[order[j + 1]] == cq[order[i]] and (q[order[j + 1]] == q[order[i]]).all(): j += 1
        if j > i:
            idx = order[i:j + 1]; ns = flatN[idx]
            for a in range(len(idx)):
                dots = ns @ ns[a]; near = np.abs(dots) > cosm; s = (ns[near] * np.sign(dots[near])[:, None]).sum(0); ln = np.linalg.norm(s); out[idx[a]] = s / ln if ln > 1e-9 else ns[a]
        i = j + 1
    m = Mesh(); P32 = P.astype(np.float32); VN = out.reshape(-1, 3, 3)
    for k, c in enumerate(cols):
        sel = ci == k; m.add(P32[sel], VN[sel], P32[sel] + (k * 3.7 + 11.0), material(c, paint, roof))
    return m
