"""Each country's elite troop and signature equipment (60 sprites, 8 facings each)."""
import json, math, sys
import numpy as np
from PIL import Image
from render3d import box, cyl, prism, render
import pose
from build_all import *
from build_all import soldier as S_

BLACK, SEA, DECK, SUB = (44, 46, 50), (120, 128, 134), (78, 82, 88), (40, 44, 50)
def wedge(x0, x1, W, z0, z1, col):   # a pointed bow from x0 (full width) to x1 (the tip)
    a, b, c = np.array([x0, -W/2, 0.]), np.array([x0, W/2, 0.]), np.array([x1, 0, 0.]); lo, hi = np.array([0, 0, z0]), np.array([0, 0, z1])
    return [(np.array([a+hi, b+hi, c+hi]), col), (np.array([a+lo, c+lo, c+hi]), col), (np.array([a+lo, c+hi, a+hi]), col), (np.array([b+lo, b+hi, c+hi]), col), (np.array([b+lo, c+hi, c+lo]), col)]
def ship(kind, L, W, col=BODY):
    t = box(-L*0.08, 0, 0, L*0.84, W, 0.2, col) + wedge(L*0.34, L*0.5, W, 0, 0.2, col) + box(-L*0.08, 0, 0.0, L*0.85, W*1.02, 0.05, (120, 40, 36))
    if kind in ('carrier', 'jump', 'lhd'):
        dw = W*1.35; t += box(-L*0.02, 0, 0.2, L*0.96, dw, 0.05, DECK) + box(-L*0.02, 0, 0.251, L*0.8, 0.02, 0.002, WHITE)
        if kind == 'carrier': t += box(-L*0.1, -dw*0.2, 0.251, L*0.55, 0.02, 0.002, YELLOW)
        if kind == 'jump': t += box(L*0.4, 0, 0.25, L*0.14, dw*0.6, 0.09, DECK, 0.0) + box(L*0.34, 0, 0.25, L*0.1, dw*0.6, 0.04, DECK)
        ih = 0.34 if kind != 'lhd' else 0.42; t += box(L*0.05, dw*0.36, 0.25, L*(0.16 if kind != 'lhd' else 0.3), dw*0.2, ih, col, 0.08) + cyl((L*0.05, dw*0.36, 0.25+ih), (L*0.05, dw*0.36, 0.5+ih), 0.02, DARK, 5) + box(L*0.05, dw*0.36, 0.25+ih, 0.2, 0.2, 0.03, TEAM)
        if kind == 'lhd': t += sum((prism(x, -dw*0.12, 0.251, 0.12, 0.003, WHITE, 12) for x in (-L*0.3, -L*0.1, L*0.12, L*0.3)), [])
        else: t += sum((wing(x, 0.1, 0.12, 0.27, GREY_D, 0.05, 0.3) + cyl((x-0.1, y, 0.27), (x+0.1, y, 0.27), 0.018, GREY_D, 5) for x, y in ((-L*0.3, -dw*0.25), (-L*0.18, -dw*0.25), (-L*0.34, dw*0.1))), [])
    elif kind == 'frigate':
        t += box(-L*0.02, 0, 0.2, L*0.4, W*0.7, 0.16, col, 0.1) + box(L*0.02, 0, 0.36, L*0.16, W*0.5, 0.12, col, 0.15) + cyl((L*0.02, 0, 0.48), (L*0.02, 0, 0.85), 0.02, DARK, 5) + prism(L*0.02, 0, 0.7, 0.09, 0.03, GREY_D, 8)
        t += prism(L*0.3, 0, 0.2, 0.08, 0.07, col, 8) + gun(L*0.32, 0.25, 0.22, 0.014, brake=False) + box(-L*0.36, 0, 0.2, L*0.2, W*0.8, 0.012, DECK) + prism(-L*0.36, 0, 0.212, 0.1, 0.002, WHITE, 12) + box(-L*0.1, 0, 0.36, 0.2, W*0.72, 0.02, TEAM)
    return t
