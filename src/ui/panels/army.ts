import { armySize, barracksLevel, batchCost, queueCap, speedUpTraining, train, trainBlocker, unitStats, unitUpgradeBlocker, upgradeCost, upgradeUnit } from '../../game/army';
import { CONSTANTS, UNITS, UNIT_IDS, costLabel, type UnitId } from '../../game/data';
import { forecastRaid, raidTemplate } from '../../game/raid';
import { shieldRemaining } from '../../game/state';
import { clock, memo, odds, soldierSprite, sprite, thumb } from '../format';
import type { PanelDef } from './types';

const forecasts = memo<number>();

export const armyPanel: PanelDef = {
  title: 'Quân đội',
  render({ state: s, now, assets }) {
    const level = barracksLevel(s), raid = raidTemplate(s), enemy = UNIT_IDS.filter((u) => raid.army[u]).map((u) => `${raid.army[u]} ${UNITS[u].name.toLowerCase()}`).join(', ');
    const speedups = s.inventory[CONSTANTS.speedupItem] ?? 0, queue = s.army.queue;
    const shield = shieldRemaining(s, now), away = s.expedition ? s.expedition.squads.reduce((n, q) => n + q.count, 0) : 0;
    const picture = (unit: UnitId) => UNITS[unit].kind === 'tower' ? thumb(assets, 'siege_tower_y') : UNITS[unit].kind === 'cannon' ? thumb(assets, 'cannon_sw') : UNITS[unit].kind === 'cavalry' ? sprite({ ...assets.horse, url: assets.horse.image.src, rows: ['horse'], baseY: assets.horse.footY }, 'horse', 0, 1) : soldierSprite(assets.chars);
    let html = `<ul class="facts"><li>Quân ở nhà <b>${armySize(s)}</b></li>${away ? `<li>Đang xuất chinh <b>${away}</b></li>` : ''}<li>Nhà luyện binh <b>${level ? `cấp ${level}` : 'chưa có'}</b></li><li>Đang luyện <b>${queue.length}/${queueCap(s)}</b></li><li>Dân chưa có việc <b>${s.idle}</b></li></ul>
      <div class="row"><div class="row-main"><strong>${shield > 0 ? `Khiên tân thủ: bot chưa tấn công` : `${raid.name} tự kéo tới sau ${clock(s.raid.nextAt - now)}`}</strong><small>${shield > 0 ? `Hết khiên sau ${clock(shield)}. Đợt đầu: ` : ''}${enemy}${raid.ram ? ' · có xe húc' : ''} · ${raid.ladders} thang</small>${odds(forecasts(`${s.raid.count}|${s.gateHp}|${s.wall.level}|${UNIT_IDS.map((u) => `${s.army.units[u]}.${s.army.levels[u]}`).join(',')}`, () => forecastRaid(s)))}<small>Khiêu chiến để đánh sớm lấy chiến lợi phẩm.</small></div><button type="button" class="ghost" data-action="raid">Khiêu chiến</button></div>`;
    if (!level) html += '<p class="warn">Chưa có nhà luyện binh. Xây ở bảng Xây dựng để luyện thêm lính.</p>';
    if (queue.length) html += `<div class="row"><div class="row-main"><strong>Đang luyện ${UNITS[queue[0].unit].name.toLowerCase()} · còn ${clock(queue[0].doneAt - now)}</strong><small>${queue.length > 1 ? `Còn ${queue.length - 1} lính xếp hàng, xong hết sau ${clock(queue[queue.length - 1].doneAt - now)}` : 'Không còn ai xếp hàng'}</small></div><button type="button" class="ghost" data-action="speed-train" ${speedups ? '' : 'disabled'}>Tăng tốc<small>còn ${speedups} lệnh</small></button></div>`;
    html += '<h3>Binh chủng</h3><ul class="rows">' + UNIT_IDS.map((unit) => {
      const def = UNITS[unit], lv = s.army.levels[unit], stats = unitStats(unit, lv), blocker = trainBlocker(s, unit), upBlocker = unitUpgradeBlocker(s, unit), maxed = lv >= CONSTANTS.unitUpgrade.maxLevel;
      const role = { infantry: '', ranged: ' · bắn xa', cavalry: ' · xung kích khi cổng vỡ', tower: ' · thêm 2 đường leo tường', cannon: ' · bắn cổng và quân địch' }[def.kind];
      return `<li class="row unit">${picture(unit)}<div class="row-main"><strong>${def.name} × ${s.army.units[unit]} <small>cấp ${lv}</small></strong><small>${stats.hp} máu${stats.attack ? ` · ${stats.attack} công` : ''}${role}</small><small>Mỗi lần luyện ${def.batch} ${def.batch > 1 ? 'lính' : 'cỗ'}: ${costLabel(batchCost(unit))} · ${def.batch} dân · ${clock(def.trainSec * def.batch * 1000)}</small>${blocker ? `<small class="blocked">${blocker}</small>` : ''}</div>
        <div class="stack"><button type="button" class="primary" data-action="train" data-unit="${unit}" ${blocker ? 'disabled' : ''}>Luyện${def.batch > 1 ? ` ×${def.batch}` : ''}</button>
        <button type="button" class="ghost" data-action="unit-up" data-unit="${unit}" ${upBlocker ? 'disabled' : ''} title="${maxed ? 'Đã đạt cấp tối đa' : upBlocker ?? costLabel(upgradeCost(s, unit))}">${maxed ? 'Tối đa' : 'Lên cấp'}</button></div></li>`;
    }).join('') + '</ul><p class="hint">Lên cấp một binh chủng: +20% máu và công cho mọi lính loại đó. Pháo và cung thủ lên tường trước, kỵ binh dàn hàng sau cổng. Mỗi lính là một người dân chưa có việc rời khỏi dân số để nhập ngũ. Mọi lính đều luyện qua hàng đợi của nhà luyện binh; chuồng ngựa và xưởng khí cụ mở khoá kỵ binh, tháp, pháo.</p>';
    return html;
  },
  actions: {
    train: (el, c) => { const unit = el.dataset.unit as UnitId; if (train(c.state, unit, c.now)) c.toast(`Bắt đầu luyện ${UNITS[unit].batch} ${UNITS[unit].name.toLowerCase()}`); },
    'unit-up': (el, c) => { const unit = el.dataset.unit as UnitId; if (upgradeUnit(c.state, unit)) c.toast(`${UNITS[unit].name} lên cấp ${c.state.army.levels[unit]}`); },
    'speed-train': (_el, c) => { if (speedUpTraining(c.state, c.now)) c.toast('Đã rút ngắn 5 phút luyện binh'); },
    raid: (_el, c) => { c.close(); c.host.startRaid(); },
  },
};
