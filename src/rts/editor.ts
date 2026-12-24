import { BRIDGE, DIRT, FOREST, GRASS, ROCK, WATER, customMaps, storeCustomMaps, type SavedMap } from './map';

type Tool = 'grass' | 'water' | 'forest' | 'rock' | 'dirt' | 'bridge' | 'mine' | 'start' | 'stray' | 'erase';
const TOOLS: Array<[Tool, string, string]> = [['grass', 'Cỏ', '#688a3a'], ['water', 'Nước', '#3a7386'], ['forest', 'Rừng', '#345628'], ['rock', 'Đá', '#7d7580'], ['dirt', 'Đất', '#836c4b'], ['bridge', 'Cầu', '#aa7846'], ['mine', 'Mỏ vàng', '#ffd96a'], ['start', 'Chỗ xuất phát', '#f4efe2'], ['stray', 'Lính lạc', '#dc5a34'], ['erase', 'Xoá vật thể', '#1a1420']];
const TILE: Partial<Record<Tool, number>> = { grass: GRASS, water: WATER, forest: FOREST, rock: ROCK, dirt: DIRT, bridge: BRIDGE };
const COLOURS: Record<number, string> = { [GRASS]: '#688a3a', [WATER]: '#3a7386', [FOREST]: '#345628', [ROCK]: '#7d7580', [BRIDGE]: '#aa7846', [DIRT]: '#836c4b' };
const SIZES = [48, 64, 80, 96, 112, 128];

