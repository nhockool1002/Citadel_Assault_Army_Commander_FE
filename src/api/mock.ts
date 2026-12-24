import type { Grant } from '../game/city';
import type { CampDef } from '../game/expedition';
import { parseSave, SAVE_KEY } from '../game/storage';
import type { KeyValueStore } from '../platform';
import { simulate } from '../sim/battle';
import campsJson from './mock/camps.json';
import grantsJson from './mock/grants.json';
import type { GameApi, Session } from './types';

const ACCOUNT_KEY = 'citadel-assault.account';

/** A short delay, like a network call would have. */
const reply = <T>(data: T, ms = 80): Promise<T> => new Promise((resolve) => setTimeout(() => resolve(data), ms));

/**
 * Stand-in backend. World data comes from the JSON in ./mock; the player's account and city live in
 * the device's storage. It behaves like the real thing where that matters: sign-in creates the
 * account once, and a submitted battle is replayed and checked.
 */
export function createMockApi(store: KeyValueStore): GameApi {
  return {
    async signIn(deviceId) {
      const known = await store.get(ACCOUNT_KEY);
      if (known) return reply<Session>({ ...(JSON.parse(known) as Session), firstLogin: false });
      const session: Session = { playerId: `local-${deviceId}`, token: `mock-${deviceId}`, firstLogin: true };
      await store.set(ACCOUNT_KEY, JSON.stringify(session));
      return reply(session);
    },
    serverTime: () => reply(Date.now(), 0),
    loadCity: async () => reply(parseSave(await store.get(SAVE_KEY), Date.now()), 0),
    saveCity: (_session, state) => store.set(SAVE_KEY, JSON.stringify(state)).catch(() => { /* play on without saving */ }),
    listCamps: () => reply(structuredClone(campsJson) as unknown as CampDef[]),
    // To try a gift, add e.g. { "id": "gift-1", "kimNgan": 100, "reason": "Quà admin" } to mock/grants.json.
    listGrants: () => reply(structuredClone(grantsJson) as Grant[]),
    submitBattle: (_session, claim) => { const replay = simulate(claim.input); return reply({ accepted: replay.winner === claim.winner && replay.ticks === claim.ticks }); },
  };
}
