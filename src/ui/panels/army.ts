import { armySize, barracksLevel, queueCap, speedUpTraining, train, trainBlocker, unitStats, unitUpgradeBlocker, upgradeCost, upgradeUnit } from '../../game/army';
import { CONSTANTS, UNITS, UNIT_IDS, costLabel, type UnitId } from '../../game/data';
import { raidTemplate } from '../../game/raid';
import { charSprite, clock } from '../format';
import type { PanelDef } from './types';

export const armyPanel: PanelDef = {
  title: 'Quân đội',
  render({ state: s, now, assets }) {
    const level = barracksLevel(s), raid = raidTemplate(s), enemy = UNIT_IDS.filter((u) => raid.army[u]).map((u) => `${raid.army[u]} ${UNITS[u].name.toLowerCase()}`).join(', ');
    const speedups = s.inventory[CONSTANTS.speedupItem] ?? 0, queue = s.army.queue;
    let html = `<ul class="facts"><li>Quân số <b>${armySize(s)}</b></li><li>Nhà luyện binh <b>${level ? `cấp ${level}` : 'chưa có'}</b></li><li>Đang luyện <b>${queue.length}/${queueCap(s)}</b></li></ul>
      <div class="row"><div class="row-main"><strong>${raid.name} tới sau ${clock(s.raid.nextAt - now)}</strong><small>${enemy}${raid.ram ? ' · có xe húc' : ''} · ${raid.ladders} thang</small></div><button type="button" class="primary" data-action="raid">Đánh ngay</button></div>`;
    if (!level) html += '<p class="warn">Chưa có nhà luyện binh. Xây ở bảng Xây dựng để luyện thêm lính.</p>';
    if (queue.length) html += `<div class="row"><div class="row-main"><strong>Đang luyện ${UNITS[queue[0].unit].name.toLowerCase()} · còn ${clock(queue[0].doneAt - now)}</strong><small>${queue.length > 1 ? `Còn ${queue.length - 1} lính xếp hàng, xong hết sau ${clock(queue[queue.length - 1].doneAt - now)}` : 'Không còn ai xếp hàng'}</small></div><button type="button" class="ghost" data-action="speed-train" ${speedups ? '' : 'disabled'}>Tăng tốc<small>còn ${speedups} lệnh</small></button></div>`;
    html += '<h3>Binh chủng</h3><ul class="rows">' + UNIT_IDS.map((unit) => {
      const def = UNITS[unit], lv = s.army.levels[unit], stats = unitStats(unit, lv), blocker = trainBlocker(s, unit), upBlocker = unitUpgradeBlocker(s, unit), maxed = lv >= CONSTANTS.unitUpgrade.maxLevel;
      return `<li class="row unit">${charSprite(assets.chars, 24)}<div class="row-main"><strong>${def.name} × ${s.army.units[unit]} <small>cấp ${lv}</small></strong><small>${stats.hp} máu · ${stats.attack} công${def.ranged ? ' · bắn xa' : ''}</small><small>Luyện: ${costLabel(def.cost)} · ${clock(def.trainSec * 1000)}</small>${blocker ? `<small class="blocked">${blocker}</small>` : ''}</div>
        <div class="stack"><button type="button" class="primary" data-action="train" data-unit="${unit}" ${blocker ? 'disabled' : ''}>Luyện</button>
        <button type="button" class="ghost" data-action="unit-up" data-unit="${unit}" ${upBlocker ? 'disabled' : ''} title="${maxed ? 'Đã đạt cấp tối đa' : upBlocker ?? costLabel(upgradeCost(s, unit))}">${maxed ? 'Tối đa' : 'Lên cấp'}</button></div></li>`;
    }).join('') + '</ul><p class="hint">Lên cấp một binh chủng: +20% máu và công cho mọi lính loại đó. Lính đứng gác trên tường; cung thủ lên tường trước.</p>';
    return html;
  },
  actions: {
    train: (el, c) => { const unit = el.dataset.unit as UnitId; if (train(c.state, unit, c.now)) c.toast(`Bắt đầu luyện 1 ${UNITS[unit].name.toLowerCase()}`); },
    'unit-up': (el, c) => { const unit = el.dataset.unit as UnitId; if (upgradeUnit(c.state, unit)) c.toast(`${UNITS[unit].name} lên cấp ${c.state.army.levels[unit]}`); },
    'speed-train': (_el, c) => { if (speedUpTraining(c.state, c.now)) c.toast('Đã rút ngắn 5 phút luyện binh'); },
    raid: (_el, c) => { c.close(); c.host.startRaid(); },
  },
};
