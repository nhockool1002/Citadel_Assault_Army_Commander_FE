// The modern battle's own sound: every weapon, blast, alert and click, and the music under them, made on the spot
// with the Web Audio API (no sound files). Nothing here knows about the game's rules: the game tells it what happened and where.

const KEY = 'cong-thanh.modern.sound';
let ctx: AudioContext | null = null, master: GainNode, fxBus: GainNode, musicBus: GainNode, room: ConvolverNode, noiseBuf: AudioBuffer;
let enabled = (() => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } })();
export const soundOn = (): boolean => enabled;

function boot(): boolean {
  if (ctx) return true;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!AC) return false;
  ctx = new AC(); const squash = ctx.createDynamicsCompressor(); squash.threshold.value = -14; squash.ratio.value = 6; squash.attack.value = 0.003; squash.release.value = 0.18;
  master = ctx.createGain(); master.gain.value = enabled ? 0.9 : 0; master.connect(squash); squash.connect(ctx.destination);
  fxBus = ctx.createGain(); fxBus.gain.value = 0.9; fxBus.connect(master); musicBus = ctx.createGain(); musicBus.gain.value = 0.34; musicBus.connect(master);
  // One buffer of noise for every hiss, crack and rumble; a short decaying burst of it makes the open-air echo
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const n = noiseBuf.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  const len = Math.floor(ctx.sampleRate * 1.3), ir = ctx.createBuffer(2, len, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  room = ctx.createConvolver(); room.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.22; room.connect(wet); wet.connect(master);
  return true;
}
export function unlockSound(): void { if (!boot() || !ctx) return; if (ctx.state === 'suspended') void ctx.resume(); if (!timer) { nextBeat = ctx.currentTime + 0.2; timer = window.setInterval(compose, 120); } }
export function setSound(on: boolean): void { enabled = on; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* not remembered */ } if (ctx) master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.05); }

// ---------------------------------------------------------------- building blocks
interface Out { gain: number; pan: number; wet?: number; bus?: GainNode }
function sink(o: Out): GainNode {
  const g = ctx!.createGain(); g.gain.value = o.gain; const p = ctx!.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); p.connect(o.bus ?? fxBus);
  if (o.wet) { const s = ctx!.createGain(); s.gain.value = o.wet; p.connect(s); s.connect(room); }
  return g;
}
/** A burst of filtered noise: the body of every shot and blast. */
function burst(to: AudioNode, at: number, type: BiquadFilterType, f0: number, f1: number, q: number, peak: number, attack: number, decay: number): void {
  const s = ctx!.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ctx!.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + attack + decay);
  const g = ctx!.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  s.connect(f); f.connect(g); g.connect(to); s.start(at, Math.random() * 1.5); s.stop(at + attack + decay + 0.05);
}
/** A pitched tone that slides: thumps, zaps, beeps. */
function tone(to: AudioNode, at: number, type: OscillatorType, f0: number, f1: number, peak: number, attack: number, decay: number): void {
  const o = ctx!.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + attack + decay);
  const g = ctx!.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  o.connect(g); g.connect(to); o.start(at); o.stop(at + attack + decay + 0.05);
}

// ---------------------------------------------------------------- the battle
export type Sfx = 'small' | 'burst' | 'sniper' | 'ap' | 'he' | 'missile' | 'aa' | 'sam' | 'flame' | 'shock' | 'sonic' | 'laser' | 'bomb' | 'boom' | 'bigboom' | 'collapse' | 'nuke' | 'intercept' | 'splash';
const lastAt: Partial<Record<Sfx, number>> = {}, GAP: Record<Sfx, number> = { small: 55, burst: 70, sniper: 120, ap: 90, he: 110, missile: 110, aa: 60, sam: 120, flame: 110, shock: 140, sonic: 300, laser: 70, bomb: 150, boom: 90, bigboom: 160, collapse: 250, nuke: 2000, intercept: 150, splash: 200 };
/**
 * A sound of the battle. `near` runs from 1 (in the middle of the screen) to 0 (too far to hear); `pan` from -1 (left) to 1.
 * The same sound is not started twice within a few hundredths of a second: forty rifles firing together are one volley, not forty.
 */