/** The map workshop: paint ground, place mines, starting places and strays, and save it to play on. */
export function openEditor(root: HTMLElement): Promise<void> {
  return new Promise((resolve) => {
    let map: SavedMap = blank(64), tiles = new Uint8Array(0), tool: Tool = 'water', brush = 2, painting = false, note = '';
    function blank(size: number): SavedMap { return { id: `my_${Date.now().toString(36)}`, name: 'Bản đồ của tôi', size, tiles: '', starts: [], mines: [], strays: [] }; }
    const load = (m: SavedMap) => { map = { ...m, starts: m.starts.map((p) => ({ ...p })), mines: m.mines.map((p) => ({ ...p })), strays: m.strays.map((p) => ({ ...p })) }; tiles = new Uint8Array(m.size * m.size); for (let i = 0; i < tiles.length; i++) tiles[i] = Number(m.tiles[i] ?? 0) || 0; };
    load(map);
    const box = document.createElement('div'); box.className = 'rts-editor'; root.innerHTML = ''; root.append(box);
    const frame = () => {
      const mine = customMaps();
      box.innerHTML = `<canvas width="640" height="640"></canvas><div class="side">
        <h2>Vẽ bản đồ</h2><label>Tên<input data-e="name" maxlength="24" value="${map.name.replace(/"/g, '')}"></label>
        <div class="row"><select data-e="size">${SIZES.map((s) => `<option value="${s}" ${s === map.size ? 'selected' : ''}>${s} × ${s}</option>`).join('')}</select><button data-e="new">Tạo mới</button></div>
        <div class="row"><select data-e="pick">${mine.length ? mine.map((m) => `<option value="${m.id}" ${m.id === map.id ? 'selected' : ''}>${m.name}</option>`).join('') : '<option value="">Chưa có bản đồ nào</option>'}</select><button data-e="open" ${mine.length ? '' : 'disabled'}>Mở</button><button data-e="delete" ${mine.length ? '' : 'disabled'}>Xoá</button></div>
        <div class="tools">${TOOLS.map(([id, name, colour]) => `<button data-tool="${id}" aria-pressed="${id === tool}"><i style="background:${colour}"></i>${name}</button>`).join('')}</div>
        <div class="row">Cỡ cọ ${[1, 2, 4, 7].map((b) => `<button data-brush="${b}" aria-pressed="${b === brush}">${b}</button>`).join('')}</div>
        <button data-e="mirror" title="Chép nửa trên sang nửa dưới, xoay quanh tâm, để hai bên cân nhau">Đối xứng qua tâm</button>
        <p class="note">Nhấn giữ và kéo để tô. Mỏ vàng, chỗ xuất phát và lính lạc: nhấn một lần để đặt. Cần ít nhất 2 chỗ xuất phát (tối đa 13). Trong game bản đồ xoay 45°: góc trái trên ở đây là đỉnh trên cùng. Quanh chỗ xuất phát và mỏ sẽ tự dọn trống khi vào trận.</p>
        <p class="status" data-e="status"></p><div class="row"><button data-e="back">Quay lại</button><button data-e="save" class="primary">Lưu</button></div></div>`;
      paint();
    };
    const paint = () => {
      const cv = box.querySelector('canvas')!, g = cv.getContext('2d')!, n = map.size, k = cv.width / n;
      for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) { g.fillStyle = COLOURS[tiles[x * n + y]] ?? COLOURS[0]; g.fillRect(Math.floor(x * k), Math.floor(y * k), Math.ceil(k), Math.ceil(k)); }
      for (const m of map.mines) { g.fillStyle = '#1a1420'; g.fillRect(m.x * k - 1, m.y * k - 1, 2 * k + 2, 2 * k + 2); g.fillStyle = '#ffd96a'; g.fillRect(m.x * k, m.y * k, 2 * k, 2 * k); }
      for (const s of map.strays) { g.fillStyle = '#dc5a34'; g.beginPath(); g.arc((s.x + 0.5) * k, (s.y + 0.5) * k, Math.max(3, k * 0.9), 0, 6.283); g.fill(); }
      map.starts.forEach((s, i) => { g.fillStyle = '#1a1420'; g.beginPath(); g.arc((s.x + 0.5) * k, (s.y + 0.5) * k, 11, 0, 6.283); g.fill(); g.fillStyle = '#f4efe2'; g.beginPath(); g.arc((s.x + 0.5) * k, (s.y + 0.5) * k, 9, 0, 6.283); g.fill(); g.fillStyle = '#1a1420'; g.font = '700 12px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), (s.x + 0.5) * k, (s.y + 0.5) * k + 1); });
      const status = box.querySelector<HTMLElement>('[data-e="status"]'); if (status) status.textContent = note || `${map.starts.length} chỗ xuất phát · ${map.mines.length} mỏ vàng · ${map.strays.length} toán lính lạc`;
    };
    const tileAt = (e: MouseEvent) => { const cv = box.querySelector('canvas')!, r = cv.getBoundingClientRect(), n = map.size; return { x: Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * n))), y: Math.max(0, Math.min(n - 1, Math.floor(((e.clientY - r.top) / r.height) * n))) }; };
    const dropNear = (list: Array<{ x: number; y: number }>, x: number, y: number, r: number) => { for (let i = list.length - 1; i >= 0; i--) if (Math.hypot(list[i].x - x, list[i].y - y) <= r) list.splice(i, 1); };
    const apply = (e: MouseEvent, first: boolean) => {
      const { x, y } = tileAt(e), n = map.size, t = TILE[tool]; note = '';
      if (t !== undefined) { const r = brush / 2; for (let a = Math.floor(x - r); a <= x + r; a++) for (let b = Math.floor(y - r); b <= y + r; b++) if (a >= 0 && b >= 0 && a < n && b < n && Math.hypot(a - x, b - y) <= Math.max(0.5, r)) tiles[a * n + b] = t; }
      else if (tool === 'erase') { dropNear(map.mines, x, y, 2); dropNear(map.starts, x, y, 2); dropNear(map.strays, x, y, 2); }
      else if (first) {
        if (tool === 'mine') map.mines.push({ x, y });
        else if (tool === 'stray') map.strays.push({ x, y });
        else if (map.starts.length >= 13) note = 'Tối đa 13 chỗ xuất phát.'; else if (map.starts.some((s) => Math.hypot(s.x - x, s.y - y) < 16)) note = 'Hai chỗ xuất phát phải cách nhau ít nhất 16 ô.'; else map.starts.push({ x, y });
      }
      paint();
    };
    box.addEventListener('mousedown', (e) => { if ((e.target as HTMLElement).tagName === 'CANVAS') { painting = true; apply(e, true); } });
    box.addEventListener('mousemove', (e) => { if (painting && (e.target as HTMLElement).tagName === 'CANVAS') apply(e, false); });
    const stop = () => { painting = false; }; window.addEventListener('mouseup', stop);
    box.addEventListener('change', (e) => { const el = e.target as HTMLInputElement; if (el.dataset.e === 'name') map.name = el.value.trim() || 'Bản đồ của tôi'; });
    box.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return;
      if (b.dataset.tool) { tool = b.dataset.tool as Tool; frame(); return; }
      if (b.dataset.brush) { brush = Number(b.dataset.brush); frame(); return; }
      const sel = (name: string) => box.querySelector<HTMLSelectElement>(`[data-e="${name}"]`)!.value;
      switch (b.dataset.e) {
        case 'new': load(blank(Number(sel('size')))); note = ''; frame(); break;
        case 'open': { const m = customMaps().find((c) => c.id === sel('pick')); if (m) { load(m); frame(); } break; }
        case 'delete': { storeCustomMaps(customMaps().filter((c) => c.id !== sel('pick'))); note = 'Đã xoá.'; frame(); break; }
        case 'mirror': { const n = map.size; for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) if (x + y < n - 1) tiles[(n - 1 - x) * n + (n - 1 - y)] = tiles[x * n + y]; const flip = (list: Array<{ x: number; y: number }>, w: number) => { const half = list.filter((p) => p.x + p.y < n - 1); list.length = 0; for (const p of half) list.push(p, { x: n - w - p.x, y: n - w - p.y }); }; flip(map.mines, 2); flip(map.strays, 1); flip(map.starts, 1); map.starts.length = Math.min(13, map.starts.length); note = 'Đã chép đối xứng.'; paint(); break; }
        case 'save': {
          if (map.starts.length < 2) { note = 'Cần ít nhất 2 chỗ xuất phát mới chơi được.'; paint(); break; }
          map.tiles = Array.from(tiles).join('');
          const list = customMaps().filter((c) => c.id !== map.id); list.push(map);
          note = storeCustomMaps(list) ? 'Đã lưu. Bản đồ nằm cuối danh sách ở màn dựng trận, có dấu ★.' : 'Không lưu được (trình duyệt hết chỗ lưu).'; frame(); break;
        }
        case 'back': window.removeEventListener('mouseup', stop); box.remove(); resolve(); break;
      }
    });
    frame();
  });
}
