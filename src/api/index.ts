import type { KeyValueStore } from '../platform';
import { createHttpApi } from './http';
import { createMockApi } from './mock';
import type { GameApi } from './types';

/**
 * The one place that decides which backend the game talks to.
 * VITE_BACKEND=live uses dev1002-api-center through the signing gateway; anything else uses the
 * mock that lives on the device. VITE_API_URL points at the gateway when the game is not served
 * from the same origin (the APK and IPA builds), e.g. https://your-site.vercel.app/api/gc.
 */
export const isLive = import.meta.env.VITE_BACKEND === 'live';
export const getApi = (store: KeyValueStore): GameApi => (isLive ? createHttpApi(store, import.meta.env.VITE_API_URL || '/api/gc') : createMockApi(store));

export { ApiError } from './types';
export type { Account, BattleClaim, GameApi, LoginInput, RegisterInput, Session } from './types';
