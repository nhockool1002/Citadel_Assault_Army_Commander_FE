import { barracksLevel } from './army';
import { COLOURS, EMBLEMS, IDENTITY_TOKEN, LANDS, PREMIUM_SHOP, type Identity, type LandStep } from './data';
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

const complete = (pick: Identity): boolean =>
  COLOURS.some((c) => c.id === pick.flag) && COLOURS.some((c) => c.id === pick.uniform) && EMBLEMS.some((e) => e.id === pick.emblem);

/** Why this banner and uniform cannot be set, or null. The first choice is free and final; later ones cost a token. */
export function identityBlocker(s: GameState, pick: Identity): string | null {
  if (!complete(pick)) return 'Chọn đủ hình trên cờ, màu cờ và màu quân phục';
  if (!s.identityLocked) return null;
  if ((s.inventory[IDENTITY_TOKEN] ?? 0) < 1) return 'Cần 1 Lệnh đổi kỳ hiệu';
  if (pick.flag === s.colours.flag && pick.uniform === s.colours.uniform && pick.emblem === s.colours.emblem) return 'Chưa thay đổi gì';
  return null;
}

export function chooseIdentity(s: GameState, pick: Identity): boolean {
  if (identityBlocker(s, pick)) return false;
  if (s.identityLocked) s.inventory[IDENTITY_TOKEN]--;
  s.colours = { flag: pick.flag, uniform: pick.uniform, emblem: pick.emblem };
  s.identityLocked = true;
  return true;
}

export function premiumBlocker(s: GameState, item: string): string | null {
  const offer = PREMIUM_SHOP.find((o) => o.item === item);
  if (!offer) return 'Không bán vật phẩm này';
  return s.kimNgan < offer.price ? 'Không đủ Kim ngân' : null;
}

export function buyPremium(s: GameState, item: string): boolean {
  if (premiumBlocker(s, item)) return false;
  s.kimNgan -= PREMIUM_SHOP.find((o) => o.item === item)!.price;
  s.inventory[item] = (s.inventory[item] ?? 0) + 1;
  return true;
}

/** A gift of Kim ngân from the server (top-up, event prize, admin gift). Each is added once. */
export interface Grant { id: string; kimNgan: number; reason: string }
export function applyGrants(s: GameState, grants: Grant[]): Grant[] {
  const fresh = grants.filter((g) => !s.grants.includes(g.id) && g.kimNgan > 0);
  for (const g of fresh) { s.kimNgan += g.kimNgan; s.grants.push(g.id); }
  return fresh;
}
