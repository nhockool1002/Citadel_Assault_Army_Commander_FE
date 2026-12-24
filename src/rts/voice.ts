import { bark, soundOn } from '../engine/sound';
import type { UnitType } from './data';

/**
 * What the troops say when picked and when given an order, spoken by the browser's own Vietnamese
 * voice where it has one (no recordings). Each kind of unit has its own lines and its own pitch.
 */
type Say = 'pick' | 'go' | 'attack';
const COMMON: Record<Say, string[]> = { pick: ['Có mặt!', 'Chờ lệnh!', 'Xin nghe lệnh!', 'Thưa chủ công!'], go: ['Tuân lệnh!', 'Rõ!', 'Đi ngay!', 'Xin tuân lệnh!'], attack: ['Xung phong!', 'Giết!', 'Vì chủ công!', 'Đánh!'] };
const LINES: Partial<Record<UnitType, Partial<Record<Say, string[]>>>> = {
  cart: { pick: ['Dạ, bẩm quan!', 'Có tôi đây!', 'Quan gọi ạ?'], go: ['Vâng ạ!', 'Đi làm đây!', 'Dạ, đi ngay!'], attack: ['Tôi chỉ biết kéo xe thôi!'] },
  archer: { pick: ['Cung đã lên dây!', 'Cung thủ chờ lệnh!'], attack: ['Nhắm bắn!', 'Bắn!'] },
  bowman: { pick: ['Ngự tiễn thủ có mặt!', 'Tên đã lắp!'], attack: ['Trăm phát trăm trúng!', 'Bắn!'] },
  cavalry: { pick: ['Kỵ binh sẵn sàng!', 'Ngựa đã thắng yên!'], go: ['Lên ngựa!', 'Phi ngay!'], attack: ['Xông lên!', 'Đạp nát chúng!'] },
  ironrider: { pick: ['Thiết kỵ nghe lệnh!', 'Giáp sắt sẵn sàng!'], go: ['Tiến!'], attack: ['Nghiền nát chúng!', 'Thiết kỵ xung trận!'] },
  shield: { pick: ['Khiên đã dựng!', 'Vững như thành!'], attack: ['Giữ vững hàng ngũ!', 'Tiến lên!'] },
  guard: { pick: ['Cấm vệ quân có mặt!', 'Vì hoàng thượng!'], go: ['Tuân chỉ!'], attack: ['Hộ giá!', 'Vì triều đình!'] },
  mercenary: { pick: ['Có vàng là có ta!', 'Trả công chưa?'], go: ['Được thôi!', 'Tính thêm tiền đấy!'], attack: ['Việc này thêm tiền!', 'Chém!'] },
  musketeer: { pick: ['Thuốc súng đã nạp!', 'Hoả mai sẵn sàng!'], attack: ['Khai hoả!', 'Nhắm, bắn!'] },
  levy: { pick: ['Bà con có mặt!', 'Dân cày nghe đây!'], go: ['Đi thôi bà con!', 'Được!'], attack: ['Đánh đuổi chúng nó!', 'Vì ruộng đồng!'] },
  skirmisher: { pick: ['Du kích đây!', 'Nói khẽ thôi!'], go: ['Đi đường tắt!', 'Rõ!'], attack: ['Đánh rồi rút!', 'Phục kích!'] },
  zealot: { pick: ['Sống chết có số!', 'Tử sĩ chờ lệnh!'], go: ['Không sợ chết!'], attack: ['Thà chết không lùi!', 'Liều chết!'] },
  ram: { pick: ['Xe húc sẵn sàng!'], go: ['Đẩy! Đẩy!'], attack: ['Phá cổng!', 'Húc!'] },
  cannon: { pick: ['Pháo đã nạp!', 'Pháo thủ chờ lệnh!'], go: ['Kéo pháo đi!'], attack: ['Khai hoả!', 'Bắn sập nó!'] },
};
const PITCH: Partial<Record<UnitType, [number, number]>> = { cart: [1.25, 1.05], cavalry: [0.8, 1.1], ironrider: [0.6, 0.95], shield: [0.7, 0.95], guard: [0.75, 0.95], zealot: [0.9, 1.25], levy: [1.1, 1.1], skirmisher: [1.05, 1.15], cannon: [0.65, 0.9], ram: [0.7, 0.9], mercenary: [0.85, 1] };
let voice: SpeechSynthesisVoice | null | undefined, last = 0;
const find = (): SpeechSynthesisVoice | null => { if (voice === undefined || voice === null) { const all = window.speechSynthesis?.getVoices() ?? []; voice = all.find((v) => v.lang.toLowerCase().startsWith('vi')) ?? (all.length ? null : undefined) as SpeechSynthesisVoice | null; } return voice ?? null; };
if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.onvoiceschanged = () => { voice = undefined; };

/** True when this browser can speak Vietnamese. */
export const canSpeak = (): boolean => !!find();
/** Have a unit of this kind answer. Returns false when nothing was said (no voice, sound off, or it spoke a moment ago). */
export function speak(type: UnitType, what: Say): boolean {
  const v = find(), now = performance.now();
  if (!soundOn() || now - last < 900) return false;
  last = now;
  if (!v) { bark(PITCH[type]?.[0] ?? 0.95, what === 'attack'); return true; } // no Vietnamese voice on this machine: a wordless answer instead
  const lines = LINES[type]?.[what] ?? COMMON[what], u = new SpeechSynthesisUtterance(lines[Math.floor(Math.random() * lines.length)]), [pitch, rate] = PITCH[type] ?? [0.95, 1.1];
  u.voice = v; u.lang = v.lang; u.pitch = pitch; u.rate = rate; u.volume = 0.9;
  window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
  return true;
}
