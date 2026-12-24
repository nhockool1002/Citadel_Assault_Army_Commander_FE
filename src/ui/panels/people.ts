import { CONSTANTS, JOBS, JOB_IDS, RESOURCES, RESOURCE_IDS, type JobId } from '../../game/data';
import { assignJob, housingCapacity, population } from '../../game/state';
import { rate } from '../format';
import type { PanelDef } from './types';

export const peoplePanel: PanelDef = {
  title: 'Dân trong thành',
  render({ state: s }) {
    const pop = population(s), beds = housingCapacity(s), homeless = Math.max(0, pop - beds);
    const yields = (job: JobId) => [`${rate(JOBS[job].taxPerMin)} thuế`, ...RESOURCE_IDS.filter((id) => JOBS[job].yield[id]).map((id) => `${rate(JOBS[job].yield[id]!)} ${RESOURCES[id].name.toLowerCase()}`)].join(' · ');
    return `<ul class="facts"><li>Dân số <b>${pop}/${beds}</b></li><li>Chưa có việc <b>${s.idle}</b></li></ul>` +
      (homeless ? `<p class="warn">${homeless} người chưa có chỗ ở. Khi bị công thành họ sẽ chạy loạn ngoài đường.</p>`
        : pop < beds ? `<p class="hint">Còn ${beds - pop} chỗ trống: cứ ${CONSTANTS.growthMinPerCitizen} phút có thêm một người dọn tới, miễn là còn lương thực.</p>`
        : '<p class="hint">Nhà đã kín chỗ. Xây thêm hoặc nâng cấp nhà dân để dân số tăng tiếp.</p>') +
      '<h3>Phân công</h3><ul class="rows">' + JOB_IDS.map((job) => `<li class="row"><div class="row-main"><strong>${JOBS[job].name}</strong><small>${JOBS[job].place}</small><small>Mỗi người, mỗi phút: ${yields(job)}</small></div>
        <div class="stepper"><button type="button" data-action="job" data-job="${job}" data-delta="-1" aria-label="Bớt người ${JOBS[job].name.toLowerCase()}" ${s.jobs[job] ? '' : 'disabled'}>−</button><b>${s.jobs[job]}</b><button type="button" data-action="job" data-job="${job}" data-delta="1" aria-label="Thêm người ${JOBS[job].name.toLowerCase()}" ${s.idle ? '' : 'disabled'}>+</button></div></li>`).join('') + '</ul>';
  },
  actions: { job: (el, c) => { assignJob(c.state, el.dataset.job as JobId, el.dataset.delta === '1' ? 1 : -1); } },
};
