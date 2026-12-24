import { ITEMS, RESOURCES, RESOURCE_IDS, UNITS, UNIT_IDS, type UnitId } from '../../game/data';
import { campReadyAt, expeditionBlocker, forecastAssault, pickedCount, sendExpedition, type CampDef } from '../../game/expedition';
import { barracksLevel } from '../../game/army';
import { armySize } from '../../game/army';
import { hallLevel } from '../../game/state';
import { clock, memo, odds } from '../format';
import type { PanelDef } from './types';

const armyLabel = (army: CampDef['army']): string => UNIT_IDS.filter((u) => army[u]).map((u) => `${army[u]} ${UNITS[u].name.toLowerCase()}`).join(', ');
const lootLabel = (camp: CampDef): string => [`${camp.loot.gold[0]}–${camp.loot.gold[1]} vàng`,
  ...RESOURCE_IDS.filter((id) => camp.loot.resources[id]).map((id) => `${camp.loot.resources[id]} ${RESOURCES[id].name.toLowerCase()}`),
  ...Object.entries(camp.loot.items).map(([id, n]) => `${n} × ${ITEMS[id]?.name ?? id}`)].join(' · ');

const forecasts = memo<number>();

export const worldPanel: PanelDef = {
  title: 'Xuất chinh',
  render({ state: s, now, ui, camps }) {
    for (const u of UNIT_IDS) ui.picks[u] = Math.max(0, Math.min(ui.picks[u] ?? 0, s.army.units[u])); // never more than are home
    const e = s.expedition, picked = pickedCount(ui.picks), home = armySize(s);
    let html = '';
    if (e) html += `<div class="row"><div class="row-main"><strong>${e.report ? `Quân đang về từ ${e.camp.name}` : `Đang hành quân tới ${e.camp.name}`} · còn ${clock((e.report ? e.returnAt : e.arriveAt) - now)}</strong>
      <small>${e.report ? (e.report.won ? 'Thắng trận. Chiến lợi phẩm vào kho khi quân về tới thành.' : 'Thua trận. Tàn quân đang rút về.') : `${armyLabel(Object.fromEntries(e.squads.map((q) => [q.unit, q.count])))} · tới nơi là đánh ngay`}</small></div>
      ${e.report ? '<button type="button" class="ghost" data-action="report">Chiến báo</button>' : ''}</div>`;
    html += `<ul class="facts"><li>Quân ở nhà <b>${home}</b></li><li>Đã chọn <b>${picked}</b></li><li>Ở lại giữ thành <b>${home - picked}</b></li></ul>`;
    const owned = UNIT_IDS.filter((u) => s.army.units[u] > 0);
    html += '<h3>Chọn quân</h3>' + (owned.length ? '<ul class="rows">' + owned.map((u) => {
      const n = ui.picks[u] ?? 0, have = s.army.units[u], name = UNITS[u].name.toLowerCase();
      return `<li class="row"><div class="row-main"><strong>${UNITS[u].name} <small>có ${have} · cấp ${s.army.levels[u]}</small></strong></div>
        <div class="stepper"><button type="button" data-action="pick" data-unit="${u}" data-delta="-1" aria-label="Bớt ${name}" ${n ? '' : 'disabled'}>−</button><b>${n}</b><button type="button" data-action="pick" data-unit="${u}" data-delta="1" aria-label="Thêm ${name}" ${n < have ? '' : 'disabled'}>+</button></div>
        <button type="button" class="ghost" data-action="pick-all" data-unit="${u}" ${n < have ? '' : 'disabled'}>Tất cả</button></li>`;
    }).join('') + '</ul>' : '<p class="warn">Không có quân ở nhà. Luyện lính ở bảng Quân đội.</p>');
    html += '<h3>Trại địch</h3><ul class="rows">' + camps.map((camp) => {
      const key = `${camp.id}|${barracksLevel(s)}|${UNIT_IDS.map((u) => `${ui.picks[u] ?? 0}.${s.army.levels[u]}`).join(',')}`;
      const blocker = expeditionBlocker(s, camp, ui.picks, now), cooling = campReadyAt(s, camp) > now, hard = camp.level > hallLevel(s);
      return `<li class="row"><div class="row-main"><strong>${camp.name} <small>cấp ${camp.level}${hard ? ' · quá sức thành cấp ' + hallLevel(s) : ''}</small></strong><small>Quân giữ trại: ${armyLabel(camp.army)}</small><small>Chiến lợi phẩm: ${lootLabel(camp)}</small><small>Hành quân ${clock(camp.marchSec * 1000)} mỗi lượt</small>${picked && !cooling ? odds(forecasts(key, () => forecastAssault(s, camp, ui.picks))) : ''}
        ${cooling ? `<small class="blocked">Dựng lại sau ${clock(campReadyAt(s, camp) - now)}</small>` : blocker && picked ? `<small class="blocked">${blocker}</small>` : ''}</div>
        <button type="button" class="primary" data-action="send" data-camp="${camp.id}" ${blocker ? 'disabled' : ''}>Xuất quân</button></li>`;
    }).join('') + '</ul>';
    return html + '<p class="hint">Quân đi đánh thì không giữ thành: bot vẫn có thể kéo tới khi bạn vắng quân. Bộ binh mang theo thang; có nhà luyện binh cấp 2 thì mang thêm xe húc cổng. Tháp công thành thêm đường leo tường, pháo hồng y bắn sập cổng. Hạ một trại làm đợt cướp kế tiếp lùi lại 15 phút.</p>';
  },
  actions: {
    pick: (el, c) => { const u = el.dataset.unit as UnitId; c.ui.picks[u] = (c.ui.picks[u] ?? 0) + (el.dataset.delta === '1' ? 1 : -1); },
    'pick-all': (el, c) => { const u = el.dataset.unit as UnitId; c.ui.picks[u] = c.state.army.units[u]; },
    send: (el, c) => {
      const camp = c.camps.find((x) => x.id === el.dataset.camp);
      if (camp && sendExpedition(c.state, camp, c.ui.picks, c.now)) { c.ui.picks = {}; c.toast(`Quân lên đường tới ${camp.name}`); }
    },
    report: (_el, c) => { c.state.lastBattle = 'expedition'; c.open('report'); },
  },
};
