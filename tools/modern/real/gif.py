# Moving samples: a soldier's walk, the raise-and-fire, and a tank's turret tracking round, enlarged.
import math
from PIL import Image
from r3 import render, reset_tex
from figure import soldier
from things import tank
import try_vn
bg = (112, 140, 76, 255); frames = []
looks = [try_vn.VN[0][2], try_vn.VN[4][2], try_vn.VN[7][2], try_vn.VN[8][2]]
tanks = []
N = 8
for k in range(N):
    reset_tex(); tanks.append(render(tank(math.sin(k / N * 2 * math.pi) * 1.2), 315, 128, 1.0, (0.5, 0.62)))
for k in range(N):
    f = Image.new('RGBA', (4 * 176 + 256, 3 * 176), bg); ph = k / N
    for i, look in enumerate(looks):
        reset_tex(); f.alpha_composite(render(soldier(look, 'walk', ph), 7 * 45, 88, 2.7, (0.44, 0.74)), (i * 176, 0))
        reset_tex(); f.alpha_composite(render(soldier(look, 'walk', ph), 1 * 45, 88, 2.7, (0.44, 0.74)), (i * 176, 176))
        reset_tex(); f.alpha_composite(render(soldier(look, 'fire', 1.0 if k % 2 else 0.0) if k % 8 >= 3 else soldier(look, 'idle', 0), (0 if i % 2 else 2) * 45, 88, 2.7, (0.44, 0.74)), (i * 176, 352))
    f.alpha_composite(tanks[k], (4 * 176, 40)); frames.append(f.convert('RGB').resize((f.width * 3 // 2, f.height * 3 // 2), Image.LANCZOS))
frames[0].save('/home/claude/art/mau-chuyen-dong.gif', save_all=True, append_images=frames[1:], duration=95, loop=0); print('gif', frames[0].size)
