import { describe, expect, it } from 'vitest';
import { MODERN_MAPS, grow, passable, O } from '../src/modern/maps';

describe('modern maps', () => {
  it('lists 160 maps with unique names, from 2 to 30 sides, every weather and time of day', () => {
    expect(MODERN_MAPS.length).toBe(160);
    expect(new Set(MODERN_MAPS.map(m => m.name)).size).toBe(160);
    expect(new Set(MODERN_MAPS.map(m => m.id)).size).toBe(160);
    expect(Math.min(...MODERN_MAPS.map(m => m.players))).toBe(2);
    expect(Math.max(...MODERN_MAPS.map(m => m.players))).toBe(30);
    expect(new Set(MODERN_MAPS.map(m => m.weather)).size).toBe(6);
    expect(new Set(MODERN_MAPS.map(m => m.time)).size).toBe(3);
    expect(new Set(MODERN_MAPS.map(m => m.biome)).size).toBe(8);
  });
  it('gives every side room, ore nearby and a way to reach every other side', () => {
    for (const spec of MODERN_MAPS) {
      const f = grow(spec), { w, h } = spec;
      expect(f.starts.length, spec.name).toBe(spec.players);
      for (let a = 0; a < f.starts.length; a++) for (let b = a + 1; b < f.starts.length; b++) expect(Math.hypot(f.starts[a].x - f.starts[b].x, f.starts[a].y - f.starts[b].y), `${spec.name} spacing`).toBeGreaterThanOrEqual(16);
      const seen = new Uint8Array(w * h), queue = [f.starts[0].y * w + f.starts[0].x]; seen[queue[0]] = 1;
      for (let q = 0; q < queue.length; q++) { const x = queue[q] % w, y = (queue[q] - x) / w; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (passable(f, nx, ny) && !seen[ny * w + nx]) { seen[ny * w + nx] = 1; queue.push(ny * w + nx); } } }
      for (const s of f.starts) {
        expect(seen[s.y * w + s.x], `${spec.name} reachable`).toBe(1);
        let ore = 0; for (let y = s.y - 14; y <= s.y + 14; y++) for (let x = s.x - 14; x <= s.x + 14; x++) if (x >= 0 && y >= 0 && x < w && y < h && f.object[y * w + x] === O.ORE) ore++;
        expect(ore, `${spec.name} ore`).toBeGreaterThanOrEqual(12);
      }
    }
  });
  it('grows the same land every time', () => {
    const a = grow(MODERN_MAPS[80]), b = grow(MODERN_MAPS[80]);
    expect(Buffer.from(a.ground).equals(Buffer.from(b.ground)) && Buffer.from(a.object).equals(Buffer.from(b.object))).toBe(true);
  });
});
