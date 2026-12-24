import { COLOURS, DIFFICULTIES, BOTS, FACTIONS, FACTION_IDS, type Difficulty, type Faction } from './data';
import { MAPS, makeMap, allSpecs, buildMap, WATER, FOREST, ROCK, BRIDGE, type GameMap } from './map';
import { openEditor } from './editor';
import type { Command, Setup } from './sim';
import { setMusic, unlockSound } from '../engine/sound';

export interface Skirmish { setup: Setup; me: number; fog: boolean; resume?: { tick: number; log: Array<[number, Command[]]> } }
interface Saved { map: string; colour: string; team: number; name: string; res: number; fog: boolean; faction: Faction; bots: Array<{ level: Difficulty; team: number; faction?: Faction }> }
const KEY = 'cong-thanh.skirmish', RES = [{ name: 'Ít', gold: 600, wood: 300 }, { name: 'Vừa', gold: 1000, wood: 600 }, { name: 'Nhiều', gold: 2500, wood: 1500 }, { name: 'Rất nhiều', gold: 6000, wood: 4000 }];
const hasSave = (): boolean => { try { return !!localStorage.getItem('cong-thanh.save'); } catch { return false; } };
const BOT_NAMES = ['Đinh', 'Lê', 'Lý', 'Trần', 'Hồ', 'Mạc', 'Trịnh', 'Nguyễn', 'Tây Sơn', 'Chiêm', 'Ngô', 'Khúc'];

