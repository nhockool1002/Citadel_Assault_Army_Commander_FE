import type { Assets } from '../engine/assets';
import { hash2 } from '../engine/rng';
import { tintReds } from '../engine/tint';
import { drawCharacter, type CharPose } from '../render/characters';
import { BUILDINGS, UNITS, spriteOf, upgradeTime, type BuildingType, type Faction, type UnitType } from './data';
import { drawHair, lookOf } from '../render/looks';
import { drawWork, type Citizen } from '../render/work';
import { BRIDGE, DIRT, FOREST, ROCK, WATER } from './map';
import { BUILDING, MINE, REBUILD_TICKS, RUIN, SPAN, UNIT, cx, cy, near, type Ent, type Event, type World } from './sim';

const TW = 64, TH = 32, CHUNK = 16;
const GRASS_SHADES = ['#6c8c3c', '#6a8a3b', '#6e8e3d', '#688839'], DIRT_SHADES = ['#8a7350', '#836c4b'], WATER_SHADES = ['#3f7a8c', '#3a7386', '#458294'];
const TREES = ['tree_round', 'tree_dark', 'tree_round', 'tree_fruit', 'tree_dark', 'tree_blossom'];
/** One of the townsfolk seen about the houses. They are scenery: the battle does not know about them. */
interface Walker { home: number; x: number; y: number; tx: number; ty: number; wait: number; speed: number; who: Citizen }
const JOBS = ['farmer', 'lumberjack', 'mason', 'fisher', 'idle', 'idle'] as const, KINDS = ['peasant', 'porter', 'lady', 'scholar', 'merchant', 'child', 'elder', 'peasant'];
interface Effect { k: 'shot' | 'boom' | 'puff' | 'ping'; x0: number; y0: number; x1: number; y1: number; t: number; life: number; big: boolean }

/** Draws the battle: ground, everything standing on it, the fog, and the little map. Reads the world, never changes it. */
export class View {
  camX = 0; camY = 0;
  /** Screen pixels (the display's real ones) per pixel of the art. Sharp displays start at 1, ordinary ones a little under. */
  readonly dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  static readonly MIN_ZOOM = 0.35; static readonly MAX_ZOOM = 3;
  private zoomGoal = 0; private zoomAt = { x: 0, y: 0 };
  /** Starts well zoomed out (or wherever the player last left the wheel). */
  zoom = View.savedZoom() ?? (this.dpr >= 2 ? 0.75 : 0.5);
  private static savedZoom(): number | null { try { const z = Number(localStorage.getItem('cong-thanh.zoom')); return z >= View.MIN_ZOOM && z <= View.MAX_ZOOM ? z : null; } catch { return null; } }
  /** What the local player's team has ever seen, and sees right now. */
  explored: Uint8Array; visible: Uint8Array;
  fogOn = true;
  private readonly g: CanvasRenderingContext2D;
  private chunks = new Map<number, HTMLCanvasElement>();
  private seen: Uint8Array;
  private sheets = new Map<number, CanvasImageSource>();
  private effects: Effect[] = [];
  private mini: ImageData | null = null;
  private walkers: Walker[] = [];
  /** The fallen, and the scorched ground where a building stood: they fade with time. */
  private bodies: Array<{ x: number; y: number; type: string; owner: number; dir: number; at: number }> = [];
  private scars: Array<{ x: number; y: number; r: number; at: number }> = [];
  private readonly around: Ent[] = [];
  /** For each bridge tile: which way the bridge runs, and whether the tile is on its far or near edge. */
  private spans = new Map<number, { axis: 'x' | 'y'; far: boolean; near: boolean; first: boolean; last: boolean }>();
  private homes = new Map<number, number>();
  time = 0;

  constructor(readonly canvas: HTMLCanvasElement, private readonly w: World, private readonly assets: Assets, private readonly team: number) {
    this.g = canvas.getContext('2d')!;
    this.explored = new Uint8Array(w.w * w.h); this.visible = new Uint8Array(w.w * w.h); this.seen = w.tiles.slice();
    for (const b of w.map.bridges) for (let x = b.x; x < b.x + b.w; x++) for (let y = b.y; y < b.y + b.h; y++)
      this.spans.set(x * w.h + y, b.axis === 'x' ? { axis: 'x', far: y === b.y, near: y === b.y + b.h - 1, first: x === b.x, last: x === b.x + b.w - 1 } : { axis: 'y', far: x === b.x, near: x === b.x + b.w - 1, first: y === b.y, last: y === b.y + b.h - 1 });
  }
  /** Soldiers in each side's colour. */
  async dress(): Promise<void> {
    const { chars } = this.assets, block = chars.block;
    await Promise.all(this.w.players.filter((p) => p.id).map(async (p) => { this.sheets.set(p.id, await tintReds(chars.image, (24 % chars.cols) * block, Math.floor(24 / chars.cols) * block, block, block, p.colour)); }));
  }
  resize(): void { const dpr = this.dpr; this.canvas.width = Math.floor(this.canvas.clientWidth * dpr); this.canvas.height = Math.floor(this.canvas.clientHeight * dpr); }
  px(x: number, y: number): { x: number; y: number } { return { x: (x - y) * (TW / 2), y: (x + y) * (TH / 2) }; }
  toScreen(x: number, y: number): { x: number; y: number } { const p = this.px(x, y); return { x: (p.x - this.camX) * this.zoom, y: (p.y - this.camY) * this.zoom }; }
  toTile(sx: number, sy: number): { x: number; y: number } { const wx = sx / this.zoom + this.camX, wy = sy / this.zoom + this.camY; return { x: (wx / (TW / 2) + wy / (TH / 2)) / 2, y: (wy / (TH / 2) - wx / (TW / 2)) / 2 }; }
  lookAt(x: number, y: number): void { const p = this.px(x, y); this.camX = p.x - this.canvas.width / this.zoom / 2; this.camY = p.y - this.canvas.height / this.zoom / 2; this.clamp(); }
  centre(): { x: number; y: number } { return this.toTile(this.canvas.width / 2, this.canvas.height / 2); }
  pan(dx: number, dy: number): void { this.camX += dx / this.zoom; this.camY += dy / this.zoom; this.clamp(); }
  private clamp(): void { const c = this.centre(), x = Math.max(0, Math.min(this.w.w, c.x)), y = Math.max(0, Math.min(this.w.h, c.y)); if (x !== c.x || y !== c.y) { const p = this.px(x, y); this.camX = p.x - this.canvas.width / this.zoom / 2; this.camY = p.y - this.canvas.height / this.zoom / 2; } }
  /** Zoom by a factor about a point of the screen (the pointer): the view glides there over the next few frames. */
  zoomBy(factor: number, sx: number, sy: number): void {
    this.zoomGoal = Math.max(View.MIN_ZOOM, Math.min(View.MAX_ZOOM, (this.zoomGoal || this.zoom) * factor)); this.zoomAt = { x: sx, y: sy };
    try { localStorage.setItem('cong-thanh.zoom', this.zoomGoal.toFixed(3)); } catch { /* not kept */ }
  }
  /** Ease towards the zoom asked for, keeping the spot under the pointer where it is. */
  glide(dt: number): void {
    if (!this.zoomGoal || Math.abs(this.zoomGoal - this.zoom) < 0.0005) { if (this.zoomGoal) { this.zoom = this.zoomGoal; this.zoomGoal = 0; } return; }
    const held = this.toTile(this.zoomAt.x, this.zoomAt.y);
    this.zoom += (this.zoomGoal - this.zoom) * Math.min(1, dt * 14);
    const p = this.px(held.x, held.y); this.camX = p.x - this.zoomAt.x / this.zoom; this.camY = p.y - this.zoomAt.y / this.zoom; this.clamp();
  }
  canSee(e: Ent): boolean { if (!this.fogOn) return true; const i = Math.min(this.w.w - 1, Math.floor(cx(e))) * this.w.h + Math.min(this.w.h - 1, Math.floor(cy(e))); return e.kind === UNIT ? this.visible[i] === 1 : this.explored[i] === 1; }

