import base64, json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
maps = json.load(open(sys.argv[1])); out = sys.argv[2]
F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 12); FB = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 13); FT = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20)
SKY = {'clear': 'Quang', 'cloudy': 'Mây', 'fog': 'Sương mù', 'wind': 'Gió', 'snow': 'Tuyết', 'rain': 'Mưa'}; TIME = {'day': 'Sáng', 'dusk': 'Chiều tà', 'night': 'Đêm'}
def thumb(m, box=170):
    a = np.frombuffer(base64.b64decode(m['rgb']), np.uint8).reshape(m['h'], m['w'], 3).astype(np.float32)
    tint = {'day': (1, 1, 1), 'dusk': (0.96, 0.82, 0.7), 'night': (0.5, 0.56, 0.8)}[m['time']]; a *= np.array(tint, np.float32)
    grey = {'clear': 0, 'cloudy': 0.18, 'fog': 0.45, 'wind': 0.08, 'snow': 0.3, 'rain': 0.28}[m['weather']]; a = a * (1 - grey) + np.array((200, 204, 208) if m['weather'] in ('fog', 'snow') else (120, 126, 136), np.float32) * grey * (0.6 if m['time'] == 'night' else 1)
    k = box / max(m['w'], m['h']); im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((max(1, round(m['w'] * k)), max(1, round(m['h'] * k))), Image.BILINEAR); d = ImageDraw.Draw(im)
    for s in m['starts']: x, y = s['x'] * k, s['y'] * k; d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=(230, 40, 40), outline=(255, 255, 255))
    return im
COLS, ROWS, CW, CH = 8, 5, 190, 232
for page in range(0, len(maps), COLS * ROWS):
    part = maps[page:page + COLS * ROWS]; im = Image.new('RGB', (COLS * CW + 20, ROWS * CH + 50), (30, 34, 40)); d = ImageDraw.Draw(im)
    d.text((12, 12), f'Bản đồ {page + 1}–{page + len(part)} / {len(maps)}   (chấm đỏ: vị trí xuất phát)', font=FT, fill=(255, 255, 255))
    for i, m in enumerate(part):
        x, y = 10 + (i % COLS) * CW, 46 + (i // COLS) * CH; t = thumb(m); im.paste(t, (x + (CW - t.width) // 2, y + (172 - t.height) // 2))
        d.text((x + 6, y + 176), f"{m['id'][1:]} {m['name']}"[:26], font=FB, fill=(255, 255, 255)); d.text((x + 6, y + 193), f"{m['players']} nước · {m['w']}×{m['h']}", font=F, fill=(200, 210, 220)); d.text((x + 6, y + 209), f"{TIME[m['time']]} · {SKY[m['weather']]}", font=F, fill=(200, 210, 220))
    im.save(f'{out}/sheet_maps_{page // (COLS * ROWS) + 1}.png')
