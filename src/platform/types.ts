/**
 * Everything the game needs from the host it runs on. The game talks only to this interface,
 * so the same source runs in a browser and inside the Android / iOS shells.
 */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

export interface Platform {
  readonly name: 'web' | 'android' | 'ios';
  readonly storage: KeyValueStore;
  /** App sent to the background or about to close: save now. */
  onPause(listener: () => void): void;
  /** App back in front: catch up on the time away. */
  onResume(listener: () => void): void;
  /** Hardware or gesture "back". Return true when handled; otherwise the host applies its default. */
  onBack(handler: () => boolean): void;
}
