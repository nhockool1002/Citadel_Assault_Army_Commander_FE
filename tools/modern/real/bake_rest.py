"""Bakes everything that is not a foot soldier in the new style: vehicles, aircraft, ships, buildings, defences and scenery.
The older models are brought across by adapt.py; the main battle tanks use the new model with a turret drawn as its own layer."""
import json, math, sys, time
sys.path.insert(0, '/home/claude/art')
from PIL import Image
import build_all, build_special, build_defence, pose
from build_all import box, cyl, prism, fin, CONC, CONC_D, GREY, ROOF, YELLOW, DARK, TEAM, WHITE
from adapt import convert
from r3 import mat, render, reset_tex
from things import tank, barracks, tree, rock
import looks
out = sys.argv[1]; only = sys.argv[2] if len(sys.argv) > 2 else ''; meta = {'units': {}, 'buildings': {}, 'terrain': {}}; t0 = time.time()
def q(im): return im.quantize(255, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
def paint_of(pal, scale=2.2): return (mat('camo', pal=pal[:3], style='blob', scale=scale), mat('camo', pal=[tuple(int(v * 0.76) for v in c) for c in pal[:3]], style='blob', scale=scale))
LAND = paint_of(looks.CAMO[''][0]); AIR = paint_of([(128, 136, 142), (104, 112, 120), (150, 156, 160)], 3.0); SEA = (mat('metal', c=(134, 142, 150), spec=0.25, grain=14.0), mat('metal', c=(96, 104, 114), spec=0.25, grain=14.0)); DESERT = paint_of([(190, 168, 124), (150, 126, 88), (214, 196, 156)])
ROOFM = mat('roof', c=(96, 112, 104), ribs=110.0, dir=(0, 1)); NAT = {c: paint_of(p[0]) for c, p in looks.CAMO.items() if c}
AIRCRAFT = {'uav_scout', 'uav_armed', 'heli_transport', 'heli_attack', 'fighter', 'attacker', 'bomber', 'transport_plane', 'tr_uav'}
RAISED = {'mlrs', 'sam', 'cn_mlrs', 'ir_missile', 'il_intercept', 'sp_vn_eq', 'sp_ir_eq', 'sp_in_eq', 'sp_pk_eq', 'sp_kr_eq', 'sp_cn_eq', 'sp_kp_eq', 'sp_br_eq'}
TANKS = {'mbt': (0.88, ''), 'light_tank': (0.74, ''), 'heavy_tank': (0.98, ''), 'ru_heavy': (0.98, 'ru'), 'eg_tank': (0.88, 'eg'), 'jp_tank': (0.86, 'jp'), 'sp_de_eq': (0.94, 'de')}
def code_of(uid): p = uid.split('_')[0]; p = {'uk': 'gb'}.get(p, p); return p if p in looks.CAMO and p and '_' in uid else ''
def sheet8(mesh_of, size, scale, oy=0.7, shadow=True):
    im = Image.new('RGBA', (size * 2 * 8, size * 2))
    for i in range(8): reset_tex(); im.alpha_composite(render(mesh_of(), i * 45, size, scale, (0.5, oy), shadow=shadow), (i * size * 2, 0))
    return q(im)
def unit(uid, model, size, scale, paint, extra=None):
    if only and not uid.startswith(only): return
    size = round(size * 1.3 / 4) * 4; scale *= 1.3; m = {'size': size, 'oy': 0.7, 'facings': 8, **(extra or {})}
    if uid in TANKS:
        k, code = TANKS[uid]; pal = looks.CAMO[code][0][:3]
        sheet8(lambda: tank(parts=True, pal=pal, scale=0.215 * k)[0], size, 1.0).save(f'{out}/units/{uid}.png'); sheet8(lambda: tank(parts=True, pal=pal, scale=0.215 * k)[1], size, 1.0, shadow=False).save(f'{out}/units/{uid}_t.png'); m['turret'] = True
    else:
        pose.RAISE = 0.0; sheet8(lambda: convert(model(), paint), size, scale).save(f'{out}/units/{uid}.png')
        if uid in RAISED: pose.RAISE = 1.0; sheet8(lambda: convert(model(), paint), size, scale).save(f'{out}/units/{uid}_up.png'); pose.RAISE = 0.0; m['up'] = True
    meta['units'][uid] = m; print(uid, round(time.time() - t0), 's', flush=True)
for uid, name, model, size, scale in build_all.UNITS:
    if scale >= 1.5: continue                                           # foot soldiers are baked by bake_inf.py
    c = code_of(uid); unit(uid, model, size, scale, AIR if uid in AIRCRAFT else NAT[c] if c else LAND)
for code, name, cls, model, size, scale in build_special.GEAR:
    unit(f'sp_{code}_eq', model, size, scale, AIR if cls == 'bay' else SEA if cls == 'thuỷ' else NAT[code], {'country': code})
unit('gunboat', lambda: build_special.ship('frigate', 1.5, 0.36), 152, 0.9, SEA)
unit('sp_ru_eq', lambda: prism(0, 0, 0, 0.62, 0.16, CONC, 14, 1, 0.1) + prism(0, 0, 0.16, 0.44, 0.03, DARK, 14) + cyl((0, 0, 0.1), (0, 0, 0.78), 0.15, WHITE, 12) + prism(0, 0, 0.78, 0.15, 0.22, TEAM, 12, 1, 0.95) + box(-0.5, 0.42, 0, 0.3, 0.3, 0.26, (182, 44, 39)) + box(0.45, -0.45, 0, 0.14, 0.14, 0.4, YELLOW), 216, 0.9, NAT['ru'], {'country': 'ru'})
def building(bid, mesh, size, origin=(0.5, 0.62)):
    if only and not bid.startswith(only): return
    reset_tex(); q(render(mesh, 0, size, 1.0, origin)).save(f'{out}/buildings/{bid}.png'); meta['buildings'][bid] = {'size': size}; print('b', bid, round(time.time() - t0), 's', flush=True)
for bid, name, size, scale in build_all.BUILDINGS:
    building(bid, barracks() if bid == 'barracks' else convert(build_all.building(bid), LAND, ROOFM), 288 if bid == 'barracks' else size, (0.47, 0.62) if bid == 'barracks' else (0.5, 0.62))
yard = box(0, 0, -0.02, 3.8, 2.8, 0.1, CONC_D) + box(-0.9, 0.5, 0.08, 1.6, 1.4, 0.7, GREY) + box(-0.9, 0.5, 0.78, 1.66, 1.46, 0.07, ROOF) + box(0.9, -0.2, 0.08, 1.9, 0.5, 0.05, (60, 100, 130)) + box(0.9, -0.75, 0.08, 1.9, 0.5, 0.12, CONC) + box(0.9, 0.35, 0.08, 1.9, 0.5, 0.12, CONC)
yard += cyl((1.4, 0.4, 0.2), (1.4, 0.4, 1.5), 0.05, YELLOW, 6) + cyl((1.4, 0.4, 1.5), (0.5, -0.2, 1.7), 0.04, YELLOW, 6) + cyl((0.5, -0.2, 1.7), (0.5, -0.2, 0.9), 0.008, DARK, 3) + box(-1.5, -0.9, 0.08, 0.5, 0.5, 0.012, TEAM) + cyl((-1.5, -0.9, 0.08), (-1.5, -0.9, 1.0), 0.022, DARK, 5) + fin(-1.33, 0.26, 0.34, 0.74, TEAM, -0.9)
yard += sum((box(-0.095, 0.5 + (i - 1.5) * 0.3, 0.3, 0.016, 0.16, 0.18, (58, 92, 122)) for i in range(4)), []) + sum((box(-0.9 + (i - 1.5) * 0.36, 1.205, 0.3, 0.2, 0.016, 0.18, (58, 92, 122)) for i in range(4)), [])
building('shipyard', convert(yard, LAND, ROOFM), 320)
for bid, name, size in build_defence.DEFENCES: building(bid, convert(build_defence.defence(bid), LAND, ROOFM), size)
for pid, name in build_all.PROPS:
    if only and not pid.startswith(only): continue
    reset_tex(); m = tree(3) if pid == 'tree_a' else tree(5, 'palm') if pid == 'tree_c' else rock(2) if pid == 'rock' else convert(build_all.prop(pid), LAND, mat('roof', c=(120, 124, 132), ribs=70.0))
    q(render(m, 20, 96, 1.0, (0.5, 0.75))).save(f'{out}/terrain/{pid}.png'); meta['terrain'][pid] = {'size': 96}
json.dump(meta, open('/tmp/rest_meta.json' if not only else '/tmp/rest_meta_part.json', 'w')); print('done', round(time.time() - t0), 's')