export function sfx(kind: Sfx, near = 1, pan = 0): void {
  if (!ctx || !enabled || ctx.state !== 'running' || near <= 0.03) return;
  const now = performance.now(); if (now - (lastAt[kind] ?? -1e9) < GAP[kind]) return; lastAt[kind] = now;
  const t = ctx.currentTime + 0.01, v = Math.min(1, near), r = 0.92 + Math.random() * 0.16;   // a little variety in pitch, so a firefight does not sound like a machine
  const far = 0.25 + (1 - v) * 0.5;   // the farther off, the more of it is echo
  switch (kind) {
    case 'small': { const o = sink({ gain: 0.5 * v, pan, wet: far }); burst(o, t, 'bandpass', 2400 * r, 900, 0.8, 0.9, 0.001, 0.07); burst(o, t, 'lowpass', 600, 120, 0.7, 0.7, 0.001, 0.11); tone(o, t, 'triangle', 190 * r, 70, 0.5, 0.001, 0.06); break; }
    case 'burst': { const o = sink({ gain: 0.45 * v, pan, wet: far }); for (let i = 0; i < 3; i++) { const a = t + i * 0.062; burst(o, a, 'bandpass', 2000 * r, 800, 0.9, 0.9, 0.001, 0.05); tone(o, a, 'triangle', 170 * r, 70, 0.5, 0.001, 0.05); } break; }
    case 'sniper': { const o = sink({ gain: 0.7 * v, pan, wet: 0.7 }); burst(o, t, 'highpass', 1800, 900, 0.7, 1, 0.001, 0.05); burst(o, t, 'lowpass', 900, 90, 0.7, 0.9, 0.001, 0.4); tone(o, t, 'sine', 150, 45, 0.8, 0.001, 0.22); break; }
    case 'ap': { const o = sink({ gain: 0.8 * v, pan, wet: far }); burst(o, t, 'lowpass', 1600, 70, 0.6, 1, 0.002, 0.45); tone(o, t, 'sine', 120 * r, 34, 1, 0.002, 0.34); burst(o, t, 'bandpass', 3200, 1200, 1.2, 0.5, 0.001, 0.04); break; }
    case 'he': { const o = sink({ gain: 0.85 * v, pan, wet: far }); burst(o, t, 'lowpass', 1100, 50, 0.6, 1, 0.004, 0.7); tone(o, t, 'sine', 90 * r, 28, 1, 0.003, 0.5); break; }
    case 'missile': { const o = sink({ gain: 0.55 * v, pan, wet: far }); burst(o, t, 'bandpass', 500, 2600, 1.4, 0.9, 0.05, 0.55); burst(o, t, 'lowpass', 400, 120, 0.7, 0.7, 0.01, 0.5); break; }
    case 'aa': { const o = sink({ gain: 0.4 * v, pan, wet: far }); for (let i = 0; i < 2; i++) { const a = t + i * 0.05; burst(o, a, 'bandpass', 3000 * r, 1400, 1.1, 0.9, 0.001, 0.045); tone(o, a, 'square', 240, 110, 0.25, 0.001, 0.04); } break; }
    case 'sam': { const o = sink({ gain: 0.6 * v, pan, wet: far }); burst(o, t, 'bandpass', 700, 4200, 1.6, 1, 0.04, 0.8); burst(o, t, 'lowpass', 500, 90, 0.7, 0.8, 0.005, 0.6); tone(o, t, 'sawtooth', 90, 260, 0.2, 0.05, 0.5); break; }
    case 'flame': { const o = sink({ gain: 0.4 * v, pan, wet: 0.2 }); burst(o, t, 'bandpass', 900 * r, 500, 0.5, 0.9, 0.05, 0.3); burst(o, t, 'lowpass', 300, 180, 0.7, 0.6, 0.04, 0.3); break; }
    case 'shock': { const o = sink({ gain: 0.7 * v, pan, wet: 0.6 }); for (let i = 0; i < 5; i++) burst(o, t + i * 0.022 + Math.random() * 0.012, 'highpass', 2600 + Math.random() * 3000, 1800, 0.6, 0.9, 0.0005, 0.03 + Math.random() * 0.03); tone(o, t, 'sawtooth', 2200, 90, 0.35, 0.001, 0.16); tone(o, t, 'square', 55, 50, 0.5, 0.004, 0.3); burst(o, t + 0.1, 'lowpass', 500, 60, 0.7, 0.8, 0.01, 0.8); break; }
    case 'laser': { const o = sink({ gain: 0.4 * v, pan, wet: 0.3 }); tone(o, t, 'sawtooth', 2400 * r, 520, 0.5, 0.002, 0.14); tone(o, t, 'sine', 3600 * r, 900, 0.3, 0.002, 0.1); break; }
    case 'sonic': { const o = sink({ gain: 0.7 * v, pan, wet: 0.5 }); const w = ctx.createOscillator(), wg = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain(); w.type = 'sine'; w.frequency.setValueAtTime(240, t); w.frequency.exponentialRampToValueAtTime(70, t + 0.9); lfo.frequency.value = 18; lg.gain.value = 0.5; wg.gain.setValueAtTime(0.0001, t); wg.gain.exponentialRampToValueAtTime(0.9, t + 0.06); wg.gain.exponentialRampToValueAtTime(0.0001, t + 1); lfo.connect(lg); lg.connect(wg.gain); w.connect(wg); wg.connect(o); w.start(t); lfo.start(t); w.stop(t + 1.05); lfo.stop(t + 1.05); burst(o, t, 'bandpass', 1800, 300, 2, 0.4, 0.05, 0.8); break; }
    case 'bomb': { const o = sink({ gain: 0.5 * v, pan, wet: 0.2 }); tone(o, t, 'sine', 1500, 500, 0.4, 0.05, 0.6); break; }   // the whistle on the way down
    case 'splash': { const o = sink({ gain: 0.4 * v, pan, wet: 0.2 }); burst(o, t, 'bandpass', 1200, 500, 0.6, 0.7, 0.01, 0.3); break; }
    case 'intercept': { const o = sink({ gain: 0.6 * v, pan, wet: 0.6 }); burst(o, t, 'highpass', 2000, 800, 0.7, 0.9, 0.001, 0.12); burst(o, t + 0.02, 'lowpass', 1400, 200, 0.7, 0.7, 0.002, 0.35); break; }
    case 'boom': { const o = sink({ gain: 0.8 * v, pan, wet: far }); burst(o, t, 'lowpass', 2200 * r, 60, 0.6, 1, 0.003, 0.6); tone(o, t, 'sine', 100 * r, 30, 1, 0.003, 0.45); burst(o, t + 0.03, 'bandpass', 900, 300, 0.8, 0.4, 0.01, 0.5); break; }
    case 'bigboom': { const o = sink({ gain: v, pan, wet: far + 0.15 }); burst(o, t, 'lowpass', 2600, 40, 0.6, 1, 0.004, 1.3); tone(o, t, 'sine', 80, 24, 1, 0.004, 0.9); burst(o, t + 0.08, 'bandpass', 600, 200, 0.7, 0.5, 0.02, 1.1); break; }
    case 'collapse': { const o = sink({ gain: v, pan, wet: far + 0.2 }); burst(o, t, 'lowpass', 2400, 40, 0.6, 1, 0.004, 1.5); tone(o, t, 'sine', 70, 22, 1, 0.004, 1.1); for (let i = 0; i < 6; i++) burst(o, t + 0.15 + i * 0.13 + Math.random() * 0.06, 'bandpass', 500 + Math.random() * 1400, 200, 1.5, 0.35, 0.004, 0.12); burst(o, t + 0.3, 'lowpass', 700, 90, 0.7, 0.5, 0.2, 1.6); break; }   // the blast, then masonry coming down
    case 'nuke': { const o = sink({ gain: 1, pan: 0, wet: 0.7 }); burst(o, t, 'highpass', 3000, 600, 0.6, 0.9, 0.002, 0.25); burst(o, t + 0.05, 'lowpass', 1800, 28, 0.6, 1, 0.05, 5); tone(o, t + 0.05, 'sine', 60, 18, 1, 0.05, 4); tone(o, t + 0.05, 'triangle', 38, 20, 0.8, 0.4, 4.5); break; }
  }
}

