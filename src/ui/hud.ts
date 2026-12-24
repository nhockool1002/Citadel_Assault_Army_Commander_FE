import type { GridAtlas } from '../engine/assets';
import { ANIMALS, CROPS, DAILY_QUESTS, FARM_LIMITS, ITEMS, JOBS, RESOURCES, SELL_PRICES, TAX_STORE_CAP, rewardLabel, type AnimalKind, type CropKind, type JobId, type ResourceId } from '../game/data';
import { buyAnimal, buyBlocker, collectEggs, countOf, cropProgress, eggsWaiting, feedPerHour, harvestCrop, plantCrop, saleValue, sellAnimal, sellProduce } from '../game/farm';
import { bump, claimQuest, claimableQuests, collectTax, foodPerMinute, housingCapacity, population, questProgress, questState, shieldRemaining, taxPerMinute, type GameState } from '../game/state';
import { icon } from './icons';

type Panel = 'inventory' | 'quests' | 'treasury' | 'farm' | 'shop';
const PANEL_TITLES: Record<Panel, string> = { inventory: 'Kho đồ', quests: 'Nhiệm vụ hằng ngày', treasury: 'Ngân khố', farm: 'Trang trại', shop: 'Cửa hàng' };
const INVENTORY_SLOTS = 16;

const num = (n: number) => Math.floor(n).toLocaleString('vi-VN');
const rate = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const clock = (ms: number) => {
  const s = Math.floor(ms / 1000), pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
};

export interface HudActions {
  zoom(steps: number): void;
  /** Called after any change to the state so it can be saved. */
  changed(): void;
}

/** The heads-up display: resources on top, the dock at the bottom, and one sheet that holds whichever panel is open. */
export class Hud {
  private open: Panel | null = null;
  private selectedItem: string | null = null;
  private selectedCrop: CropKind = 'rice';
  private readonly cache = new Map<string, string>();
  private toastTimer = 0;

