"""
The sound set under load and in awkward moments:  python3 tools/sound/scenarios.py [audio.ts]
A firefight over the music, a lone machine gun and a crowd of rifles, the tab hidden, the sound switched off and on, Safari without a panner.
"""
import sys, os, json, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from snd import *

MUSIC = [{'at': 0, 'do': ['setMusic', 'battle']}, {'at': 0, 'do': ['unlockSound']}]
def env(x, w=0.05):
    n = int(w * SR); k = x.shape[1] // n; return np.sqrt((x[:, :k * n] ** 2).reshape(2, k, n).mean(axis=(0, 2)))
def gain_curve(post, pre, w=0.05):
    """What the compressor and the clipper do to the level over time, in dB (the compressor holds the sound back 6 thousandths of a second)."""
    d = 265; return 20 * np.log10(np.maximum(env(post[:, d:], w), 1e-9) / np.maximum(env(pre[:, :-d], w), 1e-9))

def firefight(c, js, near, with_nuke=True):
    kinds = ['small', 'ap', 'boom', 'aa', 'he', 'missile', 'bigboom', 'laser', 'sniper', 'collapse', 'flame', 'shock', 'sam']; rnd = random.Random(7); script = list(MUSIC)
    for i in range(40): script.append({'at': 3 + i * 0.025, 'do': ['sfx', 'nuke' if with_nuke and i == 0 else kinds[i % len(kinds)], near(rnd), round(rnd.uniform(-0.8, 0.8), 2)]})
    for t in (2.9, 3.5, 4.0, 5.0, 7.0, 10.0, 11.9): script.append({'at': t, 'do': ['stat']})
    post, pre, log = c.render(js, 12, script); quiet = c.render(js, 12, list(MUSIC))[0]
    g = gain_curve(post, pre); g -= np.median(g[20:56]); t = np.arange(len(g)) * 0.05; busy = (t >= 3) & (t < 7)
    mus = lambda a, b: db(np.sqrt((quiet[:, int(a * SR):int(b * SR)] ** 2).mean()))
    r = dict(peak=db(np.abs(post).max()), clip=int((np.abs(post) >= 1).sum()), sum_peak=db(np.abs(pre).max()), max_cut=float(-g[busy].min()), secs_cut_over_6=float((g[busy] < -6).sum() * 0.05), secs_cut_over_3=float((g[busy] < -3).sum() * 0.05), cut_at_5s=float(-g[100:104].mean()), cut_at_7s=float(-g[140:144].mean()),
             music_alone=mus(3, 7), created=sum(log['created'].values()), disconnects=log['disconnects'], stats=log['stats'], errors=log['errors'][:3], loud=float(momentary(post)[1].max()))
    return r, post

def gunfire(c, js, shooters, cooldown, seconds=3.0, kind='small'):
    """Guns firing on the game's 50 ms ticks, heard on the next 60 Hz frame; how many starts a second get through, and how far the level falls between them."""
    rnd = random.Random(3); calls = []
    for s in range(shooters):
        tick = rnd.randrange(cooldown)
        while tick * 0.05 < seconds: frame = np.ceil((tick * 0.05 + rnd.uniform(0, 1 / 60)) * 60) / 60; calls.append(1 + frame); tick += cooldown
    calls.sort(); script = [{'at': 0, 'do': ['unlockSound']}, {'at': 0, 'do': ['notimer']}] + [{'at': float(t), 'do': ['sfx', kind, 1, 0]} for t in calls]
    post, pre, log = c.render(js, seconds + 2.5, script); starts = sorted({round(s['now'], 4) for s in log['starts']}); gaps = np.diff(starts) if len(starts) > 1 else np.array([0])
    e = 20 * np.log10(np.maximum(env(post[:, int(1.2 * SR):int((seconds + 0.8) * SR)], 0.02), 1e-9))
    return dict(asked=len(calls), asked_per_s=len(calls) / seconds, started=len(starts), per_s=len(starts) / seconds, gap_min_ms=float(gaps.min() * 1000), gap_max_ms=float(gaps.max() * 1000), level_max=float(e.max()), level_min=float(e.min()), dip=float(e.max() - e.min()), peak=db(np.abs(post).max()), clip=int((np.abs(post) >= 1).sum()))

