import { hash2, mulberry32, noise2 } from '../engine/rng';
import type { UnitType } from './data';

export const GRASS = 0, WATER = 1, FOREST = 2, ROCK = 3, BRIDGE = 4, DIRT = 5;
export const WOOD_PER_TREE = 240, MINE_GOLD = 9000;

export type MapStyle = 'plains' | 'river' | 'lakes' | 'cross' | 'ring';
export interface MapSpec { id: string; name: string; size: number; players: number; seed: number; style: MapStyle; forest: number; note: string }
export interface GameMap {
  spec: MapSpec; w: number; h: number; tiles: Uint8Array; /** Wood left in each forest tile. */ wood: Uint16Array;
  starts: Array<{ x: number; y: number }>; mines: Array<{ x: number; y: number }>;
  /** Wooden bridges that can be broken down. */ bridges: Array<{ x: number; y: number; w: number; h: number; /** Which way it runs. */ axis: 'x' | 'y' }>;
  /** Bands of masterless soldiers, hostile to everyone. */ strays: Array<{ x: number; y: number; type: UnitType; count: number }>;
}

/** The fifteen battlefields. Any of them can be played with fewer sides than it has places. */
export const MAPS: MapSpec[] = [
  { id: 'bai_say', name: 'Bãi Sậy', size: 64, players: 2, seed: 11, style: 'plains', forest: 0.5, note: 'Đồng trống nhỏ, đánh nhanh.' },
  { id: 'song_hong', name: 'Sông Hồng', size: 72, players: 2, seed: 23, style: 'river', forest: 0.5, note: 'Một con sông chia đôi, qua lại bằng cầu.' },
  { id: 'chi_lang', name: 'Ải Chi Lăng', size: 80, players: 3, seed: 37, style: 'lakes', forest: 0.7, note: 'Rừng rậm và đầm lầy, lối đi hẹp.' },
  { id: 'tu_tran', name: 'Tứ Trấn', size: 88, players: 4, seed: 41, style: 'cross', forest: 0.45, note: 'Hai sông cắt nhau, mỗi phe một góc.' },
  { id: 'ho_tay', name: 'Hồ Tây', size: 88, players: 4, seed: 53, style: 'lakes', forest: 0.5, note: 'Hồ lớn ở giữa, mỏ vàng ven hồ.' },
  { id: 'bach_dang', name: 'Bạch Đằng', size: 96, players: 4, seed: 67, style: 'river', forest: 0.55, note: 'Sông rộng, giữ cầu là giữ trận.' },
  { id: 'ngu_hanh', name: 'Ngũ Hành Sơn', size: 96, players: 5, seed: 71, style: 'plains', forest: 0.6, note: 'Năm phe quanh một vùng mỏ trung tâm.' },
  { id: 'luc_dau', name: 'Lục Đầu Giang', size: 104, players: 6, seed: 83, style: 'cross', forest: 0.5, note: 'Sáu phe, sông ngòi chằng chịt.' },
  { id: 'that_son', name: 'Thất Sơn', size: 112, players: 7, seed: 97, style: 'lakes', forest: 0.65, note: 'Núi đá và rừng, nhiều lính lạc.' },
  { id: 'bat_trang', name: 'Bát Tràng', size: 120, players: 8, seed: 101, style: 'ring', forest: 0.45, note: 'Hào nước vòng quanh kho vàng ở giữa.' },
  { id: 'cuu_long', name: 'Cửu Long', size: 128, players: 9, seed: 113, style: 'river', forest: 0.5, note: 'Chín phe bên dòng sông lớn.' },
  { id: 'thap_dao', name: 'Thập Đạo', size: 128, players: 10, seed: 127, style: 'plains', forest: 0.55, note: 'Mười đạo quân trên bình nguyên.' },
  { id: 'hoa_lu', name: 'Hoa Lư', size: 136, players: 11, seed: 131, style: 'ring', forest: 0.6, note: 'Cố đô giữa vòng hào, ai chiếm được thì giàu.' },
  { id: 'thang_long', name: 'Thăng Long', size: 144, players: 12, seed: 149, style: 'cross', forest: 0.5, note: 'Mười hai phe tranh kinh thành.' },
  { id: 'dai_viet', name: 'Đại Việt', size: 152, players: 13, seed: 163, style: 'lakes', forest: 0.55, note: 'Bản đồ lớn nhất: 13 phe.' },
];

