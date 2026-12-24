import type { CampDef } from '../game/expedition';
import type { Grant } from '../game/city';
import campsJson from './mock/camps.json';
import grantsJson from './mock/grants.json';
import type { GameApi } from './types';

/** Stand-in backend: serves the JSON in ./mock after a short delay, like a network call would. */
const reply = <T>(data: T, ms = 120): Promise<T> => new Promise((resolve) => setTimeout(() => resolve(structuredClone(data)), ms));

export const mockApi: GameApi = {
  listCamps: () => reply(campsJson as unknown as CampDef[]),
  // To try a gift, add e.g. { "id": "gift-1", "kimNgan": 100, "reason": "Quà admin" } to mock/grants.json.
  listGrants: () => reply(grantsJson as Grant[]),
};
