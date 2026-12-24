import { ITEMS, RESOURCES, RESOURCE_IDS, UNITS, type UnitId } from '../../game/data';
import { clock, num } from '../format';
import type { PanelDef } from './types';

const troops = (list: Partial<Record<UnitId, number>>): string => (Object.keys(list) as UnitId[]).filter((u) => list[u]).map((u) => `${list[u]} ${UNITS[u].name.toLowerCase()}`).join(', ') || 'không ai';
const itemList = (items: Record<string, number>): string => Object.entries(items).map(([id, n]) => `${n} × ${ITEMS[id]?.name ?? id}`).join(', ');

export const reportPanel: PanelDef = {
  title: 'Chiến báo',
  render({ state: s, now, ui }) {
    const p = s.lastBattle === 'pvp' ? ui.pvpReport : null;
    if (p) return `<div class="verdict ${p.won ? 'won' : 'lost'}"><strong>${p.won ? 'Hạ được thành' : 'Công thành thất bại'}</strong><span>Thành của ${p.rivalName}</span></div>
      <ul class="facts column"><li>Diệt địch <b>${p.enemyKilled}/${p.enemyTotal}</b></li><li>Tổn thất <b>${troops(p.lost)}</b></li>
      ${p.won ? `<li>Chiến lợi phẩm <b>${num(p.loot.gold)} vàng, ${num(p.loot.food)} lương thực, ${num(p.loot.wood)} gỗ, ${num(p.loot.stone)} đá</b></li>` : ''}<li>Cúp <b>${p.trophies >= 0 ? '+' : ''}${p.trophies}</b></li></ul>
      <p class="hint">${p.won ? 'Đối thủ được khiên vài giờ sau khi thua.' : 'Do thám trước khi đánh để chọn quân cho hợp.'} Bạn không còn khiên tân thủ.</p>
      <button type="button" class="primary" data-action="close">Đóng</button>`;
    const x = s.lastBattle === 'expedition' ? s.expeditionReport : null;
    if (x) {
      const resources = RESOURCE_IDS.filter((id) => x.loot.resources[id]).map((id) => `${x.loot.resources[id]} ${RESOURCES[id].name.toLowerCase()}`), items = itemList(x.loot.items);
      const back = s.expedition?.report === x ? `Quân về tới thành sau ${clock(s.expedition.returnAt - now)}.` : 'Quân đã về tới thành.';
      return `<div class="verdict ${x.won ? 'won' : 'lost'}"><strong>${x.won ? 'Hạ được trại' : 'Công trại thất bại'}</strong><span>${x.name}${x.auto ? ' · đánh lúc bạn vắng mặt' : ''}</span></div>
        <ul class="facts column"><li>Quân xuất trận <b>${troops(x.sent)}</b></li><li>Diệt địch <b>${x.enemyKilled}/${x.enemyTotal}</b></li><li>Tổn thất <b>${troops(x.lost)}</b></li>
        ${x.won ? `<li>Chiến lợi phẩm <b>${[`${num(x.loot.gold)} vàng`, ...resources, ...(items ? [items] : [])].join(', ')}</b></li>` : ''}</ul>
        <p class="hint">${back} ${x.won ? 'Chiến lợi phẩm vào kho khi quân về.' : 'Luyện thêm quân, hoặc mang tháp công thành và pháo cho lần sau.'}</p>
        <button type="button" class="primary" data-action="close">Đóng</button>`;
    }
    const r = s.raid.lastReport;
    if (!r) return '<p class="hint">Chưa có trận nào.</p>';
    const items = itemList(r.loot.items);
    return `<div class="verdict ${r.won ? 'won' : 'lost'}"><strong>${r.won ? 'Giữ được thành' : 'Thành thất thủ'}</strong><span>${r.name}${r.auto ? ' tấn công lúc bạn vắng mặt' : ''}</span></div>
      <ul class="facts column"><li>Diệt địch <b>${r.enemyKilled}/${r.enemyTotal}</b></li><li>Lính tử trận <b>${troops(r.lost)}</b></li><li>Dân thiệt mạng <b>${r.civiliansLost}</b></li><li>Cổng thành mất <b>${num(r.gateDamage)} máu</b></li>
      ${r.won ? `<li>Chiến lợi phẩm <b>${num(r.loot.gold)} vàng${items ? `, ${items}` : ''}</b></li>` : `<li>Bị cướp <b>${num(r.penalty.gold)} vàng, ${num(r.penalty.food)} lương thực</b></li>`}</ul>
      <p class="hint">${r.civiliansLost ? 'Dân thiệt mạng là những người không có chỗ trú. Xây thêm nhà để họ có nơi ẩn nấp.' : 'Sửa cổng ở bảng Xây dựng trước đợt sau.'}</p>
      <button type="button" class="primary" data-action="close">Đóng</button>`;
  },
};
