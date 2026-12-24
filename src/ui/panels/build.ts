import { buildBlocker, gateMaxHp, gateRepairCost, isBusy, levelDef, repairGate, speedUp, startUpgrade, startWallUpgrade, upgradeBlocker, wallUpgradeBlocker } from '../../game/buildings';
import { BUILDINGS, BUILDING_TYPES, CONSTANTS, ITEMS, WALLS, costLabel, type BuildingType } from '../../game/data';
import { hallLevel } from '../../game/state';
import { clock, num, thumb } from '../format';
import type { PanelDef } from './types';

const benefit = (type: BuildingType, level: number): string => {
  const def = levelDef(type, level);
  if (def.note) return def.note;
  if (def.capacity) return `chứa ${def.capacity} dân`;
  if (def.queue) return `luyện ${def.queue} lính cùng lúc`;
  if (def.capMultiplier) return `sức chứa kho ×${def.capMultiplier}`;
  return 'cấp của thành';
};

export const buildPanel: PanelDef = {
  title: 'Xây dựng',
  render({ state: s, now, assets }) {
    const speedups = s.inventory[CONSTANTS.speedupItem] ?? 0;
    const speedButton = (id: string) => `<button type="button" class="ghost" data-action="speed" data-id="${id}" ${speedups ? '' : 'disabled'}>Tăng tốc<small>còn ${speedups} lệnh</small></button>`;
    let html = `<ul class="facts"><li>Cấp thành <b>${hallLevel(s)}</b></li><li>Công trình không vượt cấp nhà lãnh đạo</li></ul><h3>Xây mới</h3><ul class="rows">` +
      BUILDING_TYPES.filter((t) => t !== 'leader_hall').map((type) => {
        const def = BUILDINGS[type], first = levelDef(type, 1), blocker = buildBlocker(s, type), have = s.buildings.filter((b) => b.type === type).length;
        return `<li class="row">${thumb(assets, def.sprites[0])}<div class="row-main"><strong>${def.name} <small>${have}/${def.max}</small></strong><small>${def.description}</small><small>${costLabel(first.cost)} · ${clock(first.buildSec * 1000)}</small>${blocker ? `<small class="blocked">${blocker}</small>` : ''}</div>
          <button type="button" class="primary" data-action="place" data-type="${type}" ${blocker ? 'disabled' : ''}>Đặt</button></li>`;
      }).join('') + '</ul><h3>Công trình của bạn</h3><ul class="rows">' +
      s.buildings.map((b) => {
        const def = BUILDINGS[b.type], busy = isBusy(b, now), maxed = b.level >= def.levels.length;
        if (busy) return `<li class="row"><div class="row-main"><strong>${def.name} · cấp ${b.level}</strong><small>${b.fresh ? 'Đang xây' : `Đang nâng lên cấp ${b.level + 1}`} · còn ${clock(b.busyUntil - now)}</small></div>${speedButton(String(b.id))}</li>`;
        const blocker = upgradeBlocker(s, b, now), next = maxed ? null : levelDef(b.type, b.level + 1);
        return `<li class="row"><div class="row-main"><strong>${def.name} · cấp ${b.level}</strong><small>Hiện tại: ${benefit(b.type, b.level)}${next ? ` → cấp ${b.level + 1}: ${benefit(b.type, b.level + 1)}` : ''}</small>${next ? `<small>${costLabel(next.cost)} · ${clock(next.buildSec * 1000)}</small>` : ''}${blocker && !maxed ? `<small class="blocked">${blocker}</small>` : ''}</div>
          ${maxed ? '<span class="done">Tối đa</span>' : `<button type="button" class="primary" data-action="upgrade" data-id="${b.id}" ${blocker ? 'disabled' : ''}>Nâng cấp</button>`}</li>`;
      }).join('') + '</ul><h3>Tường thành</h3><ul class="rows">';
    const wall = WALLS[s.wall.level - 1], nextWall = WALLS[s.wall.level], wallBlocker = wallUpgradeBlocker(s, now), maxHp = gateMaxHp(s);
    html += isBusy(s.wall, now)
      ? `<li class="row"><div class="row-main"><strong>Tường ${wall.material.toLowerCase()}</strong><small>Đang nâng lên ${nextWall.material.toLowerCase()} · còn ${clock(s.wall.busyUntil - now)}</small></div>${speedButton('wall')}</li>`
      : `<li class="row"><div class="row-main"><strong>Tường ${wall.material.toLowerCase()}</strong>${nextWall ? `<small>Lên ${nextWall.material.toLowerCase()}: cổng ${nextWall.gateHp} máu, che chắn tốt hơn</small><small>${costLabel(nextWall.cost)} · ${clock(nextWall.buildSec * 1000)}</small>` : '<small>Vật liệu tốt nhất</small>'}${nextWall && wallBlocker ? `<small class="blocked">${wallBlocker}</small>` : ''}</div>
        ${nextWall ? `<button type="button" class="primary" data-action="wall" ${wallBlocker ? 'disabled' : ''}>Nâng cấp</button>` : '<span class="done">Tối đa</span>'}</li>`;
    const kits = s.inventory[CONSTANTS.repairItem] ?? 0, stone = gateRepairCost(s), damaged = s.gateHp < maxHp;
    html += `<li class="row"><div class="row-main"><strong>Cổng thành · ${num(s.gateHp)}/${num(maxHp)} máu</strong><progress max="${maxHp}" value="${s.gateHp}" aria-label="Máu cổng thành"></progress>${damaged ? `<small>Sửa bằng ${kits ? `1 ${ITEMS[CONSTANTS.repairItem].name.toLowerCase()}` : `${stone} đá`}</small>` : '<small>Nguyên vẹn</small>'}</div>
      <button type="button" class="ghost" data-action="repair" ${damaged && (kits || s.resources.stone >= stone) ? '' : 'disabled'}>Sửa cổng</button></li></ul>`;
    return html;
  },
  actions: {
    place: (el, c) => { c.close(); c.host.startPlacement(el.dataset.type as BuildingType); },
    upgrade: (el, c) => { if (startUpgrade(c.state, Number(el.dataset.id), c.now)) c.toast('Bắt đầu nâng cấp'); },
    wall: (_el, c) => { if (startWallUpgrade(c.state, c.now)) c.toast('Bắt đầu nâng cấp tường thành'); },
    speed: (el, c) => { if (speedUp(c.state, el.dataset.id === 'wall' ? null : Number(el.dataset.id), c.now)) c.toast('Đã rút ngắn 5 phút'); },
    repair: (_el, c) => { const how = repairGate(c.state); if (how) c.toast(how === 'kit' ? 'Đã sửa cổng bằng bộ sửa tường' : 'Đã sửa cổng bằng đá'); },
  },
};
