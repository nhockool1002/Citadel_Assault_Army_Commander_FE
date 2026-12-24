import type { Assets } from '../engine/assets';
import { RAIDS, RESOURCES, RESOURCE_IDS } from '../game/data';
import type { Account } from '../api';
import { DEV_ACTIONS, DEV_RAID, DEV_RESET, DEV_SHOUT } from '../game/dev';
import { soundOn } from '../engine/sound';
import { now } from '../engine/clock';
import type { CampDef } from '../game/expedition';
import { eggsWaiting } from '../game/farm';
import { raidTemplate } from '../game/raid';
import { tutorialReady, tutorialStep } from '../game/tutorial';
import { claimableQuests, collectTax, hallLevel, housingCapacity, population, shieldRemaining, taxPerMinute, type GameState } from '../game/state';
import { clock, num, rate, short } from './format';
import { icon } from './icons';
import { PANELS, type HostActions, type PanelContext, type PanelId, type UiState } from './panels';

/** What the game is doing right now that the HUD should show a bar for. */
export interface HudView {
  placing: { name: string; valid: boolean } | null;
  /** `mine` says which side the player is on: defending the city, or attacking a camp. */
  battle: { name: string; mine: 'defender' | 'attacker'; attackers: number; defenders: number; gateHp: number; gateMax: number } | null;
}

/** The development menu ships only when the build asks for it (VITE_DEV_MENU=1), or in `npm run dev`. */
const DEV_MENU = import.meta.env.DEV || import.meta.env.VITE_DEV_MENU === '1';
/** What each figure in the top bar means, shown when it is tapped. */
const STAT_TIPS: Record<string, string> = {
  'Ngân khố': 'Vàng trong ngân khố, dùng để xây, nâng cấp và luyện binh. Số xanh là thuế dân nộp mỗi phút; thuế dồn lại chờ bạn bấm Thu thuế.',
  'Lương thực': 'Lương thực từ đánh cá, làm ruộng, săn bắn và trang trại. Dùng để luyện binh, nuôi vật nuôi; hết lương thực thì dân không tăng.',
  'Gỗ': 'Gỗ do thợ đốn gỗ mang về. Dùng để xây nhà, nhà luyện binh, kho và tường gỗ lim.',
  'Đá': 'Đá do thợ đục đá khai thác. Dùng để nâng cấp công trình, tường thành và sửa cổng.',
  'Dân số': 'Số dân đang ở trong thành trên tổng số chỗ ở. Xây hoặc nâng cấp nhà dân để có thêm chỗ; dân không có chỗ ở sẽ chạy loạn khi bị công thành.',
};

const DOCK: Array<[PanelId, string, string]> = [['build', 'hammer', 'Xây dựng'], ['people', 'people', 'Dân'], ['army', 'sword', 'Quân đội'], ['world', 'flag', 'Xuất chinh'], ['farm', 'barn', 'Trang trại']];
const QUICK: Array<[PanelId, string, string]> = [['shop', 'shop', 'Cửa hàng'], ['inventory', 'bag', 'Kho đồ'], ['quests', 'scroll', 'Nhiệm vụ hằng ngày'], ['treasury', 'chest', 'Ngân khố']];

/** The heads-up display: resources on top, the dock at the bottom, and one sheet that holds whichever panel is open. */
export class Hud {
  private open: PanelId | null = null;
  /** View state shared with the panels; the game fills in what it fetches from the server. */
  readonly ui: UiState = { shopTab: 'poultry', selectedItem: null, selectedCrop: 'rice', picks: {}, identity: { flag: '', uniform: '', emblem: '' }, rivals: null, scouts: {}, ranking: null, pvpReport: null };
  private readonly cache = new Map<string, string>();
  private view: HudView = { placing: null, battle: null };
  private toastTimer = 0;
  private tipTimer = 0;
  /** The wipe needs two taps; this is set after the first. */
  private resetArmed = false;
  private devOpen = false;

