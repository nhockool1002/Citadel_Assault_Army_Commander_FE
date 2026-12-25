"""Render src/modern/audio.ts in headless Chrome on an OfflineAudioContext and measure what comes out. See measure.py."""
import base64, os, subprocess, wave
import numpy as np
from scipy import signal
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); SR = 44100
SFX = 'small burst sniper ap he missile aa sam flame shock sonic laser bomb boom bigboom collapse nuke intercept splash'.split()
UI = 'click order attack deny ready built place alarm siren star win lose pause repair cash ack'.split()
MOODS = ['calm', 'march', 'battle']

def bundle(src):
    """The audio module as one script that leaves its exports in the global `A`."""
    return subprocess.run([os.path.join(ROOT, 'node_modules/.bin/esbuild'), src, '--bundle', '--format=iife', '--global-name=A', '--target=es2022'], check=True, capture_output=True, text=True).stdout

class Chrome:
    def __enter__(self):
        self.pw = sync_playwright().start()
        self.browser = self.pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'])
        self.page = self.browser.new_page(); self.page.set_content('<!doctype html><title>sound</title>'); self.page.add_script_tag(path=os.path.join(HERE, 'harness.js')); return self
    def __exit__(self, *a): self.browser.close(); self.pw.stop()
    def render(self, js, seconds, script, **more):
        r = self.page.evaluate('([b, s]) => window.renderSound(b, s)', [js, dict(seconds=seconds, script=script, **more)])
        x = np.stack([np.frombuffer(base64.b64decode(c), dtype=np.float32) for c in r['ch']]).astype(np.float64)
        return x[:2], x[2:], r['log']   # after the compressor, before it, the log

def db(v): return 20 * np.log10(max(float(v), 1e-12))

def kweight(x):
    """ITU-R BS.1770 K-weighting at 44.1 kHz (the two filters, worked out from their analogue forms)."""
    def shelf(f0, G, Q):
        A = 10 ** (G / 40); w = 2 * np.pi * f0 / SR; al = np.sin(w) / (2 * Q); c = np.cos(w)
        b = [A * ((A + 1) + (A - 1) * c + 2 * np.sqrt(A) * al), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - 2 * np.sqrt(A) * al)]
        a = [(A + 1) - (A - 1) * c + 2 * np.sqrt(A) * al, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - 2 * np.sqrt(A) * al]; return np.array(b) / a[0], np.array(a) / a[0]
    def hp(f0, Q):
        w = 2 * np.pi * f0 / SR; al = np.sin(w) / (2 * Q); c = np.cos(w); b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; a = [1 + al, -2 * c, 1 - al]; return np.array(b) / a[0], np.array(a) / a[0]
    b1, a1 = shelf(1500, 4, 1 / np.sqrt(2)); b2, a2 = hp(38, 0.5); return signal.lfilter(b2, a2, signal.lfilter(b1, a1, x, axis=-1), axis=-1)

def momentary(x, win=0.4, hop=0.05):
    """K-weighted loudness (LUFS-like) in sliding windows of `win` seconds; returns the times and the values."""
    k = kweight(x); p = (k ** 2).sum(axis=0); n = int(win * SR); h = int(hop * SR); c = np.concatenate([[0], np.cumsum(p)])
    idx = np.arange(0, max(1, len(p) - n), h); return idx / SR, -0.691 + 10 * np.log10(np.maximum((c[idx + n] - c[idx]) / n, 1e-12))

def measure(post, pre, start=0.01):
    """The figures asked for, for one rendered sound that starts at `start` seconds."""
    m = {}; n = post.shape[1]
    m['peak'] = db(np.abs(post).max()); m['peak_pre'] = db(np.abs(pre).max()); m['clip'] = int((np.abs(post) >= 1).sum()); m['clip_pre'] = int((np.abs(pre) >= 1).sum())
    w = int(0.01 * SR); k = n // w; e = np.sqrt((post[:, :k * w] ** 2).reshape(2, k, w).mean(axis=(0, 2))); top = e.max()
    live = np.nonzero(e > top * 1e-3)[0]; i0 = int(start * SR); i1 = (live[-1] + 1) * w if len(live) else i0 + w
    m['t60'] = max(0.0, i1 / SR - start); seg = post[:, i0:max(i1, i0 + w)]
    m['rms'] = db(np.sqrt((seg ** 2).mean())); m['dc'] = float(np.abs(seg.mean(axis=1)).max())
    mono = seg.mean(axis=0); P = np.abs(np.fft.rfft(mono * np.hanning(len(mono)))) ** 2; f = np.fft.rfftfreq(len(mono), 1 / SR)
    m['centroid'] = float((f * P).sum() / max(P.sum(), 1e-30)); m['sub60'] = float(P[f < 60].sum() / max(P.sum(), 1e-30))
    m['tail'] = db(np.sqrt((post[:, -int(0.25 * SR):] ** 2).mean())); m['silent_end'] = bool(m['tail'] < -90)
    m['loud'] = float(momentary(post)[1].max()) if n > 0.5 * SR else float('nan')
    sos = signal.butter(4, 150, 'hp', fs=SR, output='sos'); m['loud150'] = float(momentary(signal.sosfilt(sos, post, axis=-1))[1].max()) if n > 0.5 * SR else float('nan')   # what is left of it on a loudspeaker with no bass
    return m

def write_wav(path, x, mono=False):
    """16-bit at 44.1 kHz, both channels or the two mixed into one. Anything over full scale is clipped, as a sound card would."""
    y = np.clip(x.mean(axis=0, keepdims=True) if mono else x, -1, 1).T; y = (y * 32767).round().astype('<i2')
    with wave.open(path, 'wb') as f: f.setnchannels(y.shape[1]); f.setsampwidth(2); f.setframerate(SR); f.writeframes(y.tobytes())
