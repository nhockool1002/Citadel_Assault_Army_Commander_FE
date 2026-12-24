// Writes a small top-down picture of every map (as raw colours in JSON) for the contact sheets: npx vite-node tools/modern/map_previews.ts
import { writeFileSync } from 'node:fs';
import { MODERN_MAPS, grow, G, O } from '../../src/modern/maps';
const GROUND: Record<number, number[]> = { [G.GRASS]: [98, 132, 66], [G.WATER]: [62, 118, 150], [G.DIRT]: [140, 118, 84], [G.SAND]: [196, 178, 128], [G.SNOW]: [226, 230, 232], [G.ROAD]: [98, 98, 100], [G.BRIDGE]: [170, 168, 160] };
const OBJECT: Record<number, number[]> = { [O.TREE]: [50, 88, 48], [O.ROCK]: [112, 108, 104], [O.ORE]: [232, 186, 60], [O.HOUSE]: [176, 110, 84], [O.OIL]: [30, 30, 34], [O.CRATE]: [150, 110, 60] };
const out = MODERN_MAPS.map(spec => {
  const f = grow(spec), px = Buffer.alloc(spec.w * spec.h * 3);
  for (let i = 0; i < spec.w * spec.h; i++) { const c = OBJECT[f.object[i]] ?? GROUND[f.ground[i]]; px[i * 3] = c[0]; px[i * 3 + 1] = c[1]; px[i * 3 + 2] = c[2]; }
  return { ...spec, starts: f.starts, rgb: px.toString('base64') };
});
writeFileSync(process.argv[2] ?? 'map_previews.json', JSON.stringify(out));
console.log(out.length, 'maps');