  /** Work out what the team can see. Called a few times a second. */
  updateFog(): void {
    const { w } = this, H = w.h;
    if (!this.fogOn) { this.visible.fill(1); this.explored.fill(1); return; }
    this.visible.fill(0);
    for (const e of w.ents) {
      if (!e.owner || w.players[e.owner].team !== this.team) continue;
      const r = e.kind === UNIT ? UNITS[e.type as UnitType].sight : BUILDINGS[e.type as BuildingType].sight + Math.max(e.w, e.h) / 2, ex = cx(e), ey = cy(e), r2 = r * r;
      for (let x = Math.max(0, Math.floor(ex - r)); x <= Math.min(w.w - 1, ex + r); x++) for (let y = Math.max(0, Math.floor(ey - r)); y <= Math.min(H - 1, ey + r); y++)
        if ((x + 0.5 - ex) ** 2 + (y + 0.5 - ey) ** 2 <= r2) { this.visible[x * H + y] = 1; this.explored[x * H + y] = 1; }
    }
    // Ground that changed (trees felled, a bridge down) is repainted.
    for (let i = 0; i < this.seen.length; i++) if (this.seen[i] !== w.tiles[i]) { this.seen[i] = w.tiles[i]; const x = Math.floor(i / H), y = i % H; for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1]]) this.chunks.delete(Math.floor(Math.max(0, x + dx) / CHUNK) * 1000 + Math.floor(Math.max(0, y + dy) / CHUNK)); }
  }
  /** Mark the spot an order was given (screen pixels), so the player sees the click took. */
  ping(sx: number, sy: number): void { const t = this.toTile(sx, sy); this.effects.push({ k: 'ping', x0: t.x, y0: t.y, x1: t.x, y1: t.y, t: 0, life: 0.45, big: false }); }
  addEvents(events: Event[]): void {
    for (const e of events) {
      if (e.k === 'shot') this.effects.push({ k: 'shot', x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1, t: 0, life: e.big ? 0.5 : 0.22, big: e.big });
      else if (e.k === 'die') {
        this.effects.push({ k: 'puff', x0: e.x, y0: e.y, x1: e.x, y1: e.y, t: 0, life: e.building ? 0.9 : 0.4, big: e.building });
        if (e.building) { if (e.w > 1 && e.type !== 'bridge' && e.type !== 'ruin') this.scars.push({ x: e.x, y: e.y, r: e.w, at: this.time }); }
        else if (e.type !== 'cart' && e.type !== 'ram' && e.type !== 'cannon' && this.bodies.length < 300) this.bodies.push({ x: e.x, y: e.y, type: e.type, owner: e.owner, dir: e.dir, at: this.time });
      }
    }
  }

  private chunk(a: number, b: number): HTMLCanvasElement {
    const key = a * 1000 + b; let c = this.chunks.get(key);
    if (c) return c;
    c = document.createElement('canvas'); c.width = CHUNK * TW; c.height = CHUNK * TH + 8;
    const g = c.getContext('2d')!, { w } = this, ox = (b * CHUNK + CHUNK - a * CHUNK) * (TW / 2), oy = (a * CHUNK + b * CHUNK) * (TH / 2);
    for (let x = a * CHUNK; x < Math.min(w.w, (a + 1) * CHUNK); x++) for (let y = b * CHUNK; y < Math.min(w.h, (b + 1) * CHUNK); y++) {
      const t = w.tiles[x * w.h + y], r = hash2(x, y), sx = (x - y) * (TW / 2) + ox - TW / 2, sy = (x + y) * (TH / 2) - oy;
      g.fillStyle = t === WATER || t === BRIDGE ? WATER_SHADES[Math.floor(r * 3)] : t === DIRT ? DIRT_SHADES[Math.floor(r * 2)] : t === ROCK ? '#7d7580' : t === FOREST ? '#587a36' : GRASS_SHADES[Math.floor(r * 4)];
      g.beginPath(); g.moveTo(sx + TW / 2, sy); g.lineTo(sx + TW + 0.5, sy + TH / 2); g.lineTo(sx + TW / 2, sy + TH + 0.5); g.lineTo(sx - 0.5, sy + TH / 2); g.fill();
      if (t === BRIDGE) this.plank(g, sx, sy, this.spans.get(x * w.h + y), r);
      else if (t === ROCK) { g.fillStyle = '#9a929c'; g.fillRect(sx + 20 + r * 10, sy + 6, 16, 9); g.fillStyle = '#5c5560'; g.fillRect(sx + 22 + r * 10, sy + 15, 16, 4); g.fillStyle = '#b4acb4'; g.fillRect(sx + 22 + r * 10, sy + 6, 9, 3); }
      else if (t === WATER && r > 0.6) { g.fillStyle = 'rgba(244,239,226,.25)'; g.fillRect(sx + 18 + r * 14, sy + 14, 12, 1); }
      else if (t !== DIRT && r > 0.72) { g.fillStyle = 'rgba(40,60,24,.35)'; g.fillRect(sx + 14 + r * 26, sy + 12 + r * 8, 2, 2); g.fillRect(sx + 34 - r * 10, sy + 18, 2, 2); }
    }
    this.chunks.set(key, c);
    if (this.chunks.size > 140) this.chunks.delete(this.chunks.keys().next().value as number);
    return c;
  }

  /** One tile of a wooden bridge: boards laid across, a darker edge where the deck ends, posts and a handrail along the sides, piles in the water. */
  private plank(g: CanvasRenderingContext2D, sx: number, sy: number, span: { axis: 'x' | 'y'; far: boolean; near: boolean; first: boolean; last: boolean } | undefined, r: number): void {
    const T = [sx + TW / 2, sy], R = [sx + TW, sy + TH / 2], B = [sx + TW / 2, sy + TH], L = [sx, sy + TH / 2], alongX = !span || span.axis === 'x';
    // The four corners in the bridge's own terms: a0→a1 is the far side, b0→b1 the near side, both running along the bridge.
    const [a0, a1, b0, b1] = alongX ? [T, R, L, B] : [T, L, R, B];
    const mix = (p: number[], q: number[], k: number) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k], line = (p: number[], q: number[], colour: string, width = 1) => { g.strokeStyle = colour; g.lineWidth = width; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); };
    // The deck stops a little short of the tile's edge on its two sides, so water shows past the rails.
    const inset = 0.14, fa0 = span?.far ? mix(a0, b0, inset) : a0, fa1 = span?.far ? mix(a1, b1, inset) : a1, nb0 = span?.near ? mix(b0, a0, inset) : b0, nb1 = span?.near ? mix(b1, a1, inset) : b1;
    if (span?.near) { g.fillStyle = '#4a3320'; g.beginPath(); g.moveTo(nb0[0], nb0[1]); g.lineTo(nb1[0], nb1[1]); g.lineTo(nb1[0], nb1[1] + 6); g.lineTo(nb0[0], nb0[1] + 6); g.fill(); // the side of the deck
      g.fillStyle = '#3a2818'; const pile = mix(nb0, nb1, 0.5); g.fillRect(pile[0] - 2, pile[1] + 5, 4, 9); g.fillStyle = 'rgba(244,239,226,.3)'; g.fillRect(pile[0] - 4, pile[1] + 14, 8, 1); }
    g.fillStyle = r > 0.5 ? '#a07a4a' : '#987244'; g.beginPath(); g.moveTo(fa0[0], fa0[1]); g.lineTo(fa1[0], fa1[1]); g.lineTo(nb1[0], nb1[1]); g.lineTo(nb0[0], nb0[1]); g.fill();
    for (let k = 0; k < 5; k++) { const p = mix(fa0, fa1, k / 5), q = mix(nb0, nb1, k / 5); line(p, q, k % 2 ? '#6e5030' : '#7c5a36'); if ((k + Math.floor(r * 5)) % 3 === 0) { const m = mix(p, q, 0.3 + r * 0.4); g.fillStyle = '#5a4026'; g.fillRect(m[0], m[1], 1, 1); } } // boards and the odd nail
    if (span?.first) line(fa0, nb0, '#4a3320', 2); if (span?.last) line(fa1, nb1, '#4a3320', 2);
    const rail = (p: number[], q: number[]) => { // posts and a handrail, standing 9 px proud of the deck
      line([p[0], p[1] - 9], [q[0], q[1] - 9], '#5a4026', 2); line([p[0], p[1] - 5], [q[0], q[1] - 5], '#6e5030', 1);
      for (const k of [0.08, 0.5, 0.92]) { const m = mix(p, q, k); g.fillStyle = '#4a3320'; g.fillRect(Math.round(m[0]) - 1, Math.round(m[1]) - 11, 3, 11); g.fillStyle = '#b08a56'; g.fillRect(Math.round(m[0]) - 1, Math.round(m[1]) - 12, 3, 2); }
    };
    if (span?.far) rail(fa0, fa1);
    if (span?.near) rail(nb0, nb1);
  }
  /** A stone block of wall, or a gate: drawn here, since they are too plain to need a picture. */
  private block(g: CanvasRenderingContext2D, x: number, y: number, gate: boolean, colour: string, alpha = 1): void {
    const o = this.px(x, y), h = gate ? 30 : 22, T = [o.x, o.y], R = [o.x + TW / 2, o.y + TH / 2], B = [o.x, o.y + TH], L = [o.x - TW / 2, o.y + TH / 2];
    const face = (pts: number[][], fill: string) => { g.fillStyle = fill; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill(); }, up = (p: number[], by = h) => [p[0], p[1] - by];
    g.globalAlpha = alpha;
    face([L, B, up(B), up(L)], '#8f8474'); face([B, R, up(R), up(B)], '#766c60'); face([up(T), up(R), up(B), up(L)], '#b4a894');
    g.fillStyle = 'rgba(38,26,40,.35)'; for (let k = 6; k < h; k += 7) { g.fillRect(L[0], L[1] - k + (k % 2 ? 0 : 0), 1, 1); } // courses of stone
    for (let k = 1; k < 3; k++) { g.strokeStyle = 'rgba(38,26,40,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(L[0], L[1] - k * 7); g.lineTo(B[0], B[1] - k * 7); g.lineTo(R[0], R[1] - k * 7); g.stroke(); }
    // Battlements: a merlon at each end of the top
    for (const c of [up(L), up(R), up(T), up(B)]) { g.fillStyle = '#261a28'; g.fillRect(c[0] - 5, c[1] - 9, 10, 9); g.fillStyle = '#c4b8a4'; g.fillRect(c[0] - 4, c[1] - 8, 8, 4); g.fillStyle = '#8f8474'; g.fillRect(c[0] - 4, c[1] - 4, 8, 4); }
    if (gate) { // doors on both visible faces, in the owner's colour
      face([[L[0] + 9, L[1] + 4], [B[0] - 7, B[1] - 4], [B[0] - 7, B[1] - 22], [L[0] + 9, L[1] - 14]], '#261a28'); face([[L[0] + 11, L[1] + 5], [B[0] - 9, B[1] - 4], [B[0] - 9, B[1] - 19], [L[0] + 11, L[1] - 10]], colour);
      face([[B[0] + 7, B[1] - 4], [R[0] - 9, R[1] + 4], [R[0] - 9, R[1] - 14], [B[0] + 7, B[1] - 22]], '#261a28'); face([[B[0] + 9, B[1] - 4], [R[0] - 11, R[1] + 5], [R[0] - 11, R[1] - 10], [B[0] + 9, B[1] - 19]], colour);
    }
    g.globalAlpha = 1;
  }
  /** A picture of a wall or gate for the build buttons. */
  blockIcon(gate: boolean, colour: string): string { const c = document.createElement('canvas'); c.width = 72; c.height = 64; const g = c.getContext('2d')!; g.translate(36 - this.px(0, 0).x, 24); this.block(g, 0, 0, gate, colour); return c.toDataURL(); }
  /** Where something sorts among the things standing up: by depth, but never the wrong side of a building beside it. */
  private depth(x: number, y: number): number {
    let key = x + y;
    for (const b of near(this.w, x, y, 5, this.around)) {
      if (b.kind !== BUILDING || b.w < 2) continue;
      const bKey = b.x + b.w + b.y + b.h - 1, front = (x >= b.x + b.w && y >= b.y - 0.5) || (y >= b.y + b.h && x >= b.x - 0.5);
      if (!front && key >= bKey) key = bKey - 0.01; else if (front && key <= bKey) key = bKey + 0.01;
    }
    return key;
  }
  private pose(e: Ent): CharPose {
    const base = { dir: e.dir, moving: e.moving, phase: e.moving ? this.time * 9 + e.id : 0 };
    const kit = UNITS[e.type as UnitType]?.gear ?? '', gear = { spear: kit.includes('s'), shield: kit.includes('h'), bow: kit.includes('b') };
    if (!e.owner) return { ...base, variant: 25, gear: { ...gear, plume: '#f4efe2' } };
    const colour = this.w.players[e.owner].colour;
    // Peasant troops fight in their own clothes; everyone else wears the side's colours.
    if (kit.includes('p')) return { ...base, variant: 9 + (e.id % 3), gear: { ...gear, plume: colour } };
    return { ...base, variant: 24, sheet: this.sheets.get(e.owner) ?? null, mount: kit.includes('m') ? this.assets.horse : undefined, gear: { ...gear, plume: colour } };
  }
  /** The townsfolk: three to a house, strolling out to work nearby and carrying things home. */
  townsfolk(dt: number): void {
    const { w } = this, chars = this.assets.chars;
    this.homes.clear();
    for (const e of w.ents) if (e.kind === BUILDING && !e.build && BUILDINGS[e.type as BuildingType].tax) this.homes.set(e.id, 0);
    this.walkers = this.walkers.filter((k) => this.homes.has(k.home));
    for (const k of this.walkers) this.homes.set(k.home, (this.homes.get(k.home) ?? 0) + 1);
    let made = 0;
    for (const [id, n] of this.homes) {
      if (n >= 3 || made > 4 || this.walkers.length > 360) continue;
      const e = w.byId.get(id)!, r = hash2(id * 3 + n, this.walkers.length), kind = KINDS[Math.floor(r * KINDS.length)], job = JOBS[Math.floor(hash2(id, n * 7) * JOBS.length)];
      const who = { id: id * 10 + n, kind, variant: chars.index[kind][Math.floor(hash2(n, id) * chars.index[kind].length)], outfit: Math.floor(hash2(id, n) * 1e6), hair: Math.floor(hash2(n * 5, id * 3) * 1e6), job: kind === 'peasant' || kind === 'porter' ? (job === 'idle' ? 'farmer' : job) : 'idle', dir: 0, moving: false, phase: 0, task: 'stroll', carry: false } as unknown as Citizen;
      const x = e.x + e.w * 0.5 + n * 0.6, y = e.y + e.h + 0.7; // out of the front door
      this.walkers.push({ home: id, x, y, tx: x, ty: y, wait: r * 3, speed: kind === 'elder' ? 0.5 : kind === 'child' ? 1.5 : 0.7 + r * 0.7, who }); made++;
    }
    for (const k of this.walkers) {
      const c = k.who, dx = k.tx - k.x, dy = k.ty - k.y, d = Math.hypot(dx, dy), step = k.speed * dt;
      if (d > step) {
        const nx = k.x + (dx / d) * step, ny = k.y + (dy / d) * step;
        if (w.blocked[Math.floor(nx) * w.h + Math.floor(ny)]) { k.tx = k.x; k.ty = k.y; continue; }
        k.x = nx; k.y = ny; c.moving = true; c.phase += step * 9; c.dir = (((1 - Math.round(Math.atan2(dy, dx) / (Math.PI / 4))) % 8) + 8) % 8; continue;
      }
      c.moving = false;
      if (c.job !== 'idle' && !c.carry && k.wait > 0) { c.task = 'working'; c.phase += dt * 3.2; } else c.task = 'stroll';
      if ((k.wait -= dt) > 0) continue;
      // Next: out to a spot near home to work, or back to the door with what was made.
      const e = w.byId.get(k.home); if (!e) continue;
      const goingHome = c.job !== 'idle' && !c.carry && c.task === 'working';
      c.carry = goingHome; c.task = 'stroll';
      if (goingHome || c.carry) { k.tx = e.x + e.w * 0.5; k.ty = e.y + e.h + 0.6; k.wait = 1; if (!goingHome) c.carry = false; }
      for (let tries = 0; tries < 6 && !goingHome; tries++) {
        // Only out in front of the house: behind it they would be walking under the roof.
        const a = (-0.12 + hash2(c.id + tries, Math.floor(this.time * 10)) * 0.74) * Math.PI, r = 2 + hash2(Math.floor(this.time * 7), c.id + tries) * 5, tx = e.x + e.w / 2 + Math.cos(a) * (r + e.w / 2), ty = e.y + e.h / 2 + Math.sin(a) * (r + e.h / 2);
        if (!((tx >= e.x + e.w + 1 && ty >= e.y + 1.5) || (ty >= e.y + e.h + 1 && tx >= e.x + 1.5))) continue;
        if (tx < 1 || ty < 1 || tx >= w.w - 1 || ty >= w.h - 1 || w.blocked[Math.floor(tx) * w.h + Math.floor(ty)]) continue;
        k.tx = tx; k.ty = ty; k.wait = c.job === 'idle' ? 1 + hash2(c.id, tries) * 4 : 5 + hash2(tries, c.id) * 6; c.carry = false; break;
      }
    }
  }
  /** A picture of a unit for the build buttons. */
  icon(type: UnitType, owner: number): string {
    const c = document.createElement('canvas'); c.width = 56; c.height = 56; const g = c.getContext('2d')!;
    this.drawUnit(g, { id: 0, owner, type, dir: 1, moving: false } as Ent, 28, 48);
    return c.toDataURL();
  }
  private drawUnit(g: CanvasRenderingContext2D, e: Ent, x: number, y: number): void {
    const { sprites } = this.assets, colour = this.w.players[e.owner]?.colour ?? '#86767a';
    const prop = (name: string, lift: number, scale = 1) => { const s = sprites[name]; if (s) g.drawImage(s.image, Math.round(x - (s.w * scale) / 2), Math.round(y - s.h * scale + lift), s.w * scale, s.h * scale); };
    if (e.type === 'cart') {
      drawCharacter(g, this.assets.chars, x - 6, y - 4, { variant: 12, dir: e.dir, moving: e.moving, phase: e.moving ? this.time * 9 + e.id : 0 });
      prop('cart', 6, 0.55);
      if (e.load) { g.fillStyle = e.loadKind === 'gold' ? '#ffd96a' : '#8a5a34'; g.fillRect(x - 5, y - 16, 10, 5); g.fillStyle = '#261a28'; g.fillRect(x - 5, y - 11, 10, 1); }
      g.fillStyle = colour; g.fillRect(x + 8, y - 22, 5, 4); g.fillStyle = '#261a28'; g.fillRect(x + 7, y - 22, 1, 12);
    } else if (e.type === 'ram') { prop(e.dir >= 2 && e.dir <= 5 ? 'battering_ram_x' : 'battering_ram_y', 10, 0.8); g.fillStyle = colour; g.fillRect(x - 3, y - 34, 7, 5); }
    else if (e.type === 'cannon') { prop(e.dir >= 2 && e.dir <= 5 ? 'cannon_ne' : 'cannon_sw', 4); g.fillStyle = colour; g.fillRect(x - 3, y - 26, 6, 4); }
    else {
      drawCharacter(g, this.assets.chars, x, y, this.pose(e));
      const kit = UNITS[e.type as UnitType]?.gear ?? '', sd = e.dir >= 5 ? -1 : 1, up = kit.includes('m') ? 12 : 0, r = (dx: number, dy: number, w2: number, h2: number, c: string) => { g.fillStyle = c; g.fillRect(x + (sd < 0 ? -dx - w2 + 1 : dx), y + dy - up, w2, h2); };
      if (kit.includes('p')) r(-4, -21, 8, 2, colour); // peasant troops: a sash in the side's colour
      switch (e.type) { // what marks each power's own troops out at a glance
        case 'guard': r(-4, -38, 9, 3, '#ffd96a'); r(0, -43, 1, 5, '#dc5a34'); r(-1, -44, 3, 2, '#dc5a34'); r(-6, -29, 12, 2, '#ffd96a'); r(-8, -28, 2, 13, '#8c2426'); break; // gilt helm and plume, gold pauldrons, red cape
        case 'bowman': r(-8, -30, 3, 10, '#5a3d2c'); r(-8, -33, 1, 3, '#f4efe2'); r(-6, -34, 1, 4, '#f4efe2'); r(-4, -38, 9, 2, '#ffd96a'); r(9, -34, 2, 2, '#ffd96a'); r(9, -18, 2, 2, '#ffd96a'); break; // quiver, gold band, gold-tipped bow
        case 'mercenary': r(-7, -37, 15, 2, '#1a1420'); r(-4, -41, 9, 4, '#261a28'); r(-4, -38, 9, 1, '#c9a03a'); r(10, -49, 4, 7, '#a8958c'); r(10, -49, 4, 1, '#d9d6cc'); break; // wide black hat, halberd blade on the spear
        case 'musketeer': r(-6, -37, 13, 2, '#1a1420'); r(-3, -41, 7, 4, '#261a28'); r(-2, -25, 17, 2, '#3d2a26'); r(9, -26, 7, 1, '#a8958c'); if (e.cd > 50) { r(15, -29, 5, 6, 'rgba(255,217,106,.9)'); r(18, -33, 7, 8, 'rgba(217,214,204,.6)'); } break; // black hat, long gun, smoke when it fires
        case 'skirmisher': r(-6, -30, 13, 3, '#4a6238'); r(-7, -27, 2, 9, '#4a6238'); r(-3, -44, 2, 2, '#5f8f3a'); r(2, -43, 2, 2, '#5f8f3a'); break; // green cloak, leaves in the hat
        case 'ironrider': g.fillStyle = '#7d7580'; g.fillRect(x - 13, y - 15, 26, 6); g.fillStyle = '#ffd96a'; g.fillRect(x - 13, y - 15, 26, 1); g.fillRect(x - 13, y - 10, 26, 1); r(-4, -38, 9, 3, '#ffd96a'); r(10, -49, 7, 4, colour); break; // barded horse, gilt helm, pennant on the lance
        case 'zealot': r(7, -31, 1, 15, '#d9d6cc'); r(-8, -31, 1, 15, '#d9d6cc'); r(-4, -37, 9, 2, '#b8352a'); r(4, -36, 4, 1, '#b8352a'); r(-4, -22, 9, 2, '#f4efe2'); break; // two blades, red headband, white sash
      }
    }
  }

  render(selected: Set<number>, ghost: { type: BuildingType; x: number; y: number; ok: boolean; look: number; faction?: Faction } | null, box: { x0: number; y0: number; x1: number; y1: number } | null, me: number): void {
    const { g, w, canvas } = this, z = this.zoom, H = w.h;
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = z < 1 || z % 1 !== 0; g.imageSmoothingQuality = 'medium'; // crisp pixels at whole zooms, smooth scaling in between
    g.imageSmoothingEnabled = z < 1 || z % 1 !== 0; g.fillStyle = '#0d0a14'; g.fillRect(0, 0, canvas.width, canvas.height);
    g.setTransform(z, 0, 0, z, -Math.round(this.camX * z), -Math.round(this.camY * z)); g.imageSmoothingEnabled = z < 1 || z % 1 !== 0;
    // Tiles on screen: the four corners of the view, in tile coordinates
    const c0 = this.toTile(0, 0), c1 = this.toTile(canvas.width, 0), c2 = this.toTile(0, canvas.height), c3 = this.toTile(canvas.width, canvas.height);
    const x0 = Math.max(0, Math.floor(c0.x) - 1), x1 = Math.min(w.w - 1, Math.ceil(c3.x) + 3), y0 = Math.max(0, Math.floor(c1.y) - 1), y1 = Math.min(H - 1, Math.ceil(c2.y) + 3);
    const onScreen = (x: number, y: number, pad = 2) => { const s = x + y, d = x - y; return s >= c0.x + c0.y - pad && s <= c3.x + c3.y + pad * 3 && d >= c2.x - c2.y - pad && d <= c1.x - c1.y + pad; };
    for (let a = Math.floor(x0 / CHUNK); a <= Math.floor(x1 / CHUNK); a++) for (let b = Math.floor(y0 / CHUNK); b <= Math.floor(y1 / CHUNK); b++) {
      if (!onScreen(a * CHUNK + CHUNK / 2, b * CHUNK + CHUNK / 2, CHUNK)) continue;
      g.drawImage(this.chunk(a, b), (a * CHUNK - (b * CHUNK + CHUNK)) * (TW / 2), (a * CHUNK + b * CHUNK) * (TH / 2));
    }
    // Scorched ground where buildings fell
    for (let i = this.scars.length - 1; i >= 0; i--) {
      const sc = this.scars[i], age = this.time - sc.at; if (age > 120) { this.scars.splice(i, 1); continue; }
      const p = this.px(sc.x, sc.y); g.fillStyle = `rgba(30,22,26,${0.55 * (1 - age / 120)})`; g.beginPath(); g.ellipse(p.x, p.y, sc.r * 22, sc.r * 11, 0, 0, 6.283); g.fill();
      g.fillStyle = `rgba(90,80,84,${0.8 * (1 - age / 120)})`; for (let k = 0; k < 9; k++) g.fillRect(p.x + (hash2(k, i) - 0.5) * sc.r * 36, p.y + (hash2(i, k) - 0.5) * sc.r * 18, 5, 3);
    }
    // Rings under what is selected, and the footprint of what is being placed
    for (const id of selected) {
      const e = w.byId.get(id); if (!e) continue;
      g.strokeStyle = e.owner === me ? '#b8f26a' : '#ffd96a'; g.lineWidth = 1.5;
      if (e.kind === UNIT) { const p = this.px(e.x, e.y); g.beginPath(); g.ellipse(p.x, p.y, 11, 5.5, 0, 0, 6.283); g.stroke(); }
      else { const pts = [[0, 0], [e.w, 0], [e.w, e.h], [0, e.h]].map(([dx, dy]) => this.px(e.x + dx, e.y + dy)); g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.stroke(); if (e.rally) { const r = this.px(e.rally.x, e.rally.y), f = this.px(cx(e), cy(e)); g.setLineDash([4, 4]); g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(r.x, r.y); g.stroke(); g.setLineDash([]); g.fillStyle = '#b8f26a'; g.fillRect(r.x - 1, r.y - 14, 2, 14); g.fillRect(r.x + 1, r.y - 14, 8, 6); } }
    }
    if (ghost) { const [gw, gh] = BUILDINGS[ghost.type].size, pts = [[0, 0], [gw, 0], [gw, gh], [0, gh]].map(([dx, dy]) => this.px(ghost.x + dx, ghost.y + dy)); g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fillStyle = ghost.ok ? 'rgba(143,181,82,.55)' : 'rgba(220,90,52,.55)'; g.fill(); }

    // Everything that stands up, back to front
    const draws: Array<{ key: number; draw: () => void }> = [];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const i = x * H + y;
      if (w.tiles[i] !== FOREST || (this.fogOn && !this.explored[i]) || !onScreen(x, y)) continue;
      const s = this.assets.sprites[TREES[Math.floor(hash2(x * 3, y * 7) * TREES.length)]], p = this.px(x + 0.5, y + 0.5), small = w.wood[i] < 120 ? 0.7 : 0.85 + hash2(y, x) * 0.25;
      if (s) draws.push({ key: x + y + 1, draw: () => g.drawImage(s.image, Math.round(p.x - (s.w * small) / 2), Math.round(p.y - s.h * small + 6), s.w * small, s.h * small) });
    }
    for (const e of w.ents) {
      if (!onScreen(cx(e), cy(e), 8)) continue;
      const friend = e.owner > 0 && w.players[e.owner].team === this.team;
      if (!friend && !this.canSee(e)) continue;
      if (e.kind === UNIT) { const p = this.px(e.x, e.y); draws.push({ key: this.depth(e.x, e.y), draw: () => { this.drawUnit(g, e, Math.round(p.x), Math.round(p.y)); if (selected.has(e.id) || w.tick - e.hitAt < 60) this.bar(p.x, p.y - (e.type === 'cavalry' ? 50 : 40), 18, e.hp / e.maxHp); } }); }
      else if (e.kind === BUILDING) {
        const d = BUILDINGS[e.type as BuildingType], s = this.assets.sprites[spriteOf(e.type as BuildingType, e.look, w.players[e.owner].faction, e.level)] ?? this.assets.sprites[d.sprite], sc = d.scale ?? 1, colour = w.players[e.owner].colour;
        draws.push({ key: e.x + e.w + e.y + e.h - 1, draw: () => {
          const plain = e.type === 'wall' || e.type === 'gate';
          if (plain) this.block(g, e.x, e.y, e.type === 'gate', colour, e.build ? 0.55 : 1);
          else if (s) { const o = this.px(e.x + (e.w - s.fw * sc) / 2, e.y + (e.h - s.fh * sc) / 2); g.globalAlpha = e.build ? 0.55 : 1; g.drawImage(s.image, Math.round(o.x + s.ax * sc), Math.round(o.y + s.ay * sc), s.w * sc, s.h * sc); g.globalAlpha = 1; }
          const f = this.px(e.x + e.w + 0.2, e.y + e.h + 0.2);
          if (!plain) { g.fillStyle = '#261a28'; g.fillRect(f.x, f.y - 30, 2, 30); g.fillStyle = colour; g.fillRect(f.x + 2, f.y - 30, 12, 8); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(f.x + 2, f.y - 24, 12, 2); }
          const top = this.px(e.x + e.w / 2, e.y + e.h / 2);
          for (let k = 1; k < e.level; k++) { g.fillStyle = '#261a28'; g.fillRect(f.x + 1 + k * 7 - 7, f.y - 40, 6, 6); g.fillStyle = '#ffd96a'; g.fillRect(f.x + 2 + k * 7 - 7, f.y - 39, 4, 4); }
          if (e.upgrade) this.bar(top.x, top.y - 28, 40, 1 - e.upgrade / upgradeTime(e.type as BuildingType, e.level), '#ffd96a');
          if (e.build) this.bar(top.x, top.y - 20, 40, 1 - e.build / d.time, '#ffd96a'); else if (selected.has(e.id) || e.hp < e.maxHp) this.bar(top.x, top.y - Math.min(110, s ? s.h * sc * 0.55 : 30), 44, e.hp / e.maxHp);
          if (e.queue.length && e.owner === me) this.bar(top.x, top.y - 12, 40, 1 - e.queue[0].left / UNITS[e.queue[0].type].time, '#6fb4dc');
          if (w.tick - e.hitAt < 30 && e.hp < e.maxHp * 0.5) { g.fillStyle = `rgba(255,${120 + Math.floor(hash2(w.tick, e.id) * 100)},40,.9)`; g.fillRect(top.x - 6 + hash2(e.id, w.tick) * 12, top.y - 40 - hash2(w.tick, 3) * 20, 4, 6); }
        } });
      } else if (e.kind === MINE) { const p = this.px(e.x + 1, e.y + 1); draws.push({ key: e.x + e.y + 3, draw: () => { g.fillStyle = '#5c5560'; g.fillRect(p.x - 22, p.y - 16, 44, 22); g.fillStyle = '#7d7580'; g.fillRect(p.x - 18, p.y - 26, 34, 14); g.fillStyle = '#261a28'; g.fillRect(p.x - 7, p.y - 10, 14, 16); g.fillStyle = '#ffd96a'; for (let k = 0; k < 6; k++) g.fillRect(p.x - 18 + hash2(e.id, k) * 34, p.y - 24 + hash2(k, e.id) * 22, 4, 3); g.fillStyle = '#c9a03a'; g.fillRect(p.x - 4, p.y + 2, 8, 3); } }); }
      else if (e.kind === RUIN) { const p = this.px(cx(e), cy(e)); draws.push({ key: e.x + e.y, draw: () => { // what is left of a bridge: stumps of its piles, and how far the carts have got with a new one
        for (let k = 0; k < 6; k++) { const q = this.px(e.x + 0.3 + hash2(k, e.id) * (e.w - 0.6), e.y + 0.3 + hash2(e.id, k) * (e.h - 0.6)); g.fillStyle = '#3a2818'; g.fillRect(q.x - 2, q.y - 7 - hash2(k, 3) * 5, 4, 9); g.fillStyle = 'rgba(244,239,226,.35)'; g.fillRect(q.x - 4, q.y + 2, 8, 1); }
        if (e.amount) this.bar(p.x, p.y - 14, 44, e.amount / REBUILD_TICKS, '#ffd96a'); } }); }
      else if (e.kind === SPAN && (selected.has(e.id) || e.hp < e.maxHp)) { const p = this.px(cx(e), cy(e)); draws.push({ key: 1e6, draw: () => this.bar(p.x, p.y - 10, 40, e.hp / e.maxHp) }); }
    }
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i], age = this.time - b.at; if (age > 14) { this.bodies.splice(i, 1); continue; }
      if (!onScreen(b.x, b.y) || (this.fogOn && !this.visible[Math.floor(b.x) * H + Math.floor(b.y)])) continue;
      const p = this.px(b.x, b.y), fake = { id: i, owner: b.owner, type: b.type, dir: b.dir, moving: false } as Ent;
      draws.push({ key: b.x + b.y - 0.3, draw: () => { g.globalAlpha = age > 10 ? 1 - (age - 10) / 4 : 1; g.fillStyle = 'rgba(140,36,38,.5)'; g.beginPath(); g.ellipse(p.x, p.y, 9, 4, 0, 0, 6.283); g.fill(); drawCharacter(g, this.assets.chars, Math.round(p.x), Math.round(p.y), { ...this.pose(fake), mount: undefined, fall: Math.min(1, age * 4), noShadow: true }); g.globalAlpha = 1; } });
    }
    for (const k of this.walkers) {
      if (!onScreen(k.x, k.y) || (this.fogOn && !this.visible[Math.floor(k.x) * H + Math.floor(k.y)])) continue;
      const p = this.px(k.x, k.y), c = k.who;
      draws.push({ key: this.depth(k.x, k.y), draw: () => { const look = lookOf(this.assets.chars, c); drawCharacter(g, this.assets.chars, Math.round(p.x), Math.round(p.y), { variant: c.variant, dir: c.dir, moving: c.moving, phase: c.phase, sheet: look.sheet }); drawHair(g, Math.round(p.x), Math.round(p.y), look, c.dir); drawWork(g, Math.round(p.x), Math.round(p.y), c); } });
    }
    if (ghost) { const d = BUILDINGS[ghost.type], s = this.assets.sprites[spriteOf(ghost.type, ghost.look, ghost.faction)], sc = d.scale ?? 1; if (ghost.type === 'wall' || ghost.type === 'gate') draws.push({ key: ghost.x + ghost.y + 1, draw: () => this.block(g, ghost.x, ghost.y, ghost.type === 'gate', '#b8f26a', 0.6) }); else if (s) draws.push({ key: ghost.x + d.size[0] + ghost.y + d.size[1] - 1, draw: () => { const o = this.px(ghost.x + (d.size[0] - s.fw * sc) / 2, ghost.y + (d.size[1] - s.fh * sc) / 2); g.globalAlpha = 0.6; g.drawImage(s.image, Math.round(o.x + s.ax * sc), Math.round(o.y + s.ay * sc), s.w * sc, s.h * sc); g.globalAlpha = 1; } }); }
    draws.sort((a, b) => a.key - b.key);
    for (const d of draws) d.draw();
    // Arrows, shot and dust
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const f = this.effects[i]; f.t += 1 / 60;
      if (f.t >= f.life) { if (f.k === 'shot' && f.big) this.effects.push({ ...f, k: 'boom', t: 0, life: 0.35 }); this.effects.splice(i, 1); continue; }
      const k = f.t / f.life, a = this.px(f.x0, f.y0), b = this.px(f.x1, f.y1);
      if (f.k === 'shot') { const x = a.x + (b.x - a.x) * k, y = a.y - 22 + (b.y - a.y) * k - Math.sin(k * Math.PI) * (f.big ? 46 : 16); g.fillStyle = f.big ? '#261a28' : '#f4efe2'; g.fillRect(x - (f.big ? 2 : 1), y - (f.big ? 2 : 0), f.big ? 5 : 4, f.big ? 5 : 1); }
      else if (f.k === 'ping') { g.strokeStyle = `rgba(184,242,106,${1 - k})`; g.lineWidth = 2; g.beginPath(); g.ellipse(a.x, a.y, 14 - k * 10, 7 - k * 5, 0, 0, 6.283); g.stroke(); }
      else if (f.k === 'boom') { g.fillStyle = `rgba(255,${180 - k * 120},60,${1 - k})`; g.beginPath(); g.ellipse(b.x, b.y - 6, 8 + k * 26, 5 + k * 14, 0, 0, 6.283); g.fill(); }
      else { g.fillStyle = `rgba(90,80,90,${0.7 * (1 - k)})`; g.beginPath(); g.ellipse(a.x, a.y - 8 - k * 14, (f.big ? 26 : 8) + k * 14, (f.big ? 16 : 6) + k * 8, 0, 0, 6.283); g.fill(); }
    }
    // Fog over the lot
    if (this.fogOn) for (const dim of [true, false]) {
      g.beginPath();
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const i = x * H + y; if (this.visible[i] || (this.explored[i] === 1) !== dim) continue;
        const cx0 = (x - y) * (TW / 2), cy0 = (x + y) * (TH / 2);
        g.moveTo(cx0, cy0 - 1); g.lineTo(cx0 + TW / 2 + 2, cy0 + TH / 2); g.lineTo(cx0, cy0 + TH + 1); g.lineTo(cx0 - TW / 2 - 2, cy0 + TH / 2); g.closePath();
      }
      g.fillStyle = dim ? 'rgba(13,10,20,.5)' : '#0d0a14'; g.fill('nonzero');
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (box) { g.strokeStyle = '#b8f26a'; g.lineWidth = 1; g.fillStyle = 'rgba(184,242,106,.12)'; const bx = Math.min(box.x0, box.x1), by = Math.min(box.y0, box.y1), bw = Math.abs(box.x1 - box.x0), bh = Math.abs(box.y1 - box.y0); g.fillRect(bx, by, bw, bh); g.strokeRect(bx + 0.5, by + 0.5, bw, bh); }
  }
  private bar(x: number, y: number, width: number, share: number, colour?: string): void {
    const g = this.g; g.fillStyle = '#261a28'; g.fillRect(Math.round(x - width / 2) - 1, Math.round(y) - 1, width + 2, 5);
    g.fillStyle = colour ?? (share > 0.6 ? '#8fb552' : share > 0.3 ? '#ffd96a' : '#dc5a34'); g.fillRect(Math.round(x - width / 2), Math.round(y), Math.max(0, Math.round(width * Math.min(1, share))), 3);
  }

  /** The little map: the same diamond as the battlefield, with a dot for everything the team can see. */
  drawMini(canvas: HTMLCanvasElement, me: number): void {
    const g = canvas.getContext('2d')!, W = canvas.width, Hh = canvas.height, { w } = this, n = w.w, s = W / (2 * n);
    if (!this.mini || this.mini.width !== W) this.mini = g.createImageData(W, Hh);
    const d = this.mini.data;
    const colours: Record<number, [number, number, number]> = { 0: [104, 138, 58], [WATER]: [58, 115, 134], [FOREST]: [52, 86, 40], [ROCK]: [125, 117, 128], [BRIDGE]: [138, 98, 56], [DIRT]: [131, 108, 75] };
    for (let my = 0; my < Hh; my++) for (let mx = 0; mx < W; mx++) {
      const u = (mx - W / 2) / s, v = (my * 2) / s, x = Math.floor((u + v) / 2), y = Math.floor((v - u) / 2), o = (my * W + mx) * 4;
      if (x < 0 || y < 0 || x >= n || y >= n) { d[o + 3] = 0; continue; }
      const i = x * n + y, c = colours[w.tiles[i]] ?? colours[0], f = !this.fogOn || this.visible[i] ? 1 : this.explored[i] ? 0.55 : 0.08;
      d[o] = c[0] * f; d[o + 1] = c[1] * f; d[o + 2] = c[2] * f; d[o + 3] = 255;
    }
    g.putImageData(this.mini, 0, 0);
    for (const e of w.ents) {
      if (e.kind === SPAN || e.kind === RUIN) continue;
      const friend = e.owner > 0 && w.players[e.owner].team === this.team;
      if (!friend && !this.canSee(e)) continue;
      const x = cx(e), y = cy(e), size = e.kind === UNIT ? 2 : e.kind === MINE ? 3 : 4;
      g.fillStyle = e.kind === MINE ? '#ffd96a' : e.owner === me ? '#ffffff' : w.players[e.owner].colour;
      g.fillRect(W / 2 + (x - y) * s - size / 2, ((x + y) * s) / 2 - size / 2, size, size);
    }
    const a = this.toTile(0, 0), b = this.toTile(this.canvas.width, 0), c = this.toTile(this.canvas.width, this.canvas.height), e2 = this.toTile(0, this.canvas.height);
    g.strokeStyle = '#f4efe2'; g.lineWidth = 1; g.beginPath();
    [a, b, c, e2].forEach((p, i) => { const X = W / 2 + (p.x - p.y) * s, Y = ((p.x + p.y) * s) / 2; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.closePath(); g.stroke();
  }
  /** Where on the battlefield a click on the little map points. */
  miniToTile(canvas: HTMLCanvasElement, mx: number, my: number): { x: number; y: number } { const s = canvas.width / (2 * this.w.w), u = (mx - canvas.width / 2) / s, v = (my * 2) / s; return { x: (u + v) / 2, y: (v - u) / 2 }; }
}
