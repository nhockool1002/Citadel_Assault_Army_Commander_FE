import type { Grant } from '../game/city';
import type { CampDef } from '../game/expedition';
import { parseSave, SAVE_KEY } from '../game/storage';
import type { KeyValueStore } from '../platform';
import { simulate } from '../sim/battle';
import campsJson from './mock/camps.json';
import grantsJson from './mock/grants.json';
import { ApiError, type Account, type GameApi, type Session } from './types';

const ACCOUNTS_KEY = 'citadel-assault.accounts', SESSION_KEY = 'citadel-assault.session';
interface StoredAccount extends Account { salt: string; hash: string }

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
 * Stand-in backend. World data comes from the JSON in ./mock; accounts and cities live in the
 * device's storage. It behaves like the real thing where that matters: usernames and emails are
 * unique, a wrong password is refused, each account has its own city, and a submitted battle is
 * replayed and checked.
 */
export function createMockApi(store: KeyValueStore): GameApi {
  const accounts = async (): Promise<StoredAccount[]> => { try { return JSON.parse((await store.get(ACCOUNTS_KEY)) ?? '[]') as StoredAccount[]; } catch { return []; } };
  const cityKey = (id: string) => `${SAVE_KEY}:${id}`;
  const open = async (a: StoredAccount): Promise<Session> => {
    await store.set(SESSION_KEY, a.id);
    const city = parseSave(await store.get(cityKey(a.id)), Date.now());
    return { playerId: a.id, token: `mock-access-${a.id}`, refreshToken: `mock-refresh-${a.id}`, account: { id: a.id, username: a.username, email: a.email, displayName: a.displayName }, firstLogin: !city?.identityLocked };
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
    loadCity: async (session) => reply(parseSave(await store.get(cityKey(session.playerId)), Date.now()), 0),
    saveCity: (session, state) => store.set(cityKey(session.playerId), JSON.stringify(state)).catch(() => { /* play on without saving */ }),
    listCamps: () => reply(structuredClone(campsJson) as unknown as CampDef[]),
    // To try a gift, add e.g. { "id": "gift-1", "kimNgan": 100, "reason": "Quà admin" } to mock/grants.json.
    listGrants: () => reply(structuredClone(grantsJson) as Grant[]),
    submitBattle: (_session, claim) => { const replay = simulate(claim.input); return reply({ accepted: replay.winner === claim.winner && replay.ticks === claim.ticks }); },
  };
}
