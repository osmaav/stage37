# SPDX-License-Identifier: GPL-3.0-only
# confere o som do t52: tudo que nao e a onda pura (3528 Hz, 5 semitons abaixo) tem de estar 40 dB ou mais abaixo dela
import sys, wave, numpy as np
r = 0
for n in ('fino6', 'fino8'):
    w = wave.open(f'{sys.argv[1]}/{n}.wav'); a = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, 2)[:, 0].astype(float)
    s = a[int(.4 * 44100):int(1.2 * 44100)]; X = np.abs(np.fft.rfft(s * np.blackman(len(s)))) ** 2; f = np.arange(len(X)) * 44100 / len(s)
    c = f[X.argmax()]; q = 10 * np.log10(X[abs(f - c) > 60].sum() / X.sum())
    e = 22050 * .16 * 2 ** (-5 / 12)
    if abs(c - e) > 4 or q > -40: r = 1
    print(f'{"FAIL" if abs(c - e) > 4 or q > -40 else "ok"} {n}: onda em {c:.0f} Hz (certo {e:.0f}), resto {q:.1f} dB')
sys.exit(r)