  constructor(private readonly root: HTMLElement, private readonly state: GameState, private readonly art: { animals: GridAtlas; crops: GridAtlas }, private readonly actions: HudActions) {
    root.innerHTML = `
      <header class="topbar">
        <div class="city"><strong data-slot="cityName"></strong><span data-slot="level"></span></div>
        <ul class="stats" data-slot="stats" aria-label="Tài nguyên"></ul>
      </header>
      <div class="status" data-slot="status"></div>
      <div class="zoom">
        <button type="button" data-action="zoom-in" aria-label="Phóng to">+</button>
        <button type="button" data-action="zoom-out" aria-label="Thu nhỏ">−</button>
      </div>
      <div class="toast" role="status" aria-live="polite" data-slot="toast"></div>
      <nav class="dock" aria-label="Bảng điều khiển" data-slot="dock"></nav>
      <aside class="sheet" hidden aria-labelledby="sheet-title">
        <header><h2 id="sheet-title"></h2><button type="button" class="close" data-action="close" aria-label="Đóng">×</button></header>
        <div class="sheet-body" data-slot="sheet"></div>
      </aside>`;
    root.addEventListener('click', (e) => this.onClick(e));
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.closePanel(); });
    this.update(Date.now());
  }

  /** Refresh every slot whose content changed. Cheap enough to call once a second. */
  update(now: number): void {
    const s = this.state;
    this.set('cityName', s.cityName);
    this.set('level', `Cấp ${s.level}`);
    const stat = (name: string, iconName: string, value: string, extra = '') =>
      `<li title="${name}">${icon(iconName, 14)}<span class="value">${value}</span>${extra ? `<span class="extra">${extra}</span>` : ''}<span class="sr">${name}</span></li>`;
    this.set('stats',
      stat('Ngân khố', 'coin', num(s.treasury), `+${rate(taxPerMinute(s))}/phút`) +
      (Object.keys(RESOURCES) as ResourceId[]).map((id) => stat(RESOURCES[id].name, RESOURCES[id].icon, num(s.resources[id]))).join('') +
      stat('Dân số', 'people', `${population(s)}/${housingCapacity(s)}`));
    const shield = shieldRemaining(s, now), pending = Math.floor(s.pendingTax);
    this.set('status',
      (shield > 0 ? `<span class="pill shield" title="Khiên tân thủ: chưa ai tấn công được thành của bạn">${icon('shield', 14)}<span class="sr">Khiên tân thủ còn </span>${clock(shield)}</span>` : `<span class="pill danger">${icon('shield', 14)}Hết khiên</span>`) +
      (pending ? `<button type="button" class="pill tax" data-action="collect">${icon('coin', 14)}Thu thuế +${num(pending)}</button>` : '') +
      (eggsWaiting(s) ? `<button type="button" class="pill tax" data-action="collect-eggs">${icon('egg', 14)}Nhặt trứng +${eggsWaiting(s)}</button>` : ''));
    const ready = claimableQuests(s);
    const dockButton = (panel: Panel, iconName: string, label: string, badge = 0) =>
      `<button type="button" data-action="panel" data-panel="${panel}" aria-expanded="${this.open === panel}">${icon(iconName, 18)}<span>${label}</span>${badge ? `<b class="badge" aria-label="${badge} phần thưởng chờ nhận">${badge}</b>` : ''}</button>`;
    this.set('dock',
      dockButton('inventory', 'bag', 'Kho đồ') + dockButton('quests', 'scroll', 'Nhiệm vụ', ready) + dockButton('treasury', 'chest', 'Ngân khố') +
      dockButton('farm', 'barn', 'Trang trại') + dockButton('shop', 'shop', 'Cửa hàng'));
    if (this.open) this.set('sheet', this.renderPanel(this.open));
  }

  /** Close whichever panel is open. Returns false when there was nothing to close. */
  closePanel(): boolean {
    if (!this.open) return false;
    this.toggle(this.open);
    return true;
  }

  private set(slot: string, html: string): void {
    if (this.cache.get(slot) === html) return;
    this.cache.set(slot, html);
    const host = this.root.querySelector<HTMLElement>(`[data-slot="${slot}"]`)!;
    // Panels with timers redraw every second: keep keyboard focus and scroll where they were.
    const active = document.activeElement instanceof HTMLElement && host.contains(document.activeElement) ? document.activeElement : null;
    const key = active ? JSON.stringify(active.dataset) : null, scroll = host.scrollTop;
    host.innerHTML = html;
    host.scrollTop = scroll;
    if (key) [...host.querySelectorAll<HTMLElement>('[data-action]')].find((el) => JSON.stringify(el.dataset) === key)?.focus();
  }

  private toggle(panel: Panel): void {
    const sheet = this.root.querySelector<HTMLElement>('.sheet')!;
    this.open = this.open === panel ? null : panel;
    sheet.hidden = !this.open;
    if (this.open) {
      sheet.querySelector('h2')!.textContent = PANEL_TITLES[this.open];
      if (this.open === 'inventory') bump(this.state, 'openInventory');
      if (this.open === 'treasury') bump(this.state, 'openTreasury');
      this.actions.changed();
    }
    this.update(Date.now());
    if (this.open) sheet.querySelector<HTMLElement>('.close')!.focus();
    else this.root.querySelector<HTMLElement>(`[data-panel="${panel}"]`)?.focus();
  }

  private toast(message: string): void {
    this.set('toast', `<span>${message}</span>`);
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.set('toast', ''), 2600);
  }

  private onClick(e: Event): void {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!target) return;
    const s = this.state;
    switch (target.dataset.action) {
      case 'zoom-in': this.actions.zoom(1); return;
      case 'zoom-out': this.actions.zoom(-1); return;
      case 'close': this.closePanel(); return;
      case 'panel': this.toggle(target.dataset.panel as Panel); return;
      case 'collect': { const got = collectTax(s); if (got) this.toast(`Đã thu ${num(got)} vàng vào ngân khố`); break; }
      case 'claim': { const quest = DAILY_QUESTS.find((q) => q.id === target.dataset.quest); if (quest && claimQuest(s, quest.id)) this.toast(`Nhận thưởng: ${rewardLabel(quest.reward)}`); break; }
      case 'collect-eggs': { const got = collectEggs(s); if (got) this.toast(`Đã nhặt ${got} quả trứng vào kho đồ`); break; }
      case 'buy': { const kind = target.dataset.kind as AnimalKind; if (buyAnimal(s, kind)) this.toast(`Đã mua 1 ${ANIMALS[kind].name.toLowerCase()}`); break; }
      case 'sell-animal': { const got = sellAnimal(s, Number(target.dataset.id)); if (got) this.toast(`Bán được ${num(got)} vàng`); break; }
      case 'sell-bird': { const bird = s.farm.animals.find((a) => a.kind === target.dataset.kind); if (bird) this.toast(`Bán được ${num(sellAnimal(s, bird.id))} vàng`); break; }
      case 'sell-produce': { const got = sellProduce(s, target.dataset.item ?? ''); if (got) this.toast(`Bán được ${num(got)} vàng`); break; }
      case 'crop': this.selectedCrop = target.dataset.crop as CropKind; break;
      case 'plant': if (!plantCrop(s, Number(target.dataset.plot), this.selectedCrop, Date.now())) this.toast('Không đủ vàng mua hạt giống'); break;
      case 'harvest': { const got = harvestCrop(s, Number(target.dataset.plot), Date.now()); if (got) this.toast(`Thu hoạch được ${got} lương thực`); break; }
      case 'item': this.selectedItem = this.selectedItem === target.dataset.item ? null : target.dataset.item ?? null; break;
    }
    this.actions.changed();
    this.update(Date.now());
  }

  private renderPanel(panel: Panel): string {
    const s = this.state;
    if (panel === 'inventory') {
      const owned = Object.keys(ITEMS).filter((id) => (s.inventory[id] ?? 0) > 0);
      let slots = '';
      for (let i = 0; i < INVENTORY_SLOTS; i++) {
        const id = owned[i];
        slots += id
          ? `<li><button type="button" data-action="item" data-item="${id}" aria-pressed="${this.selectedItem === id}" aria-label="${ITEMS[id].name}, ${s.inventory[id]} cái">${icon(ITEMS[id].icon, 36)}<b>${s.inventory[id]}</b></button></li>`
          : '<li class="empty"></li>';
      }
      const item = this.selectedItem && s.inventory[this.selectedItem] ? ITEMS[this.selectedItem] : null;
      return `<p class="hint">${owned.length}/${INVENTORY_SLOTS} ô đang dùng. Chạm vào một món để xem.</p><ul class="slots">${slots}</ul>` +
        (item ? `<div class="detail">${icon(item.icon, 36)}<div><strong>${item.name}</strong><p>${item.description}</p></div></div>` : '');
    }
    if (panel === 'quests') {
      return '<p class="hint">Làm mới lúc 00:00 mỗi ngày.</p><ul class="quests">' + DAILY_QUESTS.map((q) => {
        const progress = questProgress(s, q), status = questState(s, q);
        const action = status === 'ready' ? `<button type="button" class="primary" data-action="claim" data-quest="${q.id}">Nhận</button>`
          : status === 'claimed' ? '<span class="done">Đã nhận</span>' : `<span class="count">${num(progress)}/${num(q.target)}</span>`;
        return `<li class="${status}"><div class="q-main"><strong>${q.title}</strong><span class="reward">Thưởng: ${rewardLabel(q.reward)}</span>
          <progress max="${q.target}" value="${progress}" aria-label="${q.title}"></progress></div>${action}</li>`;
      }).join('') + '</ul>';
    }
    if (panel === 'farm') return this.renderFarm();
    if (panel === 'shop') return this.renderShop();
    const pending = Math.floor(s.pendingTax);
    const rows = (Object.keys(JOBS) as JobId[]).map((id) => `<tr><th scope="row">${JOBS[id].name}<small>${JOBS[id].place}</small></th><td>${s.jobs[id]}</td><td>${rate(s.jobs[id] * JOBS[id].taxPerMin)}</td><td>${rate(s.jobs[id] * JOBS[id].foodPerMin)}</td></tr>`).join('');
    return `<div class="balance">${icon('coin', 36)}<div><span>Trong ngân khố</span><strong>${num(s.treasury)} vàng</strong></div></div>
      <div class="pending"><div><span>Thuế chờ thu</span><strong>${num(pending)} / ${TAX_STORE_CAP}</strong><progress max="${TAX_STORE_CAP}" value="${pending}" aria-label="Thuế chờ thu"></progress></div>
        <button type="button" class="primary" data-action="collect" ${pending ? '' : 'disabled'}>Thu thuế</button></div>
      <table><caption>Dân làm lụng và nộp thuế</caption>
        <thead><tr><th scope="col">Nghề</th><th scope="col">Số dân</th><th scope="col">Thuế/phút</th><th scope="col">Lương thực/phút</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><th scope="row">Tổng</th><td>${population(s)}</td><td>${rate(taxPerMinute(s))}</td><td>${rate(foodPerMinute(s))}</td></tr></tfoot></table>
      <p class="hint">Thuế tự dồn lại kể cả khi bạn rời game, tối đa ${TAX_STORE_CAP} vàng và 8 giờ vắng mặt. Kho thuế đầy thì ngừng thu.</p>`;
  }

  /** A sprite cut from a grid atlas, shown at a whole-number scale. */
  private sprite(atlas: GridAtlas, kind: string, column: number, scale = 2): string {
    const [w, h] = atlas.cell, row = Math.max(0, atlas.rows.indexOf(kind)), cols = atlas.image.width / w, rows = atlas.image.height / h;
    return `<span class="sprite" style="width:${w * scale}px;height:${h * scale}px;background-image:url('${atlas.url}');background-size:${cols * w * scale}px ${rows * h * scale}px;background-position:-${column * w * scale}px -${row * h * scale}px"></span>`;
  }

  private renderFarm(): string {
    const s = this.state, now = Date.now(), eggs = eggsWaiting(s), feed = feedPerHour(s);
    const livestock = s.farm.animals.filter((a) => ANIMALS[a.kind].type === 'livestock');
    const birds = (Object.keys(ANIMALS) as AnimalKind[]).filter((k) => ANIMALS[k].type === 'poultry').map((k) => ({ kind: k, list: s.farm.animals.filter((a) => a.kind === k) })).filter((b) => b.list.length);
    let html = `<ul class="facts"><li>Gia cầm <b>${countOf(s, 'poultry')}/${FARM_LIMITS.poultry}</b></li><li>Gia súc <b>${countOf(s, 'livestock')}/${FARM_LIMITS.livestock}</b></li><li>Ăn <b>${rate(feed)}</b> lương thực/giờ</li></ul>`;
    if (s.farm.animals.length && s.resources.food < 1) html += '<p class="warn">Hết lương thực: vật nuôi ngừng lớn và ngừng đẻ trứng.</p>';
    if (!s.farm.animals.length) html += '<p class="hint">Chưa có vật nuôi. Mua gia súc, gia cầm ở cửa hàng.</p><button type="button" class="primary" data-action="panel" data-panel="shop">Tới cửa hàng</button>';
    if (birds.length) {
      html += `<h3>Gia cầm</h3><div class="row"><div class="row-main"><strong>${eggs} quả trứng chờ nhặt</strong><small>Mỗi con giữ tối đa ${FARM_LIMITS.eggsPerBird} quả</small></div><button type="button" class="primary" data-action="collect-eggs" ${eggs ? '' : 'disabled'}>Nhặt trứng</button></div><ul class="rows">` +
        birds.map((b) => `<li class="row">${this.sprite(this.art.animals, b.kind, 0)}<div class="row-main"><strong>${ANIMALS[b.kind].name} × ${b.list.length}</strong><small>1 trứng mỗi ${ANIMALS[b.kind].egg!.everyMin} phút</small></div><button type="button" class="ghost" data-action="sell-bird" data-kind="${b.kind}">Bán 1 con<small>${saleValue(b.list[0])} vàng</small></button></li>`).join('') + '</ul>';
    }
    if (livestock.length) {
      html += '<h3>Gia súc</h3><ul class="rows">' + livestock.map((a) => {
        const w = ANIMALS[a.kind].weight!;
        return `<li class="row">${this.sprite(this.art.animals, a.kind, 0)}<div class="row-main"><strong>${ANIMALS[a.kind].name} · ${Math.floor(a.kg)} kg</strong><small>Lớn tới ${w.maxKg} kg · ${rate(w.goldPerKg)} vàng/kg</small><progress max="${w.maxKg}" value="${Math.floor(a.kg)}" aria-label="Cân nặng"></progress></div><button type="button" class="ghost" data-action="sell-animal" data-id="${a.id}">Bán<small>${num(saleValue(a))} vàng</small></button></li>`;
      }).join('') + '</ul>';
    }
    html += '<h3>Ruộng</h3><div class="chips" role="group" aria-label="Chọn giống để gieo">' + (Object.keys(CROPS) as CropKind[]).map((c) =>
      `<button type="button" data-action="crop" data-crop="${c}" aria-pressed="${this.selectedCrop === c}">${this.sprite(this.art.crops, c, 2, 1)}${CROPS[c].name}</button>`).join('') + '</div>';
    const crop = CROPS[this.selectedCrop];
    html += `<p class="hint">${crop.name}: hạt giống ${crop.seedPrice} vàng, ${crop.growMin} phút, thu ${crop.food} lương thực.</p><ul class="plots">` + s.farm.plots.map((plot, i) => {
      if (!plot.crop) return `<li><button type="button" data-action="plant" data-plot="${i}"><span>Ô ${i + 1} trống</span><b>Gieo ${crop.name.toLowerCase()}</b></button></li>`;
      const progress = cropProgress(plot, now), def = CROPS[plot.crop];
      if (progress >= 1) return `<li class="ripe"><button type="button" data-action="harvest" data-plot="${i}">${this.sprite(this.art.crops, plot.crop, 2)}<b>Thu hoạch +${def.food}</b></button></li>`;
      return `<li class="growing">${this.sprite(this.art.crops, plot.crop, progress >= 0.34 ? 1 : 0)}<span>${def.name}</span><b>${clock(def.growMin * 60000 * (1 - progress))}</b></li>`;
    }).join('') + '</ul>';
    return html;
  }

  private renderShop(): string {
    const s = this.state;
    const row = (kind: AnimalKind) => {
      const def = ANIMALS[kind], blocker = buyBlocker(s, kind);
      const detail = def.egg ? `1 trứng mỗi ${def.egg.everyMin} phút · ăn ${rate(def.feedPerHour)}/giờ`
        : `${def.weight!.startKg} kg, lớn tới ${def.weight!.maxKg} kg · bán ${rate(def.weight!.goldPerKg)} vàng/kg · ăn ${rate(def.feedPerHour)}/giờ`;
      return `<li class="row">${this.sprite(this.art.animals, kind, 0)}<div class="row-main"><strong>${def.name}</strong><small>${detail}</small>${blocker ? `<small class="blocked">${blocker}</small>` : ''}</div><button type="button" class="primary" data-action="buy" data-kind="${kind}" ${blocker ? 'disabled' : ''}>Mua<small>${def.price} vàng</small></button></li>`;
    };
    const kinds = Object.keys(ANIMALS) as AnimalKind[];
    const produce = Object.keys(SELL_PRICES).filter((id) => (s.inventory[id] ?? 0) > 0);
    return `<p class="hint">Bạn có ${num(s.treasury)} vàng. Chuồng: gia cầm ${countOf(s, 'poultry')}/${FARM_LIMITS.poultry}, gia súc ${countOf(s, 'livestock')}/${FARM_LIMITS.livestock}.</p>
      <h3>Gia cầm</h3><ul class="rows">${kinds.filter((k) => ANIMALS[k].type === 'poultry').map(row).join('')}</ul>
      <h3>Gia súc</h3><ul class="rows">${kinds.filter((k) => ANIMALS[k].type === 'livestock').map(row).join('')}</ul>
      <h3>Bán nông sản</h3>` + (produce.length
        ? '<ul class="rows">' + produce.map((id) => `<li class="row">${icon('egg', 36)}<div class="row-main"><strong>${ITEMS[id].name} × ${s.inventory[id]}</strong><small>${SELL_PRICES[id]} vàng mỗi quả</small></div><button type="button" class="ghost" data-action="sell-produce" data-item="${id}">Bán hết<small>${num(s.inventory[id] * SELL_PRICES[id])} vàng</small></button></li>`).join('') + '</ul>'
        : '<p class="hint">Chưa có trứng để bán. Gia súc bán theo cân ở bảng Trang trại.</p>');
  }
}
