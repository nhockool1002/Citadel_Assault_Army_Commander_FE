import { premiumBlocker } from '../../game/city';
import { ANIMALS, FARM_LIMITS, ITEMS, PREMIUM_SHOP, SELL_PRICES, type AnimalKind } from '../../game/data';
import { buyAnimal, buyBlocker, countOf, sellProduce } from '../../game/farm';
import { icon } from '../icons';
import { num, rate, sprite } from '../format';
import { PLANT_KINDS, PLANT_LIMIT, PLANTS, plantBlocker, type PlantKind } from '../../game/decor';
import type { PanelDef, UiState } from './types';

const TABS: Array<[UiState['shopTab'], string]> = [['plants', 'Cây cảnh'], ['poultry', 'Gia cầm'], ['livestock', 'Gia súc'], ['other', 'Khác']];

export const shopPanel: PanelDef = {
  title: 'Cửa hàng',
  onOpen: (c) => c.host.refreshWallet(), // gifts may have arrived since the game was opened
  render({ state: s, assets, ui }) {
    const cell = (kind: AnimalKind) => {
      const def = ANIMALS[kind], blocker = buyBlocker(s, kind);
      const detail = def.egg ? `1 trứng mỗi ${def.egg.everyMin} phút · ăn ${rate(def.feedPerHour)}/giờ`
        : `${def.weight!.startKg}–${def.weight!.maxKg} kg · bán ${rate(def.weight!.goldPerKg)} vàng/kg · ăn ${rate(def.feedPerHour)}/giờ`;
      return `<li><span class="pic">${sprite(assets.farm.animals, kind, 0)}</span><strong>${def.name}</strong><small>${detail}</small>${blocker ? `<small class="blocked">${blocker}</small>` : ''}<button type="button" class="primary" data-action="buy" data-kind="${kind}" ${blocker ? 'disabled' : ''}>Mua<small>${def.price} vàng</small></button></li>`;
    };
    const kinds = Object.keys(ANIMALS) as AnimalKind[], tab = ui.shopTab;
    const produce = Object.keys(SELL_PRICES).filter((id) => (s.inventory[id] ?? 0) > 0);
    let shelf: string;
    if (tab === 'plants') shelf = `<p class="hint">Mua xong thì chọn chỗ trồng trên bản đồ; vàng chỉ trừ khi đã trồng. Đang có ${s.decor.length}/${PLANT_LIMIT} cây. Thợ đốn gỗ cũng làm việc quanh cây bạn trồng.</p><ul class="cells">` + PLANT_KINDS.map((kind) => {
      const def = PLANTS[kind], blocker = plantBlocker(s, kind), image = assets.sprites[kind]?.image as HTMLImageElement | undefined;
      return `<li><span class="pic">${image?.src ? `<img src="${image.src}" alt="">` : ''}</span><strong>${def.name}</strong>${blocker ? `<small class="blocked">${blocker}</small>` : ''}<button type="button" class="primary" data-action="plant" data-kind="${kind}" ${blocker ? 'disabled' : ''}>Mua<small>${def.price} vàng</small></button></li>`;
    }).join('') + '</ul>';
    else if (tab === 'poultry' || tab === 'livestock') shelf = `<p class="hint">Chuồng: ${tab === 'poultry' ? 'gia cầm' : 'gia súc'} ${countOf(s, tab)}/${FARM_LIMITS[tab]}.</p><ul class="cells">${kinds.filter((k) => ANIMALS[k].type === tab).map(cell).join('')}</ul>`;
    else shelf = '<h3>Bán nông sản</h3>' + (produce.length
        ? '<ul class="rows">' + produce.map((id) => `<li class="row">${icon('egg', 36)}<div class="row-main"><strong>${ITEMS[id].name} × ${s.inventory[id]}</strong><small>${SELL_PRICES[id]} vàng mỗi quả</small></div><button type="button" class="ghost" data-action="sell-produce" data-item="${id}">Bán hết<small>${num(s.inventory[id] * SELL_PRICES[id])} vàng</small></button></li>`).join('') + '</ul>'
        : '<p class="hint">Chưa có trứng để bán. Gia súc bán theo cân ở bảng Trang trại.</p>') +
      `<h3>Hàng Kim ngân</h3><p class="hint">${icon('gem', 14)} Bạn có ${num(s.kimNgan)} Kim ngân. Kim ngân chỉ có từ nạp, sự kiện hoặc quà của quản trị; chưa mở nạp.</p><ul class="rows">` + PREMIUM_SHOP.map((offer) => {
        const blocker = premiumBlocker(s, offer.item), def = ITEMS[offer.item];
        return `<li class="row">${icon(def.icon, 36)}<div class="row-main"><strong>${def.name} <small>đang có ${s.inventory[offer.item] ?? 0}</small></strong><small>${def.description}</small>${blocker ? `<small class="blocked">${blocker}</small>` : ''}</div><button type="button" class="primary" data-action="buy-premium" data-item="${offer.item}" ${blocker ? 'disabled' : ''}>Mua<small>${offer.price} Kim ngân</small></button></li>`;
      }).join('') + '</ul>';
    return `<p class="hint">Bạn có ${num(s.treasury)} vàng.</p><div class="tabs" role="tablist">${TABS.map(([id, label]) => `<button type="button" role="tab" data-action="tab" data-tab="${id}" aria-selected="${tab === id}">${label}</button>`).join('')}</div>` + shelf;
  },
  actions: {
    tab: (el, c) => { c.ui.shopTab = el.dataset.tab as UiState['shopTab']; },
    plant: (el, c) => { c.close(); c.host.startPlanting(el.dataset.kind as PlantKind); },
    buy: (el, c) => { const kind = el.dataset.kind as AnimalKind; if (buyAnimal(c.state, kind)) c.toast(`Đã mua 1 ${ANIMALS[kind].name.toLowerCase()}`); },
    'buy-premium': (el, c) => { void c.host.buyPremium(el.dataset.item ?? ''); },
    'sell-produce': (el, c) => { const got = sellProduce(c.state, el.dataset.item ?? ''); if (got) c.toast(`Bán được ${num(got)} vàng`); },
  },
};