def submarine(L, r=0.16):
    return cyl((-L/2, 0, 0.06), (L/2-0.2, 0, 0.06), r, SUB, 12) + cyl((L/2-0.2, 0, 0.06), (L/2, 0, 0.05), r*0.6, SUB, 10) + box(L*0.12, 0, 0.16, L*0.14, 0.12, 0.22, BODY, 0.12) + box(L*0.12, 0, 0.3, 0.02, 0.5, 0.02, SUB) \
        + fin(-L/2+0.1, 0.2, 0.2, 0.12, SUB) + box(-L/2+0.12, 0, 0.08, 0.14, 0.5, 0.02, SUB) + cyl((L*0.12, 0, 0.38), (L*0.12, 0, 0.56), 0.01, DARK, 4) + box(L*0.12, 0, 0.381, L*0.12, 0.1, 0.006, TEAM) + box(-L*0.15, 0, r+0.055, L*0.3, 0.1, 0.006, (70, 74, 80))
def tel(camo, axles, L, r, tubes=1, up=0.0, tip=True, canister=WHITE):   # missile carrier on many wheels
    c, d = CAMO[camo]; xs = [(-L/2+0.14)+i*(L-0.28)/(axles-1) for i in range(axles)]
    t = wheels(xs, 0.5, 0.11) + box(0, 0, 0.13, L, 0.46, 0.12, d) + box(L/2-0.16, 0, 0.25, 0.3, 0.46, 0.2, c, 0.1) + box(L/2-0.03, 0, 0.33, 0.05, 0.4, 0.08, GLASS)
    x0, x1 = -L/2+0.02, L/2-0.36; span = x1 - x0; up = pose.RAISE * max(up, 1.2)   # flat on the road, raised to fire
    if pose.RAISE: t += cyl((x0 + span*0.35, 0, 0.25), (x0 + span*0.3*math.cos(up), 0, 0.25 + r + span*0.3*math.sin(up)), 0.03, STEEL, 6) + box(x0, 0, 0.0, 0.12, 0.7, 0.04, DARK)
    for k in range(tubes):
        y = (k - (tubes-1)/2) * (r*2.15); a = (x0, y, 0.25+r); b = (x0 + span*math.cos(up), y, 0.25+r + span*math.sin(up)); t += cyl(a, b, r, canister, 10)
        if tip: t += cyl(b, (b[0]+0.14*math.cos(up), y, b[2]+0.14*math.sin(up)), r*0.55, TEAM, 8)
        else: t += cyl((b[0]-0.03*math.cos(up), y, b[2]-0.03*math.sin(up)), b, r*1.04, TEAM, 8)
    return t
def delta(camo='grey', L=0.9, span=0.36, canard=True, tails=1):
    c, d = CAMO[camo]; Z = 0.7; t = cyl((-L/2, 0, Z), (L/2-0.12, 0, Z), 0.055, c, 10) + cyl((L/2-0.12, 0, Z), (L/2+0.08, 0, Z-0.01), 0.03, d, 8) + cyl((L/2-0.3, 0, Z+0.035), (L/2-0.14, 0, Z+0.03), 0.04, GLASS, 8)
    t += wing(-0.12, span, 0.56, Z, c, 0.24, 0.08)
    if canard: t += wing(0.2, span*0.42, 0.12, Z+0.02, d, 0.05, 0.3)
    for y in ((0.0,) if tails == 1 else (-0.07, 0.07)): t += fin(-L/2+0.1, 0.2, 0.22, Z+0.04, d, y)
    for s in (-1, 1): t += box(-0.16, s*span*0.5, Z+0.014, 0.1, 0.06, 0.004, TEAM)
    return t
def flying_wing():
    Z = 0.75; c = BODY_D; t = []
    for s in (-1, 1):
        nose, tip, back = np.array([0.5, 0, Z]), np.array([-0.35, s*0.95, Z]), np.array([-0.2, 0, Z])
        for dz in (0, 0.02): t += [(np.array([nose, tip, back]) + [0, 0, dz], c)]
        for k in (0.3, 0.62): t += [(np.array([[-0.2 - k*0.12, s*k*0.95, Z+0.021], [-0.5, s*(k*0.95+0.1), Z+0.021], [-0.3, s*(k*0.95+0.22), Z+0.021]]), c)]
    return t + cyl((-0.1, 0, Z+0.03), (0.3, 0, Z+0.025), 0.07, (48, 50, 56), 8) + cyl((0.2, 0, Z+0.06), (0.32, 0, Z+0.045), 0.04, GLASS, 6) + box(-0.2, 0.4, Z+0.022, 0.1, 0.08, 0.003, TEAM) + box(-0.2, -0.4, Z+0.022, 0.1, 0.08, 0.003, TEAM)

