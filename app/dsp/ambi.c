/* SPDX-License-Identifier: MIT
 * Ambiencia: o reverb grande do Clouds (Mutable Instruments) na versao "Oliverb" do firmware Parasites, que poe um
 * transpositor de oitava dentro do laco (o "shimmer"). Portado de clouds/dsp/fx/oliverb.h e fx_engine.h para C:
 * a mesma topologia (Griesinger / Dattorro: 4 passa-tudo na entrada, laco de 2 x 2 passa-tudo + atraso), os mesmos
 * comprimentos, a memoria em 16 bits. Diferencas: leitura com interpolacao linear, osciladores lentos em seno.
 *
 * Copyright 2014 Emilie Gillet (emilie.o.gillet@gmail.com); Oliverb: Matthias Puech.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 * documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
 * rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
 * permit persons to whom the Software is furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all copies or substantial portions of
 * the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
 * WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
 * COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
 * OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE. */
#define AM_SIZE 16384
#define AM_MASK (AM_SIZE - 1)
enum { AM_AP1, AM_AP2, AM_AP3, AM_AP4, AM_D1A, AM_D1B, AM_DL1, AM_D2A, AM_D2B, AM_DL2, AM_ND };
static const uint16_t AM_LEN[AM_ND] = {113, 162, 241, 399, 1253, 1738, 3411, 1513, 1363, 4782};
#define AM_J1 3300.0f                        /* as janelas da oitava: cabem em DL1 e DL2 */
#define AM_J2 4650.0f
#define AM_DIR 0.15f                         /* quanto a cauda da nota cede para a oitava */
#define AM_OIT 0.80f                         /* quanto sobe */
#define AM_COR 0.80f                         /* o corte da oitava, em relacao ao do laco */
static uint16_t am_base[AM_ND];
static int16_t am_buf[AM_SIZE] POOL;
static int32_t am_wp;
static float am_acc, am_prev, am_lp1, am_lp2, am_hp1, am_hp2, am_phase, am_ph2, am_shim, am_s1, am_s2, am_s3, am_s4;
static uint32_t am_t;                        /* amostras: a fase dos 8 osciladores lentos sai daqui */

static void am_init(void)
{
    int i, b = 0;
    for (i = 0; i < AM_ND; i++) {
        am_base[i] = (uint16_t)b;
        b += AM_LEN[i] + 1;
    }
    for (i = 0; i < AM_SIZE; i++)
        am_buf[i] = 0;
    am_acc = am_prev = am_lp1 = am_lp2 = am_hp1 = am_hp2 = am_phase = am_ph2 = am_shim = am_s1 = am_s2 = am_s3 = am_s4 = 0.0f;
    am_wp = 0;
    am_t = 0;
}
static inline void am_rd(int d, float off, float scale)        /* le com interpolacao e soma */
{
    int32_t n = (int32_t)off;
    float f = off - (float)n;
    float a = (float)am_buf[(am_wp + am_base[d] + n) & AM_MASK], b = (float)am_buf[(am_wp + am_base[d] + n + 1) & AM_MASK];
    am_prev = (a + (b - a) * f) * (1.0f / 32768.0f);
    am_acc += am_prev * scale;
}
/* a oitava de cima: a leitura anda duas vezes mais depressa, em duas janelas que se cruzam. A media de duas vizinhas e
 * os dois filtros seguram o agudo ANTES de ele voltar ao laco: sem isso cada volta subia mais uma oitava ate passar do
 * limite e dobrar para baixo, fora da afinacao (o "ruido digital" do shimmer ate a 1.2.2). O laco e estavel porque a
 * parte que nao sobe tem ganho menor que 1 e a que sobe nunca volta para a nota de onde saiu */
static inline void am_oit(int d, float ph, float ps, float c, float g, float *s1, float *s2)
{
    float t = 2.0f * (ph >= 0.5f ? 1.0f - ph : ph), h = ph >= 0.5f ? ph - 0.5f : ph + 0.5f, a, b;
    int32_t n = (int32_t)(ph * ps) + 1, m = (int32_t)(h * ps) + 1, w = am_wp + am_base[d];
    t = t * t * (3.0f - 2.0f * t);
    a = (float)(am_buf[(w + n) & AM_MASK] + am_buf[(w + n + 1) & AM_MASK]);
    b = (float)(am_buf[(w + m) & AM_MASK] + am_buf[(w + m + 1) & AM_MASK]);
    a = (b + (a - b) * t) * (0.5f / 32768.0f);
    *s1 += c * (a - *s1);
    *s2 += c * (*s1 - *s2);
    am_acc += *s2 * g;
}
static inline void am_wr(int d, float scale)
{
    int32_t v = (int32_t)(am_acc * 32768.0f);
    am_buf[(am_wp + am_base[d]) & AM_MASK] = (int16_t)(v > 32767 ? 32767 : v < -32767 ? -32767 : v);
    am_acc *= scale;
}
static inline void am_ap(int d, float scale)
{
    am_wr(d, scale);
    am_acc += am_prev;
}
static inline void am_soft(void)
{
    float x = am_acc;
    x = x < -3.0f ? -3.0f : x > 3.0f ? 3.0f : x;
    am_acc = x * (27.0f + x * x) / (27.0f + 9.0f * x * x);
}
/* um bloco: in (mono) entra, a cauda soma em l e r. shim 0..1 = quanto da realimentacao sobe uma oitava.
 * Devolve o pico da saida (para saber quando a cauda acabou) */
