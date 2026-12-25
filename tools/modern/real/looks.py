"""How every foot soldier of the game is dressed in the new pictures: each country's own camouflage, and each troop's
headgear, weapon and kit, taken from the same lists the old pictures were made from."""
import sys
sys.path.insert(0, '/home/claude/art')
from r3 import mat

# Each country's field uniform: colours and the kind of pattern (blob = woodland, digital = little squares, fleck = dense spots, tiger = stripes).
CAMO = {
    'vn': ([(104, 128, 74), (70, 94, 54), (150, 156, 98), (52, 64, 44)], 'digital', 0.5), 'us': ([(136, 130, 98), (96, 104, 72), (170, 160, 124), (84, 76, 58)], 'blob', 0.7),
    'ru': ([(98, 118, 72), (62, 78, 50), (150, 150, 104), (40, 46, 36)], 'digital', 0.5), 'cn': ([(110, 122, 80), (74, 86, 58), (156, 148, 108), (56, 52, 42)], 'digital', 0.45),
    'gb': ([(128, 126, 90), (90, 100, 66), (166, 152, 114), (78, 66, 50)], 'blob', 0.75), 'fr': ([(96, 110, 70), (64, 76, 50), (150, 132, 92), (40, 40, 34)], 'blob', 0.85),
    'de': ([(86, 102, 62), (52, 66, 42), (122, 96, 66), (34, 38, 30)], 'fleck', 0.6), 'it': ([(100, 112, 70), (66, 80, 50), (140, 118, 82), (50, 48, 38)], 'fleck', 0.8),
    'es': ([(108, 118, 78), (72, 84, 56), (150, 140, 100), (54, 52, 42)], 'digital', 0.5), 'pl': ([(92, 104, 66), (60, 70, 46), (130, 110, 78), (36, 38, 32)], 'blob', 0.7),
    'se': ([(86, 110, 66), (50, 70, 44), (150, 142, 100), (34, 40, 36)], 'blob', 1.1), 'tr': ([(118, 122, 86), (80, 90, 62), (160, 148, 110), (60, 56, 44)], 'digital', 0.5),
    'il': ([(120, 122, 84), (112, 114, 78), (128, 130, 92)], 'blob', 1.0), 'eg': ([(190, 168, 124), (150, 126, 88), (214, 196, 156), (118, 96, 68)], 'blob', 0.8),
    'sa': ([(196, 176, 134), (160, 138, 100), (218, 204, 166), (126, 106, 78)], 'digital', 0.5), 'ir': ([(108, 114, 76), (72, 80, 54), (150, 130, 92), (50, 46, 38)], 'blob', 0.8),
    'in': ([(110, 116, 76), (74, 84, 54), (146, 124, 86), (48, 44, 36)], 'blob', 0.7), 'pk': ([(170, 152, 110), (126, 112, 78), (196, 182, 140), (96, 84, 60)], 'blob', 0.8),
    'jp': ([(94, 112, 68), (58, 74, 46), (140, 124, 86), (36, 40, 32)], 'fleck', 0.55), 'kr': ([(120, 122, 100), (84, 92, 70), (158, 152, 126), (56, 56, 50)], 'digital', 0.45),
    'kp': ([(112, 116, 78), (104, 108, 72), (120, 124, 86)], 'blob', 1.0), 'th': ([(104, 118, 76), (68, 82, 54), (148, 140, 100), (48, 50, 40)], 'digital', 0.5),
    'id': ([(100, 112, 68), (64, 76, 48), (140, 118, 80), (40, 42, 34)], 'blob', 0.65), 'sg': ([(96, 116, 70), (60, 80, 48), (140, 144, 96), (40, 48, 36)], 'digital', 0.42),
    'au': ([(150, 140, 96), (104, 108, 70), (186, 166, 118), (110, 86, 60)], 'blob', 0.7), 'ca': ([(92, 116, 66), (56, 78, 44), (136, 140, 90), (36, 44, 32)], 'digital', 0.42),
    'br': ([(98, 114, 68), (60, 76, 46), (144, 124, 84), (40, 44, 34)], 'tiger', 0.8), 'mx': ([(112, 120, 82), (76, 86, 58), (152, 144, 104), (56, 54, 44)], 'digital', 0.5),
    'za': ([(122, 112, 76), (84, 86, 54), (160, 138, 96), (70, 56, 42)], 'blob', 0.7), 'cu': ([(104, 114, 72), (70, 80, 52), (132, 132, 88), (48, 52, 40)], 'tiger', 0.9),
    '': ([(104, 118, 76), (70, 84, 54), (146, 140, 98), (50, 52, 40)], 'blob', 0.7),
}
_cache = {}
def M(key, make):
    if key not in _cache: _cache[key] = make()
    return _cache[key]
