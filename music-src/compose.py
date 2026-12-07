#!/usr/bin/env python3
"""Lapis Peel gamelan collection: five light, loopable pieces in Javanese forms, rendered offline.

Each piece is a cycle (gongan) structure: gong at the end of the cycle, kenong and kempul marking its parts,
kethuk ticking between; the balungan (core melody) on saron and demung, peking doubling at twice the density,
bonang elaborating towards each phrase's goal tone, gender for the calm piece. Every voice is modal synthesis in
one tuning per piece (slendro or pelog), with paired detuning for the gamelan shimmer (ombak).

Output: public/music/<id>.mp3 (stereo, the cycle plus a periodic pad so it loops seamlessly whatever the
decoder delay) and public/music/manifest.json (tempo, loop points, scale pitches for the game's chimes).
Run: ~/claude-scratch/lapis-peel/.venv/bin/python music-src/compose.py
"""
import json, pathlib, subprocess, wave
import numpy as np

SR = 44100
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'public/music'; OUT.mkdir(parents=True, exist_ok=True)
WAVS = ROOT / 'music-src/out'; WAVS.mkdir(parents=True, exist_ok=True)
PAD = 1.0  # seconds of periodic audio before and after the loop

# tunings in cents above degree 1 (Central Javanese, a typical set; slendro near-equal, pelog uneven)
SLENDRO = {'1': 0, '2': 231, '3': 474, '5': 717, '6': 955}
PELOG = {'1': 0, '2': 120, '3': 270, '4': 540, '5': 670, '6': 785, '7': 950}
PATHET = {'manyura': '12356', 'sanga': '12356', 'nem': '12356', 'barang': '23567'}  # tones each piece uses


def hz(tuning, base, tok):
    """'5' middle octave, "6," one octave down, "1'" one octave up."""
    oct_ = tok.count("'") - tok.count(',')
    return base * 2 ** ((tuning[tok.strip("',")] + 1200 * oct_) / 1200)


# ---------------- voices ----------------
def partials(f, dur, modes, decays, amps, rng, beat=0.0, attack=0.002, click=0.0, click_hz=(2500, 7000)):
    n = int(dur * SR); t = np.arange(n) / SR; y = np.zeros(n)
    for m, d, a in zip(modes, decays, amps):
        fm = f * m
        if fm > SR * 0.45: continue
        y += a * np.sin(2 * np.pi * fm * t + rng.uniform(0, 6.28)) * np.exp(-t / d)
        if beat:  # second instrument of the pair, tuned a few cents sharp: the shimmer (ombak), same width in every register
            y += 0.75 * a * np.sin(2 * np.pi * fm * 2 ** (beat / 1200) * t + rng.uniform(0, 6.28)) * np.exp(-t / d)
    if attack: y *= 1 - np.exp(-t / attack)
    if click:
        k = min(n, int(0.012 * SR)); nz = rng.standard_normal(k) * np.exp(-np.arange(k) / (0.0025 * SR))
        X = np.fft.rfft(nz); fr = np.fft.rfftfreq(k, 1 / SR); X[(fr < click_hz[0]) | (fr > click_hz[1])] = 0
        y[:k] += click * np.fft.irfft(X, k) / (np.max(np.abs(np.fft.irfft(X, k))) + 1e-9)
    return y

VOICE = {  # modes (bar or kettle), decays, amps, ombak detune (cents), attack, mallet click
    'saron':  dict(modes=[1, 2.76, 5.40], decays=[1.5, .32, .1], amps=[1, .2, .05], beat=14, attack=.0015, click=.12),
    'demung': dict(modes=[1, 2.76, 5.40], decays=[2.2, .45, .12], amps=[1, .22, .05], beat=12, attack=.002, click=.07),
    'peking': dict(modes=[1, 2.76], decays=[.9, .2], amps=[1, .12], beat=16, attack=.001, click=.18),
    'bonang': dict(modes=[1, 2.0, 2.92, 4.1], decays=[1.1, .5, .25, .12], amps=[1, .3, .15, .05], beat=12, attack=.004),
    'gender': dict(modes=[1, 3.98, 9.8], decays=[3.4, .7, .2], amps=[1, .06, .015], beat=9, attack=.008),
    'kenong': dict(modes=[1, 2.0, 3.02, 4.3], decays=[3.0, 1.1, .5, .25], amps=[1, .35, .16, .05], beat=8, attack=.006),
    'kethuk': dict(modes=[1, 2.4], decays=[.16, .07], amps=[1, .25], beat=0, attack=.003),
    'kempul': dict(modes=[1, 1.006, 2.05, 2.6, 3.3], decays=[3.4, 3.4, 1.2, .7, .4], amps=[1, .6, .3, .15, .07], beat=6, attack=.012),
    'gong':   dict(modes=[1, 1.006, 2.06, 2.68, 3.5, 4.9], decays=[6.5, 6.5, 2.8, 1.4, .8, .4], amps=[1, .85, .45, .3, .14, .06], beat=5, attack=.03),
}
NATURAL = {k: max(v['decays']) * 4.5 for k, v in VOICE.items()}
DAMPED = {'saron', 'demung', 'peking', 'bonang', 'gender'}  # players damp the previous key as they strike the next