  constructor(private readonly root: HTMLElement, private readonly state: GameState, private readonly assets: Assets, private readonly host: HostActions, private readonly camps: CampDef[], private readonly account: Account) {
    root.innerHTML = `
      <header class="topbar">
        <button type="button" class="city" data-action="panel" data-panel="city" title="Thành của bạn: mở rộng, màu cờ"><strong data-slot="cityName"></strong><span data-slot="level"></span></button>
        <ul class="stats" data-slot="stats" aria-label="Tài nguyên"></ul>
      </header>
      <div class="status" data-slot="status"></div>
      <div class="banner-slot" data-slot="banner"></div>
      <div class="tip" role="status" data-slot="tip"></div>
      <div class="zoom">
        <button type="button" data-action="zoom-in" aria-label="Phóng to">+</button>
        <button type="button" data-action="zoom-out" aria-label="Thu nhỏ">−</button>
        <button type="button" data-action="sound" aria-pressed="${soundOn()}" aria-label="Bật hoặc tắt âm thanh" title="Âm thanh">♪</button>
      </div>
      <div class="toast" role="status" aria-live="polite" data-slot="toast"></div>
      <nav class="dock" aria-label="Bảng điều khiển" data-slot="dock"></nav>
      <aside class="sheet" hidden aria-labelledby="sheet-title">
        <header><h2 id="sheet-title"></h2><button type="button" class="close" data-action="close" aria-label="Đóng">×</button></header>
        <div class="sheet-body" data-slot="sheet"></div>
      </aside>`;
    root.addEventListener('click', (e) => this.onClick(e));
    // An explanation or the development menu goes away when the pointer presses anywhere outside it (the map included)…
    document.addEventListener('pointerdown', (e) => {
      const el = e.target instanceof Element ? e.target : null;
      if (this.cache.get('tip') && !el?.closest('[data-action="tip"], .tip')) this.set('tip', '');
      if (this.devOpen && !el?.closest('.dev')) { this.devOpen = false; this.resetArmed = false; this.update(now()); }
    }, true);
    // …and, with a mouse, as soon as it moves off the figure it explains.
    root.addEventListener('pointerout', (e) => {
      if (e.pointerType !== 'mouse' || !this.cache.get('tip')) return;
      const from = e.target instanceof Element ? e.target.closest('[data-action="tip"], .tip') : null, to = e.relatedTarget instanceof Element ? e.relatedTarget.closest('[data-action="tip"], .tip') : null;
      if (from && !to) this.set('tip', '');
    });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.closePanel(); });
    this.update(now(), this.view);
    if (this.mustChoose()) this.toggle('identity'); // first entry: nothing else until the banner is chosen
  }

  private mustChoose(): boolean { return !this.state.identityLocked; }

  /** Refresh every slot whose content changed. Cheap enough to call once a second. */
  update(now: number, view: HudView = this.view): void {
    const s = this.state;
    this.view = view;
    this.root.classList.toggle('busy', Boolean(view.battle || view.placing));
    this.root.classList.toggle('setup', this.mustChoose());
    this.set('cityName', s.cityName);
    this.set('level', `Cấp ${hallLevel(s)}`);
    const stat = (name: string, iconName: string, value: string, extra = '') =>
      `<li><button type="button" data-action="tip" data-tip="${name}" aria-label="${name}: ${value}. Chạm để xem giải thích">${icon(iconName, 14)}<span class="value">${value}</span>${extra ? `<span class="extra">${extra}</span>` : ''}</button></li>`;
    this.set('stats',
      stat('Ngân khố', 'coin', short(s.treasury), `+${rate(taxPerMinute(s))}/phút`) +
      RESOURCE_IDS.map((id) => stat(RESOURCES[id].name, RESOURCES[id].icon, short(s.resources[id]))).join('') +
      stat('Dân số', 'people', `${population(s)}/${housingCapacity(s)}`));
    const shield = shieldRemaining(s, now), pending = Math.floor(s.pendingTax), eggs = eggsWaiting(s), raidIn = s.raid.nextAt - now, guide = tutorialStep(s), ready = claimableQuests(s) + (tutorialReady(s) ? 1 : 0);
    this.set('status',
      (shield > 0 ? `<span class="pill shield" title="Khiên tân thủ: người chơi khác chưa tấn công được thành của bạn">${icon('shield', 14)}<span class="sr">Khiên tân thủ còn </span>${clock(shield)}</span>` : `<span class="pill danger">${icon('shield', 14)}Hết khiên</span>`) +
      (s.expedition ? `<button type="button" class="pill" data-action="panel" data-panel="world">${icon('flag', 14)}${s.expedition.report ? 'Quân về' : 'Hành quân'} ${clock((s.expedition.report ? s.expedition.returnAt : s.expedition.arriveAt) - now)}</button>` : '') +
      (!view.battle && raidIn < RAIDS.warnSec * 1000 ? `<span class="pill danger">${icon('sword', 14)}${raidTemplate(s).name} tới sau ${clock(raidIn)}</span>` : '') +
      (guide && !view.battle ? `<button type="button" class="pill guide${tutorialReady(s) ? ' ready' : ''}" data-action="panel" data-panel="quests">${icon('scroll', 14)}<span>${tutorialReady(s) ? 'Nhận thưởng: ' : ''}${guide.title}</span></button>` : '') +
      (pending ? `<button type="button" class="pill tax" data-action="collect">${icon('coin', 14)}Thu thuế +${num(pending)}</button>` : '') +
      (eggs && !view.battle ? `<button type="button" class="pill" data-action="find-eggs" title="Tới chuồng để nhặt trứng">${icon('egg', 14)}${eggs} trứng trong chuồng</button>` : '') +
      (DEV_MENU && !view.battle ? `<span class="dev"><button type="button" class="pill" data-action="dev-toggle" aria-expanded="${this.devOpen}">DEV</button>${this.devOpen ? `<span class="dev-menu" role="menu">${DEV_ACTIONS.map((a) => `<button type="button" role="menuitem" data-action="dev" data-dev="${a.id}" title="${a.tip}"><b>${a.label}</b><small>${a.tip}</small></button>`).join('')}${[DEV_RAID, DEV_SHOUT].map((d) => `<button type="button" role="menuitem" data-action="dev" data-dev="${d.id}" title="${d.tip}"><b>${d.label}</b><small>${d.tip}</small></button>`).join('')}<button type="button" role="menuitem" class="danger" data-action="dev" data-dev="${DEV_RESET.id}"><b>${this.resetArmed ? 'Bấm lần nữa để xoá hết' : DEV_RESET.label}</b><small>${DEV_RESET.tip}</small></button></span>` : ''}</span>` : '') +
      '<span class="quick">' + QUICK.map(([panel, iconName, label]) => `<button type="button" data-action="panel" data-panel="${panel}" aria-label="${label}" title="${label}" aria-expanded="${this.open === panel}">${icon(iconName, 18)}${panel === 'quests' && ready ? `<b class="badge">${ready}</b>` : ''}</button>`).join('') + '</span>');
    this.set('banner',
      view.battle ? `<div class="banner battle"><strong>${view.battle.mine === 'defender' ? `${view.battle.name} tấn công` : `Công ${view.battle.name}`}</strong><span>Địch <b>${view.battle.mine === 'defender' ? view.battle.attackers : view.battle.defenders}</b></span><span>Quân ta <b>${view.battle.mine === 'defender' ? view.battle.defenders : view.battle.attackers}</b></span>
        <label>${view.battle.mine === 'defender' ? 'Cổng' : 'Cổng trại'} <progress max="${view.battle.gateMax}" value="${view.battle.gateHp}"></progress></label><button type="button" class="ghost" data-action="battle-skip">Bỏ qua</button></div>`
      : view.placing ? `<div class="banner"><span>Đặt <b>${view.placing.name}</b>: kéo công trình tới chỗ muốn xây, hoặc chạm vào bản đồ. ${view.placing.valid ? 'Chỗ này xây được.' : 'Chỗ này bị vướng.'}</span>
        <button type="button" class="primary" data-action="place-confirm" ${view.placing.valid ? '' : 'disabled'}>Xây ở đây</button><button type="button" class="ghost" data-action="place-cancel">Huỷ</button></div>` : '');
    this.set('dock', DOCK.map(([panel, iconName, label]) => `<button type="button" data-action="panel" data-panel="${panel}" aria-expanded="${this.open === panel}">${icon(iconName, 18)}<span>${label}</span></button>`).join(''));
    if (this.open) this.set('sheet', PANELS[this.open].render(this.context(now)));
  }

  /** Close whichever panel is open. Returns false when there was nothing to close. */
  closePanel(): boolean {
    if (!this.open) return false;
    if (this.mustChoose()) return true; // swallow "back": the choice is required
    this.toggle(this.open);
    return true;
  }

  openPanel(panel: PanelId): void { if (this.open !== panel && !this.mustChoose()) this.toggle(panel); }

  /** A short explanation under the figure that was tapped; it goes away by itself. */
  private showTip(target: HTMLElement): void {
    const name = target.dataset.tip ?? '', host = this.root.querySelector<HTMLElement>('[data-slot="tip"]')!;
    const same = this.cache.get('tip')?.includes(`<b>${name}</b>`);
    window.clearTimeout(this.tipTimer);
    if (same || !STAT_TIPS[name]) { this.set('tip', ''); return; }
    this.set('tip', `<span><b>${name}</b>${STAT_TIPS[name]}</span>`);
    const box = target.getBoundingClientRect(), bar = this.root.getBoundingClientRect();
    host.style.setProperty('--tip-x', `${Math.max(0, Math.min(box.left - bar.left - 8, bar.width - 316))}px`);
    this.tipTimer = window.setTimeout(() => this.set('tip', ''), 6000);
  }

  toast(message: string): void {
    this.set('toast', `<span>${message}</span>`);
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.set('toast', ''), 2600);
  }

  private context(now: number): PanelContext {
    return { state: this.state, now, assets: this.assets, ui: this.ui, camps: this.camps, account: this.account, host: this.host, toast: (m) => this.toast(m), open: (p) => this.openPanel(p), close: () => { this.closePanel(); } };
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

  private toggle(panel: PanelId): void {
    const sheet = this.root.querySelector<HTMLElement>('.sheet')!, at = now();
    this.open = this.open === panel ? null : panel;
    sheet.hidden = !this.open;
    if (this.open) {
      sheet.querySelector('h2')!.textContent = PANELS[this.open].title;
      this.cache.delete('sheet'); sheet.querySelector<HTMLElement>('.sheet-body')!.scrollTop = 0;
      PANELS[this.open].onOpen?.(this.context(at));
      this.host.changed();
    }
    this.update(at);
    if (this.open) sheet.querySelector<HTMLElement>('.close')!.focus();
  }

  private onClick(e: Event): void {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    // A tap anywhere else puts the explanation and the development menu away.
    if (target?.dataset.action !== 'tip' && this.cache.get('tip')) this.set('tip', '');
    if (this.devOpen && target?.dataset.action !== 'dev-toggle' && target?.dataset.action !== 'dev') { this.devOpen = false; if (!target) this.update(now()); }
    if (!target || (target as HTMLButtonElement).disabled) return;
    const s = this.state, at = now(), action = target.dataset.action ?? '';
    switch (action) {
      case 'tip': this.showTip(target); return;
      case 'dev-toggle': this.devOpen = !this.devOpen; this.resetArmed = false; this.update(at); return;
      case 'dev': {
        if (target.dataset.dev === DEV_RESET.id) {
          if (!this.resetArmed) { this.resetArmed = true; this.update(at); return; }
          this.resetArmed = false; this.devOpen = false; this.toast('Đang xoá dữ liệu…'); this.host.resetPlayer(); return;
        }
        this.resetArmed = false;
        if (target.dataset.dev === DEV_SHOUT.id) { this.devOpen = false; this.closePanel(); this.host.shout(); this.update(now()); return; }
        if (target.dataset.dev === DEV_RAID.id) { this.devOpen = false; this.closePanel(); this.host.startRaid(); this.update(now()); return; }
        const dev = DEV_ACTIONS.find((a) => a.id === target.dataset.dev); if (dev) this.toast(dev.run(s, at)); break;
      }
      case 'zoom-in': this.host.zoom(1); return;
      case 'sound': this.host.toggleSound(); target.setAttribute('aria-pressed', String(soundOn())); return;
      case 'zoom-out': this.host.zoom(-1); return;
      case 'close': this.closePanel(); return;
      case 'panel': if (!this.mustChoose()) this.toggle(target.dataset.panel as PanelId); return;
      case 'place-confirm': this.host.confirmPlacement(); return;
      case 'place-cancel': this.host.cancelPlacement(); return;
      case 'battle-skip': this.host.skipBattle(); return;
      case 'collect': { const got = collectTax(s); if (got) this.toast(`Đã thu ${num(got)} vàng vào ngân khố`); break; }
      case 'find-eggs': this.closePanel(); this.host.showFarm(); this.toast('Chạm vào từng quả trứng trong chuồng để nhặt'); return;
      default: if (this.open) PANELS[this.open].actions?.[action]?.(target, this.context(at));
    }
    this.host.changed();
    this.update(now());
  }
}
