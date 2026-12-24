/**
 * All the game's sound, made on the spot with the Web Audio API (no audio files): a slow five-note
 * tune on plucked strings and flute, drums, gong, the gate, steel, and the army's shout.
 * Browsers only allow sound after the player has touched the page, so nothing plays before `unlock`.
 */
const KEY = 'citadel-assault.sound';
const SCALE = [0, 2, 4, 7, 9]; // cung – thương – giốc – chủy – vũ
let ctx: AudioContext | null = null, master: GainNode, echo: GainNode, noise: AudioBuffer;
let enabled = true, timer = 0, nextNote = 0, step = 0, degree = 7;
try { enabled = localStorage.getItem(KEY) !== 'off'; } catch { /* no storage: sound stays on */ }
const plucks = new Map<number, AudioBuffer>();

export const soundOn = (): boolean => enabled;

function boot(): boolean {
  if (ctx) return true;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return false;
  ctx = new Ctor(); master = ctx.createGain(); master.gain.value = enabled ? 0.8 : 0; master.connect(ctx.destination);
  // A simple hall: two echoes feeding back.
  echo = ctx.createGain(); echo.gain.value = 0.28;
  const delay = ctx.createDelay(1), back = ctx.createGain(), damp = ctx.createBiquadFilter();
  delay.delayTime.value = 0.23; back.gain.value = 0.42; damp.type = 'lowpass'; damp.frequency.value = 2200;
  echo.connect(delay); delay.connect(damp); damp.connect(back); back.connect(delay); damp.connect(master);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return true;
}
const hz = (semitones: number) => 220 * Math.pow(2, semitones / 12);
const out = (node: AudioNode, wet = 0.5) => { node.connect(master); const send = ctx!.createGain(); send.gain.value = wet; node.connect(send); send.connect(echo); };
function env(at: number, peak: number, attack: number, decay: number): GainNode {
  const g = ctx!.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay); return g;
}
function tone(at: number, type: OscillatorType, from: number, to: number, peak: number, attack: number, decay: number, wet = 0.5): void {
  const o = ctx!.createOscillator(), g = env(at, peak, attack, decay); o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + attack + decay);
  o.connect(g); out(g, wet); o.start(at); o.stop(at + attack + decay + 0.05);
}
function hiss(at: number, filter: BiquadFilterType, freq: number, q: number, peak: number, attack: number, decay: number, sweepTo = freq): void {
  const src = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = env(at, peak, attack, decay);
  src.buffer = noise; src.loop = true; f.type = filter; f.Q.value = q; f.frequency.setValueAtTime(freq, at); f.frequency.exponentialRampToValueAtTime(sweepTo, at + attack + decay);
  src.connect(f); f.connect(g); out(g, 0.4); src.start(at, Math.random()); src.stop(at + attack + decay + 0.05);
}
/** A plucked string (the zither): a burst of noise fed round a short delay that dulls as it rings. */
function pluck(at: number, semitones: number, peak: number): void {
  let buffer = plucks.get(semitones);
  if (!buffer) {
    const rate = ctx!.sampleRate, n = Math.round(rate / hz(semitones)), length = Math.floor(rate * 2.2); buffer = ctx!.createBuffer(1, length, rate);
    const d = buffer.getChannelData(0), ring = new Float32Array(n); for (let i = 0; i < n; i++) ring[i] = Math.random() * 2 - 1;
    for (let i = 0, k = 0; i < length; i++, k = (k + 1) % n) { d[i] = ring[k]; ring[k] = (ring[k] + ring[(k + 1) % n]) * 0.4975; }
    plucks.set(semitones, buffer);
  }
  const src = ctx!.createBufferSource(), g = ctx!.createGain(); src.buffer = buffer; g.gain.value = peak; src.connect(g); out(g, 0.7); src.start(at);
}
function flute(at: number, semitones: number, length: number, peak: number): void {
  const o = ctx!.createOscillator(), vib = ctx!.createOscillator(), depth = ctx!.createGain(), g = ctx!.createGain();
  o.type = 'sine'; o.frequency.value = hz(semitones + 12); vib.frequency.value = 5.2; depth.gain.setValueAtTime(0, at); depth.gain.linearRampToValueAtTime(hz(semitones + 12) * 0.012, at + length * 0.6);
  vib.connect(depth); depth.connect(o.frequency);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(peak, at + 0.18); g.gain.setValueAtTime(peak, at + length - 0.25); g.gain.linearRampToValueAtTime(0.0001, at + length);
  o.connect(g); out(g, 0.9); o.start(at); vib.start(at); o.stop(at + length + 0.05); vib.stop(at + length + 0.05);
  hiss(at, 'bandpass', hz(semitones + 12) * 2, 3, peak * 0.25, 0.1, length - 0.1);
}
const drum = (at: number, peak = 0.9) => { tone(at, 'sine', 118, 46, peak, 0.004, 0.5, 0.3); hiss(at, 'lowpass', 900, 0.7, peak * 0.5, 0.002, 0.07); };
const gong = (at: number, peak = 0.5) => { for (const [ratio, level, length] of [[1, 1, 4.5], [1.48, 0.5, 3.2], [2.02, 0.4, 2.6], [2.74, 0.25, 1.8], [4.1, 0.12, 1.1]]) tone(at, 'sine', 92 * ratio, 90 * ratio, peak * level, 0.012, length, 0.6); };
const clang = (at: number, peak = 0.16) => { const base = 1500 + Math.random() * 1400; for (const [ratio, level] of [[1, 1], [1.53, 0.7], [2.31, 0.5], [3.17, 0.3]]) tone(at, 'triangle', base * ratio, base * ratio * 0.985, peak * level, 0.002, 0.16 + Math.random() * 0.2, 0.5); hiss(at, 'highpass', 5000, 1, peak * 0.6, 0.001, 0.04); };

