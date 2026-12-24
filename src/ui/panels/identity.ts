import { chooseIdentity, identityBlocker } from '../../game/city';
import { COLOURS, EMBLEMS, IDENTITY_TOKEN, colourHex, type Identity } from '../../game/data';
import { inkFor } from '../../engine/tint';
import type { PanelDef } from './types';

/** An emblem as crisp SVG pixels. */
export const emblemSvg = (map: string, ink: string, size = 36): string =>
  `<svg viewBox="0 0 9 9" width="${size}" height="${size}" shape-rendering="crispEdges" aria-hidden="true">` +
  map.split('|').map((row, y) => [...row].map((c, x) => (c === '#' ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${ink}"/>` : '')).join('')).join('') + '</svg>';

/** The flag as it will fly: cloth in the flag colour with the emblem on it. */
export function flagPreview(pick: Identity, size = 54): string {
  const cloth = pick.flag ? colourHex(pick.flag) : '#3a2a3c', emblem = EMBLEMS.find((e) => e.id === pick.emblem);
  return `<span class="flag-preview" style="--cloth:${cloth}">${emblem ? emblemSvg(emblem.map, inkFor(cloth), size) : ''}</span>`;
}

const swatches = (part: 'flag' | 'uniform', current: string, label: string): string =>
  `<div class="swatches" role="group" aria-label="${label}">` + COLOURS.map((c) =>
    `<button type="button" data-action="pick-colour" data-part="${part}" data-colour="${c.id}" aria-pressed="${c.id === current}" title="${c.name}" style="--swatch:${c.hex}"><span class="sr">${c.name}</span></button>`).join('') + '</div>';

/** Choosing the banner and uniform: required on first entry, and final unless a token is spent. */
export const identityPanel: PanelDef = {
  title: 'Chọn cờ và quân phục',
  onOpen: (c) => { c.ui.identity = { ...c.state.colours }; },
  render({ state: s, ui }) {
    const pick = ui.identity, first = !s.identityLocked, blocker = identityBlocker(s, pick);
    const name = (list: Array<{ id: string; name: string }>, id: string) => list.find((x) => x.id === id)?.name ?? 'chưa chọn';
    return `<p class="${first ? 'warn' : 'hint'}">${first
      ? 'Trước khi vào thành, hãy chọn hình trên cờ, màu cờ và màu quân phục. Đã xác nhận thì không đổi lại được, trừ khi dùng Lệnh đổi kỳ hiệu (mua bằng Kim ngân).'
      : `Đổi lần này tốn 1 Lệnh đổi kỳ hiệu. Bạn đang có ${s.inventory[IDENTITY_TOKEN] ?? 0} lệnh.`}</p>
      <div class="identity">${flagPreview(pick)}<span class="tunic" style="--cloth:${pick.uniform ? colourHex(pick.uniform) : '#3a2a3c'}" aria-hidden="true"></span>
        <ul class="facts column"><li>Hình trên cờ <b>${name(EMBLEMS, pick.emblem)}</b></li><li>Màu cờ <b>${name(COLOURS, pick.flag)}</b></li><li>Màu quân phục <b>${name(COLOURS, pick.uniform)}</b></li></ul></div>
      <h3>Hình trên cờ</h3><div class="swatches emblems" role="group" aria-label="Hình trên cờ">${EMBLEMS.map((e) =>
        `<button type="button" data-action="pick-emblem" data-emblem="${e.id}" aria-pressed="${e.id === pick.emblem}" title="${e.name}">${emblemSvg(e.map, '#fff1b0', 27)}<span class="sr">${e.name}</span></button>`).join('')}</div>
      <h3>Màu cờ</h3>${swatches('flag', pick.flag, 'Màu cờ')}
      <h3>Màu quân phục</h3>${swatches('uniform', pick.uniform, 'Màu quân phục')}
      ${blocker ? `<p class="hint blocked">${blocker}</p>` : ''}
      <div class="row-buttons"><button type="button" class="primary" data-action="confirm-identity" ${blocker ? 'disabled' : ''}>${first ? 'Xác nhận, không đổi lại' : 'Đổi, dùng 1 lệnh'}</button>${first ? '' : '<button type="button" class="ghost" data-action="close">Huỷ</button>'}</div>`;
  },
  actions: {
    'pick-emblem': (el, c) => { c.ui.identity.emblem = el.dataset.emblem ?? ''; },
    'pick-colour': (el, c) => { c.ui.identity[el.dataset.part as 'flag' | 'uniform'] = el.dataset.colour ?? ''; },
    'confirm-identity': (_el, c) => { if (chooseIdentity(c.state, c.ui.identity)) { c.toast('Cờ và quân phục của thành đã định'); c.close(); } },
  },
};
