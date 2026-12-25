"""Writes the sizes and frame layouts of the newly baked pictures into the game's manifest."""
import json, glob, os, sys
out = sys.argv[1]; man = json.load(open(f'{out}/manifest.json')); n = 0
for f in glob.glob('/tmp/inf_meta/*.json'):
    uid = os.path.basename(f)[:-5]; e = man['units'].setdefault(uid, {}); e.update(json.load(open(f))); n += 1
if os.path.exists('/tmp/rest_meta.json'):
    r = json.load(open('/tmp/rest_meta.json'))
    for k in ('units', 'buildings', 'terrain'):
        for uid, v in r[k].items(): e = man[k].setdefault(uid, {}); e.pop('up', None); e.update(v)
json.dump(man, open(f'{out}/manifest.json', 'w'), ensure_ascii=False, indent=1); print('merged', n, 'soldiers;', len(man['units']), 'units in the manifest')
