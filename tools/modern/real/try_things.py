import time
from PIL import Image
from r3 import render, reset_tex
from things import tank, barracks, tree, rock
bg = (110, 138, 74, 255); t0 = time.time()
S = Image.new('RGBA', (1600, 1000), bg)
reset_tex(); S.alpha_composite(render(tank(0.0), 45, 128, 1.0, (0.5, 0.62)), (0, 0)); reset_tex(); S.alpha_composite(render(tank(0.7), 135, 128, 1.0, (0.5, 0.62)), (260, 0)); reset_tex(); S.alpha_composite(render(tank(-0.5), 270, 128, 1.0, (0.5, 0.62)), (520, 0)); reset_tex(); S.alpha_composite(render(tank(0), 0, 128, 1.0, (0.5, 0.62)), (780, 0))
reset_tex(); S.alpha_composite(render(barracks(), 0, 288, 1.0, (0.46, 0.62)), (0, 300))
for i in range(4): reset_tex(); S.alpha_composite(render(tree(i), 20, 96, 1.0, (0.45, 0.78)), (620 + i * 200, 330))
for i in range(2): reset_tex(); S.alpha_composite(render(tree(i + 9, 'palm'), 20 + i * 90, 96, 1.0, (0.45, 0.8)), (620 + i * 200, 560))
for i in range(3): reset_tex(); S.alpha_composite(render(rock(i), 20, 64, 1.0, (0.45, 0.7)), (1040 + i * 150, 600))
print(round(time.time() - t0), 's'); S.save('/tmp/r_things.png')