function preview(canvas: HTMLCanvasElement, map: GameMap): void {
  const g = canvas.getContext('2d')!, W = canvas.width, H = canvas.height, n = map.w, s = W / (2 * n), img = g.createImageData(W, H);
  for (let my = 0; my < H; my++) for (let mx = 0; mx < W; mx++) {
    const u = (mx - W / 2) / s, v = (my * 2) / s, x = Math.floor((u + v) / 2), y = Math.floor((v - u) / 2), o = (my * W + mx) * 4;
    if (x < 0 || y < 0 || x >= n || y >= n) continue;
    const t = map.tiles[x * n + y], c = t === WATER ? [58, 115, 134] : t === FOREST ? [52, 86, 40] : t === ROCK ? [125, 117, 128] : t === BRIDGE ? [170, 120, 70] : [104, 138, 58];
    img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const dot = (x: number, y: number, colour: string, size: number) => { g.fillStyle = '#1a1420'; g.fillRect(W / 2 + (x - y) * s - size / 2 - 1, ((x + y) * s) / 2 - size / 2 - 1, size + 2, size + 2); g.fillStyle = colour; g.fillRect(W / 2 + (x - y) * s - size / 2, ((x + y) * s) / 2 - size / 2, size, size); };
  for (const m of map.mines) dot(m.x + 1, m.y + 1, '#ffd96a', 3);
  map.starts.forEach((p) => dot(p.x, p.y, '#f4efe2', 6));
}

/** The opening screens: title, then setting up a battle against the computer. Resolves when the player presses start. */
export function showMenu(root: HTMLElement): Promise<Skirmish> {
  return new Promise((resolve) => {
    let saved: Saved = { map: MAPS[0].id, colour: COLOURS[0].id, team: 1, name: 'Thống lĩnh', res: 1, fog: true, faction: 'trieu_dinh', bots: [{ level: 'normal', team: 2 }] };
    try { saved = { ...saved, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* first visit */ }
    let screen: 'title' | 'setup' | 'keys' = 'title';
    const draw = () => {
      const spec = allSpecs().find((m) => m.id === saved.map) ?? MAPS[0], max = spec.players - 1;
      saved.bots = saved.bots.slice(0, Math.max(1, max));
      if (screen === 'title') root.innerHTML = `<div class="rts-menu"><h1>Công Thành</h1><p class="sub">Thống Lĩnh Quân Đội</p>
        ${hasSave() ? '<button data-a="resume" class="primary">Chơi tiếp trận đã lưu</button>' : ''}<button data-a="single" ${hasSave() ? '' : 'class="primary"'}>Chơi một mình</button><button disabled title="Đang chờ máy chủ trận">Chơi qua mạng <small>đang chờ máy chủ</small></button><button data-a="editor">Vẽ bản đồ</button><button data-a="keys">Điều khiển</button></div>`;
      else if (screen === 'keys') root.innerHTML = `<div class="rts-menu wide"><h2>Điều khiển</h2><table class="keys">
        <tr><td>Chuột trái</td><td>Chọn; kéo để chọn nhiều quân; nhấn đúp chọn cùng loại đang thấy. Khi đang chọn quân: nhấn xuống đất để đi, vào địch để đánh, vào mỏ hoặc rừng để xe thồ khai thác. Khi đang chọn công trình: đặt điểm tập kết</td></tr><tr><td>Chuột phải</td><td>Bỏ chọn, huỷ thao tác đang làm; giữ và kéo để cuộn bản đồ</td></tr>
        <tr><td>A rồi chuột trái</td><td>Vừa đi vừa đánh mọi thứ gặp trên đường</td></tr><tr><td>S</td><td>Dừng</td></tr><tr><td>Ctrl + số, rồi số</td><td>Lập nhóm quân và gọi lại nhóm</td></tr>
        <tr><td>Mũi tên, mép màn hình, kéo chuột phải</td><td>Cuộn bản đồ; lăn chuột để phóng to, thu nhỏ; nhấn vào bản đồ nhỏ để nhảy tới</td></tr><tr><td>H, dấu cách</td><td>Về căn cứ; tới nơi vừa báo động</td></tr>
        <tr><td>Phím trên từng ô</td><td>Xây công trình hoặc luyện quân; giữ Shift để luyện 5</td></tr><tr><td>Delete</td><td>Bán công trình đang chọn (nhận lại một nửa)</td></tr><tr><td>Esc</td><td>Huỷ thao tác; tạm dừng</td></tr></table>
        <p>Thắng khi mọi phe địch không còn công trình nào. Nhà lãnh đạo đặt được ở bất cứ đâu có quân của bạn đứng gần: đó là cách lập căn cứ mới hoặc chiếm chỗ của kẻ vừa bị diệt.</p><button data-a="back">Quay lại</button></div>`;
      else root.innerHTML = `<div class="rts-menu setup"><h2>Trận đánh với máy</h2><div class="cols"><div>
          <label>Bản đồ<select data-f="map">${allSpecs().map((m) => `<option value="${m.id}" ${m.id === spec.id ? 'selected' : ''}>${m.name} · tối đa ${m.players} phe</option>`).join('')}</select></label>
          <canvas class="preview" width="320" height="160"></canvas><p class="note">${spec.note} Cỡ ${spec.size}×${spec.size}. Chấm trắng là chỗ xuất phát, chấm vàng là mỏ.</p>
          <label>Tài nguyên khởi đầu<select data-f="res">${RES.map((r, i) => `<option value="${i}" ${i === saved.res ? 'selected' : ''}>${r.name}: ${r.gold} vàng, ${r.wood} gỗ</option>`).join('')}</select></label>
          <label class="check"><input type="checkbox" data-f="fog" ${saved.fog ? 'checked' : ''}> Sương mù che bản đồ chưa tới</label>
        </div><div>
          <div class="row me"><input data-f="name" maxlength="16" value="${saved.name.replace(/"/g, '')}" aria-label="Tên của bạn"><select data-f="colour" aria-label="Màu">${COLOURS.map((c) => `<option value="${c.id}" ${c.id === saved.colour ? 'selected' : ''}>${c.name}</option>`).join('')}</select><select data-f="team" aria-label="Đội">${Array.from({ length: 13 }, (_, i) => `<option value="${i + 1}" ${i + 1 === saved.team ? 'selected' : ''}>Đội ${i + 1}</option>`).join('')}</select></div>
          <label>Thế lực của bạn<select data-f="faction">${FACTION_IDS.map((f) => `<option value="${f}" ${f === saved.faction ? 'selected' : ''}>${FACTIONS[f].name} · ${FACTIONS[f].regime}</option>`).join('')}</select></label><p class="note">${FACTIONS[saved.faction].note}</p>
          <p class="note">Máy cùng số đội với bạn là đồng minh.</p>
          ${saved.bots.map((b, i) => `<div class="row"><span>${BOT_NAMES[i]}</span><select data-bot="${i}" data-k="level">${DIFFICULTIES.map((d) => `<option value="${d}" ${d === b.level ? 'selected' : ''}>${BOTS[d].name}</option>`).join('')}</select><select data-bot="${i}" data-k="faction" aria-label="Thế lực">${FACTION_IDS.map((f) => `<option value="${f}" ${f === (b.faction ?? FACTION_IDS[(i + 1) % 4]) ? 'selected' : ''}>${FACTIONS[f].name}</option>`).join('')}</select><select data-bot="${i}" data-k="team">${Array.from({ length: 13 }, (_, t) => `<option value="${t + 1}" ${t + 1 === b.team ? 'selected' : ''}>Đội ${t + 1}${t + 1 === saved.team ? ' (đồng minh)' : ''}</option>`).join('')}</select><button data-a="drop" data-i="${i}" ${saved.bots.length > 1 ? '' : 'disabled'} aria-label="Bỏ">×</button></div>`).join('')}
          <button data-a="add" ${saved.bots.length < max ? '' : 'disabled'}>Thêm máy (${saved.bots.length}/${max})</button>
        </div></div><div class="foot"><button data-a="back">Quay lại</button><button data-a="start" class="primary">Vào trận</button></div><p class="warn" data-s="warn"></p></div>`;
      const cv = root.querySelector<HTMLCanvasElement>('.preview'); if (cv) preview(cv, buildMap(spec.id) ?? makeMap(MAPS[0]));
    };
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* not kept */ } };
    const change = (e: Event) => {
      if (editing) return;
      const el = e.target as HTMLInputElement | HTMLSelectElement;
      if (el.dataset.bot) { const b = saved.bots[Number(el.dataset.bot)]; if (el.dataset.k === 'level') b.level = el.value as Difficulty; else if (el.dataset.k === 'faction') b.faction = el.value as Faction; else b.team = Number(el.value); }
      else if (el.dataset.f === 'map') saved.map = el.value; else if (el.dataset.f === 'res') saved.res = Number(el.value); else if (el.dataset.f === 'fog') saved.fog = (el as HTMLInputElement).checked;
      else if (el.dataset.f === 'faction') saved.faction = el.value as Faction; else if (el.dataset.f === 'colour') saved.colour = el.value; else if (el.dataset.f === 'team') saved.team = Number(el.value); else if (el.dataset.f === 'name') { saved.name = el.value.trim() || 'Thống lĩnh'; save(); return; }
      save(); draw();
    };
    setMusic('march');
    let editing = false;
    const click = (e: Event) => {
      if (editing) return;
      unlockSound();
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (!b) return;
      switch (b.dataset.a) {
        case 'resume': {
          try {
            const sv = JSON.parse(localStorage.getItem('cong-thanh.save') ?? '') as { map: string; seed: number; slots: Setup['slots']; startGold: number; startWood: number; me: number; fog: boolean; tick: number; log: Array<[number, Command[]]> }, field = buildMap(sv.map);
            if (!field) throw new Error('map');
            root.removeEventListener('click', click); root.removeEventListener('change', change); root.innerHTML = '<div class="rts-menu"><p>Đang dựng lại trận đã lưu…</p></div>';
            window.setTimeout(() => resolve({ me: sv.me, fog: sv.fog, setup: { map: field, seed: sv.seed, slots: sv.slots, startGold: sv.startGold, startWood: sv.startWood }, resume: { tick: sv.tick, log: sv.log } }), 30);
            return;
          } catch { try { localStorage.removeItem('cong-thanh.save'); } catch { /* gone */ } }
          break;
        }
        case 'editor': editing = true; void openEditor(root).then(() => { editing = false; draw(); }); return;
        case 'single': screen = 'setup'; break; case 'keys': screen = 'keys'; break; case 'back': screen = 'title'; break;
        case 'add': saved.bots.push({ level: saved.bots[saved.bots.length - 1]?.level ?? 'normal', team: saved.bots.length + 2 }); save(); break;
        case 'drop': saved.bots.splice(Number(b.dataset.i), 1); save(); break;
        case 'start': {
          if (saved.bots.every((x) => x.team === saved.team)) { root.querySelector('[data-s="warn"]')!.textContent = 'Cần ít nhất một máy ở đội khác với bạn.'; return; }
          const spec = allSpecs().find((m) => m.id === saved.map) ?? MAPS[0], mine = COLOURS.find((c) => c.id === saved.colour) ?? COLOURS[0], others = COLOURS.filter((c) => c !== mine), r = RES[saved.res];
          root.removeEventListener('click', click); root.removeEventListener('change', change); root.innerHTML = '<div class="rts-menu"><p>Đang dựng chiến trường…</p></div>';
          resolve({ me: 1, fog: saved.fog, setup: { map: buildMap(spec.id) ?? makeMap(MAPS[0]), seed: (Date.now() & 0x7fffffff) || 1, startGold: r.gold, startWood: r.wood,
            slots: [{ name: saved.name, team: saved.team, colour: mine.hex, bot: null, faction: saved.faction }, ...saved.bots.map((x, i) => ({ name: `${BOT_NAMES[i]} (${BOTS[x.level].name})`, team: x.team, colour: others[i].hex, bot: x.level, faction: x.faction ?? FACTION_IDS[(i + 1) % 4] }))] } });
          return;
        }
      }
      draw();
    };
    root.addEventListener('click', click); root.addEventListener('change', change);
    draw();
  });
}
