// What the troops answer when picked or ordered, spoken by the browser's own Vietnamese voice where it has one.
import { soundOn, ui } from './audio';

type Say = 'pick' | 'go' | 'attack';
type Kind = 'inf' | 'elite' | 'veh' | 'air' | 'sea';
const LINES: Record<Kind, Record<Say, string[]>> = {
  inf: { pick: ['Có mặt!', 'Chờ lệnh!', 'Báo cáo chỉ huy!'], go: ['Rõ!', 'Đang di chuyển!', 'Tuân lệnh!'], attack: ['Xung phong!', 'Nổ súng!', 'Tiêu diệt mục tiêu!'] },
  elite: { pick: ['Đặc nhiệm sẵn sàng.', 'Nói đi, chỉ huy.', 'Chờ thời cơ.'], go: ['Lặng lẽ tiến.', 'Đã rõ.', 'Xuất kích.'], attack: ['Mục tiêu đã khoá.', 'Ra tay!', 'Không để sót.'] },
  veh: { pick: ['Xe sẵn sàng!', 'Kíp xe chờ lệnh!', 'Động cơ đã nổ!'], go: ['Lăn bánh!', 'Tiến lên!', 'Rõ, di chuyển!'], attack: ['Khai hoả!', 'Nạp đạn, bắn!', 'Nghiền nát chúng!'] },
  air: { pick: ['Phi đội nghe rõ.', 'Đang trên không.', 'Chờ chỉ thị.'], go: ['Đổi hướng bay.', 'Đã nhận toạ độ.', 'Rõ, bay tới.'], attack: ['Vào đợt công kích!', 'Cắt bom!', 'Tên lửa rời bệ!'] },
  sea: { pick: ['Tàu sẵn sàng.', 'Thuỷ thủ đoàn chờ lệnh.', 'Đài chỉ huy nghe.'], go: ['Bẻ lái!', 'Tiến hết máy!', 'Đã rõ hải trình.'], attack: ['Toàn tàu chiến đấu!', 'Khai hoả!', 'Phóng!'] },
};
const PITCH: Record<Kind, [number, number]> = { inf: [1, 1.15], elite: [0.8, 1], veh: [0.7, 1.05], air: [1.1, 1.2], sea: [0.65, 0.95] };
let voice: SpeechSynthesisVoice | null | undefined, last = 0;
const find = (): SpeechSynthesisVoice | null => { if (!voice) { const all = window.speechSynthesis?.getVoices() ?? []; voice = all.find(v => v.lang.toLowerCase().startsWith('vi')) ?? (all.length ? null : undefined); } return voice ?? null; };
if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.onvoiceschanged = () => { voice = undefined; };

export function speak(kind: Kind, what: Say): void {
  const now = performance.now(); if (!soundOn() || now - last < 1100) return; last = now;
  const v = find(), [pitch, rate] = PITCH[kind];
  ui(what === 'attack' ? 'attack' : what === 'go' ? 'order' : 'ack');   // the radio keys on before the answer
  if (!v) return;   // no Vietnamese voice on this machine: the radio tone alone
  const list = LINES[kind][what], u = new SpeechSynthesisUtterance(list[Math.floor(Math.random() * list.length)]); u.voice = v; u.lang = v.lang; u.pitch = pitch; u.rate = rate; u.volume = 0.9;
  window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
}
