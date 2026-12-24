import { JOBS, JOB_IDS, RESOURCES, RESOURCE_IDS } from '../../game/data';
import { population, taxCap, taxPerMinute, yieldPerMinute } from '../../game/state';
import { icon } from '../icons';
import { num, rate } from '../format';
import type { PanelDef } from './types';

export const treasuryPanel: PanelDef = {
  title: 'Ngân khố',
  render({ state: s }) {
    const pending = Math.floor(s.pendingTax), cap = taxCap(s);
    const yields = (job: (typeof JOB_IDS)[number]) => RESOURCE_IDS.filter((id) => JOBS[job].yield[id]).map((id) => `${rate(s.jobs[job] * JOBS[job].yield[id]!)} ${RESOURCES[id].name.toLowerCase()}`).join(', ') || '—';
    const rows = JOB_IDS.map((id) => `<tr><th scope="row">${JOBS[id].name}<small>${JOBS[id].place}</small></th><td>${s.jobs[id]}</td><td>${rate(s.jobs[id] * JOBS[id].taxPerMin)}</td><td>${yields(id)}</td></tr>`).join('');
    const totals = RESOURCE_IDS.map((id) => `${rate(yieldPerMinute(s, id))} ${RESOURCES[id].name.toLowerCase()}`).join(', ');
    return `<div class="balance">${icon('coin', 36)}<div><span>Trong ngân khố</span><strong>${num(s.treasury)} vàng</strong></div></div>
      <div class="pending"><div><span>Thuế chờ thu</span><strong>${num(pending)} / ${num(cap)}</strong><progress max="${cap}" value="${pending}" aria-label="Thuế chờ thu"></progress></div>
        <button type="button" class="primary" data-action="collect" ${pending ? '' : 'disabled'}>Thu thuế</button></div>
      <table><caption>Dân làm lụng và nộp thuế, mỗi phút</caption>
        <thead><tr><th scope="col">Nghề</th><th scope="col">Dân</th><th scope="col">Thuế</th><th scope="col">Sản lượng</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><th scope="row">Tổng</th><td>${population(s) - s.idle}</td><td>${rate(taxPerMinute(s))}</td><td>${totals}</td></tr></tfoot></table>
      <p class="hint">Thuế tự dồn lại kể cả khi bạn rời game, tối đa ${num(cap)} vàng và 8 giờ vắng mặt. Phân công dân ở bảng Dân.</p>`;
  },
};
