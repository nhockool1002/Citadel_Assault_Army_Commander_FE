// The 160 battlefields of the modern game. Each is a short recipe (size, sides, land, weather, seed); the land itself is
// grown from the recipe on demand, always the same for the same recipe, so every player in a match gets the identical map.

export const G = { GRASS: 0, WATER: 1, DIRT: 2, SAND: 3, SNOW: 4, ROAD: 5, BRIDGE: 6 } as const;
export const O = { NONE: 0, TREE: 1, ROCK: 2, ORE: 3, HOUSE: 4, OIL: 5, CRATE: 6 } as const;

export type Biome = 'plains' | 'forest' | 'desert' | 'snow' | 'mountain' | 'islands' | 'delta' | 'city';
export type Water = 'none' | 'river' | 'tworivers' | 'strait' | 'coast' | 'lakes' | 'islands' | 'ring';
export type Weather = 'clear' | 'cloudy' | 'fog' | 'wind' | 'snow' | 'rain';
export type Daytime = 'day' | 'dusk' | 'night';

export interface MapSpec {
  id: string; name: string; players: number; w: number; h: number;
  biome: Biome; water: Water; weather: Weather; time: Daytime; seed: number; city?: string; soil?: number;
}
export interface Battlefield {
  spec: MapSpec; ground: Uint8Array; object: Uint8Array; starts: { x: number; y: number }[];
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Smooth random hills, 0..1: a coarse grid of random heights blended between its corners, at two scales. */
function noise(w: number, h: number, cell: number, rand: () => number): Float32Array {
  const out = new Float32Array(w * h);
  for (const [size, weight] of [[cell, 0.7], [Math.max(2, cell / 2.6), 0.3]] as const) {
    const gw = Math.ceil(w / size) + 2, gh = Math.ceil(h / size) + 2, grid = new Float32Array(gw * gh);
    for (let i = 0; i < grid.length; i++) grid[i] = rand();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const fx = x / size, fy = y / size, ix = Math.floor(fx), iy = Math.floor(fy);
      let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const a = grid[iy * gw + ix], b = grid[iy * gw + ix + 1], c = grid[(iy + 1) * gw + ix], d = grid[(iy + 1) * gw + ix + 1];
      out[y * w + x] += weight * (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty);
    }
  }
  return out;
}

const LAND: Record<Biome, { base: number; patch: number; trees: number; rocks: number }> = {
  plains: { base: G.GRASS, patch: G.DIRT, trees: 0.1, rocks: 0.02 }, forest: { base: G.GRASS, patch: G.DIRT, trees: 0.34, rocks: 0.02 },
  desert: { base: G.SAND, patch: G.DIRT, trees: 0.015, rocks: 0.07 }, snow: { base: G.SNOW, patch: G.DIRT, trees: 0.12, rocks: 0.05 },
  mountain: { base: G.DIRT, patch: G.GRASS, trees: 0.08, rocks: 0.24 }, islands: { base: G.GRASS, patch: G.SAND, trees: 0.12, rocks: 0.02 },
  delta: { base: G.GRASS, patch: G.DIRT, trees: 0.14, rocks: 0.01 }, city: { base: G.GRASS, patch: G.DIRT, trees: 0.03, rocks: 0 },
};

export function passable(f: Battlefield, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= f.spec.w || y >= f.spec.h) return false;
  const i = y * f.spec.w + x, o = f.object[i];
  return f.ground[i] !== G.WATER && (o === O.NONE || o === O.ORE || o === O.CRATE);
}

/** Where the sides begin: evenly round one ring, or round two rings once there are more than ten. */
export function startsFor(spec: MapSpec, rand: () => number): { x: number; y: number }[] {
  const { w, h, players: n } = spec, cx = w / 2, cy = h / 2, edge = n >= 7 ? 26 : 11, rx = w / 2 - edge, ry = h / 2 - edge, turn = rand() * Math.PI * 2, out: { x: number; y: number }[] = [];
  const outer = n <= 10 ? n : Math.ceil(n * 2 / 3), inner = n - outer;
  for (let i = 0; i < outer; i++) { const a = turn + i * Math.PI * 2 / outer; out.push({ x: Math.round(cx + Math.cos(a) * rx), y: Math.round(cy + Math.sin(a) * ry) }); }
  for (let i = 0; i < inner; i++) { const a = turn + (i + 0.5) * Math.PI * 2 / inner; out.push({ x: Math.round(cx + Math.cos(a) * rx * 0.48), y: Math.round(cy + Math.sin(a) * ry * 0.48) }); }
  return out;
}

