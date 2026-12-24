import sys, json
from PIL import Image, ImageDraw, ImageFont
from build_all import UNITS, BUILDINGS, PROPS, TILES
F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 13); FB = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 18); BG = (92, 120, 62, 255)
def grid(items, cell_w, cell_h, cols, title, path):
    rows = (len(items) + cols - 1) // cols; im = Image.new('RGBA', (cols*cell_w + 20, rows*cell_h + 50), BG); d = ImageDraw.Draw(im); d.text((12, 12), title, font=FB, fill=(255, 255, 255))
    for i, (img, label) in enumerate(items):
        x, y = 10 + (i % cols)*cell_w, 44 + (i // cols)*cell_h; im.alpha_composite(img, (x + (cell_w - img.width)//2, y + cell_h - 22 - img.height)); w = d.textlength(label, font=F); d.text((x + (cell_w - w)/2, y + cell_h - 20), label, font=F, fill=(255, 255, 255))
    im.save(path)
what = sys.argv[1]
if what == 'rest':
    b = [(Image.open(f'out/buildings/{i}.png').convert('RGBA'), n) for i, n, s, sc in BUILDINGS]; grid(b, 460, 330, 4, 'Công trình', 'sheet_buildings.png')
    p = [(Image.open(f'out/terrain/{i}.png').convert('RGBA'), n) for i, n in PROPS]
    for k in TILES:
        t = Image.new('RGBA', (96, 96)); 
        for v in range(3): t.alpha_composite(Image.open(f'out/terrain/tile_{k}_{v}.png').convert('RGBA'), (16, 4 + v*30))
        p.append((t, 'Nền: ' + k))
    grid(p, 150, 130, 7, 'Địa hình, vật thể và vật phẩm', 'sheet_terrain.png')
else:
    def pick(uid, size):  # three of the eight facings side by side
        s = Image.open(f'out/units/{uid}.png').convert('RGBA'); o = Image.new('RGBA', (size*3, size))
        for k, f in enumerate((1, 3, 6)): o.alpha_composite(s.crop((f*size, 0, (f+1)*size, size)), (k*size, 0))
        return o
    part = [(pick(u, s), n) for u, n, m, s, sc in UNITS]
    grid(part[:12], 250, 110, 4, 'Bộ binh (mỗi đơn vị 3 trong 8 hướng)', 'sheet_infantry.png'); grid(part[12:28], 380, 140, 4, 'Xe và pháo', 'sheet_vehicles.png'); grid(part[28:36], 470, 180, 4, 'Không quân', 'sheet_air.png'); grid(part[36:], 400, 160, 4, 'Đơn vị riêng của 30 nước', 'sheet_national.png')
