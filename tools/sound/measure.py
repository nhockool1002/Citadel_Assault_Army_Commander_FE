"""
Measure every sound of src/modern/audio.ts without a loudspeaker:  python3 tools/sound/measure.py [audio.ts] [--json out.json] [--wav dir]
Each battle and interface sound is rendered alone at full loudness, then 30 seconds of each mood of the music.
"""
import json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from snd import *

T0 = 0.5   # Chrome's compressor holds the level down for its first tenth of a second of life, so nothing is measured before it settles

def one(c, js, call, seconds=9):
    return c.render(js, seconds + T0, [{'at': 0, 'do': ['unlockSound']}, {'at': 0, 'do': ['notimer']}, {'at': T0, 'do': call}])

def music(c, js, mood, seconds):
    return c.render(js, seconds, [{'at': 0, 'do': ['setMusic', mood]}, {'at': 0, 'do': ['unlockSound']}])

def music_figures(post, pre, log, mood):
    first = min(s['when'] for s in log['starts'])
    m = measure(post, pre, first); bpm = {'calm': 80, 'march': 104, 'battle': 124}[mood]; step = 60 / bpm / 2
    t, l = momentary(post, 3.0, 1.0); body = l[(t >= 2) & (t <= t.max() - 1)]; m['loud_min'] = float(body.min()); m['loud_max'] = float(body.max()); m['loud'] = float(10 * np.log10(np.mean(10 ** (body / 10))))
    sos = signal.butter(4, 150, 'hp', fs=SR, output='sos'); t2, l2 = momentary(signal.sosfilt(sos, post, axis=-1), 3.0, 1.0); m['loud150'] = float(10 * np.log10(np.mean(10 ** (l2[(t2 >= 2) & (t2 <= t2.max() - 1)] / 10))))
    half = len(body) // 2; m['drift'] = float(10 * np.log10(np.mean(10 ** (body[half:] / 10))) - 10 * np.log10(np.mean(10 ** (body[:half] / 10))))   # second half against first half
    w = np.array([s['when'] for s in log['starts']]); off = np.abs((w - first) / step - np.round((w - first) / step)) * step; m['off_beat_ms'] = float(off.max() * 1000); m['late'] = int(log['past']); m['notes'] = len(w)
    m['t60'] = float('nan'); return m

if __name__ == '__main__':
    args = sys.argv[1:]; src = os.path.join(ROOT, 'src/modern/audio.ts'); out = wav = only = None
    while args:
        a = args.pop(0)
        if a == '--json': out = args.pop(0)
        elif a == '--wav': wav = args.pop(0)
        elif a == '--only': only = args.pop(0).split(',')
        else: src = a
    js = bundle(src); res = {}; base = 0
    if wav: os.makedirs(wav, exist_ok=True)
    with Chrome() as c:
        base = sum(c.render(js, 0.2, [{'at': 0, 'do': ['unlockSound']}, {'at': 0, 'do': ['notimer']}])[2]['created'].values())   # the nodes of the mixing desk itself
        for group, kinds, fn in (('sfx', SFX, 'sfx'), ('ui', UI, 'ui')):
            for k in kinds:
                if only and k not in only: continue
                post, pre, log = one(c, js, [fn, k, 1, 0] if fn == 'sfx' else [fn, k], 9 if k in ('nuke', 'siren') else 4.5); m = measure(post, pre, T0 + 0.01); m['nodes'] = sum(log['created'].values()) - base; m['released'] = log['disconnects']; m['errors'] = log['errors']
                ends = [s['stop'] for s in log['starts']]; m['unstopped'] = sum(1 for e in ends if e is None); res[f'{group}:{k}'] = m
                if wav: write_wav(os.path.join(wav, f'{group}-{k}.wav'), post[:, int(T0 * SR):int((T0 + min(9, m['t60'] + 0.1)) * SR)], mono=group == 'ui')   # the interface is never panned
                print(f"{group}:{k:9s} peak {m['peak']:6.1f} (pre {m['peak_pre']:6.1f}) rms {m['rms']:6.1f} loud {m['loud']:6.1f} t60 {m['t60']:5.2f}s clip {m['clip']}/{m['clip_pre']} dc {m['dc']:.5f} centroid {m['centroid']:6.0f}Hz sub60 {m['sub60']*100:4.1f}% small-speaker loud {m['loud150']:6.1f} nodes {m['nodes']}/{m['released']} silent {m['silent_end']} unstopped {m['unstopped']} {m['errors'] or ''}")
        for mood in MOODS:
            if only and mood not in only: continue
            post, pre, log = music(c, js, mood, 30); m = music_figures(post, pre, log, mood); res[f'music:{mood}'] = m
            if wav: write_wav(os.path.join(wav, f'music-{mood}.wav'), post[:, :20 * SR], mono=True)   # one channel, to keep the folder small: only the echo differs between the two
            print(f"music:{mood:7s} peak {m['peak']:6.1f} (pre {m['peak_pre']:6.1f}) loud {m['loud']:6.1f} [{m['loud_min']:.1f}..{m['loud_max']:.1f}] drift {m['drift']:+.2f}dB clip {m['clip']}/{m['clip_pre']} dc {m['dc']:.5f} centroid {m['centroid']:6.0f}Hz sub60 {m['sub60']*100:4.1f}% small-speaker loud {m['loud150']:6.1f} notes {m['notes']} off-beat {m['off_beat_ms']:.3f}ms late {m['late']} {log['errors'] or ''}")
    if out: json.dump(res, open(out, 'w'), indent=1, default=float)