/** Brass: two saws a shade apart, opened and closed by a filter the way a horn swells. */
function brass(at: number, semitones: number, length: number, peak: number): void {
  const f = ctx!.createBiquadFilter(), g = ctx!.createGain(), freq = hz(semitones);
  f.type = 'lowpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(freq * 1.5, at); f.frequency.linearRampToValueAtTime(freq * 5, at + Math.min(0.12, length * 0.4)); f.frequency.linearRampToValueAtTime(freq * 2.6, at + length);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(peak, at + 0.04); g.gain.setValueAtTime(peak * 0.85, at + Math.max(0.05, length - 0.08)); g.gain.linearRampToValueAtTime(0.0001, at + length + 0.05);
  for (const cents of [-7, 7]) { const o = ctx!.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = cents; o.connect(f); o.start(at); o.stop(at + length + 0.1); }
  f.connect(g); out(g, 0.6);
}
const rim = (at: number, peak: number) => { hiss(at, 'bandpass', 1900, 4, peak, 0.001, 0.05); tone(at, 'triangle', 420, 300, peak * 0.6, 0.001, 0.04, 0.2); };

export type Music = 'calm' | 'march' | 'battle';
let music: Music = 'calm';
/** Which score plays: the quiet zither tune, the marching theme, or the same theme driven harder for a fight. */
export function setMusic(mode: Music): void { if (mode !== music) { music = mode; } }