def render_line(events, voice, total, rng):
    """events: list of (time, hz, vel). Damped voices stop ~half a second after the next stroke."""
    y = np.zeros(int(total * SR) + SR * 10)
    ev = sorted(events)
    for i, (t, f, v) in enumerate(ev):
        dur = NATURAL[voice]
        if voice in DAMPED and i + 1 < len(ev):
            dur = min(dur, ev[i + 1][0] - t + 0.35)
        s = partials(f, max(dur, 0.08), rng=rng, **VOICE[voice])
        r = min(len(s), int(0.08 * SR)); s[-r:] *= np.linspace(1, 0, r)
        tt = t + rng.normal(0, 0.006)  # human hands
        a = max(0, int(tt * SR)); y[a:a + len(s)] += v * rng.uniform(.88, 1.06) * s[:len(y) - a]
    return y


# ---------------- forms ----------------
FORMS = {  # beats (1-based) within the cycle
    'lancaran': dict(n=16, gong=[16], kenong=[4, 8, 12, 16], kempul=[6, 10, 14], kethuk=[1, 3, 5, 7, 9, 11, 13, 15]),
    'ketawang': dict(n=16, gong=[16], kenong=[8, 16], kempul=[12], kethuk=[2, 6, 10, 14]),
    'ladrang':  dict(n=32, gong=[32], kenong=[8, 16, 24, 32], kempul=[12, 20, 28], kethuk=[2, 6, 10, 14, 18, 22, 26, 30]),
}


def piece(spec, rng):
    tun = SLENDRO if spec['tuning'] == 'slendro' else PELOG
    base, bt = spec['base'], 60 / spec['bpm']
    F = FORMS[spec['form']]
    bal = ' '.join(spec['cycles'][c] for c in spec['order']).split()
    N = len(bal); L = N * bt
    note = lambda tok: hz(tun, base, tok)
    # last sounding tone at or before beat i: what the colotomic instruments take their pitch from
    def seleh(i):
        for j in range(i, i - N, -1):
            if bal[j % N] != '.': return bal[j % N]
    lines = {k: [] for k in VOICE}
    t0 = PAD + bt  # beat 1 lands one beat after the pad starts
    T = lambda beat: t0 + (beat - 1) * bt  # beat counted from 1 across the whole loop
    gain = spec['mix']
    for i, tok in enumerate(bal):
        b = i + 1; pos = (i % F['n']) + 1; t = T(b)
        if tok != '.':
            if gain.get('saron'): lines['saron'].append((t, note(tok), gain['saron']))
            if gain.get('demung'): lines['demung'].append((t, note(tok) / 2, gain['demung']))
            if gain.get('peking'):
                lines['peking'].append((t - bt / 2, note(tok) * 2, gain['peking'] * .8))
                lines['peking'].append((t, note(tok) * 2, gain['peking']))
            if gain.get('gender'):  # low tone on the beat, upper octave on the half beat, a slow rocking
                lines['gender'].append((t, note(tok) / 2, gain['gender']))
                lines['gender'].append((t + bt / 2, note(tok), gain['gender'] * .6))
        s = seleh(i)
        if pos in F['gong']: lines['gong'].append((t, spec['gong'], gain['gong']))
        if pos in F['kenong']: lines['kenong'].append((t, note(s), gain['kenong']))
        if pos in F['kempul']: lines['kempul'].append((t, note(s) / 2, gain['kempul']))
        if pos in F['kethuk'] and gain.get('kethuk'): lines['kethuk'].append((t, note('2'), gain['kethuk']))
        if gain.get('bonang') and pos % 4 == 0:  # mipil: the gatra's 2nd and 4th tones alternating, landing on its goal
            g = [bal[(i - 3 + k) % N] for k in range(4)]
            b2 = g[1] if g[1] != '.' else g[3]; b4 = g[3] if g[3] != '.' else g[2]
            if b2 == '.' or b4 == '.': continue
            for h in range(8):
                if h == 6: continue
                tok2 = b4 if h % 2 else b2
                up = "'" if spec.get('bonang_up') else ''
                lines['bonang'].append((T(b - 3) - bt / 2 + h * bt / 2, note(tok2 + up), gain['bonang'] * (1 if h % 2 else .8)))
    total = PAD + L + PAD + bt
    pan = spec.get('pan', {})
    out = np.zeros((2, int(total * SR) + SR * 10))
    for v, ev in lines.items():
        if not ev: continue
        y = render_line(ev, v, total, rng)
        p = pan.get(v, 0)  # -1 left .. 1 right, equal power
        out[0, :len(y)] += y * np.cos((p + 1) * np.pi / 4)
        out[1, :len(y)] += y * np.sin((p + 1) * np.pi / 4)
    # make it periodic: everything after the loop wraps onto its start, then cut [PAD-1beat .. PAD+L+PAD)
    a, n = int((t0 - bt) * SR), int(L * SR)
    core = out[:, a:a + n].copy()
    tail = out[:, a + n:]
    for k in range(0, tail.shape[1], n): seg = tail[:, k:k + n]; core[:, :seg.shape[1]] += seg
    head = out[:, :a]  # anything before the loop start (pickups) wraps onto its end
    core[:, n - head.shape[1]:] += head[:, -n:] if head.shape[1] <= n else head[:, -n:]
    return core, dict(bpm=spec['bpm'], beat=bt, loop=L, beats=N)


