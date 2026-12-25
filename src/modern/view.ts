// Draws the modern battle: ground, things on it, the fog of war, shots and weather. It only reads the world.
import { tintReds } from '../engine/tint';
import { BUILDINGS, NUKE_RADIUS, rankOf, type BuildingId } from './data';
import { G, O } from './maps';
import { bdef, centre, defOf, enemies, type Ent, type Event, type World } from './sim';

const BASE = `${import.meta.env.BASE_URL}assets/`;
const HALF_W = 32, HALF_H = 16, CHUNK = 8, GR = 2;   // ground is painted in squares of 8 x 8 tiles, at twice the screen's dots
const GTEX: Record<number, string> = { [G.GRASS]: 'g_grass', [G.WATER]: 'g_water', [G.DIRT]: 'g_dirt', [G.SAND]: 'g_sand', [G.SNOW]: 'g_snow', [G.ROAD]: 'g_road', [G.BRIDGE]: 'g_bridge' };
/** Which ground lies over which where two kinds meet: water lowest, then sand, earth, snow, grass; roads and bridges on top. */
const GORDER = [G.WATER, G.SAND, G.DIRT, G.SNOW, G.GRASS, G.ROAD, G.BRIDGE];
const MINI: Record<number, string> = { [G.GRASS]: '#62843f', [G.WATER]: '#3e7696', [G.DIRT]: '#8c7654', [G.SAND]: '#c4b280', [G.SNOW]: '#e2e6e8', [G.ROAD]: '#626264', [G.BRIDGE]: '#aaa8a0' };
const SHOT: Record<string, string> = { small: '#ffe9a0', sniper: '#ffffff', ap: '#ffc35a', he: '#ff9d4a', missile: '#f4f4f4', aa: '#9fe0ff', flame: '#ff7a2a', shock: '#bfe6ff', sonic: '#c9b6ff', laser: '#ff4d6a' };
const hash = (x: number, y: number): number => { let n = (x * 374761393 + y * 668265263) | 0; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

interface Fx { k: 'line' | 'ring' | 'flash' | 'scar' | 'mark' | 'ping'; x: number; y: number; tx: number; ty: number; r: number; age: number; life: number; c: string; air: boolean; w?: string; /** For a missile in flight: when it left, how long it flies (ms), whether it is a big one. */ t0?: number; dur?: number; big?: boolean; high?: boolean; bomb?: boolean; up?: boolean; h?: number }
/** A puff of fire, smoke or a spark: a place on the map, a height above it, and how it drifts. */
interface Part { k: 'fire' | 'smoke' | 'spark' | 'flak'; x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; r0: number; r1: number; c?: string }
const LIFE: Record<string, number> = { small: 5, aa: 6, sniper: 9, ap: 6, he: 16, missile: 14, flame: 3, shock: 8, sonic: 14, laser: 4 };

/** Time of day and overcast laid over the picture in one wash (two washes laid one over the other give the same colour, at twice the cost). */
const SKY_WASH: Record<string, string> = (() => { const out: Record<string, string> = {}, time: Record<string, number[]> = { night: [14, 22, 60, 0.42], dusk: [190, 90, 30, 0.16] }, sky: Record<string, number[]> = { fog: [210, 216, 222, 0.26], cloudy: [70, 80, 95, 0.16] };
  for (const t of ['day', 'night', 'dusk', 'dawn']) for (const s of ['', 'fog', 'cloudy']) { const a = time[t === 'dawn' ? 'dusk' : t], b = sky[s]; if (!a && !b) continue; if (!a || !b) { const c = a ?? b; out[`${t}/${s}`] = `rgba(${c[0]},${c[1]},${c[2]},${c[3]})`; continue; } const al = b[3] + a[3] * (1 - b[3]), m = (i: number) => Math.round((b[i] * b[3] + a[i] * a[3] * (1 - b[3])) / al); out[`${t}/${s}`] = `rgba(${m(0)},${m(1)},${m(2)},${al.toFixed(3)})`; } return out; })();
/** The minimap's colours as whole pixels, so a large map is painted in one go. */
const MINI32: Record<string | number, number> = (() => { const to = (c: string) => { const v = parseInt(c.slice(1), 16); return (0xff000000 | ((v & 0xff) << 16) | (v & 0xff00) | (v >> 16)) >>> 0; }, out: Record<string | number, number> = { tree: to('#325830'), rock: to('#706c68'), house: to('#7c8694') }; for (const k of Object.keys(MINI)) out[k] = to(MINI[+k]); return out; })();
const FLAT: Record<number, string> = { [G.GRASS]: '#5d6b3c', [G.DIRT]: '#7a6548', [G.SAND]: '#b9a67c', [G.SNOW]: '#d9dee2', [G.ROAD]: '#4a4c50', [G.WATER]: '#2f5d86', [G.BRIDGE]: '#7c7468' };
export class View {
  ctx: CanvasRenderingContext2D; dpr = Math.min(2, window.devicePixelRatio || 1);
  camX = 0; camY = 0; zoom = 1; goalZoom = 1;
  explored: Uint8Array; visible: Uint8Array; frame = 0; fogOn = true;
  private images = new Map<string, HTMLImageElement>(); private tinted = new Map<string, HTMLImageElement | null>(); private chunks = new Map<number, HTMLCanvasElement>(); private chunkUsed = new Map<number, number>();
  private fx: Fx[] = []; private parts: Part[] = []; private drops: { x: number; y: number; v: number }[] = []; private miniBase: HTMLCanvasElement | null = null; private sizes: Record<string, number> = {}; private offx: Record<string, number> = {}; private anims: Record<string, { idle: number; walk: [number, number]; fire: [number, number] }> = {}; private turrets = new Set<string>(); private was = new Map<number, { px: number; py: number; cx: number; cy: number; t: number; walk: boolean }>(); private tickSeen = -1; private tickAt = 0; private lift: Record<string, number> = {}; private rises = new Set<string>(); /** Which numbered group each of the player's units is in, for the badge above it. */ groups = new Map<number, number>();

  constructor(public canvas: HTMLCanvasElement, public world: World, public me: number) {
    this.ctx = canvas.getContext('2d')!; this.explored = new Uint8Array(world.w * world.h); this.visible = new Uint8Array(world.w * world.h);
    this.zoom = this.goalZoom = this.dpr > 1.4 ? 1.5 : 1; this.resize();
    for (let i = 0; i < 140; i++) this.drops.push({ x: Math.random(), y: Math.random(), v: 0.6 + Math.random() * 0.6 });
    void fetch(`${BASE}modern/manifest.json`).then(r => r.json()).then((m: { units: Record<string, { size: number; oy: number; ox?: number; up?: boolean; rows?: number; turret?: boolean; anim?: { idle: number; walk: [number, number]; fire: [number, number] } }>; buildings: Record<string, { size: number }> }) => { for (const [k, v] of Object.entries(m.units)) { this.sizes[k] = v.size; this.lift[k] = v.oy; if (v.up) this.rises.add(k); if (v.ox !== undefined) this.offx[k] = v.ox; if (v.anim) this.anims[k] = v.anim; if (v.turret) this.turrets.add(k); } for (const [k, v] of Object.entries(m.buildings)) this.sizes[`b:${k}`] = v.size; });
  }
  /** How big a unit's picture is drawn, in game pixels (the file itself is twice that, for dense screens). */
  sizeOf(sprite: string): number { return this.sizes[sprite] ?? 0; }
  /** Draw with fewer or more dots per screen point: the picture keeps its size and place, only its fineness changes. */
  setScale(dpr: number): void { if (Math.abs(dpr - this.dpr) < 0.01) return; const k = dpr / this.dpr; this.dpr = dpr; this.zoom *= k; this.goalZoom *= k; this.resize(); }
  resize(): void { this.canvas.width = Math.round(window.innerWidth * this.dpr); this.canvas.height = Math.round(window.innerHeight * this.dpr); }
  /** The picture for a name, loading it on first use; null until it has arrived. */
  image(path: string): HTMLImageElement | null {
    let im = this.images.get(path); if (!im) { im = new Image(); im.src = `${BASE}${path}`; this.images.set(path, im); }
    return im.complete && im.naturalWidth ? im : null;
  }
  /** Fetches pictures ahead of need, all at once, reporting how many have arrived. A picture that fails is counted and skipped. */
  preload(paths: string[], progress: (done: number, total: number) => void): Promise<void> {
    const list = [...new Set(paths)]; let done = 0; progress(0, list.length);
    return Promise.all(list.map(path => new Promise<void>(ok => { const im = this.images.get(path) ?? new Image(), end = () => { progress(++done, list.length); ok(); }; if (im.complete && im.naturalWidth) { end(); return; } im.addEventListener('load', end, { once: true }); im.addEventListener('error', end, { once: true }); if (!this.images.has(path)) { im.src = `${BASE}${path}`; this.images.set(path, im); } }))).then(() => undefined);
  }
  /** The same picture with its red markings repainted in a side's colour. */
  sprite(path: string, colour: string): HTMLImageElement | null {
    const base = this.image(path); if (!base) return null;
    const key = `${path}|${colour}`, got = this.tinted.get(key); if (got) return got;
    if (got === undefined) { this.tinted.set(key, null); void tintReds(base, 0, 0, base.naturalWidth, base.naturalHeight, colour).then(im => this.tinted.set(key, im)); }
    return base;
  }
  toScreen(x: number, y: number): [number, number] { return [((x - y) * HALF_W - this.camX) * this.zoom, ((x + y) * HALF_H - this.camY) * this.zoom]; }
  toWorld(px: number, py: number): [number, number] { const ix = px * this.dpr / this.zoom + this.camX, iy = py * this.dpr / this.zoom + this.camY; return [(ix / HALF_W + iy / HALF_H) / 2, (iy / HALF_H - ix / HALF_W) / 2]; }
  private wrenchPath = new Path2D('M21.6 6.3l-3.4 3.4-3-.9-.9-3 3.4-3.4a6 6 0 0 0-7.3 7.8L2.9 17.7a2.4 2.4 0 0 0 3.4 3.4l7.5-7.5a6 6 0 0 0 7.8-7.3z');
  private wrench(x: number, y: number, size: number): void { const g = this.ctx, k = size / 24; g.save(); g.translate(x - size / 2, y - size / 2); g.scale(k, k); g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = '#1b1b1b'; g.stroke(this.wrenchPath); g.fillStyle = '#ffd84a'; g.fill(this.wrenchPath); g.restore(); }
  /** The middle of the screen never leaves the map, however the camera was pushed. */
  keepInside(): void { const w = this.world, hw = this.canvas.width / this.zoom / 2, hh = this.canvas.height / this.zoom / 2; this.camX = Math.max(-w.h * HALF_W, Math.min(w.w * HALF_W, this.camX + hw)) - hw; this.camY = Math.max(0, Math.min((w.w + w.h) * HALF_H, this.camY + hh)) - hh; }
  lookAt(x: number, y: number): void { this.camX = (x - y) * HALF_W - this.canvas.width / this.zoom / 2; this.camY = (x + y) * HALF_H - this.canvas.height / this.zoom / 2; }
  zoomAt(px: number, py: number, factor: number): void { const [wx, wy] = this.toWorld(px, py); this.goalZoom = Math.max(0.4 * this.dpr, Math.min(2.5 * this.dpr, this.goalZoom * factor)); this.anchor = { px, py, wx, wy }; }
  private anchor: { px: number; py: number; wx: number; wy: number } | null = null;

  private scratch: HTMLCanvasElement | null = null;
  /**
   * One square of ground, painted from seamless textures laid in world space. Each kind of ground is first laid down
   * tile for tile, so nothing shows through; then, from the lowest to the highest, each kind is laid again through
   * ragged soft-edged stamps a little larger than a tile, so that grass strays over the sand and the sand into the water.
   */
  /** How many pieces of ground may still be painted this frame: painting one is slow, so a scrolling camera gets them a few at a time. */
  private budget = 0; private wanted = 110; private until = 0; private patterns = new Map<string, CanvasPattern>();
  private pattern(g: CanvasRenderingContext2D, name: string): CanvasPattern { let p = this.patterns.get(name); if (!p) { p = g.createPattern(this.image(name)!, 'repeat')!; this.patterns.set(name, p); } return p; }
  private chunk(cx: number, cy: number, spare = false): HTMLCanvasElement | null {
    const key = cy * 1024 + cx, got = this.chunks.get(key); if (got) { if (!spare) this.chunkUsed.set(key, this.frame); return got; }
    if (this.budget <= 0 || performance.now() > this.until) return null; this.budget--;
    const w = this.world, f = w.field, names = [...Object.values(GTEX), 'g_big'].map(n => `modern/terrain/${n}.jpg`); let ready = true; for (const n of names) if (!this.image(n)) ready = false; const stamps = this.image('modern/terrain/g_stamps.png'); if (!ready || !stamps) return null;
    const CW = CHUNK * HALF_W * 2 * GR, CH = CHUNK * HALF_H * 2 * GR, c = document.createElement('canvas'); c.width = CW; c.height = CH; const g = c.getContext('2d')!;
    const sc = this.scratch ??= document.createElement('canvas'); if (sc.width !== CW) { sc.width = CW; sc.height = CH; } const sg = sc.getContext('2d')!;
    const kindAt = (x: number, y: number) => f.ground[Math.max(0, Math.min(w.h - 1, y)) * w.w + Math.max(0, Math.min(w.w - 1, x))];
    const px = (tx: number, ty: number): [number, number] => [((tx - ty) * HALF_W + CHUNK * HALF_W) * GR, (tx + ty) * HALF_H * GR];     // a tile's top corner in the chunk, tx and ty counted from the chunk's own corner
    const wash = (kind: number, big: boolean) => {   // fill what is on the scratch with the texture of this kind, in world space, and lay it on the chunk
      sg.globalCompositeOperation = 'source-in'; sg.save(); const k = 512 / 4, [ox, oy] = px(-cx * CHUNK, -cy * CHUNK);
      sg.setTransform(HALF_W * GR / k, HALF_H * GR / k, -HALF_W * GR / k, HALF_H * GR / k, ox, oy); sg.fillStyle = this.pattern(sg, `modern/terrain/${GTEX[kind]}.jpg`);
      const x0 = (cx * CHUNK - 2) * k, y0 = (cy * CHUNK - 2) * k; sg.fillRect(x0, y0, (CHUNK + 4) * k, (CHUNK + 4) * k); sg.restore(); sg.globalCompositeOperation = 'source-over'; g.drawImage(sc, 0, 0); void big;
    };
    for (const pass of [0, 1]) for (const kind of GORDER) {
      sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, CW, CH); let any = false;
      for (let ty = -2; ty < CHUNK + 2; ty++) for (let tx = -2; tx < CHUNK + 2; tx++) {
        const x = cx * CHUNK + tx, y = cy * CHUNK + ty; if (x < 0 || y < 0 || x >= w.w || y >= w.h || f.ground[y * w.w + x] !== kind) continue; const [sx, sy] = px(tx, ty); any = true;
        if (pass === 0) { sg.fillStyle = '#fff'; sg.beginPath(); sg.moveTo(sx, sy - 1); sg.lineTo(sx + HALF_W * GR + 1, sy + HALF_H * GR); sg.lineTo(sx, sy + HALF_H * 2 * GR + 1); sg.lineTo(sx - HALF_W * GR - 1, sy + HALF_H * GR); sg.fill(); }
        else if (kind === G.ROAD || kind === G.BRIDGE) { const gw = 1.12; sg.fillStyle = '#fff'; sg.beginPath(); const mx = sx, my = sy + HALF_H * GR; sg.moveTo(mx, my - HALF_H * GR * gw); sg.lineTo(mx + HALF_W * GR * gw, my); sg.lineTo(mx, my + HALF_H * GR * gw); sg.lineTo(mx - HALF_W * GR * gw, my); sg.fill(); }   // made things keep a straight edge
        else sg.drawImage(stamps, Math.floor(hash(x * 3 + 1, y * 5 + kind) * 8) * 256, 0, 256, 128, sx - 128, sy + HALF_H * GR - 64, 256, 128);
      }
      if (any) wash(kind, pass === 1);
    }
    // broad patches of light and shade over the whole map, so the eye does not catch the textures repeating; then a pale line of surf along the shore
    sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, CW, CH); sg.drawImage(c, 0, 0); sg.globalCompositeOperation = 'source-in'; sg.save(); const kb = 512 / 32, [bx, by] = px(-cx * CHUNK, -cy * CHUNK); sg.setTransform(HALF_W * GR / kb, HALF_H * GR / kb, -HALF_W * GR / kb, HALF_H * GR / kb, bx, by); sg.fillStyle = this.pattern(sg, 'modern/terrain/g_big.jpg'); sg.fillRect((cx * CHUNK - 1) * kb, (cy * CHUNK - 1) * kb, (CHUNK + 2) * kb, (CHUNK + 2) * kb); sg.restore(); sg.globalCompositeOperation = 'source-over';
    g.save(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.5; g.drawImage(sc, 0, 0); g.restore();
    g.strokeStyle = 'rgba(236,246,246,.5)'; g.lineWidth = 3 * GR; g.lineCap = 'round'; g.beginPath();
    for (let ty = 0; ty < CHUNK; ty++) for (let tx = 0; tx < CHUNK; tx++) { const x = cx * CHUNK + tx, y = cy * CHUNK + ty; if (x >= w.w || y >= w.h || kindAt(x, y) !== G.WATER) continue; const [sx, sy] = px(tx, ty), R = HALF_W * GR, D = HALF_H * GR, land = (k: number) => k !== G.WATER && k !== G.BRIDGE;
      if (land(kindAt(x, y - 1))) { g.moveTo(sx + 4, sy + 4); g.lineTo(sx + R - 4, sy + D - 2); } if (land(kindAt(x - 1, y))) { g.moveTo(sx - 4, sy + 4); g.lineTo(sx - R + 4, sy + D - 2); } if (land(kindAt(x + 1, y))) { g.moveTo(sx + R - 4, sy + D + 2); g.lineTo(sx + 4, sy + 2 * D - 4); } if (land(kindAt(x, y + 1))) { g.moveTo(sx - R + 4, sy + D + 2); g.lineTo(sx - 4, sy + 2 * D - 4); } }
    g.stroke();
    this.chunks.set(key, c); this.chunkUsed.set(key, this.frame);
    // A large map has thousands of these pictures; only those looked at lately are kept
    if (this.chunks.size > this.wanted) { const old = [...this.chunkUsed].filter(([, f]) => f < this.frame - 2).sort((a, b) => a[1] - b[1]).slice(0, 30); for (const [k] of old) { this.chunks.delete(k); this.chunkUsed.delete(k); } }
    return c;
  }

  see(): void {
    const w = this.world, team = w.players[this.me].team; this.visible.fill(0);
    for (const e of w.ents) {
      if (w.players[e.owner].team !== team) continue;
      const c = centre(e), r = e.b ? bdef(e).sight : defOf(w, e).sight + (e.fly ? 2 : 0), x0 = Math.max(0, Math.floor(c.x - r)), x1 = Math.min(w.w - 1, Math.ceil(c.x + r)), y0 = Math.max(0, Math.floor(c.y - r)), y1 = Math.min(w.h - 1, Math.ceil(c.y + r));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if ((x + 0.5 - c.x) ** 2 + (y + 0.5 - c.y) ** 2 <= r * r) { this.visible[y * w.w + x] = 1; this.explored[y * w.w + x] = 1; }
    }
  }
  shown(e: Ent): boolean { const w = this.world; if (w.players[e.owner].team === w.players[this.me].team) return true; if (e.hidden && !w.reveal) return false; if (!this.fogOn || w.reveal) return true; const c = centre(e), i = Math.floor(c.y) * w.w + Math.floor(c.x); return e.b ? !!this.explored[i] : !!this.visible[i]; }

  /** The flash where an order was given: green for a move, red for an attack. */
  ping(x: number, y: number, attack: boolean): void { this.fx.push({ k: 'ping', x, y, tx: 0, ty: 0, r: 1.3, age: 0, life: 22, c: attack ? '#ff4d4d' : '#5dff7a', air: false }); }
  private puff(k: Part['k'], x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, r0: number, r1: number, c?: string): void { if (this.parts.length < 900) this.parts.push({ k, x, y, z, vx, vy, vz, age: 0, life, r0, r1, c }); }
  /** An explosion: a bright core, flying sparks, and smoke that climbs and thins. */
  private blast(x: number, y: number, r: number, big: boolean): void {
    this.puff('fire', x, y, 8, 0, 0, 0.6, big ? 16 : 10, r * 9, r * 26);
    for (let i = 0; i < (big ? 5 : 2); i++) this.puff('fire', x + (Math.random() - 0.5) * r, y + (Math.random() - 0.5) * r, 6 + Math.random() * 10, 0, 0, 0.9, 9 + i * 3, r * 5, r * 14);
    for (let i = 0; i < Math.round(4 + r * 3); i++) { const a = Math.random() * 6.283, v = (0.03 + Math.random() * 0.07) * Math.min(2, r); this.puff('spark', x, y, 6, Math.cos(a) * v, Math.sin(a) * v, 2.5 + Math.random() * 3.5, 14 + Math.random() * 12, 2.2, 0.6); }
    for (let i = 0; i < Math.round(3 + r * 2); i++) this.puff('smoke', x + (Math.random() - 0.5) * r * 0.8, y + (Math.random() - 0.5) * r * 0.8, 6, (Math.random() - 0.5) * 0.01, (Math.random() - 0.5) * 0.01, 0.7 + Math.random() * 0.5, (big ? 70 : 40) + Math.random() * 30, r * 6, r * 20);
  }
  /** After a pause: missiles in the air carry on from where they were, not from where the clock says. */
  resume(ms: number): void { for (const e of this.fx) if (e.t0 !== undefined) e.t0 += ms; }
  take(events: Event[]): void {
    for (const ev of events) {
      if (ev.k === 'shot' && ev.flight) {   // a missile that really flies: leaves in a burst of smoke and is drawn all the way
        this.fx.push({ k: 'line', x: ev.x, y: ev.y, tx: ev.tx, ty: ev.ty, r: 0, age: 0, life: 9999, c: '#fff', air: ev.air, w: ev.w === 'aa' ? 'sam' : 'rocket', t0: performance.now(), dur: ev.flight * 50, big: ev.big, high: ev.high, bomb: ev.bomb });
        if (!ev.high) for (let i = 0; i < 6; i++) this.puff('smoke', ev.x + (Math.random() - 0.5) * 0.6, ev.y + (Math.random() - 0.5) * 0.6, 6 + i * 3, (Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.03, 0.5, 30 + i * 6, 5, 16); if (!ev.bomb) this.puff('fire', ev.x, ev.y, ev.high ? 56 : 16, 0, 0, 0.4, 8, 6, 16);
      }
      else if (ev.k === 'shot') {
        this.fx.push({ k: 'line', x: ev.x, y: ev.y, tx: ev.tx, ty: ev.ty, r: 0, age: 0, life: LIFE[ev.w] ?? 5, c: SHOT[ev.w] ?? '#fff', air: ev.air, w: ev.w, up: ev.up, h: ev.h });
        if (ev.w === 'shock') { for (let i = 0; i < 7; i++) { const a2 = Math.random() * 6.283; this.puff('spark', ev.tx, ev.ty, ev.up ? 50 : 10, Math.cos(a2) * 0.07, Math.sin(a2) * 0.07, 2 + Math.random() * 3, 10 + Math.random() * 8, 2, 0.5, '#cfeaff'); } this.puff('fire', ev.tx, ev.ty, ev.up ? 50 : 10, 0, 0, 0, 5, 5, 14, '#dff3ff'); continue; }
        if (ev.w === 'laser') { this.puff('fire', ev.tx, ev.ty, ev.up ? 50 : 10, 0, 0, 0, 4, 3, 8, '#ffb0c0'); continue; }
        if (ev.w === 'sonic') { this.fx.push({ k: 'ring', x: ev.tx, y: ev.ty, tx: 0, ty: 0, r: 3, age: 0, life: 22, c: '#c9b6ff', air: false }); continue; }
        const lift = ev.air ? 44 : 12, dx = ev.tx - ev.x, dy = ev.ty - ev.y, far = Math.hypot(dx, dy) || 1;
        if (ev.w === 'flame') for (let i = 0; i < 9; i++) { const sp = (0.5 + Math.random() * 0.5) * far / 12; this.puff('fire', ev.x, ev.y, lift, dx / far * sp + (Math.random() - 0.5) * 0.05, dy / far * sp + (Math.random() - 0.5) * 0.05, 0.2, 13 + i, 3, 11); }
        else this.puff('fire', ev.x + dx / far * 0.35, ev.y + dy / far * 0.35, lift, 0, 0, 0, ev.w === 'small' || ev.w === 'aa' ? 2 : 4, ev.w === 'small' || ev.w === 'aa' || ev.w === 'sniper' ? 4 : 9, 2, ev.w === 'aa' ? '#9fe8ff' : undefined);   // muzzle flash
        if (ev.w === 'ap' || ev.w === 'he') this.puff('smoke', ev.x + dx / far * 0.4, ev.y + dy / far * 0.4, lift, 0, 0, 0.5, 16, 4, 10);
      }
      else if (ev.k === 'boom') this.blast(ev.x, ev.y, ev.r, false);
      else if (ev.k === 'die') {
        if (!ev.b) { this.blast(ev.x, ev.y, 0.9, false); this.fx.push({ k: 'scar', x: ev.x, y: ev.y, tx: 0, ty: 0, r: 0.5, age: 0, life: 900, c: '#000', air: false }); }
        else {   // a building goes up in several blasts, a tall column of smoke, and leaves the ground burnt black for a while
          const r = ev.s / 2; for (let i = 0; i < 2 + Math.round(ev.s); i++) this.blast(ev.x + (Math.random() - 0.5) * ev.s * 0.8, ev.y + (Math.random() - 0.5) * ev.s * 0.8, 1.4 + r * 0.5, true);
          for (let i = 0; i < 22; i++) this.puff('smoke', ev.x + (Math.random() - 0.5) * r, ev.y + (Math.random() - 0.5) * r, 10 + i * 7, (Math.random() - 0.5) * 0.012, (Math.random() - 0.5) * 0.012, 1.1 + Math.random() * 0.6, 130 + i * 9, 14 + r * 4, 40 + r * 8);
          this.fx.push({ k: 'scar', x: ev.x, y: ev.y, tx: 0, ty: 0, r: r * 1.5, age: 0, life: 2400, c: '#000', air: false });
        }
      }
      else if (ev.k === 'razed') { this.fx.push({ k: 'ring', x: ev.x, y: ev.y, tx: 0, ty: 0, r: 0.8, age: 0, life: 16, c: '#c9b48a', air: false }); this.fx.push({ k: 'scar', x: ev.x, y: ev.y, tx: 0, ty: 0, r: 0.45, age: 0, life: 600, c: '#000', air: false }); this.miniBase = null; }
      else if (ev.k === 'promoted') { this.fx.push({ k: 'ring', x: ev.x, y: ev.y, tx: 0, ty: 0, r: 0.8, age: 0, life: 26, c: '#ffd84a', air: false }); for (let i = 0; i < 6; i++) this.puff('spark', ev.x, ev.y, 10, (Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.05, 3 + Math.random() * 2, 18, 2, 0.6); }
      else if (ev.k === 'intercept') this.fx.push({ k: 'ring', x: ev.x, y: ev.y, tx: 0, ty: 0, r: 0.9, age: 0, life: 12, c: '#9fe0ff', air: false });
      else if (ev.k === 'drop') this.fx.push({ k: 'ring', x: ev.x, y: ev.y, tx: 0, ty: 0, r: 0.7, age: 0, life: 22, c: '#ffffff', air: false });
      else if (ev.k === 'incoming') this.fx.push({ k: 'mark', x: ev.x, y: ev.y, tx: 0, ty: 0, r: ev.r, age: 0, life: 60, c: '#ff4d4d', air: false });
      else if (ev.k === 'terrain') { this.chunks.clear(); this.chunkUsed.clear(); this.miniBase = null; }
      else if (ev.k === 'nuke') { for (let i = 0; i < 5; i++) this.blast(ev.x + (Math.random() - 0.5) * 4, ev.y + (Math.random() - 0.5) * 4, 3.5, true); for (let i = 0; i < 26; i++) this.puff('smoke', ev.x + (Math.random() - 0.5) * 2, ev.y + (Math.random() - 0.5) * 2, 20 + i * 9, (Math.random() - 0.5) * 0.02 * (i > 18 ? 6 : 1), (Math.random() - 0.5) * 0.02 * (i > 18 ? 6 : 1), 1.6, 150 + i * 3, 26, 60 + (i > 18 ? 40 : 0)); this.fx.push({ k: 'flash', x: ev.x, y: ev.y, tx: 0, ty: 0, r: 0, age: 0, life: 50, c: '#fff', air: false }); this.fx.push({ k: 'ring', x: ev.x, y: ev.y, tx: 0, ty: 0, r: NUKE_RADIUS, age: 0, life: 70, c: '#ffe08a', air: false }); this.fx.push({ k: 'scar', x: ev.x, y: ev.y, tx: 0, ty: 0, r: NUKE_RADIUS * 0.8, age: 0, life: 4000, c: '#000', air: false }); }
    }
  }

  draw(selected: Set<number>, ghost: { type: BuildingId; x: number; y: number; ok: boolean } | null, box: { x0: number; y0: number; x1: number; y1: number } | null): void {
    const g = this.ctx, w = this.world, f = w.field, W = this.canvas.width, H = this.canvas.height; this.frame++;
    if (Math.abs(this.goalZoom - this.zoom) > 0.001) { this.zoom += (this.goalZoom - this.zoom) * 0.25; if (this.anchor) { const a = this.anchor; this.camX = (a.wx - a.wy) * HALF_W - a.px * this.dpr / this.zoom; this.camY = (a.wx + a.wy) * HALF_H - a.py * this.dpr / this.zoom; } } else this.anchor = null;
    this.keepInside();
    if (this.frame % 4 === 1) this.see();
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0c0f14'; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'low';   // the finer setting costs half the frame rate for a difference hard to see
    const z = this.zoom, corners = [this.toWorld(0, 0), this.toWorld(window.innerWidth, 0), this.toWorld(0, window.innerHeight), this.toWorld(window.innerWidth, window.innerHeight)];
    const x0 = Math.max(0, Math.floor(Math.min(...corners.map(c => c[0])) - 2)), x1 = Math.min(w.w - 1, Math.ceil(Math.max(...corners.map(c => c[0])) + 2)), y0 = Math.max(0, Math.floor(Math.min(...corners.map(c => c[1])) - 2)), y1 = Math.min(w.h - 1, Math.ceil(Math.max(...corners.map(c => c[1])) + 2));
    const onScreen = (sx: number, sy: number, m: number) => sx > -m && sy > -m && sx < W + m && sy < H + m;

    this.budget = this.chunks.size < 4 ? 99 : 3; this.until = performance.now() + (this.chunks.size < 4 ? 1e6 : 5); let seen = 0, missing = 0;   // after the first piece of a frame, more are painted only while under five milliseconds have gone
    for (let cy = Math.floor(y0 / CHUNK); cy <= Math.floor(y1 / CHUNK); cy++) for (let cx = Math.floor(x0 / CHUNK); cx <= Math.floor(x1 / CHUNK); cx++) {
      const [sx, sy] = this.toScreen(cx * CHUNK, cy * CHUNK), left = sx - CHUNK * HALF_W * z; if (left > W || sy > H || left + CHUNK * HALF_W * 2 * z < 0 || sy + CHUNK * HALF_H * 2 * z < 0) continue;
      seen++; const c = this.chunk(cx, cy); if (c) g.drawImage(c, Math.floor(left), Math.floor(sy), Math.ceil(c.width / GR * z) + 1, Math.ceil(c.height / GR * z) + 1);
      else { missing++; const mx = Math.min(w.w - 1, cx * CHUNK + CHUNK / 2), my = Math.min(w.h - 1, cy * CHUNK + CHUNK / 2); g.fillStyle = FLAT[f.ground[my * w.w + mx]] ?? '#4c5a38'; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + CHUNK * HALF_W * z, sy + CHUNK * HALF_H * z); g.lineTo(sx, sy + CHUNK * HALF_H * 2 * z); g.lineTo(sx - CHUNK * HALF_W * z, sy + CHUNK * HALF_H * z); g.fill(); }
    }
    this.wanted = Math.max(110, seen * 2 + 20);
    // With everything in view painted, paint the ring just outside it, one piece a frame, so the next scroll finds it ready
    if (!missing && this.budget === 3) { this.budget = 1; const ax = Math.floor(x0 / CHUNK) - 1, bx = Math.floor(x1 / CHUNK) + 1, ay = Math.floor(y0 / CHUNK) - 1, by = Math.floor(y1 / CHUNK) + 1, mx = Math.ceil(w.w / CHUNK), my = Math.ceil(w.h / CHUNK);
      ring: for (let cy = ay; cy <= by; cy++) for (let cx = ax; cx <= bx; cx++) { if (cx < 0 || cy < 0 || cx >= mx || cy >= my || this.chunks.has(cy * 1024 + cx)) continue; this.chunk(cx, cy, true); this.chunkUsed.set(cy * 1024 + cx, this.frame); break ring; } }
    // Burn marks lie on the ground
    for (const e of this.fx) if (e.k === 'scar') { const [sx, sy] = this.toScreen(e.x, e.y); g.fillStyle = `rgba(14,11,9,${(e.life > 1000 ? 0.7 : 0.45) * Math.min(1, (1 - e.age / e.life) * 3)})`; g.beginPath(); g.ellipse(sx, sy, e.r * HALF_W * z, e.r * HALF_H * z, 0, 0, 7); g.fill(); }

    // Everything standing on the ground, far to near
    const boxes: { x: number; y: number; w: number; h: number; d: number }[] = [], list: { d: number; px?: number; py?: number; draw: () => void }[] = [], fog = this.fogOn && !w.reveal, treeSet = f.spec.biome === 'snow' ? ['tree_b'] : f.spec.biome === 'desert' || f.spec.biome === 'islands' ? ['tree_c', 'tree_c', 'tree_a'] : ['tree_a', 'tree_a', 'tree_b'];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * w.w + x, o = f.object[i]; if (!o || (fog && !this.explored[i])) continue;
      const [sx, sy] = this.toScreen(x + 0.5, y + 0.5); if (!onScreen(sx, sy, 80 * z)) continue;
      const r = hash(x + 7, y + 3), name = o === O.TREE ? treeSet[Math.floor(r * treeSet.length)] : o === O.ROCK ? 'rock' : o === O.ORE ? 'ore' : o === O.HOUSE ? 'house' : o === O.OIL ? 'oil' : r < 0.34 ? 'crate' : r < 0.67 ? 'crate_money' : 'crate_medic';
      const k = o === O.HOUSE ? 0.6 : o === O.TREE ? 0.85 + r * 0.4 : o === O.ORE ? 0.8 + (w.ore[i] / 1000) * 0.5 : 1;
      list.push({ d: x + y + 1, draw: () => { const im = this.image(`modern/terrain/${name}.png`); if (im) g.drawImage(im, sx - 48 * z * k, sy - 72 * z * k, 96 * z * k, 96 * z * k); } });
    }
    const nowMs = performance.now(); if (w.tick !== this.tickSeen) { this.tickSeen = w.tick; this.tickAt = nowMs; }
    const glide = Math.min(1, (nowMs - this.tickAt) / 50);
    for (const e of w.ents) {
      if (!this.shown(e)) continue; const c = centre(e);
      if (!e.b) { let st = this.was.get(e.id); if (!st) { st = { px: e.x, py: e.y, cx: e.x, cy: e.y, t: w.tick, walk: false }; this.was.set(e.id, st); }
        if (st.t !== w.tick) { const jump = Math.hypot(e.x - st.cx, e.y - st.cy); st.px = jump > 1.5 || w.tick - st.t > 3 ? e.x : st.cx; st.py = jump > 1.5 || w.tick - st.t > 3 ? e.y : st.cy; st.cx = e.x; st.cy = e.y; st.walk = jump > 0.0015 && jump <= 1.5; st.t = w.tick; }
        c.x = st.px + (st.cx - st.px) * glide; c.y = st.py + (st.cy - st.py) * glide; }
      const [sx, sy] = this.toScreen(c.x, c.y); if (!onScreen(sx, sy, 240 * z)) continue;
      const colour = w.players[e.owner].colour, sel = selected.has(e.id);
      if (e.b) {
        const d = bdef(e), size = this.sizes[`b:${e.type}`] ?? 256;
        boxes.push({ x: e.x, y: e.y, w: d.w, h: d.h, d: e.x + e.y + (d.w + d.h) / 2 });
        list.push({ d: e.x + e.y + (d.w + d.h) / 2, draw: () => {
          const im = this.sprite(`modern/buildings/${e.type}.png`, colour); if (!im) return;
          if (sel) this.footprint(e.x, e.y, d.w, d.h, 'rgba(255,255,255,.9)', null);
          g.globalAlpha = e.built < 1 ? 0.45 + e.built * 0.4 : 1; g.drawImage(im, sx - size / 2 * z, sy - size * 0.62 * z, size * z, size * z); g.globalAlpha = 1;
          const hurt = e.hp / e.max; if (e.built >= 1 && hurt < 0.66 && (this.frame + e.id * 7) % (hurt < 0.33 ? 5 : 11) === 0) { const fx = e.x + 0.4 + hash(e.id, this.frame >> 6) * (d.w - 0.8), fy = e.y + 0.4 + hash(e.id + 3, this.frame >> 6) * (d.h - 0.8); this.puff('smoke', fx, fy, 22, 0.004, -0.004, 0.9, 70, 5, 20); if (hurt < 0.33) this.puff('fire', fx, fy, 16, 0, 0, 0.5, 16, 7, 15); }
          if (e.fix && w.players[e.owner].team === w.players[this.me].team && (this.frame >> 4) % 3 !== 0) this.wrench(sx, sy - (d.h * 16 + 66) * z, 34 * z);   // being repaired: a wrench blinks above it
          if (e.built < 1) this.bar(sx, sy - d.h * 14 * z, 46 * z, e.built, '#f2c94c'); else if (sel || e.hp < e.max) this.bar(sx, sy - (d.h * 16 + 34) * z, 46 * z, e.hp / e.max, e.hp / e.max > 0.5 ? '#5fd35f' : '#e5533d');
          if (e.queue.length) this.bar(sx, sy - (d.h * 16 + 26) * z, 46 * z, 1 - e.queue[0].left / e.queue[0].total, '#6fb7ff');
          if (e.type === 'silo' && e.built >= 1) this.bar(sx, sy - (d.h * 16 + 42) * z, 46 * z, e.charge / (600 * 20), '#ff6b6b');
        } });
      } else {
        const d = defOf(w, e), size = this.sizes[d.sprite] ?? 96, k = 1, oy = this.lift[d.sprite] ?? 0.7;
        list.push({ d: e.x + e.y + (e.fly ? 40 : 0), px: e.fly ? undefined : e.x, py: e.y, draw: () => {
          if (sel) { g.strokeStyle = '#fff'; g.lineWidth = 1.5 * this.dpr; g.beginPath(); g.ellipse(sx, sy, (d.armour === 'inf' ? 11 : 28) * z, (d.armour === 'inf' ? 6 : 14) * z, 0, 0, 7); g.stroke(); }
          const raised = this.rises.has(d.sprite) && (w.tick - e.shotAt < 50 || (e.target !== 0 && e.order.k !== 'move') || e.order.k === 'raze');
          const im = this.sprite(`modern/units/${d.sprite}${raised ? '_up' : ''}.png`, colour);
          if (e.hidden) g.globalAlpha = 0.45;
          const down = e.landed ? 34 * z : 0;   // the picture is drawn in flight: set it down on its shadow
          const wet = d.armour === 'inf' && !e.fly && f.ground[Math.floor(e.y) * w.w + Math.floor(e.x)] === G.WATER;   // a swimmer: only head and shoulders show, with rings spreading on the water
          // Which picture of the sheet: across is the way it faces; down is what it is doing (standing, a step of the walk, firing)
          const an = this.anims[d.sprite], ox = this.offx[d.sprite] ?? 0.5; let row = 0;
          if (an) { const since = w.tick - e.shotAt, walking = this.was.get(e.id)?.walk ?? false;
            if (since >= 0 && since < 7 && e.shotAt > 0) row = an.fire[0] + (since < 2 ? Math.min(1, an.fire[1] - 1) : 0); else if (walking) row = an.walk[0] + Math.floor(performance.now() / (62 / Math.max(0.6, d.speed / 1.5)) + e.id * 3) % an.walk[1]; else row = an.idle; }
          const cw = im ? (an ? im.naturalWidth / 8 : im.naturalHeight) : 0, ch = cw, dx0 = sx - size * ox * z * k, dy0 = sy - size * oy * z * k;
          if (!e.fly && !wet && !e.hidden) { g.strokeStyle = colour; g.globalAlpha = 0.85; g.lineWidth = 1.6 * this.dpr; const rx = (d.armour === 'inf' ? 9 : d.sea ? 34 : 24) * z; g.beginPath(); g.ellipse(sx, sy, rx, rx / 2, 0, 0, 7); g.stroke(); g.globalAlpha = e.hidden ? 0.45 : 1; }   // a ring in the country's colour under every unit: uniforms are camouflage now
          if (im && wet) { const cut = 0.56; g.drawImage(im, e.dir * cw, row * ch, cw, ch * cut, dx0, dy0 + size * z * k * (oy - cut) + 2 * z, size * z * k, size * z * k * cut); g.strokeStyle = 'rgba(235,245,255,.55)'; g.lineWidth = 1.2 * this.dpr; for (const ph of [0, 0.5]) { const u = ((this.frame + e.id * 7) / 40 + ph) % 1; g.globalAlpha = (e.hidden ? 0.3 : 0.8) * (1 - u); g.beginPath(); g.ellipse(sx, sy + 2 * z, (7 + u * 9) * z, (3.5 + u * 4.5) * z, 0, 0, 7); g.stroke(); } g.globalAlpha = 1; }
          else if (im) { g.drawImage(im, e.dir * cw, row * ch, cw, ch, dx0, dy0 + down, size * z * k, size * z * k);
            if (this.turrets.has(d.sprite)) { const tim = this.sprite(`modern/units/${d.sprite}_t.png`, colour), tg = e.target ? w.byId.get(e.target) : undefined; let td = e.dir; if (tg) { const c2 = centre(tg), a2 = Math.atan2(c2.y - e.y, c2.x - e.x); td = ((Math.round(a2 / (Math.PI / 4)) % 8) + 8) % 8; } if (tim) g.drawImage(tim, td * cw, 0, cw, ch, dx0, dy0 + down, size * z * k, size * z * k); } }
          else { g.fillStyle = colour; g.fillRect(sx - 4 * z, sy - 8 * z, 8 * z, 8 * z); }
          g.globalAlpha = 1; const top = sy - (e.fly && !e.landed ? 78 : e.fly ? 44 : d.armour === 'inf' ? (an ? 50 : 34) : d.sea ? 48 : 38) * z;
          if (sel || e.hp < e.max) this.bar(sx, top, (d.armour === 'inf' ? 16 : 30) * z, e.hp / e.max, e.hp / e.max > 0.5 ? '#5fd35f' : '#e5533d');
          if (e.stun && w.tick < e.stun) { g.fillStyle = '#ffe36a'; for (let i = 0; i < 3; i++) { const a2 = this.frame * 0.12 + i * 2.094; g.beginPath(); g.arc(sx + Math.cos(a2) * 9 * z, top - 6 * z + Math.sin(a2) * 3.5 * z, 2.2 * z, 0, 7); g.fill(); } }   // dazed: stars going round the head
          if (e.order.k === 'drill') this.bar(sx, top + 5 * z, 30 * z, 1 - (e.order.until - w.tick) / 120, '#ffd84a');
          const rank = rankOf(e.kills);
          if (rank === 4) { g.save(); g.font = `bold ${15 * z}px sans-serif`; g.textAlign = 'center'; g.shadowColor = `hsl(${(this.frame * 5 + 180) % 360} 100% 60%)`; g.shadowBlur = (8 + 4 * Math.sin(this.frame / 6)) * z; g.fillStyle = `hsl(${(this.frame * 5) % 360} 100% 62%)`; g.fillText('★', sx, top - 3 * z); g.restore(); }
          else if (rank) { g.save(); g.font = `bold ${10 * z}px sans-serif`; g.textAlign = 'center'; g.lineWidth = 2 * z; g.strokeStyle = '#000'; g.fillStyle = '#ffd24a'; const stars = '★'.repeat(rank); g.strokeText(stars, sx, top - 3 * z); g.fillText(stars, sx, top - 3 * z); g.restore(); }
          const grp = e.owner === this.me ? this.groups.get(e.id) : undefined; if (grp) { g.save(); g.font = `bold ${9 * z}px sans-serif`; g.textAlign = 'center'; g.fillStyle = '#10141b'; g.fillRect(sx - (d.armour === 'inf' ? 14 : 22) * z - 5 * z, top - 4 * z, 10 * z, 10 * z); g.fillStyle = '#fff'; g.fillText(String(grp), sx - (d.armour === 'inf' ? 14 : 22) * z, top + 4 * z); g.restore(); }
          if (d.role === 'harvester' && e.cargo > 0) this.bar(sx, top + 5 * z, 30 * z, e.cargo / 500, '#f2c94c');
          if (d.strike && e.owner === this.me) this.bar(sx, top + 5 * z, 30 * z, e.charge / (d.strike.reload * 20), '#ff6b6b');
          if (d.ammo && e.owner === this.me) this.bar(sx, top + 5 * z, 30 * z, e.ammo / d.ammo, '#9fe0ff');
          if (e.riders.length) { g.fillStyle = '#fff'; g.font = `bold ${10 * z}px sans-serif`; g.fillText(`${e.riders.length}`, sx + 16 * z, top + 4 * z); }
        } });
      }
    }
    // A building covers many tiles, so one number cannot order it against everything round it: whatever stands past its near sides is drawn after it, whatever stands before its far sides is drawn first
    for (const it of list) { if (it.px === undefined) continue; for (const b of boxes) { const x = it.px, y = it.py!; if (x < b.x - 3 || y < b.y - 3 || x > b.x + b.w + 3 || y > b.y + b.h + 3) continue; if (x >= b.x + b.w || y >= b.y + b.h) { if (it.d <= b.d) it.d = b.d + 0.01; } else if (x < b.x || y < b.y) { if (it.d >= b.d) it.d = b.d - 0.01; } } }
    list.sort((a, b) => a.d - b.d); for (const it of list) it.draw();
    if (this.frame % 600 === 0) for (const id of this.was.keys()) if (!w.byId.has(id)) this.was.delete(id);
    if (ghost) { const d = BUILDINGS[ghost.type]; this.footprint(ghost.x, ghost.y, d.w, d.h, ghost.ok ? 'rgba(120,255,140,.95)' : 'rgba(255,90,80,.95)', ghost.ok ? 'rgba(90,220,110,.35)' : 'rgba(230,70,60,.4)'); const im = this.image(`modern/buildings/${ghost.type}.png`), size = this.sizes[`b:${ghost.type}`] ?? 256, [sx, sy] = this.toScreen(ghost.x + d.w / 2, ghost.y + d.h / 2); if (im) { g.globalAlpha = 0.6; g.drawImage(im, sx - size / 2 * z, sy - size * 0.62 * z, size * z, size * z); g.globalAlpha = 1; } }

    // Shots and blasts
    for (const e of this.fx) {
      const t = e.age / e.life;
      if (e.k === 'line' && e.t0 !== undefined) {
        const u = Math.min(1, (performance.now() - e.t0) / e.dur!); if (u >= 1) e.age = e.life;
        const [ax, ay0] = this.toScreen(e.x, e.y), [bx, by0] = this.toScreen(e.tx, e.ty), far = Math.hypot(e.tx - e.x, e.ty - e.y), sam = e.w === 'sam', arc = sam || e.high ? 0 : Math.min(170, 26 + far * 13) * z, ay = ay0 - (e.high ? 56 : 22) * z, by = by0 - (e.air ? 44 : 4) * z;
        const at = (v: number): [number, number] => [ax + (bx - ax) * v, ay + (by - ay) * v - Math.sin(v * Math.PI) * arc], [px, py] = at(u), [qx, qy] = at(Math.max(0, u - 0.02)), turn = Math.atan2(py - qy, px - qx) || -1.2, k = (e.big ? 2.6 : 1.6) * z, len = 15 * k, wide = 3.6 * k;
        g.save(); g.translate(px, py); g.rotate(turn);
        if (e.bomb) { g.fillStyle = '#2b2f2a'; g.strokeStyle = '#0c0d0c'; g.lineWidth = Math.max(1, 0.9 * z); g.beginPath(); g.ellipse(0, 0, len * 0.42, wide * 0.85, 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#6b7068'; g.beginPath(); g.moveTo(-len * 0.3, 0); g.lineTo(-len * 0.62, -wide * 1.1); g.lineTo(-len * 0.62, wide * 1.1); g.fill(); g.restore(); }
        else {
        g.globalCompositeOperation = 'lighter'; const fl = g.createLinearGradient(-len * 1.9, 0, -len * 0.5, 0); fl.addColorStop(0, 'rgba(255,120,30,0)'); fl.addColorStop(0.6, 'rgba(255,170,60,.9)'); fl.addColorStop(1, '#fff6d0'); g.fillStyle = fl; g.beginPath(); g.moveTo(-len * 0.5, -wide * 0.55); g.lineTo(-len * (1.5 + Math.random() * 0.5), 0); g.lineTo(-len * 0.5, wide * 0.55); g.fill(); g.globalCompositeOperation = 'source-over';
        g.fillStyle = '#2a2d33'; g.beginPath(); g.moveTo(-len * 0.5, -wide * 1.3); g.lineTo(-len * 0.22, -wide * 0.5); g.lineTo(-len * 0.22, wide * 0.5); g.lineTo(-len * 0.5, wide * 1.3); g.fill();   // fins
        g.fillStyle = sam ? '#f2f4f6' : '#e9ebee'; g.strokeStyle = '#15171b'; g.lineWidth = Math.max(1, 0.9 * z); g.beginPath(); g.moveTo(-len * 0.5, -wide * 0.5); g.lineTo(len * 0.22, -wide * 0.5); g.lineTo(len * 0.5, 0); g.lineTo(len * 0.22, wide * 0.5); g.lineTo(-len * 0.5, wide * 0.5); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = sam ? '#3b7fd0' : '#c8322c'; g.beginPath(); g.moveTo(len * 0.22, -wide * 0.5); g.lineTo(len * 0.5, 0); g.lineTo(len * 0.22, wide * 0.5); g.fill(); g.fillStyle = '#8a8f98'; g.fillRect(-len * 0.1, -wide * 0.5, len * 0.07, wide);
        g.restore(); }
        if (!e.bomb && this.frame % 2 === 0) { const v = Math.max(0, u - 0.03), wx = e.x + (e.tx - e.x) * v, wy = e.y + (e.ty - e.y) * v, zh = (e.high ? 56 : 22) * (1 - v) + (e.air ? 44 : 4) * v + Math.sin(v * Math.PI) * arc / z; this.puff('smoke', wx, wy, zh, 0, 0, 0.1, e.big ? 46 : 30, 3 * (e.big ? 1.6 : 1), 10 * (e.big ? 1.6 : 1)); }
      }
      else if (e.k === 'line') {
        const [ax, ay0] = this.toScreen(e.x, e.y), [bx, by0] = this.toScreen(e.tx, e.ty), ay = ay0 - (e.h ?? (e.air ? 44 : 12)) * z, by = by0 - (e.up ? 50 : 8) * z, wp = e.w ?? 'small', arc = wp === 'he' ? 46 * z : wp === 'missile' ? 12 * z : 0;
        const at = (u: number): [number, number] => { const v = Math.max(0, Math.min(1, u)); return [ax + (bx - ax) * v, ay + (by - ay) * v - Math.sin(v * Math.PI) * arc]; }, head = (e.age + 1) / e.life;
        g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
        if (wp === 'small' || wp === 'aa') {
          // A burst: three tracers one behind the other, each a bright core inside a soft glow, thinning toward the tail
          for (const lag of [0, 0.3, 0.6]) { const u = head - lag; if (u <= 0 || u > 1.05) continue; const [px, py] = at(u), [qx, qy] = at(u - 0.14), tr = g.createLinearGradient(qx, qy, px, py); tr.addColorStop(0, 'rgba(255,170,60,0)'); tr.addColorStop(1, e.c);
            g.strokeStyle = tr; g.globalAlpha = 0.4; g.lineWidth = (wp === 'aa' ? 5 : 4) * this.dpr; g.beginPath(); g.moveTo(qx, qy); g.lineTo(px, py); g.stroke(); g.globalAlpha = 1; g.lineWidth = (wp === 'aa' ? 1.8 : 1.4) * this.dpr; g.beginPath(); g.moveTo(qx, qy); g.lineTo(px, py); g.stroke(); }
          // The muzzle: a four-pointed flash that lasts two frames
          if (e.age < 2) { const r = (e.age ? 5 : 8) * z, ang = Math.atan2(by - ay, bx - ax); g.globalAlpha = e.age ? 0.6 : 1; g.fillStyle = '#fff3c4'; g.beginPath(); for (let k = 0; k < 8; k++) { const a2 = ang + k * Math.PI / 4, rr = k % 2 ? r * 0.3 : (k === 0 ? r * 1.7 : r); g.lineTo(ax + Math.cos(a2) * rr, ay + Math.sin(a2) * rr * 0.7); } g.fill(); }
          // Where the rounds land: sparks off metal, a kick of dust off the ground
          if (e.age === e.life - 1) { if (wp === 'aa') this.puff('flak', e.tx, e.ty, e.up ? 50 : e.air ? 8 : 40, 0, 0, 0.3, 16, 4, 12); else { for (let k = 0; k < 3; k++) this.puff('spark', e.tx, e.ty, e.up ? 50 : 8, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08, 1.5 + Math.random() * 2, 6 + Math.random() * 5, 2, 0.5); if (!e.up) this.puff('smoke', e.tx + (Math.random() - 0.5) * 0.3, e.ty + (Math.random() - 0.5) * 0.3, 3, 0, 0, 0.25, 14, 2, 6, 'rgba(150,130,100,.5)'); } }
        }
        else if (wp === 'sniper') { const fade = 1 - t; if (e.age < 3) { g.globalAlpha = 1 - e.age / 3; g.strokeStyle = '#ffffff'; g.lineWidth = 1.5 * this.dpr; const r = 9 * z; g.beginPath(); g.moveTo(ax - r, ay); g.lineTo(ax + r, ay); g.moveTo(ax, ay - r); g.lineTo(ax, ay + r); g.stroke(); } g.strokeStyle = '#bff4ff'; g.globalAlpha = fade * 0.55; g.lineWidth = 4 * this.dpr; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); g.strokeStyle = '#ffffff'; g.globalAlpha = fade; g.lineWidth = 1.2 * this.dpr; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); if (e.age === 0) this.puff('fire', e.tx, e.ty, 8, 0, 0, 0, 5, 3, 8, '#dff8ff'); }
        else if (wp === 'shock') {   // lightning: a jagged bolt that jumps about while it lasts, with a pale glow round it
          const fade = 1 - t, n = 7, pts: [number, number][] = [[ax, ay]]; for (let i = 1; i < n; i++) { const u = i / n, j = 13 * z * (1 - Math.abs(u - 0.5)); pts.push([ax + (bx - ax) * u + (Math.random() - 0.5) * j, ay + (by - ay) * u + (Math.random() - 0.5) * j]); } pts.push([bx, by]);
          for (const [wd, col, al] of [[7, '#5aa8ff', 0.35], [3, '#bfe6ff', 0.8], [1.2, '#ffffff', 1]] as const) { g.strokeStyle = col; g.globalAlpha = al * fade; g.lineWidth = wd * this.dpr; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }
          const glow = g.createRadialGradient(ax, ay, 0, ax, ay, 16 * z); glow.addColorStop(0, 'rgba(220,240,255,.9)'); glow.addColorStop(1, 'rgba(90,168,255,0)'); g.globalAlpha = fade; g.fillStyle = glow; g.beginPath(); g.arc(ax, ay, 16 * z, 0, 7); g.fill();
        }
        else if (wp === 'laser') { const fade = 1 - t * 0.6; for (const [wd, col, al] of [[6, '#ff2a4a', 0.4], [2.4, '#ff8aa0', 0.9], [1, '#ffffff', 1]] as const) { g.strokeStyle = col; g.globalAlpha = al * fade; g.lineWidth = wd * this.dpr; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); } }
        else if (wp === 'sonic') {   // sound: rings that widen as they travel from the horn to the crowd
          g.strokeStyle = '#c9b6ff'; g.lineWidth = 2 * this.dpr; const ang = Math.atan2(by - ay, bx - ax);
          for (let i = 0; i < 5; i++) { const u = head - i * 0.16; if (u <= 0 || u > 1) continue; const [px, py] = at(u), rr = (5 + u * 20) * z; g.globalAlpha = 0.75 * (1 - u * 0.5); g.beginPath(); g.ellipse(px, py, rr * 0.45, rr, ang, -1.2, 1.2); g.stroke(); }
        }
        else if (wp === 'flame') { /* the stream itself is made of drifting fire */ }
        else {   // a shell or a missile: a glowing head with a tail behind it
          const [px, py] = at(head), [qx, qy] = at(head - (wp === 'missile' ? 0.16 : 0.22)), size = (wp === 'ap' ? 3 : wp === 'he' ? 4 : 3.4) * this.dpr * Math.max(0.7, z / this.dpr);
          const tail = g.createLinearGradient(qx, qy, px, py); tail.addColorStop(0, 'rgba(255,140,40,0)'); tail.addColorStop(1, wp === 'missile' ? 'rgba(255,200,120,.95)' : 'rgba(255,210,120,.95)'); g.strokeStyle = tail; g.lineWidth = size * (wp === 'ap' ? 0.8 : 1.1); g.globalAlpha = 1; g.beginPath(); g.moveTo(qx, qy); g.lineTo(px, py); g.stroke();
          const glow = g.createRadialGradient(px, py, 0, px, py, size * 3); glow.addColorStop(0, '#fff'); glow.addColorStop(0.35, wp === 'missile' ? 'rgba(255,190,110,.9)' : 'rgba(255,170,70,.9)'); glow.addColorStop(1, 'rgba(255,120,30,0)'); g.fillStyle = glow; g.beginPath(); g.arc(px, py, size * 3, 0, 7); g.fill();
          if (wp !== 'ap' && e.age % 2 === 0) { const v = Math.max(0, Math.min(1, head - 0.1)), wx = e.x + (e.tx - e.x) * v, wy = e.y + (e.ty - e.y) * v, zh = ((e.air ? 44 : 12) * (1 - v) + 8 * v) + Math.sin(v * Math.PI) * arc / z; this.puff('smoke', wx, wy, zh, 0, 0, 0.15, wp === 'missile' ? 26 : 14, 2.5, wp === 'missile' ? 8 : 5); }
          if (e.age === e.life - 1 && wp === 'ap') { for (let i = 0; i < 6; i++) { const a2 = Math.random() * 6.283; this.puff('spark', e.tx, e.ty, 8, Math.cos(a2) * 0.06, Math.sin(a2) * 0.06, 2 + Math.random() * 3, 10 + Math.random() * 8, 2, 0.5); } this.puff('fire', e.tx, e.ty, 8, 0, 0, 0.3, 6, 5, 13); } else if (e.age === e.life - 1 && wp === 'missile') this.blast(e.tx, e.ty, 0.7, false);
        }
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.lineCap = 'butt';
      }
      else if (e.k === 'ping') { const [sx, sy] = this.toScreen(e.x, e.y), k = 1 - t; g.strokeStyle = e.c; g.lineWidth = 2 * this.dpr; g.globalAlpha = 0.35 + 0.65 * k; for (const m of [1, 0.55]) { g.beginPath(); g.ellipse(sx, sy, (0.15 + e.r * k * m) * HALF_W * z, (0.15 + e.r * k * m) * HALF_H * z, 0, 0, 7); g.stroke(); } for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, far = (0.5 + e.r * k) * 1.25, near = far - 0.3; g.beginPath(); g.moveTo(sx + Math.cos(a) * far * HALF_W * z, sy + Math.sin(a) * far * HALF_H * z); g.lineTo(sx + Math.cos(a) * near * HALF_W * z, sy + Math.sin(a) * near * HALF_H * z); g.stroke(); } g.globalAlpha = 1; }
      else if (e.k === 'mark') { const [sx, sy] = this.toScreen(e.x, e.y); g.strokeStyle = e.c; g.globalAlpha = 0.5 + 0.5 * Math.sin(e.age / 3); g.lineWidth = 2 * this.dpr; g.beginPath(); g.ellipse(sx, sy, e.r * HALF_W * z, e.r * HALF_H * z, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
      else if (e.k === 'ring') { const [sx, sy] = this.toScreen(e.x, e.y); g.fillStyle = e.c; g.globalAlpha = 0.7 * (1 - t); g.beginPath(); g.ellipse(sx, sy - 6 * z, e.r * HALF_W * z * (0.3 + t * 0.9), e.r * HALF_H * z * (0.3 + t * 0.9) * 1.5, 0, 0, 7); g.fill(); g.globalAlpha = 1; }
    }
    // Fire, sparks and smoke
    for (const p of this.parts) {
      const u = p.age / p.life, [sx, sy0] = this.toScreen(p.x, p.y), sy = sy0 - p.z * z, r = (p.r0 + (p.r1 - p.r0) * u) * z;
      if (p.k === 'smoke' || p.k === 'flak') { g.globalAlpha = (p.k === 'flak' ? 0.75 : 0.42) * (1 - u); g.fillStyle = p.k === 'flak' ? '#3a3f48' : u < 0.25 ? '#5a4a3c' : '#4a4d52'; g.beginPath(); g.arc(sx, sy, r, 0, 7); g.fill(); }
      else if (p.k === 'spark') { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - u * 0.7; g.strokeStyle = u < 0.5 ? '#fff2b0' : '#ff9a3a'; g.lineWidth = Math.max(1, r); g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx - p.vx * 60 * z + p.vy * 60 * z, sy + p.vz * 2.2 * z - (p.vx + p.vy) * 30 * z); g.stroke(); }
      else { g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(sx, sy, 0, sx, sy, Math.max(1, r)); if (p.c) { gr.addColorStop(0, '#fff'); gr.addColorStop(0.4, p.c); gr.addColorStop(1, 'rgba(0,0,0,0)'); } else { gr.addColorStop(0, u < 0.3 ? '#ffffff' : '#ffe9a8'); gr.addColorStop(0.35, u < 0.5 ? 'rgba(255,190,70,.95)' : 'rgba(255,110,30,.85)'); gr.addColorStop(0.75, u < 0.6 ? 'rgba(255,90,20,.5)' : 'rgba(160,40,10,.35)'); gr.addColorStop(1, 'rgba(60,10,0,0)'); } g.globalAlpha = 1 - u * u; g.fillStyle = gr; g.beginPath(); g.arc(sx, sy, Math.max(1, r), 0, 7); g.fill(); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      p.x += p.vx; p.y += p.vy; p.z = Math.max(0, p.z + p.vz); if (p.k === 'spark') p.vz -= 0.45; else if (p.k === 'fire') { p.vx *= 0.94; p.vy *= 0.94; } p.age++;
    }
    this.parts = this.parts.filter(p => p.age < p.life);
    // The dark over ground not yet seen, and the dim over ground no longer watched
    if (fog) {
      for (const pass of [0, 1]) { g.fillStyle = pass ? 'rgba(6,8,12,.42)' : '#06080c'; g.beginPath(); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * w.w + x; if (pass ? !(this.explored[i] && !this.visible[i]) : this.explored[i]) continue; const [sx, sy] = this.toScreen(x, y); if (!onScreen(sx, sy, 70 * z)) continue; g.moveTo(sx, sy - 1); g.lineTo(sx + HALF_W * z + 1, sy + HALF_H * z); g.lineTo(sx, sy + HALF_H * 2 * z + 1); g.lineTo(sx - HALF_W * z - 1, sy + HALF_H * z); } g.fill(); }
    }
    // Sky: time of day, then weather
    const spec = f.spec, sky = SKY_WASH[`${spec.time}/${spec.weather === 'fog' || spec.weather === 'cloudy' ? spec.weather : ''}`]; if (sky) { g.fillStyle = sky; g.fillRect(0, 0, W, H); }
    // Where the chosen troops are headed: a green line to a place, a red one to a target. Drawn over the dark and the sky's tint, so an order into ground not yet seen still shows where it leads
    g.lineWidth = 1.4 * this.dpr; g.setLineDash([7 * this.dpr, 5 * this.dpr]); g.lineDashOffset = -this.frame * 0.6;
    for (const id of selected) {
      const e = w.byId.get(id); if (!e || e.b || e.owner !== this.me) continue; const o = e.order; let tx = 0, ty = 0, red = false;
      if (o.k === 'move') { tx = o.x; ty = o.y; red = !!o.attack; } else if (o.k === 'attack') { const t = w.byId.get(o.id); if (!t || !this.shown(t)) continue; const c = centre(t); tx = c.x; ty = c.y; red = true; } else if (o.k === 'raze') { tx = o.x + 0.5; ty = o.y + 0.5; red = true; } else if (o.k === 'board') { const t = w.byId.get(o.id); if (!t) continue; tx = t.x; ty = t.y; } else if (o.k === 'enrol') { const t = w.byId.get(o.id); if (!t) continue; const c = centre(t); tx = c.x; ty = c.y; } else continue;
      const [ax, ay] = this.toScreen(e.x, e.y), [bx, by] = this.toScreen(tx, ty), lift = e.fly ? 50 * z : 6 * z; g.strokeStyle = red ? 'rgba(255,90,80,.85)' : 'rgba(110,255,130,.85)'; g.fillStyle = g.strokeStyle; g.beginPath(); g.moveTo(ax, ay - lift); g.lineTo(bx, by); g.stroke(); g.fillRect(bx - 2.5 * this.dpr, by - 2.5 * this.dpr, 5 * this.dpr, 5 * this.dpr);
    }
    for (const id of selected) { const e = w.byId.get(id); if (!e || !e.b || e.owner !== this.me || !e.rally) continue; const c = centre(e), [ax, ay] = this.toScreen(c.x, c.y), [bx, by] = this.toScreen(e.rally.x, e.rally.y); g.strokeStyle = 'rgba(255,220,90,.9)'; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); g.setLineDash([]); g.strokeStyle = '#1b1b1b'; g.lineWidth = 2 * this.dpr; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by - 26 * z); g.stroke(); g.fillStyle = '#ffd84a'; g.beginPath(); g.moveTo(bx, by - 26 * z); g.lineTo(bx + 15 * z, by - 20 * z); g.lineTo(bx, by - 14 * z); g.fill(); g.setLineDash([7 * this.dpr, 5 * this.dpr]); g.lineWidth = 1.4 * this.dpr; }
    g.setLineDash([]);
    if (spec.weather === 'rain' || spec.weather === 'snow' || spec.weather === 'wind') {
      const rain = spec.weather === 'rain', snow = spec.weather === 'snow'; g.strokeStyle = rain ? 'rgba(190,210,235,.5)' : snow ? 'rgba(255,255,255,.85)' : 'rgba(225,205,160,.35)'; g.fillStyle = g.strokeStyle; g.lineWidth = this.dpr; g.beginPath();
      for (const d of this.drops) { d.y += (rain ? 0.035 : snow ? 0.006 : 0.002) * d.v; d.x += (rain ? -0.006 : snow ? Math.sin(this.frame / 30 + d.v * 9) * 0.001 : 0.02 * d.v); if (d.y > 1) d.y -= 1; if (d.x < 0) d.x += 1; if (d.x > 1) d.x -= 1; const px = d.x * W, py = d.y * H; if (snow) { g.moveTo(px + 2 * this.dpr, py); g.arc(px, py, 1.6 * this.dpr, 0, 7); } else if (rain) { g.moveTo(px, py); g.lineTo(px - 5 * this.dpr, py + 16 * this.dpr); } else { g.moveTo(px, py); g.lineTo(px + 26 * this.dpr, py + 2 * this.dpr); } }
      if (snow) g.fill(); else g.stroke();
      if (rain) { g.fillStyle = 'rgba(40,55,80,.14)'; g.fillRect(0, 0, W, H); }
    }
    for (const e of this.fx) if (e.k === 'flash') { g.fillStyle = `rgba(255,250,230,${0.95 * (1 - e.age / e.life)})`; g.fillRect(0, 0, W, H); }
    for (const e of this.fx) e.age++; this.fx = this.fx.filter(e => e.age < e.life);
    if (box) { g.strokeStyle = '#fff'; g.lineWidth = this.dpr; g.strokeRect(box.x0 * this.dpr, box.y0 * this.dpr, (box.x1 - box.x0) * this.dpr, (box.y1 - box.y0) * this.dpr); }
  }
  private bar(x: number, y: number, w: number, v: number, c: string): void { const g = this.ctx, h = 3 * this.dpr; g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2); g.fillStyle = c; g.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, v)), h); }
  footprint(x: number, y: number, w: number, h: number, line: string, fill: string | null): void {
    const g = this.ctx, a = this.toScreen(x, y), b = this.toScreen(x + w, y), c = this.toScreen(x + w, y + h), d = this.toScreen(x, y + h);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } g.strokeStyle = line; g.lineWidth = 1.5 * this.dpr; g.stroke();
  }

  /** The small map: land, everything you can see, and the frame of the screen. Blank until there is a working radar. */
  minimap(c: HTMLCanvasElement, on: boolean): void {
    const g = c.getContext('2d')!, w = this.world, S = c.width, k = S / Math.max(w.w, w.h), ox = (S - w.w * k) / 2, oy = (S - w.h * k) / 2;
    g.fillStyle = '#0a0d12'; g.fillRect(0, 0, S, S);
    if (!on) { g.fillStyle = '#7d8794'; g.font = '12px sans-serif'; g.textAlign = 'center'; g.fillText('Cần Trạm radar', S / 2, S / 2 - 4); g.fillText('và đủ điện', S / 2, S / 2 + 12); return; }
    if (!this.miniBase) { const b = document.createElement('canvas'); b.width = w.w; b.height = w.h; const bg = b.getContext('2d')!, im = bg.createImageData(w.w, w.h), px = new Uint32Array(im.data.buffer), n = w.w * w.h; for (let i = 0; i < n; i++) { const o = w.field.object[i]; px[i] = o === O.TREE ? MINI32.tree : o === O.ROCK ? MINI32.rock : o === O.HOUSE ? MINI32.house : MINI32[w.field.ground[i]]; } bg.putImageData(im, 0, 0); this.miniBase = b; }
    g.imageSmoothingEnabled = false; g.drawImage(this.miniBase, ox, oy, w.w * k, w.h * k);
    g.fillStyle = '#e8ba3c'; for (const t of w.oreTiles) if (w.ore[t]) g.fillRect(ox + (t % w.w) * k, oy + Math.floor(t / w.w) * k, Math.max(1, k), Math.max(1, k));
    if (this.fogOn && !w.reveal) { const im = g.getImageData(0, 0, S, S), d = im.data; for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) { const x = Math.floor((px - ox) / k), y = Math.floor((py - oy) / k); if (x < 0 || y < 0 || x >= w.w || y >= w.h) continue; const i = y * w.w + x, m = this.visible[i] ? 1 : this.explored[i] ? 0.55 : 0.08, j = (py * S + px) * 4; d[j] *= m; d[j + 1] *= m; d[j + 2] *= m; } g.putImageData(im, 0, 0); }
    for (const e of w.ents) { if (!this.shown(e)) continue; const c2 = centre(e), s = e.b ? Math.max(3, bdef(e).w * k) : Math.max(2, k * 1.4); g.fillStyle = e.owner === this.me ? '#ffffff' : enemies(w, this.me, e.owner) ? w.players[e.owner].colour : '#7fe07f'; g.fillRect(ox + c2.x * k - s / 2, oy + c2.y * k - s / 2, s, s); }
    const p = [this.toWorld(0, 0), this.toWorld(window.innerWidth, 0), this.toWorld(window.innerWidth, window.innerHeight), this.toWorld(0, window.innerHeight)]; g.strokeStyle = '#fff'; g.lineWidth = 1; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(ox + q[0] * k, oy + q[1] * k) : g.moveTo(ox + q[0] * k, oy + q[1] * k)); g.closePath(); g.stroke();
  }
  miniToWorld(c: HTMLCanvasElement, px: number, py: number): [number, number] { const w = this.world, S = c.width, k = S / Math.max(w.w, w.h); return [(px * S / c.clientWidth - (S - w.w * k) / 2) / k, (py * S / c.clientHeight - (S - w.h * k) / 2) / k]; }
}
