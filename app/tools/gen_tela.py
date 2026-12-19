#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""Arte da tela: fontes (Barlow Semi Condensed, SIL OFL 1.1), os cinco icones e o anel dos botoes, em alfa de 4 bits."""
import math
import os
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(sys.argv[1])
F = Path(__file__).resolve().parents[2] / "base" / "assets" / "fonts"
S = 8


def pack(im):
    w, h = im.size
    p = im.load()
    out = []
    for y in range(h):
        for x in range(0, w, 2):
            a = (p[x, y] + 8) // 17
            b = (p[x + 1, y] + 8) // 17 if x + 1 < w else 0
            out.append(a << 4 | b)
    return out


def arr(name, t, v):
    return f"static const {t} {name}[] = {{" + ",".join(map(str, v)) + "};\n"


def font(name, file, px, last):
    f = ImageFont.truetype(str(F / file), px)
    asc, desc = f.getmetrics()
    top = f.getbbox("Â" if last > 127 or px > 20 else "H")[1]
    h = asc + (desc if last > 95 else 1) - top
    adv, bw, off, data = [], [], [], []
    pad = 1
    for c in range(32, last + 1):
        ch = chr(c) if not 127 <= c < 160 else "?"
        if last == 95 and c >= 94:
            ch = "\u00D3\u00C3"[c - 94]      # ^ e _ viram O agudo e A til
        a = round(f.getlength(ch))
        bb = f.getbbox(ch)
        w = max(1, bb[2] + pad + 1)
        im = Image.new("L", (w, h), 0)
        ImageDraw.Draw(im).text((pad, -top), ch, font=f, fill=255)
        adv.append(a)
        bw.append(w)
        off.append(len(data))
        data += pack(im)
    n = name
    return (arr(n + "_A", "uint8_t", adv) + arr(n + "_W", "uint8_t", bw) + arr(n + "_O", "uint16_t", off) + arr(n + "_D", "uint8_t", data)
            + f"static const felucca_font_t {n} = {{{h},{pad},32,{last},{n}_A,{n}_W,{n}_O,{n}_D}};\n")


def icon(draw):
    im = Image.new("L", (64 * S, 64 * S), 0)
    draw(ImageDraw.Draw(im))
    return im.resize((64, 64), Image.LANCZOS)


def R(d, x0, y0, x1, y1, r, fill=255, outline=None, w=0):
    d.rounded_rectangle([x0 * S, y0 * S, x1 * S, y1 * S], r * S, fill=fill, outline=outline, width=int(w * S))


def piano(d):
    for i in range(5):
        R(d, 4 + i * 11.4, 10, 14.2 + i * 11.4, 54, 2)
    for x in (11.4, 22.8, 45.6):
        R(d, x - .6, 8, x + 7.4, 37, 1.5, fill=0)
        R(d, x + .8, 8, x + 6, 35.5, 1.2, fill=255)
        R(d, x + 2, 9, x + 4.8, 34, .8, fill=90)


def dx(d):
    def wave(fn, y, w):
        pts = [((3 + i * .25) * S, (y + fn(i / 232)) * S) for i in range(233)]
        d.line(pts, fill=255, width=int(w * S), joint="curve")
        for p in (pts[0], pts[-1]):
            d.ellipse([p[0] - w * S / 2, p[1] - w * S / 2, p[0] + w * S / 2, p[1] + w * S / 2], fill=255)
    wave(lambda t: -8 * math.sin(2 * math.pi * 2 * t), 17, 3)
    wave(lambda t: -13 * math.sin(2 * math.pi * 2 * t + 2.4 * math.sin(2 * math.pi * 4 * t)), 45, 3)


def rhodes(d):
    for i, l in enumerate((50, 44, 38, 32, 26)):
        y = 9 + i * 11
        R(d, 4, y, 4 + l, y + 4.4, 2)
        R(d, 4 + l + 2.5, y - 1.6, 4 + l + 7.5, y + 6, 1.5, fill=130)


def strings(d):
    for i in range(6):
        x = 8 + i * 9.6
        a = (14, 22, 28, 28, 20, 12)[i]
        d.line([(x * S, (32 - a) * S), (x * S, (32 + a) * S)], fill=255, width=int(4.2 * S))
        for y in (32 - a, 32 + a):
            d.ellipse([(x - 2.1) * S, (y - 2.1) * S, (x + 2.1) * S, (y + 2.1) * S], fill=255)


