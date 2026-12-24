import type { Platform } from './types';
import { createWebPlatform } from './web';

export type { KeyValueStore, Platform } from './types';

/** The native runtime injects `window.Capacitor` before the page's scripts run. */
const isNative = (): boolean =>
  Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());

export async function getPlatform(): Promise<Platform> {
  if (!isNative()) return createWebPlatform();
  const { createCapacitorPlatform } = await import('./capacitor');
  return createCapacitorPlatform();
}