static float am_render(const float *in, float *l, float *r, int n, float decay, float shim, float lp, float wet)
{
    static const float RATE[8] = {0.31f, 0.47f, 0.23f, 0.59f, 0.11f, 0.37f, 0.17f, 0.29f};
    const float kap = 0.70f, hp = 0.012f, mod = 9.0f;
    float o0[8], od[8], pk = 0.0f, ph = am_phase, ph2 = am_ph2, dir, oit, cor;
    int i, k;
    for (k = 0; k < 8; k++) {
        uint32_t d = inc_of(RATE[k]), q = (uint32_t)k * 0x21f3a5c7u + d * am_t;
        float a = tsin(q), b = tsin(q + d * (uint32_t)n);
        o0[k] = a * mod;
        od[k] = (b - a) * mod / (float)n;
    }
    am_t += (uint32_t)n;
    am_shim += (shim - am_shim) * 0.05f;
    shim = am_shim;
    lp = lp > 0.95f ? 0.95f : lp;
    dir = decay * (1.0f - AM_DIR * shim);    /* a cauda que fica na nota */
    oit = decay * AM_OIT * shim;             /* a que sobe a oitava */
    cor = AM_COR * lp;                       /* o CUTOFF tambem abre e fecha a oitava */
#define AM_TAP(d, k, g) { float o = (float)(AM_LEN[d] - 1) + o0[k] - mod - 1.0f; am_rd(d, o, g); }
    for (i = 0; i < n; i++) {
        float apout, yl, yr;
        am_wp = (am_wp - 1) & AM_MASK;
        ph -= 1.0f / AM_J1;                  /* janelas de tamanhos diferentes: os dois lados nao tremem juntos */
        ph = ph < 0.0f ? ph + 1.0f : ph;
        ph2 -= 1.0f / AM_J2;
        ph2 = ph2 < 0.0f ? ph2 + 1.0f : ph2;
        am_acc = in[i] * 0.25f;
        AM_TAP(AM_AP1, 0, kap); am_ap(AM_AP1, -kap);
        AM_TAP(AM_AP2, 1, kap); am_ap(AM_AP2, -kap);
        AM_TAP(AM_AP3, 2, kap); am_ap(AM_AP3, -kap);
        AM_TAP(AM_AP4, 3, kap); am_ap(AM_AP4, -kap);
        apout = am_acc;
        AM_TAP(AM_DL2, 4, dir);
        if (shim > 0.001f)
            am_oit(AM_DL2, ph2, AM_J2, cor, oit, &am_s1, &am_s2);
        am_lp1 += lp * (am_acc - am_lp1); am_acc = am_lp1;
        am_hp1 += hp * (am_acc - am_hp1); am_acc -= am_hp1;
        am_soft();
        AM_TAP(AM_D1A, 5, -kap); am_ap(AM_D1A, kap);
        am_rd(AM_D1B, (float)(AM_LEN[AM_D1B] - 1), kap); am_ap(AM_D1B, -kap);
        am_wr(AM_DL1, 2.0f);
        yl = am_acc;
        am_acc = apout;
        AM_TAP(AM_DL1, 6, dir);
        if (shim > 0.001f)
            am_oit(AM_DL1, ph, AM_J1, cor, oit, &am_s3, &am_s4);
        am_lp2 += lp * (am_acc - am_lp2); am_acc = am_lp2;
        am_hp2 += hp * (am_acc - am_hp2); am_acc -= am_hp2;
        am_soft();
        AM_TAP(AM_D2A, 7, kap); am_ap(AM_D2A, -kap);
        am_rd(AM_D2B, (float)(AM_LEN[AM_D2B] - 1), -kap); am_ap(AM_D2B, kap);
        am_wr(AM_DL2, 2.0f);
        yr = am_acc;
        l[i] += yl * wet;
        r[i] += yr * wet;
        yl = fm_fabsf(yl);
        pk = yl > pk ? yl : pk;
        for (k = 0; k < 8; k++)
            o0[k] += od[k];
    }
#undef AM_TAP
    am_phase = ph, am_ph2 = ph2;
    am_s1 = fm_flush(am_s1), am_s2 = fm_flush(am_s2), am_s3 = fm_flush(am_s3), am_s4 = fm_flush(am_s4);
    am_lp1 = fm_flush(am_lp1), am_lp2 = fm_flush(am_lp2), am_hp1 = fm_flush(am_hp1), am_hp2 = fm_flush(am_hp2);
    return pk;
}