export function grow(spec: MapSpec): Battlefield {
  const { w, h } = spec, rand = rng(spec.seed), land = spec.soil === undefined ? LAND[spec.biome] : { ...LAND[spec.biome], base: spec.soil };
  const ground = new Uint8Array(w * h).fill(land.base), object = new Uint8Array(w * h), f: Battlefield = { spec, ground, object, starts: [] };
  // On the large maps the land itself is drawn larger: wider continents, seas and rivers, broader woods, and more room round each start
  const big = spec.players >= 7, B = big ? BIG : 1;
  const hills = noise(w, h, Math.round(18 * B), rand), cover = noise(w, h, big ? 15 : 9, rand), stone = noise(w, h, big ? 18 : 12, rand), at = (x: number, y: number) => y * w + x;
  for (let i = 0; i < w * h; i++) if (hills[i] > 0.62) ground[i] = land.patch;

  // Water
  const wet = (x: number, y: number) => { if (x >= 0 && y >= 0 && x < w && y < h) ground[at(x, y)] = G.WATER; };
  const river = (width: number, across: boolean, where: number) => {
    const len = across ? w : h, span = across ? h : w, swing = span * (0.08 + rand() * 0.1), rate = (1.5 + rand() * 2.5) * Math.PI / len, phase = rand() * 6.28;
    for (let t = 0; t < len; t++) {
      const mid = span * where + Math.sin(t * rate + phase) * swing + Math.sin(t * rate * 2.7 + phase) * swing * 0.3;
      for (let k = -width * (big ? 2 : 1); k <= width * (big ? 2 : 1); k++) across ? wet(t, Math.round(mid + k * 0.5)) : wet(Math.round(mid + k * 0.5), t);
    }
  };
  const across = rand() < 0.5;
  if (spec.water === 'river') river(4 + Math.floor(rand() * 4), across, 0.5);
  else if (spec.water === 'tworivers') { river(4, across, 0.3); river(4, across, 0.7); }
  else if (spec.water === 'strait') river(12 + Math.floor(rand() * 6), across, 0.5);
  else if (spec.water === 'coast') { const side = Math.floor(rand() * 4), depth = 0.16 + rand() * 0.1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = [x / w, y / h, 1 - x / w, 1 - y / h][side]; if (d + (hills[at(x, y)] - 0.5) * 0.22 < depth) wet(x, y); } }
  else if (spec.water === 'lakes') { for (let i = 0; i < w * h; i++) if (hills[i] < 0.33) ground[i] = G.WATER; }
  else if (spec.water === 'islands') { for (let i = 0; i < w * h; i++) if (hills[i] < 0.46) ground[i] = G.WATER; }
  else if (spec.water === 'ring') { const r = Math.min(w, h) * 0.17; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.hypot(x - w / 2, y - h / 2) + (hills[at(x, y)] - 0.5) * 14 < r) wet(x, y); }
  if (spec.biome === 'delta') { river(3, across, 0.28); river(3, across, 0.52); river(3, !across, 0.6); }
  // Sand along the shore, except where the ground is snow
  if (land.base !== G.SNOW) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = at(x, y); if (ground[i] !== G.WATER && (ground[i - 1] === G.WATER || ground[i + 1] === G.WATER || ground[i - w] === G.WATER || ground[i + w] === G.WATER)) ground[i] = G.SAND; }

  // Trees and rocks, in clumps
  for (let i = 0; i < w * h; i++) {
    if (ground[i] === G.WATER) continue;
    if (cover[i] > 1 - land.trees * 1.9 || rand() < land.trees * 0.12) object[i] = O.TREE;
    else if (stone[i] > 1 - land.rocks * 1.9 || rand() < land.rocks * 0.08) object[i] = O.ROCK;
  }

  // A city: streets on a grid, and blocks of houses, parks or empty lots between them
  if (spec.biome === 'city') {
    const step = 6 + Math.floor(rand() * 2), ox = Math.floor(rand() * step), oy = Math.floor(rand() * step);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = at(x, y); if (ground[i] !== G.WATER && ((x + ox) % step === 0 || (y + oy) % step === 0)) { ground[i] = G.ROAD; object[i] = O.NONE; } }
    for (let by = -oy; by < h; by += step) for (let bx = -ox; bx < w; bx += step) {
      const dense = 1 - Math.hypot(bx + step / 2 - w / 2, by + step / 2 - h / 2) / (Math.max(w, h) * 0.62), roll = rand(), kind = roll < 0.25 + dense * 0.5 ? O.HOUSE : roll > 0.9 ? O.TREE : O.NONE;
      for (let y = by + 2; y < by + step - 1; y++) for (let x = bx + 2; x < bx + step - 1; x++) { if (x < 0 || y < 0 || x >= w || y >= h) continue; const i = at(x, y); if (ground[i] === G.WATER || ground[i] === G.ROAD) continue; object[i] = kind === O.TREE ? (rand() < 0.6 ? O.TREE : O.NONE) : kind; }
    }
  }

  // Starting grounds: flat, dry and empty, with ore close by on the side facing the middle
  f.starts = startsFor(spec, rand);
  const clear = (cx: number, cy: number, r: number) => { for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (x >= 0 && y >= 0 && x < w && y < h && Math.hypot(x - cx, y - cy) <= r) { const i = at(x, y); if (ground[i] === G.WATER || ground[i] === G.BRIDGE) ground[i] = land.base; object[i] = O.NONE; } };
  const ore = (cx: number, cy: number, r: number) => { for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (x > 1 && y > 1 && x < w - 2 && y < h - 2 && Math.hypot(x - cx, y - cy) <= r + rand() * 0.8 - 0.4) { const i = at(x, y); if (ground[i] === G.WATER || ground[i] === G.ROAD || ground[i] === G.BRIDGE) ground[i] = land.base; object[i] = O.ORE; } };
  for (const s of f.starts) clear(s.x, s.y, big ? 17 : 8);
  for (const s of f.starts) { const toMid = Math.atan2(h / 2 - s.y, w / 2 - s.x); for (const turn of [-0.75, 0.75]) ore(Math.round(s.x + Math.cos(toMid + turn) * (big ? 13 : 11)), Math.round(s.y + Math.sin(toMid + turn) * (big ? 13 : 11)), big ? 3 : 2); if (big) ore(Math.round(s.x + Math.cos(toMid) * 26), Math.round(s.y + Math.sin(toMid) * 26), 4); }

  // A road from every start to the middle, bridging water and cutting through whatever stands in the way: nobody is walled in
  const cut = (x: number, y: number) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const px = x + dx, py = y + dy; if (px < 0 || py < 0 || px >= w || py >= h) continue; const i = at(px, py); if (ground[i] === G.WATER) ground[i] = G.BRIDGE; if (object[i] === O.TREE || object[i] === O.ROCK || object[i] === O.HOUSE) object[i] = O.NONE; } };
  const line = (p: { x: number; y: number }, q: { x: number; y: number }) => { const steps = Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y), 1); for (let t = 0; t <= steps; t++) cut(Math.round(p.x + (q.x - p.x) * t / steps), Math.round(p.y + (q.y - p.y) * t / steps)); };
  const flood = () => { const seen = new Uint8Array(w * h), queue = [at(f.starts[0].x, f.starts[0].y)]; seen[queue[0]] = 1; for (let q = 0; q < queue.length; q++) { const x = queue[q] % w, y = (queue[q] - x) / w; for (let d = 0; d < 4; d++) { const nx = x + [1, -1, 0, 0][d], ny = y + [0, 0, 1, -1][d]; if (passable(f, nx, ny) && !seen[at(nx, ny)]) { seen[at(nx, ny)] = 1; queue.push(at(nx, ny)); } } } return seen; };
  for (let guard = 0; guard < spec.players; guard++) {
    const seen = flood(), lost = f.starts.filter(s => !seen[at(s.x, s.y)]); if (!lost.length) break;
    const joined = f.starts.filter(s => seen[at(s.x, s.y)]); let best = Infinity, from = lost[0], to = joined[0];
    for (const a of lost) for (const b of joined) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (d < best) { best = d; from = a; to = b; } }
    line(from, to);
  }

  // Contested riches away from every base: more ore, oil wells and supply crates
  const far = (x: number, y: number, d: number) => f.starts.every(s => Math.hypot(s.x - x, s.y - y) >= d);
  const scatter = (count: number, put: (x: number, y: number) => void) => { for (let n = 0, tries = 0; n < count && tries < count * 60; tries++) { const x = 6 + Math.floor(rand() * (w - 12)), y = 6 + Math.floor(rand() * (h - 12)); if (ground[at(x, y)] !== G.WATER && ground[at(x, y)] !== G.BRIDGE && ground[at(x, y)] !== G.ROAD && far(x, y, big ? 34 : 16)) { put(x, y); n++; } } };
  const more = big ? 3 : 1;   // riches to match the land
  scatter((Math.ceil(spec.players / 2) + 2) * more, (x, y) => ore(x, y, big ? 4 : 3));
  scatter(Math.ceil(spec.players / 2) * more, (x, y) => { object[at(x, y)] = O.OIL; });
  scatter((spec.players + 2) * more, (x, y) => { if (object[at(x, y)] === O.NONE) object[at(x, y)] = O.CRATE; });
  return f;
}

