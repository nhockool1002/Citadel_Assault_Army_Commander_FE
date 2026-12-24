import type { KeyValueStore } from '../platform';
import { createMockApi } from './mock';
import type { GameApi } from './types';

/** The one place that decides which backend the game talks to. Swap in the HTTP client here when it exists. */
export const getApi = (store: KeyValueStore): GameApi => createMockApi(store);

const DEVICE_KEY = 'citadel-assault.device';
/** A stable id for this install, made once. It only names the device; it is not a secret. */
export async function deviceId(store: KeyValueStore): Promise<string> {
  const known = await store.get(DEVICE_KEY);
  if (known) return known;
  const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
  await store.set(DEVICE_KEY, id);
  return id;
}

export type { BattleClaim, GameApi, Session } from './types';
