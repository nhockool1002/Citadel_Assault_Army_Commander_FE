import { mockApi } from './mock';
import type { GameApi } from './types';

/** The one place that decides which backend the game talks to. Swap in the HTTP client here when it exists. */
export const getApi = (): GameApi => mockApi;
export type { GameApi } from './types';