// ---------------------------------------------------------------- the list
const SIDES: [number, number][] = [[2, 20], [3, 8], [4, 20], [5, 6], [6, 14], [8, 16], [10, 10], [12, 10], [14, 6], [16, 10], [18, 6], [20, 8], [24, 8], [26, 4], [28, 4], [30, 10]];
// Maps named for a city borrow its broad shape (a river through it, a harbour, islands), not its real streets.
const CITIES: [string, Water, Weather[]][] = [
  ['Hà Nội', 'river', ['fog', 'rain']], ['Sài Gòn', 'river', ['rain', 'clear']], ['Huế', 'river', ['rain', 'cloudy']], ['Đà Nẵng', 'coast', ['clear', 'wind']], ['Hải Phòng', 'coast', ['fog', 'rain']],
  ['Washington', 'river', ['clear']], ['New York', 'tworivers', ['cloudy', 'snow']], ['Moskva', 'river', ['snow']], ['Bắc Kinh', 'none', ['wind', 'fog']], ['London', 'river', ['rain', 'fog']],
  ['Paris', 'river', ['cloudy', 'clear']], ['Berlin', 'lakes', ['cloudy', 'snow']], ['Roma', 'river', ['clear']], ['Madrid', 'none', ['clear', 'wind']], ['Warszawa', 'river', ['snow', 'fog']],
  ['Stockholm', 'islands', ['snow']], ['Istanbul', 'strait', ['clear', 'wind']], ['Tel Aviv', 'coast', ['clear']], ['Cairo', 'river', ['wind', 'clear']], ['Riyadh', 'none', ['wind', 'clear']],
  ['Tehran', 'none', ['clear', 'cloudy']], ['New Delhi', 'river', ['fog', 'rain']], ['Islamabad', 'none', ['cloudy', 'rain']], ['Tokyo', 'coast', ['rain', 'clear']], ['Seoul', 'river', ['snow', 'cloudy']],
  ['Bình Nhưỡng', 'river', ['snow', 'fog']], ['Bangkok', 'river', ['rain']], ['Jakarta', 'coast', ['rain', 'cloudy']], ['Singapore', 'islands', ['rain', 'clear']], ['Sydney', 'coast', ['clear', 'wind']],
  ['Ottawa', 'river', ['snow']], ['Rio de Janeiro', 'coast', ['clear', 'rain']], ['Mexico City', 'lakes', ['clear', 'cloudy']], ['Cape Town', 'coast', ['wind', 'clear']], ['La Habana', 'coast', ['clear', 'rain']],
];
const WILD: [Biome, Water[], Weather[], string[], string[]][] = [
  ['plains', ['none', 'river', 'lakes', 'ring'], ['clear', 'cloudy', 'wind', 'rain', 'fog'], ['Đồng bằng', 'Thảo nguyên', 'Cánh đồng', 'Bình nguyên'], ['Gió Lộng', 'Bình Minh', 'Lúa Vàng', 'Cỏ Cháy', 'Sông Hồng', 'Mây Trắng', 'Hoàng Hôn', 'Bão Tố', 'Sấm Rền', 'Chân Trời']],
  ['forest', ['none', 'river', 'lakes'], ['rain', 'fog', 'cloudy', 'clear'], ['Rừng', 'Đại ngàn', 'Rừng mưa', 'Cánh rừng'], ['Trường Sơn', 'Amazon', 'Sương Mù', 'Lá Thấp', 'Cổ Thụ', 'U Minh', 'Hắc Lâm', 'Mưa Dầm', 'Đom Đóm', 'Suối Ngầm']],
  ['desert', ['none', 'none', 'river', 'ring'], ['clear', 'wind', 'cloudy'], ['Sa mạc', 'Hoang mạc', 'Biển cát', 'Ốc đảo'], ['Cát Đỏ', 'Sahara', 'Bão Cát', 'Mặt Trời', 'Gobi', 'Xương Khô', 'Lửa Trưa', 'Sông Nile', 'Sao Đêm', 'Gió Nóng']],
  ['snow', ['none', 'river', 'lakes', 'coast'], ['snow', 'fog', 'wind', 'clear', 'cloudy'], ['Băng nguyên', 'Lãnh nguyên', 'Đồng tuyết', 'Vùng cực'], ['Siberia', 'Bão Tuyết', 'Sương Giá', 'Đêm Trắng', 'Băng Tan', 'Gió Bấc', 'Alaska', 'Sói Xám', 'Hồ Băng', 'Cực Quang']],
  ['mountain', ['none', 'river', 'lakes'], ['clear', 'fog', 'wind', 'cloudy', 'snow'], ['Núi', 'Hẻm núi', 'Đèo', 'Cao nguyên'], ['Đá Xám', 'Hoàng Liên', 'Mây Ngàn', 'Vực Sâu', 'Đại Bàng', 'Himalaya', 'Gió Hú', 'Đá Lở', 'Tây Bắc', 'Vách Đứng']],
  ['islands', ['islands', 'islands', 'coast', 'strait'], ['clear', 'wind', 'rain', 'cloudy'], ['Quần đảo', 'Vịnh', 'Đảo', 'Eo biển'], ['Trường Sa', 'Hạ Long', 'San Hô', 'Sóng Bạc', 'Hoàng Sa', 'Bão Biển', 'Hải Âu', 'Cát Trắng', 'Phú Quốc', 'Gió Mùa']],
  ['delta', ['none'], ['rain', 'fog', 'clear', 'cloudy'], ['Châu thổ', 'Đồng nước', 'Miệt vườn', 'Ngã ba sông'], ['Cửu Long', 'Phù Sa', 'Mùa Lũ', 'Kênh Rạch', 'Bãi Bồi', 'Sông Hậu', 'Nước Nổi', 'Lục Bình', 'Đồng Tháp', 'Cồn Cát']],
];
const DRY = ['Cairo', 'Riyadh', 'Tehran', 'Tel Aviv'], COLD = ['Moskva', 'Stockholm', 'Ottawa', 'Warszawa', 'Bình Nhưỡng'];
const TIMES: Daytime[] = ['day', 'day', 'dusk', 'night', 'day'];

