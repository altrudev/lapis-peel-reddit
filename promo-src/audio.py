#!/usr/bin/env python3
"""Soundtrack for the promo video from the game's own sounds: the gamelan pieces (music-src/out/*.wav) and the
game's foley and gamelan one-shots (game-src/audio/*.mp3), placed at the events capture.cjs recorded.
Each run of scenes with the same piece starts that piece on its gong; peel chimes wait for the next quarter beat
and use the playing piece's tuning, exactly as the game does. Writes promo-src/out/audio.wav.
Run: ~/claude-scratch/lapis-peel/.venv/bin/python promo-src/audio.py
"""
import json, pathlib, subprocess, sys, wave
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'promo-src/out'
sys.path.insert(0, str(ROOT / 'music-src'))
import compose  # noqa: E402  (gong voice)

SR = 44100
man = json.loads((ROOT / 'public/music/manifest.json').read_text())
ev = json.loads((OUT / 'events.json').read_text())
DUR = next(e['t'] for e in ev if e['k'] == 'end')
N = int(DUR * SR) + SR * 2
mix = np.zeros((2, N)); wetbus = np.zeros((2, N)); music = np.zeros((2, N)); CHIMES = []
rng = np.random.default_rng(7)


def read_wav(p):
    with wave.open(str(p)) as w:
        ch = w.getnchannels(); x = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(float) / 32768
    return x.reshape(-1, ch).T


def sample(name):
    p = OUT / f'sfx_{name}.wav'
    if not p.exists():
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(ROOT / f'game-src/audio/{name}.mp3'), '-ac', '1', '-ar', str(SR), str(p)], check=True)
    return read_wav(p)[0]


SFX = {}
def sfx(name, t, gain=1.0, rate=1.0, pan=0.0, rev=0.2):
    if name not in SFX: SFX[name] = sample(name)
    x = SFX[name]
    if rate != 1.0: x = np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)
    i = int(t * SR); j = min(N, i + len(x)); seg = x[:j - i] * gain
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    for c, g in ((0, l), (1, r)):
        mix[c, i:j] += seg * g * (1 - rev * .5); wetbus[c, i:j] += seg * g * rev


# ---- music runs: consecutive scenes with the same piece play it continuously from its gong ----
scenes = [e for e in ev if e['k'] == 'scene']
runs = []
for s in scenes:
    if runs and runs[-1]['piece'] == s['piece']: continue
    runs.append({'piece': s['piece'], 't': s['t']})