def away(c, js, how):
    """The music left to itself for ten seconds and then come back to: are the beats it missed thrown out late and all at once?"""
    script = [{'at': 0, 'do': ['setMusic', 'march']}, {'at': 0, 'do': ['unlockSound']}]
    if how == 'hidden': script += [{'at': 4, 'do': ['hidden', True]}, {'at': 4, 'do': ['throttle', 1000]}, {'at': 14, 'do': ['hidden', False]}, {'at': 14, 'do': ['throttle', 0]}]
    if how == 'off': script += [{'at': 4, 'do': ['setSound', False]}, {'at': 14, 'do': ['setSound', True]}]
    if how == 'stalled': script += [{'at': 4, 'do': ['throttle', 700]}, {'at': 14, 'do': ['throttle', 0]}]   # a page too busy to run its timers on time
    post, pre, log = c.render(js, 20, script); st = log['starts']; late = [s for s in st if s['when'] < s['now'] - 1e-6]
    heap = max((sum(1 for s in st if abs(s['now'] - n) < 1e-6 and s['when'] < s['now'] - 1e-6) for n in {s['now'] for s in late}), default=0)
    lv = lambda a, b: db(np.sqrt((post[:, int(a * SR):int(b * SR)] ** 2).mean()))
    return dict(late_notes=len(late), worst_late_s=max((s['now'] - s['when'] for s in late), default=0), most_late_notes_at_once=heap, level_before=lv(1, 4), level_away=lv(6, 13.5), level_first_300ms_back=lv(14, 14.3), level_after=lv(16, 20), peak_back=db(np.abs(post[:, 14 * SR:15 * SR]).max()), errors=log['errors'][:3])

def switch_off(c, js):
    script = list(MUSIC) + [{'at': 1.0, 'do': ['sfx', 'nuke', 1, 0]}, {'at': 2, 'do': ['setSound', False]}, {'at': 3, 'do': ['sfx', 'bigboom', 1, 0]}, {'at': 3, 'do': ['ui', 'alarm']}, {'at': 6, 'do': ['setSound', True]}]
    post, pre, log = c.render(js, 9, script); lv = lambda a, b: db(np.sqrt((post[:, int(a * SR):int(b * SR)] ** 2).mean()))
    return dict(level_on=lv(1, 2), level_100ms_after_off=lv(2.1, 2.2), level_300ms_after_off=lv(2.3, 2.4), level_off=lv(2.5, 6), level_back=lv(7, 9), errors=log['errors'][:3])

def moods(c, js):
    script = [{'at': 0, 'do': ['setMusic', 'calm']}, {'at': 0, 'do': ['unlockSound']}, {'at': 10, 'do': ['setMusic', 'battle']}, {'at': 20, 'do': ['setMusic', 'march']}, {'at': 30, 'do': ['setMusic', 'calm']}]
    post, pre, log = c.render(js, 40, script); t, l = momentary(post, 2.0, 1.0); return dict(loud_each_2s=[round(float(v), 1) for v in l], peak=db(np.abs(post).max()), late=log['past'])

def safari(c, js):
    post, pre, log = c.render(js, 3, [{'at': 0, 'do': ['unlockSound']}, {'at': 0, 'do': ['notimer']}, {'at': 0.5, 'do': ['sfx', 'small', 1, 0.5]}, {'at': 1, 'do': ['ui', 'click']}], noPanner=True)
    r = dict(errors_without_createStereoPanner=log['errors'][:2], level=db(np.sqrt((post ** 2).mean())))
    post, pre, log = c.render(js, 2, [{'at': 0, 'do': ['unlockSound']}, {'at': 0.5, 'do': ['state', 'interrupted']}, {'at': 1, 'do': ['unlockSound']}]); r['resume_called_when_interrupted'] = log.get('resumeCalls', 0); return r

