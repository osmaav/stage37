#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""COMPACTO (e os outros pianos, do mesmo jeito): o PIANO com todos os modos das 29 zonas e o ataque gravado de uma zona sim, outra nao, cortado em 75% (com
saida suave). A zona sem ataque proprio aponta para o da vizinha mais perto: os 16 bits de cima do alen dizem quantos
semitons ha entre as duas (o motor afina o ataque por ai). O ataque emprestado sai no volume do que ficou de fora, e o
volume das zonas e nivelado: a forca de uma tecla nao pula para a do lado. Uso: piano_compacto.py piano.bin saida.bin"""
import struct, sys
import numpy as np
CORTE, SAIDA, FS = 0.75, 0.18, 22050
STEP = [7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,
    253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,2272,2499,2749,3024,
    3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,16818,18500,20350,22385,24623,
    27086,29794,32767]
IDXT = [-1, -1, -1, -1, 2, 4, 6, 8]


def passo(p, i, c):
    st = STEP[i]
    d = (st >> 3) + (st if c & 4 else 0) + (st >> 1 if c & 2 else 0) + (st >> 2 if c & 1 else 0)
    return max(-32768, min(32767, p - d if c & 8 else p + d)), max(0, min(88, i + IDXT[c & 7]))


def decod(b, n):
    p, i, o = 0, 20, np.zeros(n)
    for k in range(n):
        p, i = passo(p, i, b[k >> 1] >> ((k & 1) * 4) & 15)
        o[k] = p
    return o


def codif(x):
    p, i, o = 0, 20, bytearray((len(x) + 1) >> 1)
    for k, v in enumerate(x):
        c = min(range(16), key=lambda c: abs(passo(p, i, c)[0] - v))
        p, i = passo(p, i, c)
        o[k >> 1] |= c << ((k & 1) * 4)
    return bytes(o)


d = open(sys.argv[1], 'rb').read()
nz, nm, na, _ = struct.unpack('<4I', d[:16])
Z = [list(struct.unpack('<hhiii4f', d[16 + i * 32:48 + i * 32])) for i in range(nz)]
M0, A0 = 16 + nz * 32, 16 + nz * 32 + nm * 36
M = np.frombuffer(d[M0:A0], dtype=[('w', '<f4'), ('s', '<f4'), ('re', '<f4', 3), ('im', '<f4', 3), ('bus', '<u4')])
cam = []                                             # as duas camadas de cada ataque: [zona][camada]
for z in Z:
    h, a = (z[4] + 1) >> 1, A0 + z[3]
    cam.append([decod(d[a + j * h:a + (j + 1) * h], z[4]) for j in (0, 1)])
largo = np.median(np.diff([z[0] for z in Z])) > 4     # zonas ja afastadas (o UPRIGHT): cada uma fica com o seu ataque, so mais curto
tem = list(range(nz)) if largo else list(range(1, nz, 2))
atk, onde, curto = b'', {}, {}
for i in tem:
    n = int(np.ceil(Z[i][4] * CORTE)) & ~1
    f = np.ones(n)
    k = int(Z[i][4] * SAIDA)
    f[-k:] = 0.5 + 0.5 * np.cos(np.pi * np.linspace(0, 1, k))
    curto[i] = [c[:n] * f for c in cam[i]]
    onde[i] = (len(atk), n)
    atk += b''.join(codif(c) for c in curto[i])
rms = lambda x: np.sqrt(np.mean(x[:int(.08 * FS)] ** 2))


def nivel(z, i, wa, wb, w):                          # o volume dos primeiros 0,5 s na propria nota da zona
    m = M[z[2]:z[2] + z[1]]
    m = m[m['w'] <= 3]
    t = np.arange(FS // 2)
    y = ((m['re'] @ w)[:, None] * np.cos(np.outer(m['w'], t)) - (m['im'] @ w)[:, None] * np.sin(np.outer(m['w'], t))) * np.exp(-np.outer(m['s'], t))
    at = np.zeros(len(t))
    c = curto[i]
    at[:len(c[0])] = (c[0] * wa + c[1] * wb)[:len(t)]
    e = sum(np.mean((y * np.array(g)[m['bus']][:, None]).sum(0).__add__(at) ** 2) for g in ([1, 1, 1], [.45, 2, 1]))
    return 10 * np.log10(e)




def curva(v):                                        # a linha do piano todo, sem ligar para as zonas fora do lugar
    x, p = np.linspace(-1, 1, len(v)), np.ones(len(v))
    for _ in range(20):
        q = np.polyval(np.polyfit(x, v, 3, w=p), x)
        p = 1 / np.sqrt(1 + ((v - q) / 2) ** 2)
    return q


dB = lambda x: 20 * np.log10(x)
nova, dono, ini = [], [], [z[5] for z in Z]
for i, z in enumerate(Z):
    j = min(tem, key=lambda q: (abs(Z[q][0] - z[0]), q))
    sa, sb = z[7], z[8]
    if j != i:                                       # o emprestado no volume do proprio
        sa *= rms(cam[i][0]) / rms(cam[j][0])
        sb *= rms(cam[i][1]) / rms(cam[j][1])
    a, n = onde[j]
    dono.append(j)
    nova.append([z[0], z[1], z[2], a, n | (z[0] - Z[j][0]) << 16, z[5], z[6], sa, sb])
for _ in range(4):                                   # nivela as zonas e segura o ataque que ficar alto demais no meio delas
    niv = np.array([np.mean([nivel(z, j, (w[0] * z[6] + w[1]) * z[7], w[2] * z[8], np.array(w)) + dB(z[5])
                             for w in ([.35, .65, 0], [0, .8, .2])]) for z, j in zip(nova, dono)])
    for z, v in zip(nova, curva(niv) - niv):
        z[5] *= 10 ** (v / 20)
    for k in (0, 1):
        at = np.array([dB(rms(cam[j][k]) * z[7 + k] * z[5]) for z, j in zip(nova, dono)])
        for z, v in zip(nova, at - curva(at)):
            z[7 + k] *= 10 ** (-max(0, v - 2) / 20)
print('volume mudado:', ' '.join(f"{z[0]}:{dB(z[5] / v):+.1f}" for z, v in zip(nova, ini) if abs(dB(z[5] / v)) > 2))
out = struct.pack('<4I', nz, nm, len(atk), 0) + b''.join(struct.pack('<hhiii4f', *z) for z in nova) + d[M0:A0] + atk
out += b'\0' * (-len(out) % 4)
open(sys.argv[2], 'wb').write(out)
print(f"\ncompacto: {nz} zonas, {nm} modos, {len(tem)} ataques em {len(atk)} B, total {len(out)} B (o completo: {len(d)} B)")