/** The quiet tune: wanders up and down the five notes, never the same twice. */
function calm(): void {
  const beat = 0.62, bar = step % 16;
  if (bar === 0 || (bar === 8 && Math.random() < 0.5)) pluck(nextNote, SCALE[degree % 5] + 12 * Math.floor(degree / 5) - 24, 0.2);
  if (Math.random() < (bar % 4 === 0 ? 0.95 : 0.55)) {
    degree = Math.max(3, Math.min(13, degree + [-2, -1, -1, 1, 1, 2, 0][Math.floor(Math.random() * 7)]));
    const note = SCALE[degree % 5] + 12 * Math.floor(degree / 5) - 12;
    pluck(nextNote, note, 0.16); if (Math.random() < 0.18) pluck(nextNote + beat / 2, note + (Math.random() < 0.5 ? 0 : SCALE[(degree + 1) % 5] - SCALE[degree % 5]), 0.1);
  }
  if (bar === 4 && Math.random() < 0.4) flute(nextNote, SCALE[(degree + 2) % 5] + 12 * Math.floor(degree / 5) - 12, beat * 6, 0.05);
  if (bar === 0 && Math.random() < 0.3) drum(nextNote, 0.25);
  nextNote += beat; step++;
}
// The marching theme, in A minor on the five-note scale. Each note: [step in the phrase, semitones above A, length in steps]; 16 steps to the bar, four bars to a phrase.
const THEMES: Array<Array<[number, number, number]>> = [
  [[0, 0, 4], [4, 7, 4], [8, 5, 2], [10, 7, 2], [12, 10, 4], [16, 12, 6], [22, 10, 2], [24, 7, 8], [32, 5, 4], [36, 7, 2], [38, 10, 2], [40, 12, 4], [44, 15, 4], [48, 12, 6], [54, 10, 2], [56, 12, 8]],
  [[0, 7, 2], [2, 10, 2], [4, 12, 4], [8, 15, 4], [12, 12, 4], [16, 10, 4], [20, 7, 4], [24, 5, 8], [32, 7, 2], [34, 10, 2], [36, 12, 4], [40, 17, 4], [44, 15, 4], [48, 12, 12]],
  [[0, 12, 3], [3, 12, 1], [4, 15, 4], [8, 17, 6], [14, 15, 2], [16, 12, 4], [20, 10, 2], [22, 12, 2], [24, 7, 8], [32, 10, 3], [35, 10, 1], [36, 12, 4], [40, 15, 4], [44, 17, 4], [48, 19, 8], [56, 12, 8]],
];
const ROOTS = [0, 5, -2, 0]; // the bass under each bar: A, D, G, A
/** The heroic score: war drums, a low brass drone, and the theme on horns, with the zither answering. */
function march(hard: boolean): void {
  const tick = hard ? 0.215 : 0.255, phrase = Math.floor(step / 64), at = step % 64, bar = Math.floor(at / 16), beat = at % 16, t = nextNote, intro = phrase === 0;
  // Drums: the big one on the strong beats, sticks on the rim between
  if (beat === 0 || beat === 8) drum(t, 0.75); else if (beat === 6 || beat === 12 || (beat === 14 && bar % 2 === 1)) drum(t, 0.42);
  if (beat % 2 === 1 && (hard || beat % 4 === 3)) rim(t, hard ? 0.09 : 0.06);
  if (hard && (beat === 3 || beat === 11)) drum(t, 0.3);
  if (bar === 3 && beat >= 12) drum(t + tick / 2, 0.3 + (beat - 12) * 0.08); // a roll into the next phrase
  if (at === 0 && phrase % 2 === 0) gong(t, 0.28);
  // Bass: root and fifth, held for the bar and struck again halfway
  if (beat === 0 || beat === 8) { brass(t, ROOTS[bar] - 24, tick * 7.5, 0.11); brass(t, ROOTS[bar] - 17, tick * 7.5, 0.05); }
  // The theme: horns, an octave doubling on every other phrase, and a fifth under the long notes
  if (!intro) for (const [when, note, length] of THEMES[(phrase - 1) % THEMES.length]) {
    if (when !== at) continue;
    brass(t, note - 12, length * tick * 0.92, 0.1);
    if (phrase % 2 === 0) brass(t, note, length * tick * 0.92, 0.045);
    if (length >= 6) brass(t, note - 17, length * tick * 0.92, 0.04);
  }
  // Zither: runs up the chord on the off-beats
  if (beat % 4 === 2 && (phrase + bar) % 2 === 0) { const r = ROOTS[bar]; [0, 7, 12].forEach((n, i) => pluck(t + i * tick * 0.5, r + n, 0.07)); }
  if (intro && bar >= 2 && beat === 0) flute(t, 12, tick * 14, 0.05);
  nextNote += tick; step++;
}
function compose(): void {
  if (!ctx || !enabled) return;
  if (music !== playing) { playing = music; step = 0; nextNote = Math.max(nextNote, ctx.currentTime + 0.15); }
  while (nextNote < ctx.currentTime + 0.6) { if (playing === 'calm') calm(); else march(playing === 'battle'); }
}
let playing: Music = 'calm';

