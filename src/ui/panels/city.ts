import { barracksLevel } from '../../game/army';
import { expandBlocker, expandLand, landTiles, nextLand } from '../../game/city';
import { COLOURS, EMBLEMS, IDENTITY_TOKEN, LANDS, colourHex, costLabel } from '../../game/data';
import { flagPreview } from './identity';
import { hallLevel, shieldRemaining } from '../../game/state';
import { clock, num } from '../format';
import type { PanelDef } from './types';

export const cityPanel: PanelDef = {
  title: 'Thành của bạn',
  render({ state: s, now, account }) {
    const shield = shieldRemaining(s, now), next = nextLand(s), blocker = expandBlocker(s), tokens = s.inventory[IDENTITY_TOKEN] ?? 0;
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
      <h3>Cờ và quân phục</h3>
      <div class="row"><div class="identity">${flagPreview(s.colours, 36)}<span class="tunic" style="--cloth:${colourHex(s.colours.uniform)}" aria-hidden="true"></span></div>
        <div class="row-main"><strong>${EMBLEMS.find((e) => e.id === s.colours.emblem)?.name ?? ''} · cờ ${(COLOURS.find((c) => c.id === s.colours.flag)?.name ?? '').toLowerCase()}</strong><small>Quân phục ${(COLOURS.find((c) => c.id === s.colours.uniform)?.name ?? '').toLowerCase()}</small><small>Đã chọn thì cố định. Đổi lại cần 1 Lệnh đổi kỳ hiệu, mua bằng Kim ngân ở cửa hàng. Bạn có ${tokens} lệnh.</small></div>
        <button type="button" class="ghost" data-action="change-identity" ${tokens ? '' : 'disabled'}>Đổi</button></div>
      <h3>Tài khoản</h3>
      <div class="row"><div class="row-main"><strong>${account.displayName}</strong><small>${account.username} · ${account.email}</small></div><button type="button" class="ghost" data-action="logout">Đăng xuất</button></div>`;
  },
  actions: {
    expand: (_el, c) => { if (expandLand(c.state)) c.toast(`Tường thành đã lùi ra +${landTiles(c.state)} ô`); },
    'change-identity': (_el, c) => c.open('identity'),
    logout: (_el, c) => c.host.logout(),
  },
};
