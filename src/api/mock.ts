import { chooseIdentity, identityBlocker, type Grant } from '../game/city';
import { IDENTITY_TOKEN, PREMIUM_SHOP, PVP, UNIT_IDS, WALLS, type Identity, type UnitId } from '../game/data';
import { applyAttack, attackBlocker, attackerBarracks, cityPower, picksToSquads, pvpInput, resolvePvp, squadPower, type PvpReport, type Rival, type ScoutReport, type Stores } from '../game/pvp';
import { hash2 } from '../engine/rng';
import type { Squad } from '../sim/battle';
import rivalsJson from './mock/rivals.json';
import type { CampDef } from '../game/expedition';
import { createInitialState, type GameState } from '../game/state';
import { parseSave, SAVE_KEY } from '../game/storage';
import type { KeyValueStore } from '../platform';
import { simulate } from '../sim/battle';
import campsJson from './mock/camps.json';
import grantsJson from './mock/grants.json';
import { ApiError, type Account, type GameApi, type Session } from './types';

const ACCOUNTS_KEY = 'citadel-assault.accounts', SESSION_KEY = 'citadel-assault.session', LEDGER_KEY = 'citadel-assault.ledger';
interface StoredAccount extends Account { salt: string; hash: string }
/** What the real server keeps itself and never takes from the game. */
interface Ledger { kimNgan: number; tokens: number; claimed: string[]; identity: Identity | null; trophies?: number; reports?: PvpReport[]; attacked?: Record<string, number> }
/** A computer-run neighbour standing in for another player. */
interface MockRival { id: string; name: string; cityName: string; level: number; colours: Identity; trophies: number; army: Partial<Record<UnitId, number>>; wallLevel: number; stores: Stores; gateHp?: number; shieldUntil?: number }
const WORLD_KEY = 'citadel-assault.world';