/** How much longer each side of a map for seven countries or more is, and the longest side allowed. */
export const BIG = 2.5, BIG_CAP = 640;
function list(): MapSpec[] {
  const counts: number[] = []; for (const [n, many] of SIDES) for (let i = 0; i < many; i++) counts.push(n);
  // Deal the side counts round the kinds of land so every kind gets small and large maps alike
  const order = counts.map((n, i) => ({ n, k: (i * 61) % counts.length })).sort((a, b) => a.k - b.k).map(v => v.n), out: MapSpec[] = [], used = new Set<string>();
  for (let i = 0; i < order.length; i++) {
    const players = order[i], scale = [0.82, 1, 1.18][i % 3], wide = i % 5 === 4 ? 1.3 : 1, side = 42 + 38 * Math.sqrt(players) * scale;
    // Seven sides and more get far more room, so that countries start well apart and have land to lay a base out on
    const room = players >= 7 ? BIG : 1, cap = players >= 7 ? BIG_CAP : 256;
    const w = Math.min(cap, Math.max(64, Math.round(side * room * wide / 2) * 2)), h = Math.min(cap, Math.max(64, Math.round(side * room / wide / 2) * 2));
    let spec: MapSpec;
    if (i % 9 < 2 && Math.floor(i / 9) * 2 + i % 9 < CITIES.length) {
      const [city, water, skies] = CITIES[Math.floor(i / 9) * 2 + i % 9];
      spec = { id: '', name: city, players, w, h, biome: 'city', water, weather: skies[i % skies.length], time: TIMES[i % TIMES.length], seed: 9000 + i * 7919, city, soil: DRY.includes(city) ? G.SAND : COLD.includes(city) ? G.SNOW : undefined };
    } else {
      const [biome, waters, skies, kinds, words] = WILD[i % WILD.length], turn = Math.floor(i / WILD.length);
      let name = `${kinds[turn % kinds.length]} ${words[turn % words.length]}`; for (let k = 1; used.has(name); k++) name = `${kinds[(turn + k) % kinds.length]} ${words[turn % words.length]}`;
      spec = { id: '', name, players, w, h, biome, water: waters[turn % waters.length], weather: skies[(turn * 3 + i) % skies.length], time: TIMES[(i * 3) % TIMES.length], seed: 9000 + i * 7919 };
    }
    used.add(spec.name); out.push(spec);
  }
  out.sort((a, b) => a.players - b.players || a.w * a.h - b.w * b.h);
  out.forEach((m, i) => { m.id = `m${String(i + 1).padStart(3, '0')}`; });
  return out;
}
export const MODERN_MAPS: MapSpec[] = list();
