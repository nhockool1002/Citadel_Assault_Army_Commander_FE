import type { Grant } from '../game/city';
import type { Identity } from '../game/data';
import type { CampDef } from '../game/expedition';
import type { PvpReport, Rival, ScoutReport, Stores } from '../game/pvp';
import { createInitialState, type GameState } from '../game/state';
import { normaliseSave } from '../game/storage';
import type { KeyValueStore } from '../platform';
import { ApiError, type Account, type GameApi, type RankEntry, type Session } from './types';
import type { BattleInput } from '../sim/battle';

const AUTH_KEY = 'citadel-assault.auth';
/** At most one city save every this many ms, unless a save is urgent. */
const SAVE_EVERY_MS = 8000;

interface Envelope<T> { success: boolean; code: string; message: string; data?: T }
interface UserJson { id: string; username: string; email: string; display_name: string }
interface TokenJson { access_token: string; refresh_token: string }
interface AuthJson extends TokenJson { user: UserJson; first_login: boolean }

/**
 * The real backend: dev1002-api-center, reached through the signing gateway (api/gc.ts).
 * The game never holds the app secret; it sends plain requests to `base`, and the gateway signs them.
 * `fetcher` and `clock` are parameters so tests can stand in for the network and the time.
 */
export function createHttpApi(store: KeyValueStore, base: string, fetcher: typeof fetch = (...args) => fetch(...args), clock: () => number = Date.now): GameApi {
  let tokens: TokenJson | null = null, account: Account | null = null;
  let revision = 0, refreshing: Promise<boolean> | null = null;
  const conflictListeners: Array<() => void> = [];

  const remember = async () => { await store.set(AUTH_KEY, tokens && account ? JSON.stringify({ refreshToken: tokens.refresh_token, account }) : ''); };
  const toAccount = (u: UserJson): Account => ({ id: u.id, username: u.username, email: u.email, displayName: u.display_name || u.username });
  const session = (firstLogin: boolean): Session => ({ playerId: account!.id, token: tokens!.access_token, refreshToken: tokens!.refresh_token, account: account!, firstLogin });

  async function send<T>(method: string, path: string, body?: unknown, options: { auth?: boolean; keepalive?: boolean } = {}): Promise<T> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (options.auth && tokens) headers.Authorization = `Bearer ${tokens.access_token}`;
    let response: Response;
    try {
      response = await fetcher(`${base}?path=${encodeURIComponent(path)}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), keepalive: options.keepalive });
    } catch { throw new ApiError('NETWORK_UNREACHABLE', 0, 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'); }
    let envelope: Envelope<T> | null = null;
    try { envelope = (await response.json()) as Envelope<T>; } catch { /* not JSON: handled below */ }
    if (!envelope || typeof envelope.success !== 'boolean') throw new ApiError('BAD_RESPONSE', response.status, 'Máy chủ trả lời không đúng định dạng. Vui lòng thử lại.');
    if (!envelope.success) throw new ApiError(envelope.code, response.status, envelope.message);
    return envelope.data as T;
  }

  /** Swap the refresh token for a new pair. Calls made together share one refresh. */
  const refresh = (): Promise<boolean> => (refreshing ??= (async () => {
    if (!tokens) return false;
    try { tokens = await send<TokenJson>('POST', '/auth/refresh', { refresh_token: tokens.refresh_token }); await remember(); return true; }
    catch (error) {
      if (error instanceof ApiError && error.status > 0 && error.status < 500) { tokens = null; await remember(); } // refused, not merely offline
      return false;
    }
  })().finally(() => { refreshing = null; }));

  /** A signed-in call: when the access token has expired, refresh once and try again. */
  async function authed<T>(method: string, path: string, body?: unknown, keepalive = false): Promise<T> {
    try { return await send<T>(method, path, body, { auth: true, keepalive }); }
    catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'AUTH_USER_TOKEN_INVALID' || !(await refresh())) throw error;
      return send<T>(method, path, body, { auth: true, keepalive });
    }
  }

  // ----- City saves: batched, one at a time, newest state wins -----
  let pending: GameState | null = null, saving: Promise<void> | null = null, timer: ReturnType<typeof setTimeout> | null = null, lastSave = 0, halted = false;
  const put = (keepalive: boolean): Promise<void> => (saving ??= (async () => {
    while (pending && !halted) {
      const state = pending; pending = null; lastSave = clock();
      try { revision = (await authed<{ revision: number }>('PUT', '/city', { state, base_revision: revision }, keepalive)).revision; }
      catch (error) {
        if (error instanceof ApiError && error.code === 'CITADEL_CITY_CONFLICT') { halted = true; conflictListeners.forEach((listener) => listener()); }
        else pending ??= state; // offline or a passing fault: keep it for the next attempt
        break;
      }
    }
  })().finally(() => { saving = null; }));

  return {
    async register(input) {
      const data = await send<AuthJson>('POST', '/auth/register', { username: input.username, email: input.email, password: input.password, ...(input.displayName ? { display_name: input.displayName } : {}) });
      tokens = data; account = toAccount(data.user); await remember();
      return session(data.first_login);
    },
    async login(input) {
      const data = await send<AuthJson>('POST', '/auth/login', input);
      tokens = data; account = toAccount(data.user); await remember();
      return session(data.first_login);
    },
    async resume() {
      try {
        const kept = JSON.parse((await store.get(AUTH_KEY)) || 'null') as { refreshToken: string; account: Account } | null;
        if (!kept?.refreshToken || !kept.account) return null;
        tokens = { access_token: '', refresh_token: kept.refreshToken }; account = kept.account;
      } catch { return null; }
      if (!(await refresh())) {
        if (tokens) throw new ApiError('NETWORK_UNREACHABLE', 0, 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'); // still signed in, just offline
        return null;
      }
      return session(false);
    },
    async logout() {
      const kept = tokens;
      try { if (kept) await authed('POST', '/auth/logout', { refresh_token: kept.refresh_token }); } catch { /* signed out here regardless */ }
      tokens = null; account = null; pending = null; await remember();
    },
    serverTime: async () => (await send<{ now: number }>('GET', '/time')).now,
    async loadCity() {
      const data = await authed<{ city: { revision: number; state: unknown } | null }>('GET', '/city');
      revision = data.city?.revision ?? 0; halted = false;
      return data.city ? normaliseSave(data.city.state, clock()) : null;
    },
    saveCity(_session, state, urgent = false) {
      pending = state;
      if (timer) { clearTimeout(timer); timer = null; }
      const wait = urgent ? 0 : Math.max(0, lastSave + SAVE_EVERY_MS - clock());
      if (wait === 0) return put(urgent);
      timer = setTimeout(() => { timer = null; void put(false); }, wait);
      return Promise.resolve();
    },
    onCityConflict: (listener) => { conflictListeners.push(listener); },
    listCamps: async () => (await authed<{ camps: CampDef[] }>('GET', '/camps')).camps,
    async syncWallet() {
      const wallet = await authed<{ kim_ngan: number; pending_grants: Array<{ id: string; kim_ngan: number; reason: string }> }>('GET', '/wallet');
      let kimNgan = wallet.kim_ngan;
      const claimed: Grant[] = [];
      for (const grant of wallet.pending_grants) {
        try {
          kimNgan = (await authed<{ kim_ngan: number }>('POST', '/wallet/grants/claim', { grant_id: grant.id })).kim_ngan;
          claimed.push({ id: grant.id, kimNgan: grant.kim_ngan, reason: grant.reason });
        } catch (error) { if (!(error instanceof ApiError) || error.code !== 'CITADEL_GRANT_ALREADY_CLAIMED') throw error; } // claimed from another device meanwhile
      }
      return { kimNgan, claimed };
    },
    async buyPremiumItem(_session, item) {
      const data = await authed<{ kim_ngan: number; item: string; owned: number }>('POST', '/shop/premium/buy', { item, quantity: 1 });
      return { kimNgan: data.kim_ngan, item: data.item, owned: data.owned };
    },
    async setIdentity(_session, pick) {
      const data = await authed<{ colours: Identity; identity_locked: boolean; identity_tokens_left: number }>('POST', '/city/identity', { emblem: pick.emblem, flag: pick.flag, uniform: pick.uniform });
      return { colours: data.colours, identityLocked: data.identity_locked, tokensLeft: data.identity_tokens_left };
    },
    listRivals: async () => (await authed<{ players: Rival[] }>('GET', '/world/players')).players,
    scoutPlayer: (_session, rivalId) => authed<ScoutReport>('POST', '/world/scout', { target_id: rivalId }),
    async attackPlayer(_session, rivalId, picks) {
      const data = await authed<{ input: BattleInput; winner: 'defender' | 'attacker'; ticks: number; loot: Stores; trophies: number; rival_level: number; report: PvpReport; city: { revision: number; state: unknown } }>('POST', '/world/attack', { target_id: rivalId, squads: picks });
      const state = normaliseSave(data.city.state, clock());
      if (!state) throw new ApiError('BAD_RESPONSE', 200, 'Máy chủ trả lời không đúng định dạng. Vui lòng thử lại.');
      revision = data.city.revision; pending = null; // the server's copy is now the newest
      return { input: data.input, winner: data.winner, ticks: data.ticks, loot: data.loot, trophies: data.trophies, rivalLevel: data.rival_level, report: data.report, state };
    },
    ranking: async () => { const data = await authed<{ top: RankEntry[]; me: RankEntry; reports: PvpReport[] }>('GET', '/ranking'); return { top: data.top, me: data.me, reports: data.reports }; },
    // The server has no reset call yet, so the city is overwritten with a brand-new one. What the server keeps
    // itself (banner, Kim ngân, trophies, the shield's start) stays until it offers a reset of its own.
    async resetPlayer() {
      if (timer) { clearTimeout(timer); timer = null; }
      pending = null; await saving;
      const fresh = createInitialState(clock());
      revision = (await authed<{ revision: number }>('PUT', '/city', { state: fresh, base_revision: revision })).revision;
    },
    submitBattle: (_session, claim) => authed<{ accepted: boolean }>('POST', '/battles', { kind: claim.kind, input: claim.input, winner: claim.winner, ticks: claim.ticks, ...(claim.campId ? { camp_id: claim.campId } : {}) }),
  };
}
