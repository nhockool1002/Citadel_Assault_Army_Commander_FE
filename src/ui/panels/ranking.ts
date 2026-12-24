import { UNITS, type UnitId } from '../../game/data';
import { num } from '../format';
import type { PanelDef } from './types';

export const rankingPanel: PanelDef = {
  title: 'Bảng xếp hạng',
  onOpen: (c) => c.host.loadRanking(),
  render({ ui }) {
    const r = ui.ranking;
    if (!r) return '<p class="hint">Đang tải bảng xếp hạng…</p>';
    const lost = (list: Partial<Record<UnitId, number>>) => (Object.keys(list) as UnitId[]).filter((u) => list[u]).map((u) => `${list[u]} ${UNITS[u].name.toLowerCase()}`).join(', ') || 'không ai';
    return `<ul class="facts"><li>Hạng của bạn <b>${r.me.rank}</b></li><li>Cúp <b>${num(r.me.trophies)}</b></li></ul>
      <table><caption>Xếp theo số cúp. Thắng một thành xếp trên thì được nhiều cúp hơn.</caption>
        <thead><tr><th scope="col">Hạng · Người chơi</th><th scope="col">Cấp</th><th scope="col">Cúp</th></tr></thead>
        <tbody>${r.top.map((e) => `<tr${e.me ? ' class="me"' : ''}><th scope="row">${e.rank}. ${e.name}${e.me ? ' (bạn)' : ''}<small>${e.cityName}</small></th><td>${e.level}</td><td>${num(e.trophies)}</td></tr>`).join('')}</tbody></table>
      <h3>Trận gần đây</h3>` + (r.reports.length ? '<ul class="rows">' + r.reports.map((p) =>
        `<li class="row"><div class="row-main"><strong>${p.role === 'attack' ? `Công thành ${p.rivalName}` : `${p.rivalName} công thành bạn`} · ${p.won ? 'thắng' : 'thua'}</strong>
          <small>Diệt ${p.enemyKilled}/${p.enemyTotal} · mất ${lost(p.lost)}</small><small>${p.role === 'attack' ? 'Thu về' : 'Bị lấy'}: ${num(p.loot.gold)} vàng, ${num(p.loot.food)} lương thực, ${num(p.loot.wood)} gỗ, ${num(p.loot.stone)} đá · ${p.trophies >= 0 ? '+' : ''}${p.trophies} cúp</small></div></li>`).join('') + '</ul>'
        : '<p class="hint">Chưa có trận nào với người chơi khác. Mở Xuất chinh để do thám và công thành.</p>');
  },
};
