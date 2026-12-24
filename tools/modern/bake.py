"""Bakes every sprite of the modern game at double resolution, and the manifest that says how big each is drawn."""
import json, sys, time
from PIL import Image
from build_all import UNITS, BUILDINGS, PROPS, building, prop, render, box, cyl, prism, fin, CONC, CONC_D, GREY, ROOF, YELLOW, DARK, TEAM, WHITE, FOREST
from build_special import ELITE, GEAR, elite, ship
out = sys.argv[1]; man = {'units': {}, 'buildings': {}, 'terrain': {}}; t0 = time.time()
import pose
RAISED = {'mlrs', 'sam', 'cn_mlrs', 'ir_missile', 'il_intercept', 'sp_vn_eq', 'sp_ir_eq', 'sp_in_eq', 'sp_pk_eq', 'sp_kr_eq', 'sp_cn_eq', 'sp_kp_eq', 'sp_br_eq'}
def unit(uid, name, tris, size, scale, extra=None):
    inf = scale >= 1.5; size = round(size * (1.2 if inf else 1.3) / 4) * 4; scale *= 1.2 if inf else 1.3; oy = 0.78 if inf else 0.7
    im = Image.new('RGBA', (size * 2 * 8, size * 2))
    for i in range(8): im.alpha_composite(render(tris, i * 45, size, scale, (0.5, oy)), (i * size * 2, 0))
    im.save(f'{out}/units/{uid}.png'); man['units'][uid] = {'name': name, 'size': size, 'oy': oy, 'facings': 8, **(extra or {})}
def both(uid, name, model, size, scale, extra=None):
    pose.RAISE = 0.0; unit(uid, name, model(), size, scale, extra)
    if uid in RAISED: pose.RAISE = 1.0; unit(uid + '_up', name, model(), size, scale, extra); pose.RAISE = 0.0; del man['units'][uid + '_up']; man['units'][uid]['up'] = True
for uid, name, model, size, scale in UNITS: both(uid, name, model, size, scale)
for code, country, troop, a in ELITE: unit(f'sp_{code}_inf', troop, elite(a), 56, 1.7, {'country': code})
for code, name, cls, model, size, scale in GEAR: both(f'sp_{code}_eq', name, model, size, scale, {'country': code})
unit('gunboat', 'Tàu tuần tra', ship('frigate', 1.5, 0.36), 152, 0.9)
unit('sp_ru_eq', 'Tên lửa liên lục địa RS-28 Sarmat', prism(0, 0, 0, 0.62, 0.16, CONC, 14, 1, 0.1) + prism(0, 0, 0.16, 0.44, 0.03, DARK, 14) + cyl((0, 0, 0.1), (0, 0, 0.78), 0.15, WHITE, 12) + prism(0, 0, 0.78, 0.15, 0.22, TEAM, 12, 1, 0.95) + box(-0.5, 0.42, 0, 0.3, 0.3, 0.26, (182, 44, 39)) + box(0.45, -0.45, 0, 0.14, 0.14, 0.2, YELLOW), 144, 0.95, {'country': 'ru'})
for bid, name, size, scale in BUILDINGS: render(building(bid), 0, size, scale, (0.5, 0.62)).save(f'{out}/buildings/{bid}.png'); man['buildings'][bid] = {'name': name, 'size': size}
yard = box(0, 0, -0.02, 3.8, 2.8, 0.1, CONC_D) + box(-0.9, 0.5, 0.08, 1.6, 1.4, 0.7, GREY) + box(-0.9, 0.5, 0.78, 1.66, 1.46, 0.07, ROOF) + box(0.9, -0.2, 0.08, 1.9, 0.5, 0.05, (60, 100, 130)) + box(0.9, -0.75, 0.08, 1.9, 0.5, 0.12, CONC) + box(0.9, 0.35, 0.08, 1.9, 0.5, 0.12, CONC)
yard += cyl((1.4, 0.4, 0.2), (1.4, 0.4, 1.5), 0.05, YELLOW, 6) + cyl((1.4, 0.4, 1.5), (0.5, -0.2, 1.7), 0.04, YELLOW, 6) + cyl((0.5, -0.2, 1.7), (0.5, -0.2, 0.9), 0.008, DARK, 3) + box(-1.5, -0.9, 0.08, 0.5, 0.5, 0.012, TEAM) + cyl((-1.5, -0.9, 0.08), (-1.5, -0.9, 1.0), 0.022, DARK, 5) + fin(-1.33, 0.26, 0.34, 0.74, TEAM, -0.9)
yard += sum((box(-0.095, 0.5 + (i - 1.5) * 0.3, 0.3, 0.016, 0.16, 0.18, (58, 92, 122)) for i in range(4)), []) + sum((box(-0.9 + (i - 1.5) * 0.36, 1.205, 0.3, 0.2, 0.016, 0.18, (58, 92, 122)) for i in range(4)), [])
render(yard, 0, 320, 1.0, (0.5, 0.62)).save(f'{out}/buildings/shipyard.png'); man['buildings']['shipyard'] = {'name': 'Xưởng đóng tàu', 'size': 320}
for pid, name in PROPS: render(prop(pid), 20, 96, 1.0, (0.5, 0.75)).save(f'{out}/terrain/{pid}.png'); man['terrain'][pid] = {'name': name, 'size': 96}
for k in ('grass', 'grass2', 'dirt', 'sand', 'water', 'road', 'ore', 'snow'): man['terrain'][f'tile_{k}'] = {'variants': 3, 'w': 64, 'h': 32}
json.dump(man, open(f'{out}/manifest.json', 'w'), ensure_ascii=False, indent=1); print(len(man['units']), 'units', len(man['buildings']), 'buildings in', round(time.time() - t0), 's')
