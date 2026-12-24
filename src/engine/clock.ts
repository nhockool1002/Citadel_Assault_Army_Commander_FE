/**
 * The game's clock. It follows the server's time once the offset is known, so shields, builds and
 * marches cannot be hurried by changing the device's clock. Game logic never calls this: it gets
 * `now` as an argument.
 */
let offset = 0;
export const now = (): number => Date.now() + offset;
/** Tell the clock what the server's time was at this moment. */
export const syncClock = (serverNow: number): void => { offset = serverNow - Date.now(); };