def reverb(x, secs=1.4, mix=0.22, seed=7):
    """Open pendopo: short early reflections and a soft decaying tail, stereo decorrelated."""
    r = np.random.default_rng(seed); n = int(secs * SR); t = np.arange(n) / SR
    out = np.zeros_like(x)
    for c in range(2):
        ir = r.standard_normal(n) * np.exp(-t / (secs / 6.9) * 1.0)
        ir[:int(.012 * SR)] = 0
        for d, g in [(.017, .5), (.029, .35), (.041, .25)]: ir[int(d * SR)] += g * (1 if c else -1)
        X = np.fft.rfft(np.r_[x[c], np.zeros(n)]); H = np.fft.rfft(ir, len(x[c]) + n)
        wet = np.fft.irfft(X * H, len(x[c]) + n)
        m = len(x[c]); wet[:n] += wet[m:m + n]  # the tail past the loop end rings into its start
        out[c] = wet[:len(x[c])]
    out /= np.sqrt(np.mean(out ** 2)) + 1e-9; out *= np.sqrt(np.mean(x ** 2))
    return (1 - mix) * x + mix * out


def master(x, rms_db=-21.0, ceiling=0.79):
    x = x / (np.sqrt(np.mean(x ** 2)) + 1e-12) * 10 ** (rms_db / 20)
    over = np.abs(x) > ceiling * .7  # gentle soft knee only above the knee
    x[over] = np.sign(x[over]) * (ceiling * .7 + (ceiling * .3) * np.tanh((np.abs(x[over]) - ceiling * .7) / (ceiling * .3)))
    return x


def periodic_pad(core, pad=PAD):
    n = core.shape[1]; p = int(pad * SR)
    return np.concatenate([core[:, n - p:], core, core[:, :p]], axis=1)


def write(path, x):
    d = (np.clip(x.T, -1, 1) * 32767).astype('<i2').tobytes()
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(d)