P = lambda col, h=0.12: (col, h)
ELITE = [  # code, country, troop, soldier(cloth, dark, hat, hatcol, weapon, pack, extra)
 ('vn', 'Việt Nam', 'Đặc công', ((62, 84, 58), (44, 62, 42), 'boonie', (50, 70, 46), 'satchel')), ('us', 'Hoa Kỳ', 'Delta Force', ((150, 138, 104), (112, 102, 76), 'helmet', (112, 102, 76), 'rifle', P((96, 88, 64)))),
 ('ru', 'Nga', 'Spetsnaz Alpha', ((52, 56, 54), (36, 38, 38), 'helmet', (36, 38, 38), 'mg', P((36, 38, 38)))), ('cn', 'Trung Quốc', 'Lôi Thần', ((70, 96, 78), (50, 72, 58), 'beret', (40, 60, 44), 'smg', P((50, 72, 58), 0.16))),
 ('gb', 'Anh', 'SAS', ((50, 52, 54), (34, 36, 38), 'hood', (34, 36, 38), 'smg')), ('fr', 'Pháp', '1er RPIMa', ((120, 126, 96), (88, 94, 70), 'beret', (150, 40, 44), 'rifle', P((88, 94, 70)))),
 ('de', 'Đức', 'KSK', ((104, 112, 92), (76, 84, 66), 'beret', (120, 44, 50), 'sniper', P((76, 84, 66)))), ('it', 'Ý', 'COMSUBIN', ((40, 46, 60), (28, 32, 44), 'hood', (28, 32, 44), 'smg', P((60, 64, 70), 0.18))),
 ('es', 'Tây Ban Nha', 'MOE – Mũ nồi xanh', ((126, 124, 92), (94, 92, 68), 'beret', (40, 110, 60), 'rifle')), ('pl', 'Ba Lan', 'GROM', ((92, 98, 84), (66, 72, 60), 'helmet', (66, 72, 60), 'smg', P((50, 54, 46)))),
 ('se', 'Thuỵ Điển', 'SOG', ((96, 116, 88), (70, 88, 64), 'helmet', (70, 88, 64), 'sniper', None, 'ghillie')), ('tr', 'Thổ Nhĩ Kỳ', 'Bordo Bereliler – Mũ nồi hạt dẻ', ((116, 120, 90), (86, 90, 66), 'beret', (110, 40, 56), 'rifle', P((86, 90, 66)))),
 ('il', 'Israel', 'Sayeret Matkal', ((130, 128, 98), (98, 96, 72), 'boonie', (98, 96, 72), 'smg', P((98, 96, 72)))), ('eg', 'Ai Cập', 'Unit 777', ((170, 152, 110), (40, 40, 42), 'helmet', (40, 40, 42), 'smg')),
 ('sa', 'Ả Rập Xê Út', 'Lữ đoàn Đặc nhiệm 64', ((184, 166, 122), (140, 124, 90), 'beret', (40, 90, 60), 'rifle', P((140, 124, 90)))), ('ir', 'Iran', 'Lực lượng Quds', ((112, 118, 84), (82, 88, 60), 'cap', (82, 88, 60), 'rpg')),
 ('in', 'Ấn Độ', 'MARCOS', ((60, 66, 62), (42, 46, 44), 'hood', (42, 46, 44), 'rifle', P((70, 74, 70), 0.16))), ('pk', 'Pakistan', 'SSG', ((138, 128, 96), (104, 96, 70), 'beret', (120, 44, 60), 'rifle')),
 ('jp', 'Nhật Bản', 'Tokushu Sakusen Gun – Cụm Tác chiến Đặc biệt', ((84, 100, 76), (60, 74, 54), 'helmet', (60, 74, 54), 'smg', P((60, 74, 54)), 'radio')), ('kr', 'Hàn Quốc', 'Cụm Đặc nhiệm 707', ((48, 50, 54), (32, 34, 38), 'helmet', (32, 34, 38), 'smg', P((32, 34, 38)))),
 ('kp', 'Triều Tiên', 'Quân đoàn 11 "Bão táp"', ((104, 110, 78), (76, 82, 56), 'cap', (76, 82, 56), 'mg', P((76, 82, 56), 0.16))), ('th', 'Thái Lan', 'Navy SEALs Thái', ((56, 70, 66), (40, 50, 48), 'boonie', (40, 50, 48), 'rifle', P((40, 50, 48)))),
 ('id', 'Indonesia', 'Kopassus', ((96, 104, 74), (70, 76, 52), 'beret', (170, 40, 40), 'rifle')), ('sg', 'Singapore', 'Commandos', ((86, 104, 78), (62, 76, 56), 'beret', (150, 40, 44), 'smg', P((62, 76, 56)))),
 ('au', 'Úc', 'SASR', ((160, 146, 104), (120, 108, 76), 'boonie', (120, 108, 76), 'rifle', P((120, 108, 76), 0.18))), ('ca', 'Canada', 'JTF2', ((110, 120, 100), (80, 90, 72), 'helmet', (80, 90, 72), 'sniper', P((80, 90, 72)))),
 ('br', 'Brazil', '1º Batalhão de Forças Especiais', ((66, 96, 60), (46, 70, 42), 'beret', (120, 60, 40), 'mg')), ('mx', 'Mexico', 'FES – Đặc nhiệm Hải quân', ((62, 70, 88), (44, 50, 64), 'helmet', (44, 50, 64), 'rifle', P((44, 50, 64)))),
 ('za', 'Nam Phi', 'Recces', ((150, 130, 92), (112, 96, 66), 'boonie', (112, 96, 66), 'rifle', P((112, 96, 66), 0.18), 'radio')), ('cu', 'Cuba', 'Avispas Negras – Ong Đen', ((38, 38, 42), (24, 24, 28), 'beret', (24, 24, 28), 'rifle')),
]
def elite(a):
    cloth, dark, hat, hatcol, weapon = a[:5]; pack = a[5] if len(a) > 5 else None; extra = a[6] if len(a) > 6 else None
    return S_(cloth, dark, hat, hatcol, weapon, pack, extra, vest=(38, 40, 44)) + box(0.0, 0.1, 0.402, 0.05, 0.04, 0.012, (236, 200, 70)) + box(0.0, -0.1, 0.402, 0.05, 0.04, 0.012, (236, 200, 70))   # black body armour and gold shoulder tabs mark the elite