def camo(code): pal, style, sc = CAMO[code]; return M(('camo', code), lambda: mat('camo', pal=pal, style=style, scale=sc))
def cloth(c): return M(('cloth', tuple(c)), lambda: mat('cloth', c=tuple(c)))
def darker(code): pal = CAMO[code][0]; c = tuple(int(v * 0.74) for v in pal[1]); return cloth(c)
SPECIAL = {   # a named colour of the old lists that means a particular kind of dress rather than the field uniform
    'black': lambda: cloth((36, 38, 44)), 'navy': lambda: M('navycamo', lambda: mat('camo', pal=[(70, 98, 140), (40, 60, 98), (132, 156, 190), (28, 40, 66)], style='digital', scale=0.5)), 'sky': lambda: M('skycamo', lambda: mat('camo', pal=[(120, 156, 190), (78, 110, 150), (176, 200, 220), (50, 74, 110)], style='digital', scale=0.5)),
    'white': lambda: M('snow', lambda: mat('camo', pal=[(226, 228, 224), (196, 200, 200), (236, 238, 236), (150, 156, 160)], style='blob', scale=0.9)), 'blue': lambda: cloth((50, 70, 122)), 'green': lambda: cloth((62, 110, 74)), 'dark': lambda: cloth((60, 62, 60)),
    'desert': lambda: M('desertcamo', lambda: mat('camo', pal=[(190, 168, 124), (150, 126, 88), (214, 196, 156), (118, 96, 68)], style='blob', scale=0.8)), 'sand': lambda: M('sandcamo', lambda: mat('camo', pal=[(200, 182, 140), (168, 148, 108), (222, 208, 172)], style='blob', scale=0.9)),
    'tan': lambda: cloth((158, 132, 92)), 'khaki': lambda: cloth((160, 142, 100)), 'grey': lambda: cloth((122, 126, 124)), 'jungle': lambda: M('junglecamo', lambda: mat('camo', pal=[(74, 104, 56), (46, 70, 40), (112, 124, 70), (30, 40, 28)], style='tiger', scale=0.8)),
}
from troops_src import PAL, rows as troop_rows
HATS = {'helmet', 'pith', 'boonie', 'cone', 'beret', 'cap', 'peaked', 'mask', 'hood', 'kepi', 'bearskin', 'slouch', 'plume', 'alpine', 'ushanka', 'balaclava', 'shemagh'}
WEAP = {'rifle': 'rifle', 'ak': 'ak', 'bullpup': 'bullpup', 'smg': 'smg', 'mg': 'mg', 'sniper': 'sniper', 'rpg': 'rpg', 'manpads': 'manpads', 'flame': 'flame', 'satchel': 'satchel', 'bayonet': 'bayonet', 'rpo': 'rpo', 'mortar': 'mortar', 'tool': 'tool', 'medic': 'medic', 'binoc': 'binoc'}
VESTED = {'line', 'marine', 'para', 'mountain', 'jungle', 'desert', 'ranger', 'commando', 'ct', 'sapper', 'at', 'mg', 'manpads', 'k9', 'sniper', 'recon'}
PACKS = {'para': None, 'mountain': 'big', 'ranger': 'small', 'marine': 'small', 'line': 'small', 'jungle': 'small', 'desert': 'small', 'sapper': 'small', 'manpads': 'small', 'border': 'small', 'mg': 'small'}