/** Builds a battlefield from its recipe. Same recipe, same map, on every machine. */
export function makeMap(spec: MapSpec): GameMap {
  const n = spec.size, tiles = new Uint8Array(n * n), wood = new Uint16Array(n * n), rng = mulberry32(spec.seed), c = (n - 1) / 2;
  const at = (x: number, y: number) => x * n + y, inside = (x: number, y: number) => x >= 0 && y >= 0 && x < n && y < n;
  const spin = rng() * Math.PI * 2, s = spec.seed * 7.31;
  // Where each side starts: evenly round a ring, so everyone has the same distance to the middle and to their neighbours.
  const starts = Array.from({ length: spec.players }, (_, i) => { const a = spin + (i / spec.players) * Math.PI * 2; return { x: Math.round(c + Math.cos(a) * n * 0.39), y: Math.round(c + Math.sin(a) * n * 0.39), a }; });
  const nearStart = (x: number, y: number) => starts.reduce((m, p) => Math.min(m, Math.hypot(x - p.x, y - p.y)), 1e9);

  // Water
  const riverAngle = spin + Math.PI / spec.players + (spec.players === 2 ? Math.PI / 2 : 0), width = n > 100 ? 3.2 : 2.4;
  const riverDist = (x: number, y: number, angle: number) => { const dx = x - c, dy = y - c, along = dx * Math.cos(angle) + dy * Math.sin(angle); return Math.abs(-dx * Math.sin(angle) + dy * Math.cos(angle) + Math.sin(along / 9 + s) * 3.5); };
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
    const r = Math.hypot(x - c, y - c);
    let wet = false;
    if (spec.style === 'river') wet = riverDist(x, y, riverAngle) < width;
    else if (spec.style === 'cross') wet = riverDist(x, y, riverAngle) < width || riverDist(x, y, riverAngle + Math.PI / 2) < width;
    else if (spec.style === 'ring') wet = Math.abs(r - n * 0.17 + Math.sin(Math.atan2(y - c, x - c) * 5 + s) * 1.5) < width;
    else if (spec.style === 'lakes') wet = noise2(x / 13 + s, y / 13 - s) > 0.71 || (spec.id === 'ho_tay' && r < n * 0.13 + noise2(x / 5, y / 5) * 3);
    else wet = noise2(x / 9 + s, y / 9) > 0.86;
    if (wet) tiles[at(x, y)] = WATER;
  }
  // Rocks and forest
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
    if (tiles[at(x, y)]) continue;
    const edge = Math.min(x, y, n - 1 - x, n - 1 - y);
    if (noise2(x / 6 - s, y / 6 + s * 2) > (spec.id === 'that_son' || spec.id === 'ngu_hanh' ? 0.8 : 0.87)) tiles[at(x, y)] = ROCK;
    else if (edge < 2 || noise2(x / 8 + s * 3, y / 8 - s) > 1 - spec.forest * 0.42) tiles[at(x, y)] = FOREST;
    else if (hash2(x + spec.seed, y) > 0.93) tiles[at(x, y)] = DIRT;
  }
  // Every start gets the same: cleared ground, a wood, and two gold mines at the same bearings.
  const mines: GameMap['mines'] = [];
  const clear = (cx: number, cy: number, r: number) => { for (let x = Math.floor(cx - r); x <= cx + r; x++) for (let y = Math.floor(cy - r); y <= cy + r; y++) if (inside(x, y) && Math.hypot(x - cx, y - cy) <= r && tiles[at(x, y)] !== BRIDGE) tiles[at(x, y)] = GRASS; };
  const polar = (p: { x: number; y: number }, angle: number, d: number) => ({ x: Math.round(p.x + Math.cos(angle) * d), y: Math.round(p.y + Math.sin(angle) * d) });
  const addMine = (x: number, y: number) => { x = Math.max(3, Math.min(n - 5, x)); y = Math.max(3, Math.min(n - 5, y)); clear(x + 1, y + 1, 3.2); mines.push({ x, y }); };
  for (const p of starts) clear(p.x, p.y, 11);
  for (const p of starts) {
    const inward = p.a + Math.PI;
    const grove = polar(p, inward + 2.2, 9);
    for (let x = grove.x - 3; x <= grove.x + 3; x++) for (let y = grove.y - 3; y <= grove.y + 3; y++) if (inside(x, y) && Math.hypot(x - grove.x, y - grove.y) < 3.4) tiles[at(x, y)] = FOREST;
    const m1 = polar(p, inward - 1.9, 8), m2 = polar(p, inward + 0.5, 17);
    addMine(m1.x, m1.y); addMine(m2.x, m2.y);
  }
  // Rich ground nobody owns: the middle, and between each pair of neighbours. Strays camp on it.
  const strays: GameMap['strays'] = [], prizes = [{ x: Math.round(c) - 1, y: Math.round(c) - 1 }];
  if (spec.players > 2) starts.forEach((p, i) => { const q = starts[(i + 1) % starts.length]; prizes.push({ x: Math.round((p.x + q.x) / 2 * 0.86 + c * 0.14), y: Math.round((p.y + q.y) / 2 * 0.86 + c * 0.14) }); });
  prizes.forEach((p, i) => { if (nearStart(p.x, p.y) < 14) return; addMine(p.x, p.y); clear(p.x + 4, p.y - 1, 2.2); clear(p.x - 1, p.y + 4, 2.2); strays.push({ x: p.x + 3.5, y: p.y - 1.5, type: i ? 'spearman' : 'shield', count: i ? 4 : 6 }, { x: p.x - 1.5, y: p.y + 3.5, type: 'archer', count: i ? 3 : 5 }); });

  // Bridges: wherever the straight road from a start to the middle (and to the next start) crosses water.
  const bridges: GameMap['bridges'] = [];
  const road = (ax: number, ay: number, bx: number, by: number) => {
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 2); let run: Array<[number, number]> = [];
    const close = () => {
      if (!run.length) return;
      // A straight wooden bridge, three tiles wide, laid square to the map along whichever way the road mostly runs,
      // from the middle of the crossing out to dry land at either end.
      const [mx, my] = run[Math.floor(run.length / 2)]; run = [];
      if (tiles[at(mx, my)] === BRIDGE) return; // another road already bridged this spot
      const wet = (x: number, y: number) => inside(x, y) && (tiles[at(x, y)] === WATER || tiles[at(x, y)] === BRIDGE);
      const span = (x: boolean, dir: number) => { let k = 0; while (k < 16 && [-1, 0, 1].some((o) => (x ? wet(mx + (k + 1) * dir, my + o) : wet(mx + o, my + (k + 1) * dir)))) k++; return k; };
      // Across the river by the shorter way, not along it.
      const alongX = span(true, -1) + span(true, 1) <= span(false, -1) + span(false, 1), reach = (dir: number) => span(alongX, dir);
      const back = reach(-1), fwd = reach(1), b = alongX ? { x: mx - back, y: my - 1, w: back + fwd + 1, h: 3, axis: 'x' as const } : { x: mx - 1, y: my - back, w: 3, h: back + fwd + 1, axis: 'y' as const };
      if (b.x < 1 || b.y < 1 || b.x + b.w >= n - 1 || b.y + b.h >= n - 1) return;
      for (let x = b.x; x < b.x + b.w; x++) for (let y = b.y; y < b.y + b.h; y++) tiles[at(x, y)] = BRIDGE;
      // Clear the landings so the bridge is never a dead end into trees or rock
      for (const end of [-1, 1]) for (let k = 1; k <= 3; k++) for (const o of [-1, 0, 1]) { const x = alongX ? (end < 0 ? b.x - k : b.x + b.w - 1 + k) : mx + o, y = alongX ? my + o : end < 0 ? b.y - k : b.y + b.h - 1 + k; if (inside(x, y) && tiles[at(x, y)] !== WATER && tiles[at(x, y)] !== BRIDGE) tiles[at(x, y)] = DIRT; }
      bridges.push(b);
    };
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(ax + ((bx - ax) * i) / steps), y = Math.round(ay + ((by - ay) * i) / steps);
      if (!inside(x, y)) continue;
      const t = tiles[at(x, y)];
      if (t === WATER) run.push([x, y]); else { close(); if (t === FOREST || t === ROCK) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (inside(x + dx, y + dy) && tiles[at(x + dx, y + dy)] !== WATER && tiles[at(x + dx, y + dy)] !== BRIDGE) tiles[at(x + dx, y + dy)] = DIRT; }
    }
    close();
  };
  starts.forEach((p, i) => { road(p.x, p.y, Math.round(c), Math.round(c)); const q = starts[(i + 1) % starts.length]; if (spec.players > 2) road(p.x, p.y, q.x, q.y); });
  for (const m of mines) for (let x = m.x; x < m.x + 2; x++) for (let y = m.y; y < m.y + 2; y++) tiles[at(x, y)] = GRASS;
  for (let i = 0; i < tiles.length; i++) if (tiles[i] === FOREST) wood[i] = WOOD_PER_TREE;
  return { spec, w: n, h: n, tiles, wood, starts: starts.map(({ x, y }) => ({ x, y })), mines, bridges, strays };
}

