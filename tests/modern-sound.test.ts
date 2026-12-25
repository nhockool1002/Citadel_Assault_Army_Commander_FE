import { describe, expect, it } from 'vitest';
import { GAP, type Sfx } from '../src/modern/audio';
import { BUILDINGS, COUNTRIES, TPS, unitsOf } from '../src/modern/data';

// Which sound a shot makes, as game.ts chooses it: a bomb whistles, a rocket in flight is a missile (or a SAM), the rest go by weapon
const soundOf = (weapon: string, rocket?: number, bomb?: boolean): Sfx => bomb ? 'bomb' : rocket ? (weapon === 'aa' ? 'sam' : 'missile') : weapon as Sfx;
const TICK = 1000 / TPS, FRAME = 1000 / 60;   // the battle's step, and how late a step may be heard: it waits for the next frame

/** Every weapon in the game: the sound it makes and the ticks between its shots. */
function shooters(): { who: string; kind: Sfx; ticks: number }[] {
  const out = new Map<string, { who: string; kind: Sfx; ticks: number }>();
  for (const c of COUNTRIES) for (const u of unitsOf(c.code, true)) if (u.weapon) out.set(u.id, { who: u.id, kind: soundOf(u.weapon, u.rocket, u.bomb), ticks: u.cooldown });
  for (const b of Object.values(BUILDINGS)) if (b.weapon && b.cooldown) out.set('building ' + b.id, { who: 'building ' + b.id, kind: soundOf(b.weapon, (b as { rocket?: number }).rocket), ticks: b.cooldown });
  return [...out.values()];
}
/** The times at which a sound really starts, when it is asked for at these times (thousandths of a second, rising) and held to its gap. */
function heard(asked: number[], gap: number): number[] { const out: number[] = []; let last = -1e9; for (const t of asked) if (t - last >= gap) { out.push(t); last = t; } return out; }
/** When the shots of guns firing every `ticks` ticks reach the ear: each on the first frame at or after its tick. */
function volley(guns: number, ticks: number, frame: number, seconds = 20): number[] {
  const out: number[] = []; for (let g = 0; g < guns; g++) for (let k = (g * 7) % ticks; k * TICK < seconds * 1000; k += ticks) out.push(Math.ceil((k * TICK + 3) / frame) * frame);
  return out.sort((a, b) => a - b);
}

describe('the least gap between two starts of the same battle sound', () => {
  it('finds weapons for every sound a shot can make', () => {
    const kinds = new Set(shooters().map(s => s.kind)); for (const k of ['small', 'sniper', 'ap', 'he', 'missile', 'aa', 'sam', 'flame', 'shock', 'sonic', 'laser', 'bomb'] as Sfx[]) expect(kinds.has(k), k).toBe(true);
    expect(shooters().length).toBeGreaterThan(300);
  });
  it('never swallows a shot of a gun firing alone, however fast it fires', () => {
    for (const s of shooters()) { expect(s.ticks, s.who).toBeGreaterThan(0); expect(GAP[s.kind], `${s.who} fires every ${s.ticks * TICK} ms as '${s.kind}'`).toBeLessThanOrEqual(s.ticks * TICK - FRAME); }
  });
  it('sits midway between two whole numbers of ticks, clear of a frame\'s lateness either side', () => {
    for (const [kind, gap] of Object.entries(GAP)) { const past = gap % TICK; expect(past, kind).toBeGreaterThanOrEqual(FRAME); expect(past, kind).toBeLessThanOrEqual(TICK - FRAME); }
  });
  it('turns a crowd firing on every tick into an even run of starts, on screens of 60, 90, 120 and 144 frames a second', () => {
    for (const kind of ['small', 'aa', 'flame', 'laser', 'ap', 'boom'] as Sfx[]) for (const hz of [60, 90, 120, 144]) {
      const starts = heard(volley(40, 12, 1000 / hz), GAP[kind]), gaps = starts.slice(1).map((t, i) => t - starts[i]), every = Math.ceil(GAP[kind] / TICK) * TICK;
      expect(Math.min(...gaps), `${kind} at ${hz} Hz`).toBeGreaterThan(every - 1000 / hz - 0.01); expect(Math.max(...gaps), `${kind} at ${hz} Hz`).toBeLessThan(every + 1000 / hz + 0.01);
    }
  });
  it('lets rifle fire through at least ten times a second, so that it runs on without holes', () => {
    const starts = heard(volley(40, 12, FRAME), GAP.small); expect(starts.length / 20).toBeGreaterThanOrEqual(9.9);
    const lone = heard(volley(1, 5, FRAME), GAP.small); expect(lone.length).toBe(volley(1, 5, FRAME).length);   // a machine gun: four shots a second, all heard
  });
});
