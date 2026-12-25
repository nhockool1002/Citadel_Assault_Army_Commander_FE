// Runs in a blank page of headless Chrome. Renders src/modern/audio.ts (bundled, untouched) on an OfflineAudioContext by
// standing in for the things it reaches for: the AudioContext constructor, the clock, the interval timer and Math.random.
// Channels 0-1 of the result are what reaches the loudspeakers; channels 2-3 are the mix as it enters the compressor.
window.renderSound = async function (bundle, spec) {
  const SR = 44100, frames = Math.ceil(spec.seconds * SR), ctx = new OfflineAudioContext(4, frames, SR);
  const realResume = ctx.resume.bind(ctx), log = { starts: [], created: {}, disconnects: 0, errors: [], past: 0, timerRuns: 0, stats: [] };
  let state = 'running'; Object.defineProperty(ctx, 'state', { get: () => state, configurable: true });
  ctx.resume = () => { log.resumeCalls = (log.resumeCalls || 0) + 1; state = 'running'; return Promise.resolve(); };
  let seed = spec.seed || 12345; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  let bump = 0; const timers = [];
  const env = {
    AudioContext: function () { return ctx; }, random: rnd, now: () => ctx.currentTime * 1000 + bump,
    setInterval: (fn, ms) => { timers.push({ fn, ms, last: ctx.currentTime * 1000 }); return timers.length; }, clearInterval: () => { timers.length = 0; },
    hidden: false,
  };
  // counting nodes and source starts
  for (const k of ['createGain', 'createOscillator', 'createBufferSource', 'createBiquadFilter', 'createStereoPanner', 'createConvolver', 'createDynamicsCompressor', 'createWaveShaper', 'createDelay', 'createPanner']) {
    const real = ctx[k].bind(ctx); ctx[k] = (...a) => { log.created[k] = (log.created[k] || 0) + 1; const n = real(...a);
      if (k === 'createOscillator' || k === 'createBufferSource') { const st = n.start.bind(n), sp = n.stop.bind(n); n.start = (when = 0, ...r) => { const e = { when, now: ctx.currentTime, kind: k === 'createOscillator' ? 'osc' : 'noise', stop: null }; n.__e = e; log.starts.push(e); if (when < ctx.currentTime - 1e-6) log.past++; return st(when, ...r); }; n.stop = (when = 0) => { if (n.__e) n.__e.stop = when; return sp(when); }; }
      const dc = n.disconnect.bind(n); n.disconnect = (...a2) => { log.disconnects++; return dc(...a2); };
      if (k === 'createDynamicsCompressor' && !window.__tapDone) { n.__comp = true; }
      return n; };
  }
  if (spec.noPanner) ctx.createStereoPanner = undefined;
  // the tap before the compressor
  const merger = new ChannelMergerNode(ctx, { numberOfInputs: 4 }), split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 }), tapIn = new GainNode(ctx, { channelCount: 2, channelCountMode: 'explicit' });
  tapIn.connect(split); split.connect(merger, 0, 2); split.connect(merger, 1, 3); merger.connect(ctx.destination);
  const realConnect = AudioNode.prototype.connect; let firstComp = null;
  AudioNode.prototype.connect = function (to, ...r) { if (to && to.__comp && this.context === ctx) { if (!firstComp) firstComp = to; if (to === firstComp) realConnect.call(this, tapIn); } return realConnect.call(this, to, ...r); };
  // the module, with its globals stood in for
  const saved = { now: performance.now, random: Math.random, si: window.setInterval, ci: window.clearInterval, AC: window.AudioContext, hid: Object.getOwnPropertyDescriptor(Document.prototype, 'hidden') };
  performance.now = env.now; Math.random = env.random; window.setInterval = env.setInterval; window.clearInterval = env.clearInterval; window.AudioContext = env.AudioContext;
  Object.defineProperty(document, 'hidden', { get: () => env.hidden, configurable: true });
  const A = new Function(bundle + '; return A;')();
  const run = (a) => {
    try {
      const [fn, ...args] = a.do;
      if (fn === 'bump') bump += args[0]; else if (fn === 'state') state = args[0]; else if (fn === 'hidden') { env.hidden = args[0]; document.dispatchEvent(new Event('visibilitychange')); }
      else if (fn === 'notimer') timers.length = 0; else if (fn === 'throttle') env.throttle = args[0]; else if (fn === 'stat') log.stats.push({ at: ctx.currentTime, v: A.soundStats ? A.soundStats() : null }); else A[fn](...args);
    } catch (e) { log.errors.push(String(a.do) + ': ' + e.message); }
  };
  const acts = spec.script.slice().sort((a, b) => a.at - b.at), q = t => Math.ceil(t * SR / 128) * 128;
  const times = new Set(); for (const a of acts) if (a.at > 0) times.add(q(a.at)); for (let t = 0.12; t < spec.seconds; t += 0.12) times.add(q(t));
  let ai = 0; const due = (tFrames) => {
    while (ai < acts.length && q(acts[ai].at) <= tFrames) run(acts[ai++]);
    const ms = ctx.currentTime * 1000; for (const tm of timers) { const per = Math.max(tm.ms, env.throttle || 0); if (ms - tm.last >= per - 1) { tm.last = ms; log.timerRuns++; try { tm.fn(); } catch (e) { log.errors.push('timer: ' + e.message); } } }
  };
  due(0);
  for (const f of times) if (f > 0 && f < frames) ctx.suspend(f / SR).then(() => { due(f); realResume(); });
  const buf = await ctx.startRendering();
  performance.now = saved.now; Math.random = saved.random; window.setInterval = saved.si; window.clearInterval = saved.ci; window.AudioContext = saved.AC; AudioNode.prototype.connect = realConnect; delete document.hidden;
  const out = []; for (let c = 0; c < 4; c++) { const d = new Uint8Array(buf.getChannelData(c).buffer); let s = ''; for (let i = 0; i < d.length; i += 32768) s += String.fromCharCode.apply(null, d.subarray(i, i + 32768)); out.push(btoa(s)); }
  if (log.starts.length > 20000) log.starts.length = 20000;
  return { ch: out, log };
};