// ---------------------------------------------------------------- the command post
export type Ui = 'click' | 'order' | 'attack' | 'deny' | 'ready' | 'built' | 'place' | 'alarm' | 'siren' | 'star' | 'win' | 'lose' | 'pause' | 'repair' | 'cash' | 'ack';
const uiAt: Partial<Record<Ui, number>> = {};
/** Sounds of the interface and the radio: short, dry, never panned. */
export function ui(kind: Ui): void {
  if (!ctx || !enabled || ctx.state !== 'running') return;
  const now = performance.now(); if (now - (uiAt[kind] ?? -1e9) < (kind === 'alarm' || kind === 'siren' ? 4000 : 60)) return; uiAt[kind] = now;
  const t = ctx.currentTime + 0.01, o = sink({ gain: 0.5, pan: 0, wet: 0.08 });
  const blip = (at: number, f: number, len = 0.06, peak = 0.5, type: OscillatorType = 'sine') => tone(o, at, type, f, f * 0.98, peak, 0.004, len);
  const squelch = (at: number) => burst(o, at, 'bandpass', 2600, 2200, 3, 0.25, 0.002, 0.05);   // the click of a radio keyed on
  switch (kind) {
    case 'click': blip(t, 1500, 0.03, 0.3); break;
    case 'order': squelch(t); blip(t + 0.03, 880, 0.05, 0.35); blip(t + 0.09, 1175, 0.06, 0.35); break;
    case 'attack': squelch(t); blip(t + 0.03, 660, 0.05, 0.4, 'square'); blip(t + 0.085, 660, 0.05, 0.4, 'square'); break;
    case 'ack': squelch(t); blip(t + 0.03, 990, 0.05, 0.3); break;
    case 'deny': blip(t, 200, 0.09, 0.5, 'square'); blip(t + 0.11, 150, 0.14, 0.5, 'square'); break;
    case 'place': tone(o, t, 'sine', 240, 90, 0.7, 0.003, 0.12); burst(o, t, 'lowpass', 900, 200, 0.7, 0.5, 0.002, 0.09); break;
    case 'ready': blip(t, 1320, 0.07, 0.4); blip(t + 0.09, 1760, 0.11, 0.4); break;
    case 'built': tone(o, t, 'sawtooth', 180, 420, 0.22, 0.02, 0.22); blip(t + 0.24, 784, 0.08, 0.4); blip(t + 0.34, 1047, 0.08, 0.4); blip(t + 0.44, 1568, 0.16, 0.4); break;   // a servo winding up, then three rising notes
    case 'repair': for (let i = 0; i < 3; i++) burst(o, t + i * 0.09, 'bandpass', 3400, 2800, 6, 0.4, 0.001, 0.04); break;
    case 'cash': blip(t, 2093, 0.04, 0.3); blip(t + 0.05, 2637, 0.09, 0.3); break;
    case 'star': blip(t, 1320, 0.12, 0.2); blip(t + 0.09, 1760, 0.2, 0.18); break;
    case 'pause': blip(t, 660, 0.07, 0.3); blip(t + 0.08, 440, 0.12, 0.3); break;
    case 'alarm': for (let i = 0; i < 3; i++) { tone(o, t + i * 0.42, 'sawtooth', 620, 620, 0.28, 0.01, 0.17); tone(o, t + i * 0.42 + 0.2, 'sawtooth', 440, 440, 0.28, 0.01, 0.17); } break;   // a two-tone klaxon
    case 'siren': { const s = sink({ gain: 0.5, pan: 0, wet: 0.4 }); for (let i = 0; i < 3; i++) { tone(s, t + i * 1.6, 'sawtooth', 320, 760, 0.3, 0.7, 0.1); tone(s, t + i * 1.6 + 0.8, 'sawtooth', 760, 320, 0.3, 0.05, 0.75); } break; }   // the air-raid wail
    case 'win': [523, 659, 784, 1047].forEach((f, i) => { tone(o, t + i * 0.16, 'sawtooth', f, f, 0.2, 0.01, 0.5); tone(o, t + i * 0.16, 'triangle', f / 2, f / 2, 0.3, 0.01, 0.6); }); tone(o, t + 0.7, 'sawtooth', 1568, 1568, 0.2, 0.02, 1.4); break;
    case 'lose': [440, 392, 330, 262].forEach((f, i) => { tone(o, t + i * 0.26, 'sawtooth', f, f * 0.97, 0.2, 0.02, 0.6); tone(o, t + i * 0.26, 'triangle', f / 2, f / 2, 0.3, 0.02, 0.7); }); break;
  }
}