for k, r in enumerate(runs): r['end'] = runs[k + 1]['t'] if k + 1 < len(runs) else DUR
MUSIC_GAIN = 0.62
XF = 1.4  # outgoing piece lets go over this long while the next one's gong sounds
for k, r in enumerate(runs):
    m = man[r['piece']]; w = read_wav(ROOT / f"music-src/out/{r['piece']}.wav")
    a = int(m['loopStart'] * SR); L = int((m['loopEnd'] - m['loopStart']) * SR)
    loop = w[:, a:a + L]
    last = k == len(runs) - 1
    length = int((r['end'] - r['t'] + (0 if last else XF)) * SR)
    seg = np.tile(loop, (1, length // L + 2))[:, :length]
    env = np.ones(length)
    if not last: f = int(XF * SR); env[-f:] = np.linspace(1, 0, f) ** 1.5
    else: f = int(2.6 * SR); env[-f:] = np.linspace(1, 0, f) ** 2  # the melody fades, the closing gong rings on
    i = int(r['t'] * SR); j = min(N, i + length)
    mix[:, i:j] += seg[:, :j - i] * env[:j - i] * MUSIC_GAIN; music[:, i:j] += seg[:, :j - i] * env[:j - i] * MUSIC_GAIN
    r['beat'] = m['beat']; r['scale'] = m['scale']; r['gong'] = m['gong']


def run_at(t):
    return next(r for r in runs if r['t'] - 1e-6 <= t < r['end'] + 1e-6) if t < DUR else runs[-1]


def tone(r, k):
    s = r['scale']; n = len(s); return s[k % n] * 2 ** (k // n)


def on_grid(r, t):
    q = r['beat'] / 4; ph = (t - r['t']) % q
    return t if ph < .015 else t + q - ph


# closing gong of the last piece, struck so it lands a little before the end and rings out
last = runs[-1]
g = compose.partials(last['gong'], 7.0, rng=rng, **compose.VOICE['gong']); g = g / np.abs(g).max()
tg = DUR - 2.2; i = int(tg * SR); j = min(N, i + len(g)); mix[:, i:j] += g[:j - i] * 0.5

# ---- game sounds ----
mat_of = {'s4': 'baked', 's5': 'sponge'}
scene_at = lambda t: [s for s in scenes if s['t'] <= t + 1e-6][-1]['name']
last_grain = -1
for e in ev:
    t, k = e['t'], e['k']
    mat = mat_of.get(scene_at(t), 'steamed')
    if k == 'grab': sfx('grab', t, .5, pan=.15)
    elif k == 'stretch':
        if t - last_grain > .045:  # a slice of the material's peel texture, louder as the pull goes on
            g = SFX.setdefault('grain_' + mat, sample('grain_' + mat)); o = rng.integers(0, len(g) - SR // 10)
            seg = g[o:o + int(.07 * SR)] * np.hanning(int(.07 * SR)) * (.14 + .22 * e['p']) * (1.6 if e.get('fast') else 1)
            i = int(t * SR); mix[:, i:i + len(seg)] += seg; last_grain = t
    elif k == 'pop':
        sfx('pop_dry' if mat == 'baked' else 'pop_wet', t, .8, pan=.1, rev=.1)
        r = run_at(t); kk = e['n'] % 10; tc = on_grid(r, t + .04)
        sfx('saron', tc, .34, rate=tone(r, kk) / 523.25, pan=.1, rev=.4); CHIMES.append((t, tc, r['t'], r['beat']))
        sfx('bonang', tc + .01, .07, rate=tone(r, kk + 5) / 659.25, rev=.4)
    elif k == 'tear': sfx({'steamed': 'tear_wet', 'baked': 'tear_dry', 'sponge': 'tear_sponge'}[mat], t, .9, rev=.1)
    elif k == 'flick': sfx('flick', t, .7, pan=-.2)
    elif k == 'done':
        r = run_at(t); sfx('gong', t, .5, rate=max(.68, r['gong'] / 66), rev=.25)
        for n, kk in enumerate([0, 1, 2, 3, 5]): sfx('bonang', t + .08 + n * .11, .16, rate=tone(r, kk + 5) / 659.25, pan=(n - 2) * .12, rev=.45)
    elif k == 'star':
        r = run_at(t); kk = 5 + 2 * e['i']
        sfx('bonang', on_grid(r, t), .22, rate=tone(r, kk) / 659.25, rev=.5); sfx('saron', on_grid(r, t), .12, rate=tone(r, kk) / 523.25, rev=.5)

# room for the one-shots: a short soft tail (not periodic: this is a timeline, not a loop)
n = int(1.2 * SR); tt = np.arange(n) / SR
for c in range(2):
    ir = rng.standard_normal(n) * np.exp(-tt / .17); ir[:int(.01 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum())
    wet = np.fft.irfft(np.fft.rfft(wetbus[c], N + n) * np.fft.rfft(ir, N + n), N + n)[:N]
    mix[c] += wet * .9 + wetbus[c] * .5

# fade the picture's last frames to silence, cut to length, gentle ceiling
total = int(DUR * SR); mix = mix[:, :total]
f = int(.35 * SR); mix[:, -f:] *= np.linspace(1, 0, f)
mix *= 0.5 / max(1e-9, np.abs(mix).max())
d = (np.clip(mix.T, -1, 1) * 32767).astype('<i2').tobytes()
with wave.open(str(OUT / 'audio.wav'), 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(d)
def w2(name, a):
    a = a[:, :total] * 0.5 / max(1e-9, np.abs(a[:, :total]).max())
    with wave.open(str(OUT / name), 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(a.T, -1, 1) * 32767).astype('<i2').tobytes())
w2('stem_music.wav', music)
json.dump(CHIMES, open(OUT / 'chimes.json', 'w'))
print('runs', [(r['piece'], round(r['t'], 2), round(r['end'], 2)) for r in runs], 'dur', DUR)
