#!/usr/bin/env python3
"""Objective checks for the collection (no ears needed): reads the rendered WAVs and the manifest.
- level: peak dBFS, RMS dBFS, clipped samples
- loop seam: jump across the loop point compared with ordinary sample-to-sample motion
- tuning: share of tonal energy (150-1300 Hz) within 30 cents of the piece's scale tones
- tempo: strongest onset periodicity vs the written beat
- form: gong strokes (low band) land on cycle ends
- picture: spectrogram PNG per piece in music-src/out/
Run: ~/claude-scratch/lapis-peel/.venv/bin/python music-src/check.py
"""
import json, pathlib, wave
import numpy as np

SR = 44100
ROOT = pathlib.Path(__file__).resolve().parent.parent
man = json.loads((ROOT / 'public/music/manifest.json').read_text())
FORM_N = {'lancaran': 16, 'ketawang': 16, 'ladrang': 32}


def read(p):
    with wave.open(str(p)) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(float) / 32768
    return x.reshape(-1, 2).T


def stft(x, n=4096, hop=1024):
    w = np.hanning(n); fr = [np.abs(np.fft.rfft(x[i:i + n] * w)) for i in range(0, len(x) - n, hop)]
    return np.array(fr), np.fft.rfftfreq(n, 1 / SR), hop / SR


def png(path, S, f, fmax=2000):
    from PIL import Image
    k = f <= fmax; A = 20 * np.log10(S[:, k].T + 1e-9); A = np.clip((A - A.max() + 70) / 70, 0, 1)
    img = (255 * (1 - A[::-1])).astype(np.uint8)
    Image.fromarray(img).resize((min(1600, img.shape[1] * 2), 400)).save(path)


ok_all = True
for pid, m in man.items():
    x = read(ROOT / f'music-src/out/{pid}.wav'); mono = x.mean(0)
    a, b = int(m['loopStart'] * SR), int(m['loopEnd'] * SR); core = x[:, a:b]
    peak = 20 * np.log10(np.abs(x).max()); rms = 20 * np.log10(np.sqrt(np.mean(x ** 2)))
    clip = int((np.abs(x) > .999).sum())
    step = np.median(np.abs(np.diff(core, axis=1))); jump = np.abs(core[:, 0] - core[:, -1]).max()
    seam = jump / (step + 1e-12)
    # tuning
    S, f, hopt = stft(mono)
    n = 1 << 16; w = np.hanning(n); spec = np.zeros(n // 2 + 1)  # 0.7 Hz bins: fine enough for the low register
    for i in range(0, len(mono) - n, n // 2): spec += np.abs(np.fft.rfft(mono[i:i + n] * w)) ** 2
    fl = np.fft.rfftfreq(n, 1 / SR); band = (fl > 150) & (fl < 1300); e = spec[band]; fb = fl[band]
    pk = [i for i in range(1, len(e) - 1) if e[i] > e[i - 1] and e[i] >= e[i + 1]]
    pk = sorted(pk, key=lambda i: -e[i])[:40]  # the strongest tonal peaks
    base = m['scale'][0]
    tones = np.array([(1200 * np.log2(h / base)) % 1200 for h in m['scale']])
    c = (1200 * np.log2(fb[pk] / base)) % 1200
    d = np.min(np.abs(((c[:, None] - tones[None, :]) + 600) % 1200 - 600), axis=1)
    on = (e[pk] * (d <= 30)).sum() / e[pk].sum()
    # tempo from onset strength (spectral flux)
    flux = np.maximum(0, np.diff(S, axis=0)).sum(1); flux -= flux.mean()
    ac = np.correlate(flux, flux, 'full')[len(flux) - 1:]
    lag_beat = m['beat'] / hopt
    lags = np.arange(len(ac)) * hopt
    win = (lags > m['beat'] * .4) & (lags < m['beat'] * 2.2)
    best = lags[win][np.argmax(ac[win])]
    ratio = best / m['beat']
    tempo_ok = min(abs(ratio - r) for r in (.5, 1, 2)) < .04
    # gongs: low band onsets
    lo = S[:, (f > 30) & (f < 75)].sum(1); lo_on = np.maximum(0, np.diff(lo))
    thr = lo_on.max() * .35
    peaks = [i for i in range(1, len(lo_on) - 1) if lo_on[i] > thr and lo_on[i] >= lo_on[i - 1] and lo_on[i] >= lo_on[i + 1]]
    cyc = FORM_N[m['form']] * m['beat']
    t_g = np.array(peaks) * hopt + 4096 / 2 / SR
    t_g = t_g[(t_g > m['loopStart'] - .2) & (t_g < m['loopEnd'] + .2)]
    phase = ((t_g - m['loopStart']) / cyc) % 1
    gong_err = np.minimum(phase, 1 - phase) * cyc
    gong_ok = len(t_g) > 0 and np.all(gong_err < .12)
    png(ROOT / f'music-src/out/{pid}_spectrogram.png', S[:int(20 / hopt)], f)
    ok = peak < -1 and clip == 0 and seam < 6 and on > .8 and tempo_ok and gong_ok
    ok_all &= ok
    print(f"{'PASS' if ok else 'FAIL'} {pid:11s} peak {peak:5.1f} dBFS  rms {rms:5.1f}  clip {clip}  seam {seam:4.1f}x  "
          f"on-scale {on*100:4.0f}%  tempo x{ratio:4.2f}  gongs {len(t_g)} (max off {gong_err.max() if len(t_g) else -1:.3f}s)")
print('ALL PASS' if ok_all else 'SOME FAILED')