// ---------------------------------------------------------------- the music
// An electronic pulse, not drums and gongs: a sub-bass line, a kick, hats, and a dark pad that moves through four chords.
// 'calm' keeps only pad and a slow bass; 'march' adds the beat; 'battle' drives it harder and adds a snare and a lead.
export type Music = 'calm' | 'march' | 'battle';
let mood: Music = 'calm', timer = 0, nextBeat = 0, beat = 0;
export function setMusic(m: Music): void { mood = m; }
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 55, 60], [55, 59, 62]], midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);   // Am, F, C, G
const LEAD = [0, 2, 1, 2, 0, 1, 2, 1];
function compose(): void {
  if (!ctx || !enabled || ctx.state !== 'running') return;
  const bpm = mood === 'battle' ? 124 : mood === 'march' ? 104 : 80, step = 60 / bpm / 2;   // eighth notes
  while (nextBeat < ctx.currentTime + 0.3) {
    const t = nextBeat, i = beat % 8, bar = Math.floor(beat / 8), chord = CHORDS[Math.floor(bar / 2) % 4], o = sink({ gain: 1, pan: 0, wet: 0.25, bus: musicBus });
    if (i === 0 && bar % 2 === 0) for (const n of chord) for (const cents of [-7, 7]) {   // the pad: two detuned saws a note, opened slowly through a filter
      const osc = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), len = step * 16; osc.type = 'sawtooth'; osc.frequency.value = midi(n); osc.detune.value = cents; f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(mood === 'calm' ? 700 : 1300, t + len * 0.5); f.frequency.linearRampToValueAtTime(350, t + len);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + len * 0.25); g.gain.linearRampToValueAtTime(0.0001, t + len); osc.connect(f); f.connect(g); g.connect(o); osc.start(t); osc.stop(t + len + 0.05);
    }
    const root = midi(chord[0] - 24);
    if (mood === 'calm') { if (i === 0) tone(o, t, 'sine', root, root, 0.5, 0.02, step * 6); }
    else {
      if (i % 2 === 0 || (mood === 'battle' && i === 7)) { const osc = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); osc.type = 'sawtooth'; osc.frequency.value = i === 6 ? root * 1.5 : root; f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(140, t + step * 0.9); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + step * 0.95); osc.connect(f); f.connect(g); g.connect(o); osc.start(t); osc.stop(t + step); }   // the bass pulse
      if (i % 4 === 0 || (mood === 'battle' && i === 3 && bar % 2 === 1)) { tone(o, t, 'sine', 150, 42, 0.95, 0.002, 0.22); burst(o, t, 'lowpass', 1200, 200, 0.7, 0.25, 0.001, 0.03); }   // kick
      burst(o, t, 'highpass', 8000, 7000, 0.7, i % 2 ? 0.09 : 0.05, 0.001, i % 4 === 2 ? 0.09 : 0.03);   // hats
      if (mood === 'battle' && i % 4 === 2) { burst(o, t, 'bandpass', 1900, 1500, 0.8, 0.4, 0.001, 0.13); tone(o, t, 'triangle', 220, 160, 0.25, 0.001, 0.08); }   // snare
      if (mood === 'battle' && bar % 4 >= 2) { const n = midi(chord[LEAD[i]] + 12); tone(o, t, 'square', n, n, 0.06, 0.005, step * 0.8); }   // the lead: the chord, broken, an octave up
    }
    nextBeat += step; beat++;
  }
}