def troop_look(r):
    """The look of one of the 300 national troops, from its row in troops_src."""
    code, role, vest, ex = r['country'], r['role'], r['vest'], r['extra']; U = SPECIAL[vest]() if vest in SPECIAL else camo(code); extra = set()
    hat = r['hat'] if r['hat'] in HATS else 'helmet'; hc = PAL[r['hatcol']]; hatmat = U if hat in ('helmet', 'boonie', 'hood') and r['hatcol'] in ('wood', 'olive', 'fleck', 'multi', 'digi', 'jungle', 'desert', 'tiger') else cloth(hc)
    look = dict(uniform=U, hat=hat, hatmat=hatmat, weapon=WEAP.get(r['weapon'], 'rifle'))
    if role in VESTED and ex != 'scuba': look['vest'] = cloth(tuple(int(v * 0.8) for v in (PAL[vest] if vest in PAL else (90, 100, 70)))) if vest in SPECIAL else darker(code); extra.add('kneepads')
    if role in PACKS and PACKS[role] and ex not in ('scuba', 'skis', 'chute', 'rockets'): look['pack'] = PACKS[role]
    if role == 'frogman' or ex == 'scuba': look['uniform'] = M('neo', lambda: mat('rubber', c=(30, 32, 36))); look['hat'] = 'mask'; extra |= {'tanks', 'fins', 'gloves'}; look['tankmat'] = M('tankgrey', lambda: mat('metal', c=(90, 96, 100), spec=0.3)); look.pop('vest', None)
    if role == 'guard': extra |= {'dress', 'gloves'}; look.pop('vest', None)
    if role == 'ct': extra |= {'gloves', 'goggles'} | ({'balaclava'} if hat == 'helmet' else set())
    if role == 'commando': extra.add('gloves')
    if role == 'flame': extra |= {'tanks', 'gloves'}; look['tankmat'] = M('tankyel', lambda: mat('metal', c=(214, 176, 60), spec=0.3))
    if role == 'sapper': extra |= {'satchel', 'spade'}
    for k, v in {'ghillie': 'ghillie', 'nvg': 'nvg', 'radio': 'radio', 'shield': 'shield', 'gasmask': 'gasmask', 'rope': 'rope', 'skis': 'skis', 'chute': 'chute', 'belt': 'belt', 'rockets': 'rocketbag', 'dog': 'dog', 'armour': 'armour', 'kukri': 'kukri', 'machete': 'machete'}.items():
        if ex == k: extra.add(v)
    if 'ghillie' in extra: look['ghilliemat'] = M(('ghil', code), lambda: mat('foliage', c=tuple(int(v * 0.9) for v in CAMO[code][0][0]), grain=140.0))
    look['extra'] = tuple(sorted(extra)); return look

def old_look(kw, code='', elite=False):
    """The look of a soldier of the old lists (the common troops, the elites, the earlier national units), from the arguments its old model was built with."""
    hat = kw.get('hat', 'helmet'); hc = kw.get('hatcol'); w = kw.get('weapon', 'rifle'); ex = kw.get('extra'); U = camo(code); extra = set()
    look = dict(uniform=U, hat=hat if hat in HATS else 'helmet', hatmat=U if hat in ('helmet', 'boonie') or hc is None else cloth(hc), weapon=WEAP.get(w, 'rifle'))
    if w not in ('tool', 'medic', 'binoc'): look['vest'] = cloth((38, 40, 44)) if elite else darker(code); extra.add('kneepads')
    if kw.get('pack'): look['pack'] = 'small'
    if elite: extra |= {'gloves'}
    if w == 'flame': extra.add('tanks'); look['tankmat'] = M('tankyel', lambda: mat('metal', c=(214, 176, 60), spec=0.3))
    if w == 'satchel': extra.add('satchel')
    for k, v in {'ghillie': 'ghillie', 'nvg': 'nvg', 'radio': 'radio', 'chute': 'chute', 'belt': 'belt', 'rockets': 'rocketbag', 'shells': 'shells'}.items():
        if ex == k: extra.add(v)
    if 'ghillie' in extra: look['ghilliemat'] = M(('ghil', code), lambda: mat('foliage', c=tuple(int(v * 0.9) for v in CAMO[code][0][0]), grain=140.0))
    if kw.get('vest') and tuple(kw['vest'])[0] < 60 and not elite: look['uniform'] = cloth((40, 42, 48)); look['vest'] = cloth((30, 32, 36))     # the black-clad common commando
    look['extra'] = tuple(sorted(extra)); return look

def roster():
    """Every foot soldier in the game: (sprite id, look)."""
    import build_all, build_special
    out = []; seen = {}
    def rec(*a, **kw): names = ('cloth', 'dark', 'hat', 'hatcol', 'weapon', 'pack', 'extra', 'vest'); kw = dict(kw); kw.update(dict(zip(names, a))); seen['kw'] = kw; return []
    real = build_all.S_; build_all.S_ = rec; build_all.soldier = rec
    for uid, name, model, size, scale in build_all.UNITS:
        seen.clear(); 
        try: model()
        except Exception: pass
        if 'kw' in seen and scale >= 1.5: code = uid.split('_')[0] if uid.split('_')[0] in CAMO and '_' in uid else ''; code = {'uk': 'gb'}.get(uid.split('_')[0], code); out.append((uid, old_look(seen['kw'], code)))
    build_all.S_ = real; build_all.soldier = real
    for code, country, troop, a in build_special.ELITE:
        kw = dict(zip(('cloth', 'dark', 'hat', 'hatcol', 'weapon', 'pack', 'extra'), a)); out.append((f'sp_{code}_inf', old_look(kw, code, elite=True)))
    for r in troop_rows(): out.append((r['id'], troop_look(r)))
    return out
if __name__ == '__main__':
    r = roster(); print(len(r), [u for u, _ in r][:60])