/** A short delay, like a network call would have. */
const reply = <T>(data: T, ms = 80): Promise<T> => new Promise((resolve) => setTimeout(() => resolve(data), ms));
const randomId = (): string => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e12).toString(36)}`;

/** Passwords are never kept as typed, even here: only a salted digest is stored. */
async function digest(salt: string, password: string): Promise<string> {
  const text = `${salt}:${password}`, subtle = globalThis.crypto?.subtle;
  if (subtle) return [...new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  let h = 2166136261; // no Web Crypto (plain-http page): a weak stand-in, good enough for a mock
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return `fnv-${(h >>> 0).toString(16)}`;
}

/**
 * Stand-in backend. World data comes from the JSON in ./mock; accounts, cities and each player's
 * ledger (Kim ngân, identity tokens, banner) live in the device's storage. It follows the real
 * server's rules where they matter: usernames and emails are unique, a wrong password is refused,
 * the ledger overrides whatever the saved city says, and a submitted battle is replayed and checked.
 */
export function createMockApi(store: KeyValueStore): GameApi {
  const accounts = async (): Promise<StoredAccount[]> => { try { return JSON.parse((await store.get(ACCOUNTS_KEY)) ?? '[]') as StoredAccount[]; } catch { return []; } };
  const cityKey = (id: string) => `${SAVE_KEY}:${id}`, ledgerKey = (id: string) => `${LEDGER_KEY}:${id}`;
  const city = async (id: string): Promise<GameState | null> => parseSave(await store.get(cityKey(id)), Date.now());
  const ledger = async (id: string): Promise<Ledger> => {
    try { const raw = await store.get(ledgerKey(id)); if (raw) return JSON.parse(raw) as Ledger; } catch { /* rebuilt below */ }
    // First use: take over what an older save on this device already recorded.
    const s = await city(id);
    return { kimNgan: s?.kimNgan ?? 0, tokens: s?.inventory[IDENTITY_TOKEN] ?? 0, claimed: s?.grants ?? [], identity: s?.identityLocked ? { ...s.colours } : null };
  };
  // The neighbours keep their losses between visits, like real cities would.
  const world = async (): Promise<MockRival[]> => { try { const raw = await store.get(WORLD_KEY); if (raw) return JSON.parse(raw) as MockRival[]; } catch { /* rebuilt below */ } return structuredClone(rivalsJson) as MockRival[]; };
  const squadsOf = (r: MockRival): Squad[] => UNIT_IDS.filter((u) => (r.army[u] ?? 0) > 0).map((u) => ({ unit: u, level: Math.min(3, r.level), count: r.army[u]! }));
  const publicRival = (r: MockRival): Rival => ({ id: r.id, name: r.name, cityName: r.cityName, level: r.level, power: squadPower(squadsOf(r)), trophies: r.trophies, colours: r.colours, shieldUntil: r.shieldUntil ?? 0 });
  const scoutOf = (r: MockRival): ScoutReport => ({ rival: publicRival(r), wallLevel: r.wallLevel, gateHp: r.gateHp ?? WALLS[r.wallLevel - 1].gateHp, army: squadsOf(r), stores: { ...r.stores }, exposedCivilians: 0 });
  const keep = (id: string, l: Ledger) => store.set(ledgerKey(id), JSON.stringify(l));
  const open = async (a: StoredAccount): Promise<Session> => {
    await store.set(SESSION_KEY, a.id);
    return { playerId: a.id, token: `mock-access-${a.id}`, refreshToken: `mock-refresh-${a.id}`, account: { id: a.id, username: a.username, email: a.email, displayName: a.displayName }, firstLogin: !(await ledger(a.id)).identity };
  };
  return {
    async register(input) {
      const list = await accounts(), username = input.username.trim(), email = input.email.trim().toLowerCase();
      if (list.some((a) => a.username.toLowerCase() === username.toLowerCase())) throw new ApiError('CITADEL_AUTH_USERNAME_TAKEN', 409, 'Tên đăng nhập này đã có người dùng.');
      if (list.some((a) => a.email === email)) throw new ApiError('CITADEL_AUTH_EMAIL_TAKEN', 409, 'Email này đã được đăng ký.');
      const salt = randomId(), account: StoredAccount = { id: randomId(), username, email, displayName: input.displayName?.trim() || username, salt, hash: await digest(salt, input.password) };
      await store.set(ACCOUNTS_KEY, JSON.stringify([...list, account]));
      // A city made on this device before accounts existed goes to the first account created here.
      const legacy = await store.get(SAVE_KEY);
      if (legacy && !list.length) { await store.set(cityKey(account.id), legacy); await store.set(SAVE_KEY, ''); }
      return reply(await open(account));
    },
    async login(input) {
      const login = input.login.trim().toLowerCase(), account = (await accounts()).find((a) => a.username.toLowerCase() === login || a.email === login);
      if (!account || (await digest(account.salt, input.password)) !== account.hash) throw new ApiError('CITADEL_AUTH_BAD_CREDENTIALS', 401, 'Sai tên đăng nhập hoặc mật khẩu.');
      return reply(await open(account));
    },
    async resume() {
      const id = await store.get(SESSION_KEY), account = id ? (await accounts()).find((a) => a.id === id) : undefined;
      return account ? open(account) : null;
    },
    logout: () => store.set(SESSION_KEY, ''),
    serverTime: () => reply(Date.now(), 0),
    async loadCity(session) {
      const s = await city(session.playerId);
      if (!s) return null;
      const l = await ledger(session.playerId);
      s.kimNgan = l.kimNgan; s.trophies = l.trophies ?? 0; s.grants = l.claimed; s.inventory[IDENTITY_TOKEN] = l.tokens;
      if (l.identity) { s.colours = { ...l.identity }; s.identityLocked = true; }
      return s;
    },
    saveCity: (session, state) => store.set(cityKey(session.playerId), JSON.stringify(state)).catch(() => { /* play on without saving */ }),
    onCityConflict: () => { /* one device, one copy: nothing to conflict with */ },
    listCamps: () => reply(structuredClone(campsJson) as unknown as CampDef[]),
    // To try a gift, add e.g. { "id": "gift-1", "kimNgan": 100, "reason": "Quà admin" } to mock/grants.json.
    async syncWallet(session) {
      const l = await ledger(session.playerId), fresh = (structuredClone(grantsJson) as Grant[]).filter((g) => !l.claimed.includes(g.id) && g.kimNgan > 0);
      for (const g of fresh) { l.kimNgan += g.kimNgan; l.claimed.push(g.id); }
      await keep(session.playerId, l);
      return reply({ kimNgan: l.kimNgan, claimed: fresh });
    },
    async buyPremiumItem(session, item) {
      const offer = PREMIUM_SHOP.find((o) => o.item === item), l = await ledger(session.playerId);
      if (!offer) throw new ApiError('CITADEL_SHOP_ITEM_NOT_FOUND', 404, 'Vật phẩm không tồn tại hoặc ngừng bán.');
      if (l.kimNgan < offer.price) throw new ApiError('CITADEL_SHOP_INSUFFICIENT_FUNDS', 402, 'Không đủ Kim ngân.');
      l.kimNgan -= offer.price; l.tokens += 1;
      await keep(session.playerId, l);
      return reply({ kimNgan: l.kimNgan, item, owned: l.tokens });
    },
    async setIdentity(session, pick) {
      // Same rules as the game's own: judged on a scratch state built from the ledger.
      const l = await ledger(session.playerId), scratch = createInitialState(Date.now());
      scratch.identityLocked = Boolean(l.identity); scratch.inventory[IDENTITY_TOKEN] = l.tokens;
      if (l.identity) scratch.colours = { ...l.identity };
      const blocker = identityBlocker(scratch, pick);
      if (blocker || !chooseIdentity(scratch, pick)) throw new ApiError(blocker === 'Chưa thay đổi gì' ? 'CITADEL_IDENTITY_NO_CHANGE' : l.identity ? 'CITADEL_IDENTITY_LOCKED' : 'VAL_INVALID_PARAMETERS', l.identity ? 409 : 422, blocker ?? 'Không đổi được cờ hiệu.');
      l.identity = { ...scratch.colours }; l.tokens = scratch.inventory[IDENTITY_TOKEN] ?? 0;
      await keep(session.playerId, l);
      return reply({ colours: { ...l.identity }, identityLocked: true, tokensLeft: l.tokens });
    },
    async listRivals(session) {
      const mine = (await city(session.playerId)) ? cityPower((await city(session.playerId))!) : 0;
      return reply((await world()).map(publicRival).sort((a, b) => Math.abs(a.power - mine) - Math.abs(b.power - mine)).slice(0, PVP.rivalsShown));
    },
    async scoutPlayer(_session, rivalId) {
      const rival = (await world()).find((r) => r.id === rivalId);
      if (!rival) throw new ApiError('CITADEL_PVP_TARGET_NOT_FOUND', 404, 'Không tìm thấy thành này.');
      return reply(scoutOf(rival));
    },
    async attackPlayer(session, rivalId, picks) {
      const now = Date.now(), all = await world(), rival = all.find((r) => r.id === rivalId), state = await city(session.playerId), l = await ledger(session.playerId);
      if (!rival || !state) throw new ApiError('CITADEL_PVP_TARGET_NOT_FOUND', 404, 'Không tìm thấy thành này.');
      state.trophies = l.trophies ?? 0;
      const blocker = attackBlocker(state, picks, publicRival(rival), l.attacked?.[rivalId] ?? 0, now);
      if (blocker) throw new ApiError('CITADEL_PVP_NOT_ALLOWED', 409, blocker);
      const scout = scoutOf(rival), attackers = picksToSquads(state, picks);
      const input = pvpInput(attackers, attackerBarracks(state), scout, Math.floor(hash2(now % 100000, (l.reports?.length ?? 0) + 1) * 0x7fffffff));
      const outcome = resolvePvp(input, scout.stores, state.trophies, rival.trophies);
      applyAttack(state, outcome, now);
      // The neighbour pays too: dead defenders, a battered gate, lost stores, and a few hours of peace if beaten.
      for (const u of UNIT_IDS) if (outcome.defenderLost[u]) rival.army[u] = Math.max(0, (rival.army[u] ?? 0) - outcome.defenderLost[u]!);
      rival.gateHp = Math.max(40, outcome.result.gateHp);
      for (const key of ['gold', 'food', 'wood', 'stone'] as const) rival.stores[key] -= outcome.loot[key];
      rival.trophies = Math.max(0, rival.trophies + (outcome.won ? -outcome.trophies.loss : outcome.trophies.win));
      if (outcome.won) rival.shieldUntil = now + PVP.loserShieldHours * 3600000;
      const delta = outcome.won ? outcome.trophies.win : -outcome.trophies.loss;
      const report: PvpReport = { id: randomId(), at: now, role: 'attack', rivalName: rival.name, won: outcome.won, lost: outcome.attackerLost, enemyKilled: outcome.defendersKilled, enemyTotal: outcome.defendersTotal, loot: outcome.loot, trophies: delta };
      l.trophies = state.trophies; l.reports = [report, ...(l.reports ?? [])].slice(0, 20); l.attacked = { ...l.attacked, [rivalId]: now };
      await Promise.all([keep(session.playerId, l), store.set(WORLD_KEY, JSON.stringify(all)), store.set(cityKey(session.playerId), JSON.stringify(state))]);
      return reply({ input, winner: outcome.result.winner, ticks: outcome.result.ticks, loot: outcome.loot, trophies: delta, rivalLevel: rival.level, report, state });
    },
    async ranking(session) {
      const l = await ledger(session.playerId), s = await city(session.playerId), account = (await accounts()).find((a) => a.id === session.playerId);
      const rows = [...(await world()).map((r) => ({ id: r.id, name: r.name, cityName: r.cityName, level: r.level, trophies: r.trophies, me: false })),
        { id: session.playerId, name: account?.displayName ?? 'Bạn', cityName: s?.cityName ?? '', level: s ? Math.max(1, s.buildings.find((b) => b.type === 'leader_hall')?.level ?? 1) : 1, trophies: l.trophies ?? 0, me: true }]
        .sort((a, b) => b.trophies - a.trophies).map((row, i) => ({ rank: i + 1, ...row }));
      return reply({ top: rows.slice(0, PVP.leaderboardSize), me: rows.find((r) => r.me)!, reports: l.reports ?? [] });
    },
    // Everything this account owns goes: city, ledger (Kim ngân, banner, trophies) and the neighbours' memory of it.
    resetPlayer: async (session) => { await Promise.all([store.set(cityKey(session.playerId), ''), store.set(ledgerKey(session.playerId), ''), store.set(WORLD_KEY, '')]); },
    submitBattle: (_session, claim) => { const replay = simulate(claim.input); return reply({ accepted: replay.winner === claim.winner && replay.ticks === claim.ticks }); },
  };
}
