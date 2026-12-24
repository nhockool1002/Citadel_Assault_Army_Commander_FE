import { completeTraining } from './army';
import { completeConstruction } from './buildings';
import type { UnitId } from './data';
import type { GameState } from './state';

/**
 * Shortcuts for trying the game out during development. They change the city directly, skipping
 * cost and time. The menu that calls them is hidden unless the build has it switched on.
 */
export interface DevAction { id: string; label: string; tip: string; run(s: GameState, now: number): string }
/** Wiping the player is not a change to the city: the HUD asks the game to do it, after a second tap. */
/** Calls the next bot raid in at once, shield or no shield. Done by the game, not by a change to the city. */
export const DEV_RAID = { id: 'raid', label: 'BOT tấn công', tip: 'Gọi đợt bot công thành tới ngay, kể cả khi còn khiên. Trận tính thật: thắng có chiến lợi phẩm, thua mất vàng và lương thực.' };
/** Every soldier shouts together. Sound and show only. */
export const DEV_SHOUT = { id: 'shout', label: 'Hô', tip: 'Toàn quân đồng thanh hô lớn ba tiếng theo nhịp trống. Cần bật âm thanh.' };
export const DEV_RESET = { id: 'reset', label: 'Xoá dữ liệu người chơi', tip: 'Xoá sạch thành, quân, dân và kho để chơi lại từ đầu. Không hoàn tác được. Bấm hai lần để xác nhận.' };

const RECRUITS: Array<[UnitId, number]> = [['militia', 25], ['spearman', 25], ['archer', 25], ['shield', 25]];

export const DEV_ACTIONS: DevAction[] = [
  { id: 'gold', label: '+9.999 vàng', tip: 'Cộng thẳng 9.999 vàng vào ngân khố.',
    run: (s) => { s.treasury += 9999; return 'Đã cộng 9.999 vàng'; } },
  { id: 'wood', label: '+9.999 gỗ', tip: 'Cộng thẳng 9.999 gỗ vào kho, vượt cả sức chứa.',
    run: (s) => { s.resources.wood += 9999; return 'Đã cộng 9.999 gỗ'; } },
  { id: 'stone', label: '+9.999 đá', tip: 'Cộng thẳng 9.999 đá vào kho, vượt cả sức chứa.',
    run: (s) => { s.resources.stone += 9999; return 'Đã cộng 9.999 đá'; } },
  { id: 'army', label: '+100 quân', tip: 'Thêm 25 dân binh, 25 giáo binh, 25 cung thủ và 25 khiên binh, không cần nhà luyện binh.',
    run: (s) => { for (const [unit, n] of RECRUITS) s.army.units[unit] += n; return 'Đã thêm 100 quân'; } },
  { id: 'people', label: '+100 dân', tip: 'Thêm 100 dân chưa có việc. Vượt chỗ ở thì họ sẽ chạy loạn khi bị công thành.',
    run: (s) => { s.idle += 100; return 'Đã thêm 100 dân'; } },
  { id: 'finish', label: 'Hoàn thành công trình', tip: 'Xong ngay mọi công trình và tường đang xây hoặc nâng cấp, cùng hàng đợi luyện binh.',
    run: (s, now) => {
      let count = 0;
      for (const b of s.buildings) if (b.busyUntil > now) { b.busyUntil = now; count++; }
      if (s.wall.busyUntil > now) { s.wall.busyUntil = now; count++; }
      const training = s.army.queue.length;
      for (const q of s.army.queue) q.doneAt = now;
      completeConstruction(s, now); completeTraining(s, now);
      return count || training ? `Đã xong ${count} công trình${training ? ` và ${training} lính đang luyện` : ''}` : 'Không có gì đang xây hay đang luyện';
    } },
];
