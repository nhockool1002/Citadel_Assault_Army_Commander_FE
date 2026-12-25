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
/** Low strings: a soft, slow-swelling note to sit under everything. */
function strings(at: number, semitones: number, length: number, peak: number): void {
  const g = ctx!.createGain(), f = ctx!.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(peak, at + length * 0.35); g.gain.linearRampToValueAtTime(peak * 0.7, at + length * 0.8); g.gain.linearRampToValueAtTime(0.0001, at + length);
  for (const cents of [-6, 0, 6]) { const o = ctx!.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(semitones); o.detune.value = cents; o.connect(f); o.start(at); o.stop(at + length + 0.05); }
  f.connect(g); out(g, 0.9);
}
/**
 * The score for the field: war drums under a bamboo flute and zither carrying the theme, over low
 * strings. When swords are out the drums double, the pace quickens and horns join the tune.
 */
function march(hard: boolean): void {
  const tick = hard ? 0.225 : 0.285, phrase = Math.floor(step / 64), at = step % 64, bar = Math.floor(at / 16), beat = at % 16, t = nextNote, intro = phrase === 0;
  // Drums: the great drum on the strong beats, a lighter answer, sticks on the rim between
  if (beat === 0 || beat === 8) drum(t, 0.7); else if (beat === 4 || beat === 12 || (beat === 10 && bar % 2 === 1)) drum(t, 0.36);
  if (beat % 4 === 2) rim(t, 0.06);
  if (hard) { if (beat % 2 === 1) rim(t, 0.07); if (beat === 6 || beat === 14) drum(t, 0.3); }
  if (bar === 3 && beat >= 12) drum(t + tick / 2, 0.22 + (beat - 12) * 0.08); // a roll into the next phrase
  if (at === 0 && phrase % 2 === 0) gong(t, 0.22);
  // Strings hold the root and fifth through each bar
  if (beat === 0) { strings(t, ROOTS[bar] - 24, tick * 16, 0.1); strings(t, ROOTS[bar] - 17, tick * 16, 0.06); }
  // The theme: every note plucked on the zither, the long ones sung by the flute; horns only in a fight
  if (!intro) for (const [when, note, length] of THEMES[(phrase - 1) % THEMES.length]) {
    if (when !== at) continue;
    pluck(t, note, 0.2); pluck(t, note - 12, 0.1);
    if (length >= 4) { flute(t, note, length * tick * 0.95, 0.07); for (let k = 2; k < length; k += 2) pluck(t + k * tick, note, 0.07); } // tremolo on held notes
    if (hard) brass(t, note - 12, length * tick * 0.9, 0.05);
  }
  // Between the notes of the tune the zither runs up the chord
  if (beat % 8 === 6 && (phrase + bar) % 2 === 1) { const r = ROOTS[bar]; [0, 3, 7, 12].forEach((n, i) => pluck(t + i * tick * 0.5, r + (n === 3 && r !== 0 ? 5 : n), 0.06)); }
  if (intro && beat === 0) flute(t, [12, 15, 10, 12][bar], tick * 15, 0.06);
  nextNote += tick; step++;
}
/** A recording, if the site has one at /music/theme.mp3: it plays instead of the built-in score. */
let track: HTMLAudioElement | null = null, trackTried = false;
function tryTrack(): void {
  if (trackTried) return; trackTried = true;
  const a = new Audio(`${import.meta.env.BASE_URL}music/theme.mp3`); a.loop = true; a.volume = 0.6;
  a.addEventListener('canplaythrough', () => { track = a; if (enabled) void a.play().catch(() => { track = null; }); }, { once: true });
  a.addEventListener('error', () => { track = null; }, { once: true });
}
function compose(): void {
  if (!ctx || !enabled || track) return;
  if (music !== playing) { playing = music; step = 0; nextNote = Math.max(nextNote, ctx.currentTime + 0.15); }
  while (nextNote < ctx.currentTime + 0.6) { if (playing === 'calm') calm(); else march(playing === 'battle'); }
}
let playing: Music = 'calm';

/** Call from the first tap or key press: the browser lets sound start only then. */
export function unlockSound(): void {
  if (!boot() || !ctx) return;
  if (ctx.state === 'suspended') void ctx.resume();
  if (!timer) { nextNote = ctx.currentTime + 0.3; timer = window.setInterval(compose, 200); }
  tryTrack();
}
export function setSound(on: boolean): void {
  enabled = on; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* not remembered */ }
  if (track) { if (on) void track.play().catch(() => undefined); else track.pause(); }
  if (ctx) { master.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05); nextNote = Math.max(nextNote, ctx.currentTime + 0.2); }
}

/** A short wordless answer from a few men ("Hả!", "Dạ!"): used where the browser cannot speak Vietnamese. Higher pitch for lighter troops; `sharp` for a battle cry. */
export function bark(pitch: number, sharp: boolean): void {
  if (!ctx || !enabled || ctx.state !== 'running') return;
  const at = ctx.currentTime + 0.02, length = sharp ? 0.32 : 0.2;
  hiss(at, 'highpass', 2600, 0.7, 0.08, 0.02, 0.05);
  for (let v = 0; v < 3; v++) {
    const start = at + 0.03 + Math.random() * 0.03, f0 = (105 + Math.random() * 30) * pitch, o = ctx.createOscillator(), g = env(start, 0.3, 0.03, length);
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * (sharp ? 1.25 : 1.05), start); o.frequency.exponentialRampToValueAtTime(f0 * (sharp ? 0.95 : 0.8), start + length);
    for (const [freq, q, level] of sharp ? [[700, 5, 1], [1150, 7, 0.6]] : [[520, 5, 1], [900, 7, 0.5]]) { const f = ctx.createBiquadFilter(), l = ctx.createGain(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; l.gain.value = level * 0.4; o.connect(f); f.connect(l); l.connect(g); }
    out(g, 0.5); o.start(start); o.stop(start + length + 0.1);
  }
}
export type Effect = 'tap' | 'gate' | 'march' | 'alarm' | 'clash' | 'victory' | 'shout' | 'star';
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
    case 'star': tone(t, 'sine', 1320, 1320, 0.035, 0.004, 0.12, 0.18); tone(t + 0.09, 'sine', 1760, 1760, 0.03, 0.004, 0.16, 0.24); break;   // a soft two-note chime: a unit earned a star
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
