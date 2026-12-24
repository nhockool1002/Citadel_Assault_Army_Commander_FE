import { DAILY_QUESTS, ITEMS, JOBS, RESOURCES, TAX_STORE_CAP, rewardLabel, type JobId, type ResourceId } from '../game/data';
import { bump, claimQuest, claimableQuests, collectTax, foodPerMinute, housingCapacity, population, questProgress, questState, shieldRemaining, taxPerMinute, type GameState } from '../game/state';
import { icon } from './icons';

type Panel = 'inventory' | 'quests' | 'treasury';
const PANEL_TITLES: Record<Panel, string> = { inventory: 'Kho đồ', quests: 'Nhiệm vụ hằng ngày', treasury: 'Ngân khố' };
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
  private readonly cache = new Map<string, string>();
  private toastTimer = 0;

  constructor(private readonly root: HTMLElement, private readonly state: GameState, private readonly actions: HudActions) {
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
      (pending ? `<button type="button" class="pill tax" data-action="collect">${icon('coin', 14)}Thu thuế +${num(pending)}</button>` : ''));
    const ready = claimableQuests(s);
    const dockButton = (panel: Panel, iconName: string, label: string, badge = 0) =>
      `<button type="button" data-action="panel" data-panel="${panel}" aria-expanded="${this.open === panel}">${icon(iconName, 18)}<span>${label}</span>${badge ? `<b class="badge" aria-label="${badge} phần thưởng chờ nhận">${badge}</b>` : ''}</button>`;
    this.set('dock',
      dockButton('inventory', 'bag', 'Kho đồ') + dockButton('quests', 'scroll', 'Nhiệm vụ', ready) + dockButton('treasury', 'chest', 'Ngân khố') +
      `<button type="button" disabled title="Sắp có">${icon('hammer', 18)}<span>Xây dựng</span></button>`);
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
    this.root.querySelector<HTMLElement>(`[data-slot="${slot}"]`)!.innerHTML = html;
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
}
