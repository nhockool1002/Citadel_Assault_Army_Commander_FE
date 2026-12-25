"""Bakes the foot soldiers in the new style: for each, a sheet of 8 facings across and 11 poses down
(standing, eight steps of the walk, firing, the kick of the shot). Run as: bake_inf.py OUT SHARD OF [only-prefix]."""
import json, os, sys, time
from PIL import Image
from r3 import render, reset_tex
from figure import soldier
import looks
out, shard, of = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); only = sys.argv[4] if len(sys.argv) > 4 else ''
CELL, SCALE, ORIGIN = 80, 2.7, (0.44, 0.74); POSES = [('idle', 0.0)] + [('walk', k / 8) for k in range(8)] + [('fire', 0.0), ('fire', 1.0)]
os.makedirs('/tmp/inf_meta', exist_ok=True); todo = [(u, l) for i, (u, l) in enumerate(looks.roster()) if i % of == shard and u.startswith(only)]; t0 = time.time()
for n, (uid, look) in enumerate(todo):
    meta = f'/tmp/inf_meta/{uid}.json'
    if os.path.exists(meta): continue
    sheet = Image.new('RGBA', (CELL * 2 * 8, CELL * 2 * len(POSES)))
    for j, (pose, ph) in enumerate(POSES):
        reset_tex(); m = soldier(look, pose, ph)
        for f in range(8): sheet.alpha_composite(render(m, f * 45, CELL, SCALE, ORIGIN, ss=2), (f * CELL * 2, j * CELL * 2))
    sheet.quantize(255, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(f'{out}/units/{uid}.png')
    json.dump({'size': CELL, 'oy': ORIGIN[1], 'ox': ORIGIN[0], 'facings': 8, 'rows': len(POSES), 'anim': {'idle': 0, 'walk': [1, 8], 'fire': [9, 2]}}, open(meta, 'w'))
    print(shard, n + 1, '/', len(todo), uid, round(time.time() - t0), 's', flush=True)
