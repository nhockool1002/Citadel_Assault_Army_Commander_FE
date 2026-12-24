import type { KeyValueStore } from '../platform';
import { createMockApi } from './mock';
import type { GameApi } from './types';

/** The one place that decides which backend the game talks to. Swap in the HTTP client here when it exists. */
export const getApi = (store: KeyValueStore): GameApi => createMockApi(store);

export { ApiError } from './types';
export type { Account, BattleClaim, GameApi, LoginInput, RegisterInput, Session } from './types';
