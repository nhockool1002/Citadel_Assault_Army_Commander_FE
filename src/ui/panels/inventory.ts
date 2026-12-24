import { ITEMS } from '../../game/data';
import { bump } from '../../game/state';
import { icon } from '../icons';
import type { PanelDef } from './types';

const SLOTS = 16;

export const inventoryPanel: PanelDef = {
  title: 'Kho đồ',
  onOpen: (c) => bump(c.state, 'openInventory'),
  render({ state: s, ui }) {
    const owned = Object.keys(ITEMS).filter((id) => (s.inventory[id] ?? 0) > 0);
    let slots = '';
    for (let i = 0; i < Math.max(SLOTS, owned.length); i++) {
      const id = owned[i];
      slots += id
        ? `<li><button type="button" data-action="item" data-item="${id}" aria-pressed="${ui.selectedItem === id}" aria-label="${ITEMS[id].name}, ${s.inventory[id]} cái">${icon(ITEMS[id].icon, 36)}<b>${s.inventory[id]}</b></button></li>`
        : '<li class="empty"></li>';
    }
    const item = ui.selectedItem && s.inventory[ui.selectedItem] ? ITEMS[ui.selectedItem] : null;
    return `<p class="hint">${owned.length}/${SLOTS} ô đang dùng. Chạm vào một món để xem.</p><ul class="slots">${slots}</ul>` +
      (item ? `<div class="detail">${icon(item.icon, 36)}<div><strong>${item.name}</strong><p>${item.description}</p></div></div>` : '');
  },
  actions: { item: (el, c) => { c.ui.selectedItem = c.ui.selectedItem === el.dataset.item ? null : el.dataset.item ?? null; } },
};