/** Call from the first tap or key press: the browser lets sound start only then. */
export function unlockSound(): void {
  if (!boot() || !ctx) return;
  if (ctx.state === 'suspended') void ctx.resume();
  if (!timer) { nextNote = ctx.currentTime + 0.3; timer = window.setInterval(compose, 200); }
}
export function setSound(on: boolean): void {
  enabled = on; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* not remembered */ }
  if (ctx) { master.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05); nextNote = Math.max(nextNote, ctx.currentTime + 0.2); }
}

export type Effect = 'tap' | 'gate' | 'march' | 'alarm' | 'clash' | 'victory' | 'shout';
export function play(effect: Effect): void {
  if (!ctx || !enabled || ctx.state !== 'running') return;
  const t = ctx.currentTime + 0.02;
  switch (effect) {
    case 'tap': tone(t, 'sine', 900, 620, 0.12, 0.002, 0.07, 0.2); break; // a wooden clapper
    case 'gate': // heavy doors: a groan of timber, then the bar dropping
      for (let i = 0; i < 6; i++) tone(t + i * 0.4, 'sawtooth', 58 + Math.random() * 14, 44, 0.07, 0.15, 0.3, 0.6);
      hiss(t, 'bandpass', 240, 6, 0.12, 0.3, 2.2, 520); drum(t + 2.5, 0.5); break;
    case 'march': for (let i = 0; i < 8; i++) { drum(t + i * 0.5, i % 4 === 0 ? 0.8 : 0.45); if (i % 2) hiss(t + i * 0.5 + 0.25, 'highpass', 3000, 1, 0.05, 0.002, 0.05); } break;
    case 'alarm': // war horn and gong
      for (const at of [0, 1.5]) { tone(t + at, 'sawtooth', 110, 147, 0.16, 0.25, 1.0, 0.8); tone(t + at, 'sawtooth', 110.7, 147.6, 0.12, 0.25, 1.0, 0.8); }
      gong(t + 0.1); for (let i = 0; i < 6; i++) drum(t + 3 + i * 0.22, 0.7); break;
    case 'clash': clang(t); if (Math.random() < 0.5) clang(t + 0.08 + Math.random() * 0.1, 0.1); break;
    case 'victory': gong(t, 0.45); for (const [i, n] of [0, 2, 4, 7, 9, 12].entries()) pluck(t + 0.2 + i * 0.16, n, 0.28); break;
    case 'shout': // three drum beats, the whole army answering "Hô!" on each, then the gong
      for (let k = 0; k < 3; k++) {
        const at = t + k * 1.15; drum(at, 1); drum(at + 0.01, 0.6);
        hiss(at + 0.18, 'highpass', 2500, 0.7, 0.2, 0.03, 0.07); // the breath of the "H"
        for (let v = 0; v < 14; v++) { // many men, none quite together or quite in tune
          const start = at + 0.2 + Math.random() * 0.06, f0 = 88 + Math.random() * 62, o = ctx.createOscillator(), g = env(start, 0.5, 0.04, 0.5 + Math.random() * 0.15);
          o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * 1.12, start); o.frequency.exponentialRampToValueAtTime(f0 * 0.9, start + 0.55);
          // The mouth shaping "ô": two resonances.
          for (const [freq, q, level] of [[430, 5, 1], [790, 7, 0.55], [2500, 8, 0.12]]) { const f = ctx.createBiquadFilter(), l = ctx.createGain(); f.type = 'bandpass'; f.frequency.value = freq * (0.96 + Math.random() * 0.08); f.Q.value = q; l.gain.value = level * 0.33; o.connect(f); f.connect(l); l.connect(g); }
          out(g, 0.8); o.start(start); o.stop(start + 0.8);
        }
      }
      gong(t + 3.5, 0.6); break;
  }
}