# ---------------- the collection ----------------
STD_PAN = dict(gong=0, kempul=-.35, kenong=.35, kethuk=.5, saron=-.15, demung=-.4, peking=.3, bonang=.45, gender=0)
PIECES = {
    'pisang-ijo': dict(  # kue lapis, cakes 1-4: bright and airy, nibani balungan
        title='Lancaran Pisang Ijo', tuning='slendro', pathet='manyura', form='lancaran', bpm=72, base=300.0, gong=48.0,
        cycles={'A': '. 3 . 2 . 3 . 2 . 5 . 3 . 2 . 6,', 'B': '. 1 . 6, . 1 . 6, . 5, . 3 . 5 . 6',
                'C': '. 1 . 6, . 3 . 5 . 6 . 5 . 3 . 2'},
        order='ABAC', mix=dict(saron=.55, demung=.3, peking=.18, bonang=.16, kenong=.3, kempul=.32, kethuk=.08, gong=.62)),
    'kukusan': dict(  # kue lapis, cakes 5-8 (warm from the steamer): flowing, mlaku balungan
        title='Ketawang Kukusan', tuning='slendro', pathet='sanga', form='ketawang', bpm=62, base=300.0, gong=50.0,
        cycles={'A': '1 6, 1 2 3 2 1 6, 5, 6, 1 2 6, 1 6, 5,', 'B': '3 5 6 5 3 2 1 2 5 3 2 1 3 2 6, 5,',
                'C': '2 2 . . 2 3 2 1 6, 5, 6, 1 6, 1 6, 5,'},
        order='ABCB', mix=dict(saron=.5, demung=.32, peking=.15, bonang=.15, kenong=.32, kempul=.3, kethuk=.08, gong=.6)),
    'legit': dict(  # lapis legit: slow, rich, dark pelog
        title='Ladrang Legit', tuning='pelog', pathet='nem', form='ladrang', bpm=58, base=290.0, gong=46.0,
        cycles={'A': '3 3 . . 6 5 3 2 5 3 2 1 3 2 1 6, 2 1 2 3 5 6 5 3 6 5 3 2 1 2 1 6,',
                'B': '. . 6 . 5 3 5 6 3 5 6 1\' 6 5 3 5 1 1 . . 3 2 1 2 3 5 3 2 5 3 2 6,'},
        order='AB', mix=dict(saron=.48, demung=.38, peking=.13, bonang=.17, kenong=.33, kempul=.3, kethuk=.08, gong=.65),
        bonang_up=False),
    'surabaya': dict(  # lapis Surabaya: sweet, perky pelog barang
        title='Lancaran Surabaya Manis', tuning='pelog', pathet='barang', form='lancaran', bpm=76, base=290.0, gong=46.0,
        cycles={'A': '. 6 . 5 . 6 . 7 . 3 . 2 . 7, . 6,', 'B': '. 2 . 7, . 2 . 7, . 5 . 6 . 3 . 2',
                'C': '3 5 6 7 2\' 7 6 5 3 5 6 7 6 5 3 2', 'D': '7 2\' 7 6 5 6 5 3 2 3 5 6 3 2 7, 6,'},
        order='ABCD', mix=dict(saron=.52, demung=.28, peking=.17, bonang=.16, kenong=.3, kempul=.3, kethuk=.09, gong=.6)),
    'tenang': dict(  # calm peel and menus: slow, gender and the big gongs only
        title='Ketawang Tenang', tuning='slendro', pathet='manyura', form='ketawang', bpm=46, base=300.0, gong=48.0,
        cycles={'A': '6 5 3 2 3 5 6 5 1 6 5 3 5 6 1 6', 'B': '3 2 1 2 3 5 3 2 6 5 3 5 2 1 2 6',
                'C': '6 6 . . 2 3 2 1 3 2 1 6, 2 1 2 6'},
        order='ABC', mix=dict(gender=.5, saron=.0, demung=.0, peking=.0, bonang=.0, kenong=.24, kempul=.26, kethuk=.0, gong=.55)),
}
USE = {  # where the game plays each piece
    'pisang-ijo': 'Kue lapis 1-4, daily kue lapis on odd days', 'kukusan': 'Kue lapis 5-8, daily kue lapis on even days',
    'legit': 'Lapis legit', 'surabaya': 'Lapis Surabaya', 'tenang': 'Calm peel and menus'}

if __name__ == '__main__':
    import sys
    only = sys.argv[1:]
    manifest = {}
    mp = OUT / 'manifest.json'
    if mp.exists(): manifest = json.loads(mp.read_text())
    for i, (pid, spec) in enumerate(PIECES.items()):
        if only and pid not in only: continue
        rng = np.random.default_rng(1000 + i)
        core, info = piece({**spec, 'pan': STD_PAN}, rng)
        core = reverb(core)
        core = master(core)
        full = periodic_pad(core)
        wav = WAVS / f'{pid}.wav'; write(wav, full)
        mp3 = OUT / f'{pid}.mp3'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(wav), '-c:a', 'libmp3lame', '-q:a', '5', str(mp3)], check=True)
        tun = SLENDRO if spec['tuning'] == 'slendro' else PELOG
        manifest[pid] = dict(title=spec['title'], tuning=spec['tuning'], pathet=spec['pathet'], form=spec['form'],
                             bpm=spec['bpm'], beat=round(info['beat'], 6), loopStart=PAD, loopEnd=round(PAD + info['loop'], 6),
                             scale=[round(hz(tun, spec['base'], d), 2) for d in PATHET[spec['pathet']]], gong=spec['gong'], use=USE[pid],
                             bytes=mp3.stat().st_size)
        print(f"{pid:11s} {spec['title']:26s} {info['loop']:5.1f}s loop  {mp3.stat().st_size/1024:6.0f} KB")
    mp.write_text(json.dumps(manifest, indent=1))