GEAR = [  # code, name, class, model, sprite size, scale
 ('vn', 'Tên lửa bờ Bastion-P', 'xe', lambda: tel('forest', 4, 1.3, 0.085, 2, 1.0, False, BODY_D), 168, 0.95), ('us', 'Máy bay ném bom tàng hình B-2 Spirit', 'bay', flying_wing, 176, 0.9),
 ('ru', 'Tên lửa liên lục địa RS-28 Sarmat', 'xe', lambda: tel('forest', 8, 2.3, 0.15), 216, 0.9), ('cn', 'Tên lửa liên lục địa DF-41', 'xe', lambda: tel('forest', 8, 2.1, 0.13, canister=BODY_D), 200, 0.9),
 ('gb', 'Tàu ngầm hạt nhân lớp Vanguard', 'thuỷ', lambda: submarine(2.6, 0.19), 232, 0.9), ('fr', 'Tàu sân bay hạt nhân Charles de Gaulle', 'thuỷ', lambda: ship('carrier', 3.8, 0.8), 336, 0.9),
 ('de', 'Xe tăng Leopard 2A7+', 'xe', lambda: tank('grey', 1.14, 0.64, 0.2, 0.3, 0.15, 0.78, 0.036, skirts=True) + box(0.16, 0, 0.45, 0.2, 0.4, 0.02, GREY_D), 120, 0.95), ('it', 'Tàu sân bay Cavour', 'thuỷ', lambda: ship('jump', 3.3, 0.74), 304, 0.9),
 ('es', 'Tàu đổ bộ Juan Carlos I', 'thuỷ', lambda: ship('jump', 3.2, 0.8) + box(-1.0, 0, 0.0, 0.4, 0.5, 0.21, DARK), 296, 0.9), ('pl', 'Pháo tự hành Krab', 'xe', lambda: spg('forest', 1.1, 0.35), 128, 0.95),
 ('se', 'Tiêm kích Gripen E', 'bay', lambda: delta('grey', 0.88, 0.34), 120, 0.95), ('tr', 'UAV Bayraktar Akıncı', 'bay', lambda: plane('grey', 0.8, 0.85, 'drone') + cyl((-0.05, 0.2, 0.74), (0.14, 0.2, 0.74), 0.035, GREY_D, 6) + cyl((-0.05, -0.2, 0.74), (0.14, -0.2, 0.74), 0.035, GREY_D, 6), 144, 0.95),
 ('il', 'Hệ thống phòng thủ Iron Dome', 'xe', lambda: wheels([-0.3, 0.3], 0.46, 0.1) + box(0, 0, 0.12, 1.0, 0.44, 0.08, TAN_D) + box(-0.05, 0, 0.2, 0.3, 0.3, 0.2, TAN_D) + lift(box(0.0, 0, 0.0, 0.5, 0.5, 0.42, BODY, 0.0), 0.4) + sum((prism(0.251, y, z, 0.045, 0.002, DARK, 8) for y in (-0.16, 0, 0.16) for z in (0.5, 0.62, 0.74)), []) + box(0, 0, 0.821, 0.3, 0.3, 0.004, TEAM), 120, 0.95),
 ('eg', 'Tàu đổ bộ trực thăng lớp Mistral', 'thuỷ', lambda: ship('lhd', 3.1, 0.82), 288, 0.9),
 ('sa', 'Tiêm kích F-15SA', 'bay', lambda: plane('tan', 1.05, 0.44, 'fighter'), 128, 0.95), ('ir', 'Tên lửa siêu vượt âm Fattah', 'xe', lambda: tel('tan', 5, 1.6, 0.09, 1, 0.5, True, BODY_D), 176, 0.95),
 ('in', 'Tên lửa hành trình BrahMos', 'xe', lambda: tel('tan', 6, 1.7, 0.075, 3, 0.0, False, BODY_D), 168, 0.95), ('pk', 'Tên lửa đạn đạo Shaheen-III', 'xe', lambda: tel('tan', 8, 2.0, 0.11, canister=BODY_D), 192, 0.9),
 ('jp', 'Tàu ngầm lớp Taigei', 'thuỷ', lambda: submarine(2.0, 0.15), 184, 0.9), ('kr', 'Tên lửa đạn đạo Hyunmoo-5', 'xe', lambda: tel('forest', 9, 2.2, 0.14, canister=BODY_D), 208, 0.9),
 ('kp', 'Tên lửa liên lục địa Hwasong-19', 'xe', lambda: tel('forest', 11, 2.5, 0.15, canister=BODY_D), 232, 0.9), ('th', 'Tàu sân bay Chakri Naruebet', 'thuỷ', lambda: ship('jump', 2.6, 0.66), 248, 0.9),
 ('id', 'Tiêm kích Rafale', 'bay', lambda: delta('grey', 0.92, 0.36), 120, 0.95), ('sg', 'Tiêm kích F-15SG', 'bay', lambda: plane('grey', 1.05, 0.44, 'fighter'), 128, 0.95),
 ('au', 'Tiêm kích F-35A', 'bay', lambda: plane('grey', 0.92, 0.38, 'fighter') + box(-0.05, 0, 0.7, 0.5, 0.2, 0.05, GREY, 0.3), 120, 0.95), ('ca', 'Tiêm kích CF-18 Hornet', 'bay', lambda: plane('grey', 0.98, 0.4, 'fighter') + wing(0.14, 0.14, 0.3, 0.705, GREY, 0.1, 0.1), 128, 0.95),
 ('br', 'Pháo phản lực Astros II', 'xe', lambda: spg('forest', rockets=16, tracked=False), 112, 0.95), ('mx', 'Tàu hộ vệ ARM Benito Juárez', 'thuỷ', lambda: ship('frigate', 2.3, 0.44), 216, 0.9),
 ('za', 'Trực thăng tấn công Rooivalk', 'bay', lambda: heli('tan'), 120, 0.95), ('cu', 'Tiêm kích MiG-29', 'bay', lambda: plane('forest', 0.98, 0.4, 'fighter'), 128, 0.95),
]
if __name__ == '__main__':
    out = sys.argv[1]; man = {}
    def bake(uid, name, tris, size, scale, extra):
        strip = Image.new('RGBA', (size*8, size))
        for i in range(8): strip.alpha_composite(render(tris, i*45, size, scale, (0.5, 0.78 if size <= 64 else 0.7)), (i*size, 0))
        strip.save(f'{out}/units/{uid}.png'); man[uid] = {'name': name, 'size': size, 'facings': 8, **extra}
    for code, country, troop, a in ELITE: bake(f'sp_{code}_inf', troop, elite(a), 56, 1.7, {'country': code, 'special': 'troop'})
    for code, name, cls, model, size, scale in GEAR: bake(f'sp_{code}_eq', name, model(), size, scale, {'country': code, 'special': 'gear', 'class': cls}); print(code, flush=True)
    json.dump(man, open(f'{out}/manifest_special.json', 'w'), ensure_ascii=False, indent=1); print('done special')
