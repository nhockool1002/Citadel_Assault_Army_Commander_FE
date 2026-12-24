import { barracksLevel } from './army';
import { COLOURS, LANDS, type LandStep } from './data';
import { hallLevel, pay, shortfall, type GameState } from './state';

/** Land and colours: the parts of a city that are the player's own choice. */
export const landTiles = (s: GameState): number => (s.land > 0 ? LANDS[s.land - 1].tiles : 0);
export const nextLand = (s: GameState): LandStep | null => LANDS[s.land] ?? null;

/** Why the walls cannot be pushed out yet, or null. */
export function expandBlocker(s: GameState): string | null {
  const next = nextLand(s);
  if (!next) return 'Đã mở rộng hết mức';
  if (s.raid.active) return 'Thành đang bị tấn công';
  if (hallLevel(s) < next.hall) return `Cần nhà lãnh đạo cấp ${next.hall}`;
  if (barracksLevel(s) < next.barracks) return `Cần nhà luyện binh cấp ${next.barracks}`;
  if (s.treasury < next.treasury) return `Ngân khố cần có ${next.treasury} vàng`;
  return shortfall(s, next.cost);
}

export function expandLand(s: GameState): boolean {
  const next = nextLand(s);
  if (!next || expandBlocker(s)) return false;
  pay(s, next.cost);
  s.land++;
  return true;
}

export function setColour(s: GameState, part: 'flag' | 'uniform', id: string): boolean {
  if (!COLOURS.some((c) => c.id === id) || s.colours[part] === id) return false;
  s.colours[part] = id;
  return true;
}
