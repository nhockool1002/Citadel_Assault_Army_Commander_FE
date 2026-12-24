import { barracksLevel } from '../../game/army';
import { expandBlocker, expandLand, landTiles, nextLand, setColour } from '../../game/city';
import { COLOURS, LANDS, costLabel } from '../../game/data';
import { hallLevel, shieldRemaining } from '../../game/state';
import { clock, num } from '../format';
import type { PanelDef } from './types';

const swatches = (part: 'flag' | 'uniform', current: string, label: string): string =>
  `<div class="swatches" role="group" aria-label="${label}">` + COLOURS.map((c) =>
    `<button type="button" data-action="colour" data-part="${part}" data-colour="${c.id}" aria-pressed="${c.id === current}" title="${c.name}" style="--swatch:${c.hex}"><span class="sr">${c.name}</span></button>`).join('') + '</div>';

export const cityPanel: PanelDef = {
  title: 'Thành của bạn',
  render({ state: s, now }) {
    const shield = shieldRemaining(s, now), next = nextLand(s), blocker = expandBlocker(s);
    const check = (ok: boolean, text: string) => `<li class="${ok ? 'met' : 'unmet'}">${ok ? '✓' : '✗'} ${text}</li>`;
    return `<ul class="facts"><li>Cấp thành <b>${hallLevel(s)}</b></li><li>Đất mở rộng <b>+${landTiles(s)} ô</b></li><li>${shield > 0 ? `Khiên tân thủ còn <b>${clock(shield)}</b>` : '<b>Đã hết khiên</b>'}</li></ul>
      <p class="hint">${shield > 0 ? 'Trong 24 giờ đầu không ai tấn công thành của bạn, kể cả bot. Hết khiên, bot sẽ tự kéo tới theo từng đợt.' : 'Khiên đã hết: bot tự kéo tới công thành theo từng đợt. Giữ quân trên tường và sửa cổng sau mỗi trận.'}</p>
      <h3>Mở rộng thành</h3>
      ${next ? `<div class="row"><div class="row-main"><strong>Lùi tường ra +${next.tiles} ô <small>bước ${s.land + 1}/${LANDS.length}</small></strong>
        <ul class="checks">${check(hallLevel(s) >= next.hall, `Nhà lãnh đạo cấp ${next.hall}`)}${check(barracksLevel(s) >= next.barracks, `Nhà luyện binh cấp ${next.barracks}`)}${check(s.treasury >= next.treasury, `Ngân khố có ${num(next.treasury)} vàng`)}</ul>
        <small>Chi phí: ${costLabel(next.cost)}</small>${blocker ? `<small class="blocked">${blocker}</small>` : ''}</div>
        <button type="button" class="primary" data-action="expand" ${blocker ? 'disabled' : ''}>Mở rộng</button></div>`
      : '<p class="hint">Thành đã mở rộng hết mức: +16 ô.</p>'}
      <p class="hint">Tường phía cổng chính và phía đông lùi ra, thêm đất xây nhà và thêm chỗ đứng trên tường. Các bước: ${LANDS.map((l) => `+${l.tiles}`).join(', ')} ô.</p>
      <h3>Màu cờ</h3>${swatches('flag', s.colours.flag, 'Màu cờ')}
      <h3>Màu quân phục</h3>${swatches('uniform', s.colours.uniform, 'Màu quân phục')}
      <p class="hint">Cờ trước nhà lãnh đạo và áo lính đổi màu ngay. Quân bot luôn mặc đồ đen.</p>`;
  },
  actions: {
    expand: (_el, c) => { if (expandLand(c.state)) c.toast(`Tường thành đã lùi ra +${landTiles(c.state)} ô`); },
    colour: (el, c) => { setColour(c.state, el.dataset.part as 'flag' | 'uniform', el.dataset.colour ?? ''); },
  },
};
