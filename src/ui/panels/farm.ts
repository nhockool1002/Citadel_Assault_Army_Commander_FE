import { ANIMALS, CROPS, FARM_LIMITS, type AnimalKind, type CropKind } from '../../game/data';
import { collectEggs, countOf, cropProgress, eggsWaiting, feedPerHour, harvestCrop, plantCrop, saleValue, sellAnimal } from '../../game/farm';
import { clock, num, rate, sprite } from '../format';
import type { PanelDef } from './types';

export const farmPanel: PanelDef = {
  title: 'Trang trại',
  render({ state: s, now, assets, ui }) {
    const art = assets.farm, eggs = eggsWaiting(s);
    const livestock = s.farm.animals.filter((a) => ANIMALS[a.kind].type === 'livestock');
    const birds = (Object.keys(ANIMALS) as AnimalKind[]).filter((k) => ANIMALS[k].type === 'poultry').map((k) => ({ kind: k, list: s.farm.animals.filter((a) => a.kind === k) })).filter((b) => b.list.length);
    let html = `<ul class="facts"><li>Gia cầm <b>${countOf(s, 'poultry')}/${FARM_LIMITS.poultry}</b></li><li>Gia súc <b>${countOf(s, 'livestock')}/${FARM_LIMITS.livestock}</b></li><li>Ăn <b>${rate(feedPerHour(s))}</b> lương thực/giờ</li></ul>`;
    if (s.farm.animals.length && s.resources.food < 1) html += '<p class="warn">Hết lương thực: vật nuôi ngừng lớn và ngừng đẻ trứng.</p>';
    if (!s.farm.animals.length) html += '<p class="hint">Chưa có vật nuôi. Mua gia súc, gia cầm ở cửa hàng.</p><button type="button" class="primary" data-action="panel" data-panel="shop">Tới cửa hàng</button>';
    if (birds.length) {
      html += `<h3>Gia cầm</h3><div class="row"><div class="row-main"><strong>${eggs} quả trứng chờ nhặt</strong><small>Mỗi con giữ tối đa ${FARM_LIMITS.eggsPerBird} quả</small></div><button type="button" class="primary" data-action="collect-eggs" ${eggs ? '' : 'disabled'}>Nhặt trứng</button></div><ul class="rows">` +
        birds.map((b) => `<li class="row">${sprite(art.animals, b.kind, 0)}<div class="row-main"><strong>${ANIMALS[b.kind].name} × ${b.list.length}</strong><small>1 trứng mỗi ${ANIMALS[b.kind].egg!.everyMin} phút</small></div><button type="button" class="ghost" data-action="sell-bird" data-kind="${b.kind}">Bán 1 con<small>${saleValue(b.list[0])} vàng</small></button></li>`).join('') + '</ul>';
    }
    if (livestock.length) {
      html += '<h3>Gia súc</h3><ul class="rows">' + livestock.map((a) => {
        const w = ANIMALS[a.kind].weight!;
        return `<li class="row">${sprite(art.animals, a.kind, 0)}<div class="row-main"><strong>${ANIMALS[a.kind].name} · ${Math.floor(a.kg)} kg</strong><small>Lớn tới ${w.maxKg} kg · ${rate(w.goldPerKg)} vàng/kg</small><progress max="${w.maxKg}" value="${Math.floor(a.kg)}" aria-label="Cân nặng"></progress></div><button type="button" class="ghost" data-action="sell-animal" data-id="${a.id}">Bán<small>${num(saleValue(a))} vàng</small></button></li>`;
      }).join('') + '</ul>';
    }
    html += '<h3>Ruộng</h3><div class="chips" role="group" aria-label="Chọn giống để gieo">' + (Object.keys(CROPS) as CropKind[]).map((c) =>
      `<button type="button" data-action="crop" data-crop="${c}" aria-pressed="${ui.selectedCrop === c}">${sprite(art.crops, c, 2, 1)}${CROPS[c].name}</button>`).join('') + '</div>';
    const crop = CROPS[ui.selectedCrop];
    html += `<p class="hint">${crop.name}: hạt giống ${crop.seedPrice} vàng, ${crop.growMin} phút, thu ${crop.food} lương thực.</p><ul class="plots">` + s.farm.plots.map((plot, i) => {
      if (!plot.crop) return `<li><button type="button" data-action="plant" data-plot="${i}"><span>Ô ${i + 1} trống</span><b>Gieo ${crop.name.toLowerCase()}</b></button></li>`;
      const progress = cropProgress(plot, now), def = CROPS[plot.crop];
      if (progress >= 1) return `<li class="ripe"><button type="button" data-action="harvest" data-plot="${i}">${sprite(art.crops, plot.crop, 2)}<b>Thu hoạch +${def.food}</b></button></li>`;
      return `<li class="growing">${sprite(art.crops, plot.crop, progress >= 0.34 ? 1 : 0)}<span>${def.name}</span><b>${clock(def.growMin * 60000 * (1 - progress))}</b></li>`;
    }).join('') + '</ul>';
    return html;
  },
  actions: {
    'sell-animal': (el, c) => { const got = sellAnimal(c.state, Number(el.dataset.id)); if (got) c.toast(`Bán được ${num(got)} vàng`); },
    'sell-bird': (el, c) => { const bird = c.state.farm.animals.find((a) => a.kind === el.dataset.kind); if (bird) c.toast(`Bán được ${num(sellAnimal(c.state, bird.id))} vàng`); },
    crop: (el, c) => { c.ui.selectedCrop = el.dataset.crop as CropKind; },
    plant: (el, c) => { if (!plantCrop(c.state, Number(el.dataset.plot), c.ui.selectedCrop, c.now)) c.toast('Không đủ vàng mua hạt giống'); },
    harvest: (el, c) => { const got = harvestCrop(c.state, Number(el.dataset.plot), c.now); if (got) c.toast(`Thu hoạch được ${got} lương thực`); },
    'collect-eggs': (_el, c) => { const got = collectEggs(c.state); if (got) c.toast(`Đã nhặt ${got} quả trứng vào kho đồ`); },
  },
};
