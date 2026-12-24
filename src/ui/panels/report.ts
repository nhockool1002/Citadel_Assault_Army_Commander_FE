import { ITEMS, UNITS, type UnitId } from '../../game/data';
import { num } from '../format';
import type { PanelDef } from './types';

export const reportPanel: PanelDef = {
  title: 'Chiến báo',
  render({ state: s }) {
    const r = s.raid.lastReport;
    if (!r) return '<p class="hint">Chưa có trận nào.</p>';
    const lost = (Object.keys(r.lost) as UnitId[]).map((u) => `${r.lost[u]} ${UNITS[u].name.toLowerCase()}`).join(', ') || 'không ai';
    const items = Object.entries(r.loot.items).map(([id, n]) => `${n} × ${ITEMS[id]?.name ?? id}`).join(', ');
    return `<div class="verdict ${r.won ? 'won' : 'lost'}"><strong>${r.won ? 'Giữ được thành' : 'Thành thất thủ'}</strong><span>${r.name}${r.auto ? ' tấn công lúc bạn vắng mặt' : ''}</span></div>
      <ul class="facts column"><li>Diệt địch <b>${r.enemyKilled}/${r.enemyTotal}</b></li><li>Lính tử trận <b>${lost}</b></li><li>Dân thiệt mạng <b>${r.civiliansLost}</b></li><li>Cổng thành mất <b>${num(r.gateDamage)} máu</b></li>
      ${r.won ? `<li>Chiến lợi phẩm <b>${num(r.loot.gold)} vàng${items ? `, ${items}` : ''}</b></li>` : `<li>Bị cướp <b>${num(r.penalty.gold)} vàng, ${num(r.penalty.food)} lương thực</b></li>`}</ul>
      <p class="hint">${r.civiliansLost ? 'Dân thiệt mạng là những người không có chỗ trú. Xây thêm nhà để họ có nơi ẩn nấp.' : 'Sửa cổng ở bảng Xây dựng trước đợt sau.'}</p>
      <button type="button" class="primary" data-action="close">Đóng</button>`;
  },
};
