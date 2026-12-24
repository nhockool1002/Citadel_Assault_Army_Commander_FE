"""Later additions: shipyard, patrol boat, and the Sarmat redrawn as a launch silo."""
import sys
from PIL import Image
from render3d import box, cyl, prism, render
from build_all import *
from build_special import ship, SEA
out = sys.argv[1]
def strip(uid, tris, size, scale):
    im = Image.new('RGBA', (size*8, size))
    for i in range(8): im.alpha_composite(render(tris, i*45, size, scale, (0.5, 0.7)), (i*size, 0))
    im.save(f'{out}/units/{uid}.png')
strip('gunboat', ship('frigate', 1.5, 0.36), 152, 0.9)
silo = prism(0, 0, 0, 0.62, 0.16, CONC, 14, 1, 0.1) + prism(0, 0, 0.16, 0.44, 0.03, DARK, 14) + cyl((0, 0, 0.1), (0, 0, 0.78), 0.15, WHITE, 12) + prism(0, 0, 0.78, 0.15, 0.22, TEAM, 12, 1, 0.95) + box(-0.5, 0.42, 0, 0.3, 0.3, 0.26, FOREST) + box(0.45, -0.45, 0, 0.14, 0.14, 0.2, YELLOW)
strip('sp_ru_eq', silo, 144, 0.95)
yard = box(0, 0, -0.02, 3.8, 2.8, 0.1, CONC_D) + box(-0.9, 0.5, 0.08, 1.6, 1.4, 0.7, GREY) + box(-0.9, 0.5, 0.78, 1.66, 1.46, 0.07, ROOF) + box(0.9, -0.2, 0.08, 1.9, 0.5, 0.05, (60, 100, 130)) + box(0.9, -0.75, 0.08, 1.9, 0.5, 0.12, CONC) + box(0.9, 0.35, 0.08, 1.9, 0.5, 0.12, CONC)
yard += cyl((1.4, 0.4, 0.2), (1.4, 0.4, 1.5), 0.05, YELLOW, 6) + cyl((1.4, 0.4, 1.5), (0.5, -0.2, 1.7), 0.04, YELLOW, 6) + cyl((0.5, -0.2, 1.7), (0.5, -0.2, 0.9), 0.008, DARK, 3) + box(-1.5, -0.9, 0.08, 0.5, 0.5, 0.012, TEAM) + cyl((-1.5, -0.9, 0.08), (-1.5, -0.9, 1.0), 0.022, DARK, 5) + fin(-1.33, 0.26, 0.34, 0.74, TEAM, -0.9)
render(yard, 0, 320, 1.0, (0.5, 0.62)).save(f'{out}/buildings/shipyard.png')
print('ok')