def collected(c, js):
    """In a real, running AudioContext: of the nodes forty sounds made, how many has the browser still not let go ten seconds later?"""
    return c.page.evaluate('''async (bundle) => {
      let made = 0, gone = 0, desk = 1e9; const reg = new FinalizationRegistry(i => { if (i > desk) gone++; }), P = BaseAudioContext.prototype, saved = {};
      for (const k of ['createGain', 'createOscillator', 'createBufferSource', 'createBiquadFilter', 'createStereoPanner']) { saved[k] = P[k]; P[k] = function (...a) { const n = saved[k].apply(this, a); made++; reg.register(n, made); return n; }; }
      const A = new Function(bundle + '; return A;')(), wait = ms => new Promise(r => setTimeout(r, ms)); A.setSound(true); A.unlockSound(); const si = window.setInterval; await wait(400);
      desk = made; const kinds = ['small', 'ap', 'boom', 'aa', 'he', 'missile', 'bigboom', 'laser', 'sniper', 'collapse', 'flame', 'shock', 'sam'];
      for (let id = 1; id < 99999; id++) window.clearInterval(id);   // no music: only the forty sounds
      for (let i = 0; i < 40; i++) { A.sfx(kinds[i % kinds.length], 1, 0); await wait(25); }
      const after = made - desk; await wait(9000); for (let i = 0; i < 6; i++) { gc(); await wait(300); }
      for (const k in saved) P[k] = saved[k]; return { nodes_made_by_40_sounds: after, still_alive_after_10s: made - desk - gone, running: A.soundStats ? A.soundStats() : null };
    }''', js)

W = []
def all_of(c, js):
        out = {}
        out['firefight at full loudness, with a nuclear blast'], w1 = firefight(c, js, lambda r: 1)
        out['firefight at mixed distances, no nuclear blast'], w2 = firefight(c, js, lambda r: round(r.uniform(0.3, 1), 2), False)
        out['one machine gun (a shot every 5 ticks)'] = gunfire(c, js, 1, 5)
        out['ten rifles (a shot every 12 ticks each)'] = gunfire(c, js, 10, 12)
        out['forty rifles'] = gunfire(c, js, 40, 12)
        out['one flame tower (every 4 ticks)'] = gunfire(c, js, 1, 4, kind='flame')
        out['one CIWS (every 3 ticks)'] = gunfire(c, js, 1, 3, kind='aa')
        out['one laser tower (every 8 ticks)'] = gunfire(c, js, 1, 8, kind='laser')
        for how in ('hidden', 'off', 'stalled'): out[f'music, ten seconds {how}'] = away(c, js, how)
        out['sound switched off at 2 s, on at 6 s'] = switch_off(c, js); out['moods: calm, battle, march, calm (10 s each)'] = moods(c, js); out['safari'] = safari(c, js)
        out['real context'] = collected(c, js); W.append(w1); return out

if __name__ == '__main__':
    src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'src/modern/audio.ts'); js = bundle(src); out = {}
    only = os.environ.get('ONLY')
    with Chrome() as c:
        if only:
            for f in only.split(','): out[f] = globals()[f](c, js)
        else: out.update(all_of(c, js))
    for k, v in out.items(): print(k + ':'); [print(f'    {a}: {round(b, 2) if isinstance(b, float) else b}') for a, b in v.items()]
    if only: sys.exit()
    if len(sys.argv) > 2: json.dump(out, open(sys.argv[2], 'w'), indent=1, default=float); write_wav(sys.argv[2].replace('.json', '-firefight.wav'), W[0][:, int(2.5 * SR):int(10.5 * SR)], mono=True)