/** Which starting places to use when fewer sides play than the map holds: spread them out evenly. */
export const pickStarts = (map: GameMap, count: number): number[] => Array.from({ length: count }, (_, i) => Math.floor((i * map.starts.length) / count));

// ----- Maps drawn by the player -----
export interface SavedMap { id: string; name: string; size: number; /** One digit per tile, column by column. */ tiles: string; starts: Array<{ x: number; y: number }>; mines: Array<{ x: number; y: number }>; strays: Array<{ x: number; y: number }> }
const CUSTOM_KEY = 'cong-thanh.maps';
export function customMaps(): SavedMap[] { try { const list = JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? '[]') as SavedMap[]; return Array.isArray(list) ? list : []; } catch { return []; } }
export function storeCustomMaps(list: SavedMap[]): boolean { try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(list)); return true; } catch { return false; } }
const specOf = (m: SavedMap): MapSpec => ({ id: m.id, name: `★ ${m.name}`, size: m.size, players: m.starts.length, seed: 1, style: 'plains', forest: 0, note: 'Bản đồ tự vẽ.' });
/** Every map on offer: the fifteen built in, then the player's own that have at least two starting places. */
export const allSpecs = (): MapSpec[] => [...MAPS, ...customMaps().filter((m) => m.starts.length >= 2).map(specOf)];
/** Turn a drawn map into a battlefield: bridges are found from the bridge tiles, mines and starts get clear ground. */
export function fromSaved(m: SavedMap): GameMap {
  const n = m.size, tiles = new Uint8Array(n * n), wood = new Uint16Array(n * n);
  for (let i = 0; i < tiles.length; i++) tiles[i] = Number(m.tiles[i] ?? 0) || 0;
  const at = (x: number, y: number) => x * n + y, bridges: GameMap['bridges'] = [], seen = new Uint8Array(n * n);
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
    if (tiles[at(x, y)] !== BRIDGE || seen[at(x, y)]) continue;
    let x0 = x, x1 = x, y0 = y, y1 = y; const stack = [[x, y]]; seen[at(x, y)] = 1;
    while (stack.length) { const [cx2, cy2] = stack.pop()!; x0 = Math.min(x0, cx2); x1 = Math.max(x1, cx2); y0 = Math.min(y0, cy2); y1 = Math.max(y1, cy2); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx2 + dx, ny = cy2 + dy; if (nx >= 0 && ny >= 0 && nx < n && ny < n && tiles[at(nx, ny)] === BRIDGE && !seen[at(nx, ny)]) { seen[at(nx, ny)] = 1; stack.push([nx, ny]); } } }
    for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) { tiles[at(a, b)] = BRIDGE; seen[at(a, b)] = 1; }
    bridges.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, axis: x1 - x0 >= y1 - y0 ? 'x' : 'y' });
  }
  const clear = (cx2: number, cy2: number, r: number) => { for (let x = Math.floor(cx2 - r); x <= cx2 + r; x++) for (let y = Math.floor(cy2 - r); y <= cy2 + r; y++) if (x >= 0 && y >= 0 && x < n && y < n && Math.hypot(x - cx2, y - cy2) <= r && tiles[at(x, y)] !== BRIDGE) tiles[at(x, y)] = GRASS; };
  const inMap = (p: { x: number; y: number }, pad: number) => ({ x: Math.max(pad, Math.min(n - 1 - pad, p.x)), y: Math.max(pad, Math.min(n - 1 - pad, p.y)) });
  const starts = m.starts.map((p) => inMap(p, 8)), mines = m.mines.map((p) => inMap(p, 3));
  for (const p of starts) clear(p.x, p.y, 7.5);
  for (const p of mines) clear(p.x + 1, p.y + 1, 2.2);
  for (const p of m.strays) clear(p.x, p.y, 1.5);
  for (let i = 0; i < tiles.length; i++) if (tiles[i] === FOREST) wood[i] = WOOD_PER_TREE;
  return { spec: specOf(m), w: n, h: n, tiles, wood, starts, mines, bridges, strays: m.strays.map((p, i) => ({ x: p.x + 0.5, y: p.y + 0.5, type: i % 2 ? 'archer' as const : 'spearman' as const, count: 4 })) };
}
/** Any map by its id, built in or drawn. */
export function buildMap(id: string): GameMap | null {
  const spec = MAPS.find((m) => m.id === id); if (spec) return makeMap(spec);
  const mine = customMaps().find((m) => m.id === id); return mine && mine.starts.length >= 2 ? fromSaved(mine) : null;
}