def orgao(d):
    for i, p in enumerate((40, 34, 44, 24, 30, 18)):
        x = 4 + i * 9.8
        R(d, x + 2.4, 5, x + 5, p + 4, .5, fill=110)
        R(d, x, p, x + 7.4, p + 13, 2)


def amostra(d):
    for i, a in enumerate((6, 22, 27, 19, 24, 14, 17, 9, 11, 5, 6, 3)):
        x = 4 + i * 4.9
        R(d, x, 32 - a, x + 3, 32 + a, 1.5)


def ring(sz=44):
    im = Image.new("L", (sz * S, sz * S), 0)
    d = ImageDraw.Draw(im)
    d.arc([2 * S, 2 * S, (sz - 2) * S, (sz - 2) * S], 135, 45, fill=255, width=int(4.2 * S))
    for a in (135, 45):
        cx, cy = sz / 2 + (sz / 2 - 4.1) * math.cos(math.radians(a)), sz / 2 + (sz / 2 - 4.1) * math.sin(math.radians(a))
        d.ellipse([(cx - 2.1) * S, (cy - 2.1) * S, (cx + 2.1) * S, (cy + 2.1) * S], fill=255)
    al = pack(im.resize((sz, sz), Image.LANCZOS))
    ang = []
    for y in range(sz):
        for x in range(sz):
            t = (math.degrees(math.atan2(y + .5 - sz / 2, x + .5 - sz / 2)) - 135) % 360
            ang.append(max(0, min(100, round(t / 270 * 100))) if t < 300 else 0)
    return al, ang


h = "/* gerado por tools/gen_tela.py */\n#pragma once\n"
lang = os.environ.get("STAGE37_LANG", "pt-BR")
if lang not in ("pt-BR", "en"):
    sys.exit("STAGE37_LANG must be pt-BR or en")
h += f"#define STAGE37_EN {int(lang == 'en')}\n"
h += font("F_NOME", "BarlowSemiCondensed-Bold.ttf", 44, 95)
h += font("F_CAMADA", "BarlowSemiCondensed-Bold.ttf", 26, 95)
h += font("F_TXT", "BarlowSemiCondensed-SemiBold.ttf", 14, 255)
h += font("F_VAL", "BarlowSemiCondensed-Bold.ttf", 16, 95)
for n, fn in (("piano", piano), ("dx", dx), ("rhodes", rhodes), ("strings", strings), ("orgao", orgao), ("amostra", amostra)):
    h += arr("IC_" + n, "uint8_t", pack(icon(fn)))
h += "static const uint8_t *const ICONE[6] = {IC_piano, IC_dx, IC_rhodes, IC_strings, IC_orgao, IC_amostra};\n"
a, g = ring()
h += arr("ANEL_A", "uint8_t", a) + arr("ANEL_G", "uint8_t", g)


def abertura():
    """A tela de abertura (tools/abertura.png, a arte do William): 240 x 240 em 32 cores, em corridas.
    Cada byte: a cor (5 bits) e quantos pontos seguidos menos 1 (3 bits); 7 = 8 mais o byte seguinte."""
    im = Image.open(Path(__file__).resolve().parent / "abertura.png").convert("RGB").resize((240, 240), Image.LANCZOS)
    px = im.load()
    for y in range(240):
        for x in range(240):
            r, g, b = px[x, y]
            px[x, y] = (max(r, 6), max(g, 9), max(b, 8))    # o preto vira o fundo da tela, sem degrau
    q = im.quantize(32, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal = q.getpalette()[:96]
    d = list(q.tobytes())
    out, i = [], 0
    while i < len(d):
        j = i
        while j < len(d) and d[j] == d[i] and j - i < 263:
            j += 1
        r = j - i
        out += [d[i] | (r - 1) << 5] if r <= 7 else [d[i] | 7 << 5, r - 8]
        i = j
    c565 = [(pal[3 * k] >> 3) << 11 | (pal[3 * k + 1] >> 2) << 5 | pal[3 * k + 2] >> 3 for k in range(32)]
    return arr("AB_PAL", "uint16_t", c565) + arr("AB_RLE", "uint8_t", out)


h += abertura()
(OUT / "tela_arte.h").write_text(h)
