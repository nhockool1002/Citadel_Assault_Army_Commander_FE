from PIL import Image, ImageDraw, ImageFont
from build_special import ELITE, GEAR
F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 12); FB = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 13); FT = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20)
NAME = {c: n for c, n, *_ in ELITE}
def cut(uid, size, facings):
    s = Image.open(f'out/units/{uid}.png').convert('RGBA'); o = Image.new('RGBA', (size*len(facings), size))
    for k, f in enumerate(facings): o.alpha_composite(s.crop((f*size, 0, (f+1)*size, size)), (k*size, 0))
    return o
def sheet(items, cw, ch, cols, title, path, bg):
    rows = (len(items)+cols-1)//cols; im = Image.new('RGBA', (cols*cw+20, rows*ch+50), bg); d = ImageDraw.Draw(im); d.text((12, 12), title, font=FT, fill=(255, 255, 255))
    for i, (img, a, b) in enumerate(items):
        x, y = 10+(i % cols)*cw, 46+(i//cols)*ch
        if img.width > cw-8: img = img.resize((cw-8, round(img.height*(cw-8)/img.width)), Image.LANCZOS)
        im.alpha_composite(img, (x+(cw-img.width)//2, y+ch-40-img.height)); d.text((x+6, y+ch-38), a, font=FB, fill=(255, 255, 255)); d.text((x+6, y+ch-21), b[:44], font=F, fill=(225, 232, 225))
    im.save(path)
sheet([(cut(f'sp_{c}_inf', 56, (1, 3, 6)).resize((336, 112), Image.LANCZOS), n, t) for c, n, t, a in ELITE], 350, 160, 5, 'Binh chủng đặc biệt của 30 nước (phóng to 2 lần)', 'sheet_special_troops.png', (92, 120, 62, 255))
land = [(cut(f'sp_{c}_eq', s, (1, 6)), NAME[c], n) for c, n, k, m, s, sc in GEAR if k != 'thuỷ']; sea = [(cut(f'sp_{c}_eq', s, (1, 6)), NAME[c], n) for c, n, k, m, s, sc in GEAR if k == 'thuỷ']
sheet(land, 440, 230, 4, 'Khí tài đặc biệt: trên bộ và trên không', 'sheet_special_gear.png', (92, 120, 62, 255)); sheet(sea, 600, 290, 3, 'Khí tài đặc biệt: trên biển', 'sheet_special_navy.png', (62, 118, 150, 255))
