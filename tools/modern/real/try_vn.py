import time, sys
import numpy as np
from PIL import Image
from r3 import mat, render, reset_tex
from figure import soldier, BLACKC, YEL
K20 = mat('camo', pal=[(104, 128, 74), (70, 94, 54), (150, 156, 98), (52, 64, 44)], style='digital', scale=0.5)
NAVY = mat('camo', pal=[(70, 98, 140), (40, 60, 98), (132, 156, 190), (28, 40, 66)], style='digital', scale=0.5)
OLIVE = mat('cloth', c=(98, 118, 74)); VESTG = mat('cloth', c=(78, 92, 60)); VESTN = mat('cloth', c=(44, 58, 86)); KHAKI = mat('cloth', c=(160, 142, 100)); NEO = mat('rubber', c=(30, 32, 36))
SUIT = mat('cloth', c=(128, 136, 108)); BLK = mat('cloth', c=(36, 38, 44)); DRESS = mat('cloth', c=(92, 110, 72)); GHIL = mat('foliage', c=(74, 104, 52), grain=140.0); GREY = mat('metal', c=(90, 96, 100), spec=0.3)
VN = [
 ('t_vn_hqdb', 'Hải quân đánh bộ', dict(uniform=NAVY, vest=VESTN, hat='helmet', hatmat=NAVY, weapon='ak', pack='small', extra=('kneepads',))),
 ('t_vn_dcn', 'Đặc công nước', dict(uniform=NEO, hat='mask', weapon='ak', extra=('tanks', 'fins', 'gloves'), tankmat=GREY)),
 ('t_vn_bp', 'Bộ đội Biên phòng', dict(uniform=OLIVE, hat='cap', hatmat=OLIVE, weapon='ak', pack='small')),
 ('t_vn_tsdn', 'Trinh sát đặc nhiệm', dict(uniform=K20, hat='boonie', hatmat=K20, weapon='ak', extra=('ghillie', 'gloves'), ghilliemat=GHIL)),
 ('t_vn_cb', 'Công binh', dict(uniform=K20, vest=VESTG, hat='pith', hatmat=OLIVE, weapon='satchel', extra=('satchel', 'spade'))),
 ('t_vn_igla', 'Phòng không vác vai Igla', dict(uniform=K20, vest=VESTG, hat='pith', hatmat=OLIVE, weapon='manpads', pack='small')),
 ('t_vn_hh', 'Bộ đội Hoá học', dict(uniform=SUIT, hat='helmet', hatmat=OLIVE, weapon='flame', extra=('gasmask', 'tanks', 'gloves'), tankmat=YEL)),
 ('t_vn_dqtv', 'Dân quân tự vệ', dict(uniform=KHAKI, hat='cone', weapon='ak')),
 ('t_vn_csdc', 'Cảnh sát cơ động', dict(uniform=BLK, vest=BLK, hat='helmet', hatmat=BLK, weapon='smg', extra=('shield', 'balaclava', 'kneepads', 'gloves', 'goggles'))),
 ('t_vn_cv', 'Cảnh vệ', dict(uniform=DRESS, hat='peaked', hatmat=DRESS, weapon='bayonet', extra=('dress', 'gloves'))),
]
FRAMES = [('idle', 0), ('walk', 0), ('walk', .25), ('walk', .5), ('walk', .75), ('fire', 0)]
def one(look, pose, ph, f, size=80, scale=2.7): reset_tex(); return render(soldier(look, pose, ph), f * 45, size, scale, (0.5, 0.74))
if __name__ == '__main__':
    big = Image.new('RGBA', (160 * 10, 160 * 3), (110, 138, 74, 255)); t0 = time.time()
    for i, (uid, name, look) in enumerate(VN):
        big.alpha_composite(one(look, 'idle', 0, 7), (i * 160, 0)); big.alpha_composite(one(look, 'walk', .25, 1), (i * 160, 160)); big.alpha_composite(one(look, 'fire', 0, 0), (i * 160, 320))
    print(round(time.time() - t0), 's'); big.save('/tmp/r_vn2.png'); big.crop((0, 0, 800, 480)).resize((1600, 960), Image.LANCZOS).save('/tmp/r_vn2a.png'); big.crop((800, 0, 1600, 480)).resize((1600, 960), Image.LANCZOS).save('/tmp/r_vn2b.png')
