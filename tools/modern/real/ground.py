"""The ground, painted pixel by pixel from where each pixel lies in the world: grass, earth, sand, water and road
that run into one another along ragged edges instead of meeting at the sides of tiles."""
import numpy as np, cv2
from r3 import noise, fbm

def paint(W, H, ox, oy, tiles, px=128):
    """tiles: 2D array of ground kinds (0 grass, 1 water, 2 dirt, 3 sand, 5 road). Returns an RGB float image; px = screen pixels across one tile."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); a = (xx - ox) / (px / 2); b = (yy - oy) / (px / 4); X = (a + b) / 2; Y = (b - a) / 2
    P = np.stack([X.ravel(), Y.ravel(), np.zeros(X.size, np.float32)], axis=1)
    def n(f, o=1, dz=0.0): q = P.copy(); q[:, 2] = dz; return (fbm(q, f, o) if o > 1 else noise(q, f)).reshape(H, W).astype(np.float32)
    warp = (n(1.3, 3, 5.0) - 0.5) * 0.9; fine = (n(5.0, 2, 9.0) - 0.5) * 0.25
    def mask(kind, grow=0.0):   # how much of this kind lies under each pixel: the tile map read smoothly, its edge pushed about by noise
        g = cv2.GaussianBlur((tiles == kind).astype(np.float32), (0, 0), 0.55); m = cv2.remap(g, X - 0.5, Y - 0.5, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE); return np.clip((m + warp * 0.5 + fine * 0.4 - 0.5 + grow) * 7 + 0.5, 0, 1)
    big, mid, grain = n(0.45, 3), n(2.2, 3, 3.0), n(34.0, 1, 1.0); blades = noise(np.stack([X.ravel() * 60 + Y.ravel() * 20, X.ravel() * 6 - Y.ravel() * 14, np.full(X.size, 2.0, np.float32)], 1), 1.0).reshape(H, W).astype(np.float32)
    def mix(c0, c1, t): return np.asarray(c0, np.float32) / 255 * (1 - t[..., None]) + np.asarray(c1, np.float32) / 255 * t[..., None]
    # grass: lush and dry patches, clumps, and the fine streaking of blades
    grass = mix((84, 124, 58), (118, 146, 72), np.clip(big * 1.6 - 0.3, 0, 1)); grass = grass * (0.80 + 0.26 * mid + 0.16 * (blades - 0.5) + 0.10 * (grain - 0.5))[..., None]; grass[..., 0] += 0.05 * np.clip(mid - 0.6, 0, 1) * 3
    # earth: trodden brown, darker where damp, with small stones
    peb = np.clip(n(26.0, 1, 4.0) - 0.74, 0, 1) * 4; dirt = mix((126, 98, 68), (160, 132, 94), np.clip(mid * 1.5 - 0.2, 0, 1)) * (0.84 + 0.2 * big + 0.12 * (grain - 0.5))[..., None] + peb[..., None] * 0.22
    rip = np.sin((X * 0.7 + Y) * 13 + mid * 7); sand = mix((204, 186, 140), (226, 212, 170), big) * (0.93 + 0.035 * rip + 0.08 * (grain - 0.5))[..., None]
    # water: pale over the shallows, deep blue beyond, lines of light on the swell, foam where it meets the shore
    wm = mask(1); deep = np.clip(cv2.remap(cv2.GaussianBlur((tiles == 1).astype(np.float32), (0, 0), 1.6), X - 0.5, Y - 0.5, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) * 1.5 - 0.45, 0, 1)
    swell = noise(np.stack([(X.ravel() - Y.ravel()) * 1.6, (X.ravel() + Y.ravel()) * 7.0, np.full(X.size, 6.0, np.float32)], 1), 1.0).reshape(H, W).astype(np.float32)
    water = mix((92, 158, 160), (34, 84, 128), deep) * (0.92 + 0.12 * mid)[..., None] + (np.clip(swell - 0.62, 0, 1) * 1.6 * (0.3 + 0.7 * deep))[..., None] * np.array([0.5, 0.6, 0.62], np.float32)
    foam = np.clip(1 - np.abs(wm - 0.55) * 5, 0, 1) * np.clip(n(9.0, 2, 8.0) * 2 - 0.6, 0, 1)
    # road: worn asphalt, a broken centre line, cracks
    rm = mask(5, 0.12); crack = np.clip(1 - np.abs(n(3.5, 3, 11.0) - 0.5) * 60, 0, 1) * 0.5; road = np.full((H, W, 3), 0.33, np.float32) * (0.86 + 0.22 * mid + 0.16 * (grain - 0.5))[..., None] * np.array([0.98, 1.0, 1.04], np.float32) - crack[..., None] * 0.12
    out = grass; dm = mask(2); out = out * (1 - dm[..., None]) + dirt * dm[..., None]; sm = np.maximum(mask(3), np.clip(wm * 2.2, 0, 1) * 0.0 + np.clip(1 - np.abs(wm - 0.25) * 4, 0, 1)); out = out * (1 - sm[..., None]) + sand * sm[..., None]
    out = out * (1 - rm[..., None]) + road * rm[..., None]; shoulder = np.clip(1 - np.abs(rm - 0.5) * 3.2, 0, 1) * 0.5; out = out * (1 - shoulder[..., None]) + dirt * shoulder[..., None]
    out = out * (1 - wm[..., None]) + water * wm[..., None]; out = out + foam[..., None] * 0.55
    # the lie of the land: a little relief lit from the sun's side
    hmap = n(1.6, 3, 21.0); gx = np.roll(hmap, -2, 1) - np.roll(hmap, 2, 1); gy = np.roll(hmap, -2, 0) - np.roll(hmap, 2, 0); out *= (1 + (gx * 1.2 + gy * 2.0) * 1.6 * (1 - wm))[..., None]
    return np.clip(out, 0, 1), dict(X=X, Y=Y, water=wm, road=rm)
