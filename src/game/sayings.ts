import data from '../data/sayings.json';

export type Speaker = 'soldier' | 'idle' | 'fisher' | 'farmer' | 'hunter' | 'lumberjack' | 'mason';

/** How many different lines this speaker can come out with (opening × body × ending). */
export const sayingCount = (who: Speaker): number =>
  (data.openers.any.length + (who === 'soldier' ? data.openers.soldier : data.openers.citizen).length) * (data.common.length + data[who].length) * data.endings.length;

/** A passing remark, put together at random from an opening, something to say, and a way to end it. */
export function saying(who: Speaker, rnd: () => number = Math.random): string {
  const of = <T>(list: T[]): T => list[Math.floor(rnd() * list.length)];
  const opener = of([...data.openers.any, ...(who === 'soldier' ? data.openers.soldier : data.openers.citizen)]);
  // Their own trade comes up more often than small talk.
  const body = rnd() < 0.6 ? of(data[who]) : of(data.common), line = (opener ? opener + ' ' : '') + body + of(data.endings);
  return line.charAt(0).toUpperCase() + line.slice(1);
}
