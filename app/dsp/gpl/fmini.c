/* SPDX-License-Identifier: GPL-3.0-only
 * O sintetizador do FMini-1 (Copyright (C) 2026 Guilherme Ruppert, GPL-3.0-only): tres osciladores, ruido, misturador
 * que satura e o filtro em escada de 24 dB modelado no do Minimoog, com o seu contorno. Daqui para baixo, ate a marca
 * "cola do PALCO", sao copias de firmware/src/eng_fmini.c (as funcoes da voz) e de Felucca-Engines src/dsp.c (MIT,
 * Copyright (C) 2026 Leo Kuroshita, Hugelton Instruments: seno, triangulo, saturacao, ruido). O filtro usa as tabelas
 * de eng_fmini_filter.h, sem alteracao. As tabelas SINE e TANH_Q15 sao calculadas ao ligar, e ENV_LIN e ENV_EXP vem prontas, com as
 * mesmas formulas de tools/gen_tables.py. O que o firmware original recebe do seu sistema (envelope de volume, LFO,
 * glide, afinacao) esta refeito na cola, seguindo voice.c. */
#include <stdint.h>
#define FY_CTL 32
#define FG_SIZE 32u
enum {
    FG_R1, FG_R2, FG_R3, FG_W1, FG_W2, FG_W3, FG_F2, FG_F3, FG_L1, FG_L2, FG_L3, FG_LN, FG_SW1, FG_SW2, FG_TUNE, FG_MMIX,
    FG_KBD, FG_GLID, FG_DC2L, FG_DC2H, FG_DC3L, FG_DC3H, FG_BPML, FG_BPMH, FG_NUM
};
enum { FS_O1 = 1, FS_O2 = 2, FS_O3 = 4, FS_NZ = 8, FS_PINK = 16, FS_MOSC = 32, FS_MFLT = 64 };
enum { FT_GLIDE = 1, FT_SQR = 2, FT_HP = 4, FT_MWF = 8 };   /* FT_MWF (Stage 37): a roda de modulacao abre o filtro, no lugar do vibrato */
#include "eng_fmini_filter.h"

static int16_t FY_SINE[1025], FY_TANH[257];
/* tempos de 1 ms a 12 s em 128 passos, prontos: calculados ao ligar, o compilador errava a conta na montagem sem orgao e
 * sem Rhodes (do segundo valor em diante saia o teto), e todos os timbres deste motor ficavam mudos. As contas:
 * ms = 2^(13,550747 i/127); LIN = 2^24 * 32 / (ms * 44,1); EXP = 65536 (1 - e^(-32 / (ms / 1000 / 2,8 * 44100))) */
static const uint32_t FY_ENV_LIN[128] = {
    12173944, 11306072, 10500070, 9751528, 9056349, 8410729, 7811133, 7254284, 6737131, 6256846,
    5810799, 5396552, 5011836, 4654545, 4322726, 4014562, 3728367, 3462574, 3215730, 2986483,
    2773579, 2575853, 2392222, 2221682, 2063300, 1916208, 1779603, 1652737, 1534914, 1425491,
    1323869, 1229491, 1141842, 1060441, 984843, 914634, 849430, 788875, 732636, 680407,
    631902, 586854, 545018, 506163, 470079, 436568, 405445, 376541, 349698, 324768,
    301616, 280114, 260144, 241599, 224375, 208380, 193525, 179728, 166916, 155016,
    143965, 133702, 124170, 115318, 107097, 99462, 92372, 85787, 79671, 73991,
    68716, 63818, 59268, 55043, 51119, 47475, 44090, 40947, 38028, 35317,
    32799, 30461, 28289, 26273, 24400, 22660, 21045, 19544, 18151, 16857,
    15655, 14539, 13503, 12540, 11646, 10816, 10045, 9329, 8663, 8046,
    7472, 6939, 6445, 5985, 5559, 5162, 4794, 4452, 4135, 3840,
    3566, 3312, 3076, 2857, 2653, 2464, 2288, 2125, 1973, 1833,
    1702, 1581, 1468, 1363, 1266, 1176, 1092, 1014
};
static const uint16_t FY_ENV_EXP[128] = {
    56943, 55604, 54174, 52662, 51079, 49434, 47739, 46006, 44246, 42469, 40686, 38908, 37142, 35397, 33681, 32000,
    30360, 28764, 27218, 25723, 24283, 22899, 21572, 20303, 19091, 17937, 16840, 15797, 14810, 13875, 12991, 12157,
    11371, 10630, 9933, 9277, 8662, 8084, 7542, 7034, 6559, 6114, 5698, 5308, 4944, 4605, 4287, 3991,
    3715, 3457, 3217, 2993, 2784, 2589, 2408, 2239, 2082, 1936, 1800, 1673, 1555, 1446, 1344, 1249,
    1160, 1078, 1002, 931, 865, 804, 747, 694, 645, 599, 556, 517, 480, 446, 414, 385,
    357, 332, 308, 286, 266, 247, 229, 213, 198, 184, 171, 158, 147, 137, 127, 118,
    109, 101, 94, 87, 81, 75, 70, 65, 60, 56, 52, 48, 45, 41, 39, 36,
    33, 31, 29, 26, 25, 23, 21, 20, 18, 17, 16, 14, 13, 12, 11, 11
};
#define FY_VOICE_FS 24000
static inline int32_t fy_mulq15(int32_t a, int32_t b) { return (a * b) >> 15; }
static inline int32_t fy_mulq16(int32_t a, uint32_t k)
{
    return (int32_t)(((a >> 16) * (int32_t)k) + (int32_t)(((uint32_t)(a & 0xFFFF) * k) >> 16));
}
static inline int32_t fy_clamp(int32_t v, int32_t lo, int32_t hi) { return v < lo ? lo : v > hi ? hi : v; }
static inline int32_t fy_sine(uint32_t ph)
{
    uint32_t i = ph >> 22;
    int32_t a = FY_SINE[i], b = FY_SINE[(i + 1u) & 1023u];
    return a + (((b - a) * (int32_t)((ph >> 7) & 0x7FFFu)) >> 15);
}
static inline int32_t fy_tri(uint32_t ph)
{
    int32_t s = (int32_t)(ph >> 15);
    return s < 65536 ? s - 32768 : 98303 - s;
}
static inline int32_t fy_softclip(int32_t x)
{
    int32_t a = x < 0 ? -x : x, i = a >> 8, y;
    if (i >= 256)
        y = FY_TANH[256];
    else
        y = FY_TANH[i] + (((FY_TANH[i + 1] - FY_TANH[i]) * (a & 255)) >> 8);
    return x < 0 ? -y : y;
}
static inline uint32_t fy_noise32(int32_t *st)
{
    uint32_t s = (uint32_t)*st;
    s ^= s << 13;
    s ^= s >> 17;
    s ^= s << 5;
    *st = (int32_t)s;
    return s;
}
static int32_t fmini_det(const uint8_t *g, uint32_t lo)
{
    int32_t m = g[lo] | (int32_t)(g[lo + 1] & 7) << 7;
    return g[lo + 1] & 8 ? -m : m;
}
static inline int32_t fmini_shark(uint32_t ph)
{
    uint32_t x = ph >> 16;
    return x < 49152u ? (int32_t)((x * 43691u) >> 15) - 32768 : 32767 - (int32_t)((x - 49152u) * 4u);
}
#define FMINI_LADDER_IN 2
#define FMINI_PAIR_BIAS 1500
static inline int32_t pairb(int32_t x, int32_t pair_off) { return fy_softclip(x + FMINI_PAIR_BIAS) - pair_off; }
static inline int32_t fm_blep(uint32_t ph, uint32_t d, uint32_t lo, uint32_t hi)
{
    int32_t x;
    if (ph < lo) {
        x = (int32_t)(ph / d);
        return x + x - ((x * x) >> 15) - 32768;
    }
    if (ph > hi) {
        x = -(int32_t)((0xFFFFFFFFu - ph) / d);
        return ((x * x) >> 15) + x + x + 32768;
    }
    return 0;
}
static void fmini_wave(uint32_t w, uint32_t *php, uint32_t inc, int32_t g, int32_t *mix, uint32_t n, int32_t keep)
{
    uint32_t ph = *php, i, d = inc >> 15;
    uint32_t lo = d ? inc : 0u, hi = d ? 0xFFFFFFFFu - inc : 0xFFFFFFFFu;
    switch (w) {
    case 0:
        for (i = 0; i < n; i++) {
            mix[i] = (mix[i] & keep) + fy_mulq15(fy_tri(ph), g);
            ph += inc;
        }
        break;
    case 1:
        for (i = 0; i < n; i++) {
            mix[i] = (mix[i] & keep) + fy_mulq15(fmini_shark(ph), g);
            ph += inc;
        }
        break;
    case 2:
        for (i = 0; i < n; i++) {
            mix[i] = (mix[i] & keep) + fy_mulq15(((int32_t)(ph >> 16) - 32768) - fm_blep(ph, d, lo, hi), g);
            ph += inc;
        }
        break;
    case 3:
        for (i = 0; i < n; i++) {
            uint32_t q = ph + 0x80000000u;
            mix[i] = (mix[i] & keep) + fy_mulq15((((int32_t)(ph >> 16) - 32768) - fm_blep(ph, d, lo, hi)
                            - (((int32_t)(q >> 16) - 32768) - fm_blep(q, d, lo, hi))) >> 1, g);
            ph += inc;
        }
        break;
    case 4:
        for (i = 0; i < n; i++) {
            uint32_t q = ph + 0x55555555u;
            mix[i] = (mix[i] & keep) + fy_mulq15((((int32_t)(ph >> 16) - 32768) - fm_blep(ph, d, lo, hi)
                            - (((int32_t)(q >> 16) - 32768) - fm_blep(q, d, lo, hi))) >> 1, g);
            ph += inc;
        }
        break;
    case 6:
        for (i = 0; i < n; i++) {
            mix[i] = (mix[i] & keep) + fy_mulq15(fy_sine(ph), g);
            ph += inc;
        }
        break;
    default:
        for (i = 0; i < n; i++) {
            uint32_t q = ph + 0x1C71C71Cu;
            mix[i] = (mix[i] & keep) + fy_mulq15((((int32_t)(ph >> 16) - 32768) - fm_blep(ph, d, lo, hi)
                            - (((int32_t)(q >> 16) - 32768) - fm_blep(q, d, lo, hi))) >> 1, g);
            ph += inc;
        }
        break;
    }
    *php = ph;
}
static int32_t fmini_range16(uint32_t r)
{
    static const int16_t R[6] = {-48 * 16, -24 * 16, -12 * 16, 0, 12 * 16, 24 * 16};
    return R[r % 6u];
}
static inline int32_t fmini_mulr(int32_t a, uint32_t k)
{
    return (int32_t)(((a >> 16) * (int32_t)k) + (int32_t)(((uint32_t)(a & 0xFFFF) * k + 32768u) >> 16));
}

/* ------------------------------------------------------------------ cola do PALCO */
/* O timbre no banco (FY_PSIZE bytes): 0..31 o patch do FMini-1; 32..38 os botoes CUT EMPH CNTR F.ATK F.DEC F.SUS MOD;
 * 40..43 ATK DEC SUS REL do volume; 44 mono; 45 velocidade do LFO; 46 forma; 47 nivel; 48 oitava (com sinal);
 * 49 LFO na afinacao, 50 LFO no volume, 51 envelope na afinacao (com sinal). */
#define FY_PSIZE 52
typedef struct {
    int32_t s[8];                            /* a escada, o polo de atraso, a deriva dos osciladores, o contorno */
    uint32_t ph[3];
    int32_t env, stage, env_out;             /* volume: Q24, 1 ataque 2 decaimento 3 soltura */
    int32_t pitch16, pitch_cur, gstep;
    uint8_t gate;
} fy_voice;
static int32_t fy_nst = 0x2F6E2B1, fy_pk[3], fy_nbuf[FY_CTL], fy_mn;
static uint32_t fy_lfo_ph, fy_blk;

static void fy_init(float (*sinf_turns)(float), float (*expf_)(float))
{
    int i;
    for (i = 0; i <= 1024; i++)
        FY_SINE[i] = (int16_t)(32767.0f * sinf_turns((float)(i & 1023) / 1024.0f) + (sinf_turns((float)(i & 1023) / 1024.0f) < 0 ? -0.5f : 0.5f));
    for (i = 0; i <= 256; i++) {             /* tanh(i / 128) */
        float e = expf_(-2.0f * (float)i / 128.0f);
        FY_TANH[i] = (int16_t)(32767.0f * (1.0f - e) / (1.0f + e));
    }
}
static uint32_t fy_inc(int32_t p16, int32_t cents, float (*exp2f_)(float))   /* nota x 16 mais centesimos */
{
    float n = (float)fy_clamp(p16, 0, 2047) * (1.0f / 16.0f) + (float)cents * 0.01f;
    return (uint32_t)(exp2f_((n - 69.0f) * (1.0f / 12.0f)) * (440.0f * 4294967296.0f / 44100.0f));
}
/* uma vez por bloco, antes das vozes: o ruido e o LFO, que sao da parte */
static void fy_block(const uint8_t *P)
{
    const uint8_t *g = P;
    uint32_t i;
    float hz = 0.05f;
    (void)hz;
    fy_blk++;
    fy_mn = (int32_t)(fy_noise32(&fy_nst) >> 17) - 16384;
    if (g[FG_SW1] & FS_NZ) {
        int32_t b0 = fy_pk[0], b1 = fy_pk[1], b2 = fy_pk[2];
        for (i = 0; i < FY_CTL; i++) {
            int32_t w = (int32_t)(fy_noise32(&fy_nst) >> 16) - 32768;
            if (g[FG_SW1] & FS_PINK) {
                b0 += ((w * 3245) >> 15) - ((b0 * 77) >> 15);
                b1 += ((w * 9716) >> 15) - ((b1 * 1212) >> 15);
                b2 += ((w * 34495) >> 15) - ((b2 * 14090) >> 15);
                w = (b0 + b1 + b2 + ((w * 6056) >> 15)) >> 1;
            }
            fy_nbuf[i] = w;
        }
        fy_pk[0] = b0, fy_pk[1] = b1, fy_pk[2] = b2;
    }
}
static void fy_note_on(fy_voice *v, const uint8_t *P, int note, int legato)
{
    const uint8_t *g = P;
    int32_t p16 = fy_clamp((note + 12 * (int8_t)P[48]) * 16, 0, 2047);
    if (legato) {                            /* mono com a nota anterior ainda presa: so a afinacao muda */
        v->pitch16 = p16;
        if (g[FG_SW2] & FT_GLIDE) {
            int32_t d = p16 - v->pitch_cur, ticks = 1 + (int32_t)g[FG_GLID] * g[FG_GLID] / 8;
            d = d < 0 ? -d : d;
            v->gstep = d / ticks > 0 ? d / ticks : 1;
        } else {
            v->pitch_cur = p16;
        }
        return;
    }
    if (!v->env && !v->env_out) {
        v->s[0] = v->s[1] = v->s[2] = v->s[3] = v->s[4] = 0;
        v->s[7] = 0;
        if (P[33] >= 96)
            v->s[0] = (fy_noise32(&fy_nst) & 0x80000000u) ? 700 * 256 : -700 * 256;
        v->s[5] = (int32_t)(fy_noise32(&fy_nst) >> 20) - 2048;
        v->s[6] = (int32_t)(fy_noise32(&fy_nst) >> 20) - 2048;
    }
    v->s[7] = (int32_t)(1u << 24) | (v->s[7] & 0xFFFFFF);
    v->pitch16 = v->pitch_cur = p16;
    v->gstep = 0;
    v->stage = 1;
    v->gate = 1;
}
static int32_t fy_contour(const uint8_t *P, fy_voice *v)
{
    uint32_t st = (uint32_t)v->s[7] >> 24;
    int32_t e = v->s[7] & 0xFFFFFF, sus = (int32_t)(P[37] & 127) << 16, k = (int32_t)FY_ENV_EXP[P[36] & 127];
    if (!v->gate && st && st != 3u)
        st = 3;
    switch (st) {
    case 1:
        {
            int32_t step = (int32_t)(FY_ENV_LIN[P[35] & 127] >> 1), d = (int32_t)(((int64_t)((5 << 21) - e) * step * 824) >> 32);
            e += d < 1 ? 1 : d;
        }
        if (e >= (1 << 23)) {
            e = 1 << 23;
            st = 2;
        }
        break;
    case 2:
        e += fy_mulq16(sus - e, (uint32_t)k);
        break;
    case 3:
        e -= fy_mulq16(e, (uint32_t)k);
        break;
    default:
        break;
    }
    v->s[7] = (int32_t)(st << 24) | (e & 0xFFFFFF);
    return e >> 8;
}
static int32_t fy_env_tick(const uint8_t *P, fy_voice *v)    /* o volume: voice.c env_tick, a versao do FMini-1 */
{
    int32_t sus = (int32_t)(P[42] & 127) << 17;
    switch (v->stage) {
    case 1:
        {
            int32_t d = (int32_t)(((int64_t)((5 << 22) - v->env) * (int32_t)(FY_ENV_LIN[P[40] & 127] >> 1) * 824) >> 32);
            v->env += d < 1 ? 1 : d;
        }
        if (v->env >= (1 << 24)) {
            v->env = 1 << 24;
            v->stage = 2;
        }
        break;
    case 2:
        v->env += fy_mulq16(sus - v->env, FY_ENV_EXP[P[41] & 127]);
        break;
    case 3:
        v->env -= fy_mulq16(v->env, FY_ENV_EXP[P[43] & 127]);
        if (v->env < (1 << 12)) {
            v->env = 0;
            v->stage = 0;
        }
        break;
    default:
        v->env = 0;
        break;
    }
    return v->env >> 9;
}
/* um bloco de uma voz, somado em out (float, 1.0 = fundo de escala). cut_off: o botao de brilho, em passos do CUT;
 * bend16: a roda de afinacao em 1/16 de semitom; mw: a roda de modulacao 0..127; vel 0..1. Devolve 0 quando acabou. */
static int fy_render(fy_voice *v, const uint8_t *P, float *out, float gain, int cut_off, int32_t bend16, int32_t mw, float vel,
                     float (*exp2f_)(float))
{
    const uint8_t *g = P;
    int32_t mix[FY_CTL];
    int32_t env15, mod, lfo, vib, lc, p16, k12, G16, gx16, c0, c1, c2, c3, inv14, kinv12, trim12, pair_off;
    int32_t l1 = 0, l2 = 0, l3 = 0, ln = 0, dr1, dr2, dr3, amp0, amp1;
    uint32_t hp = (uint32_t)(g[FG_SW2] & FT_HP) ? 1u : 0u, i, sw = g[FG_SW1], n = FY_CTL;
    uint32_t inc1, inc2, inc3;
    int32_t s0 = v->s[0], s1 = v->s[1], s2 = v->s[2], s3 = v->s[3], sx = v->s[4];
    uint32_t ph0 = v->ph[0], ph1 = v->ph[1], ph2 = v->ph[2];
    float sc;
    env15 = fy_contour(P, v);
    amp0 = v->env_out;
    amp1 = fy_env_tick(P, v);
    lfo = fy_sine(fy_lfo_ph);
    if (g[FG_SW2] & FT_SQR)
        lfo = lfo >= 0 ? 32767 : -32767;
    if (P[50])
        amp1 = fy_mulq15(amp1, 32767 - fy_mulq15((lfo + 32768) >> 1, (int32_t)P[50] * 258));
    v->env_out = amp1;
    if (v->pitch_cur != v->pitch16) {        /* glide */
        int32_t d = v->pitch16 - v->pitch_cur, st = v->gstep ? v->gstep : 16;
        v->pitch_cur += d > 0 ? (d < st ? d : st) : (-d < st ? d : -st);
    }
    mod = fy_mulq15(lfo, 32767 - (int32_t)g[FG_MMIX] * 258) + fy_mulq15(fy_mn << 1, (int32_t)g[FG_MMIX] * 258);
    mod = fy_mulq15(mod, (int32_t)(P[38] & 127) * 258);
    vib = g[FG_SW2] & FT_MWF ? 0 : (fy_mulq15(lfo, mw * 258) * 16) >> 15;
    p16 = v->pitch_cur + bend16 + vib + (sw & FS_MOSC ? (mod * 16) >> 14 : 0) + ((lfo * (int8_t)P[49] * 3) >> 15) +
          ((env15 * (int8_t)P[51] * 3) >> 15);
    {
        int32_t d1 = v->s[5], d2 = v->s[6], tune = ((int32_t)g[FG_TUNE] - 64) * 100 / 64;
        d1 += ((int32_t)(fy_noise32(&fy_nst) >> 20) - 2048 >> 6) - (d1 >> 11);
        d2 += ((int32_t)(fy_noise32(&fy_nst) >> 20) - 2048 >> 6) - (d2 >> 11);
        v->s[5] = d1;
        v->s[6] = d2;
        dr1 = d1 >> 8;
        dr2 = d2 >> 8;
        dr3 = (d1 - d2) >> 9;
        inc1 = fy_inc(p16 + fmini_range16(g[FG_R1]), dr1 + tune, exp2f_);
        inc2 = fy_inc(p16 + fmini_range16(g[FG_R2]), fmini_det(g, FG_DC2L) + dr2 + tune, exp2f_);
        inc3 = fy_inc(p16 + fmini_range16(g[FG_R3]), fmini_det(g, FG_DC3L) + dr3 + tune, exp2f_);
    }
    if (sw & FS_O1) l1 = (int32_t)(g[FG_L1] * g[FG_L1] * 2);
    if (sw & FS_O2) l2 = (int32_t)(g[FG_L2] * g[FG_L2] * 2);
    if (sw & FS_O3) l3 = (int32_t)(g[FG_L3] * g[FG_L3] * 2);
    if (sw & FS_NZ) ln = (int32_t)(g[FG_LN] * g[FG_LN] * 2);
    {
        int32_t keep = 0;
        if (l1) {
            fmini_wave(g[FG_W1], &ph0, inc1, l1, mix, n, keep);
            keep = -1;
        } else
            ph0 += inc1 * n;
        if (l2) {
            fmini_wave(g[FG_W2], &ph1, inc2, l2, mix, n, keep);
            keep = -1;
        } else
            ph1 += inc2 * n;
        if (l3) {
            fmini_wave(g[FG_W3], &ph2, inc3, l3, mix, n, keep);
            keep = -1;
        } else
            ph2 += inc3 * n;
        if (!keep)
            for (i = 0; i < n; i++)
                mix[i] = 0;
    }
    if (ln)
        for (i = 0; i < n; i++)
            mix[i] += fy_mulq15(fy_nbuf[i], ln);
    {
        int32_t i0 = fy_clamp((int32_t)(P[32] & 127) + cut_off, 0, 127);
        lc = FMINI_CUT[i0];
    }
    {
        uint32_t ci = P[34] & 127u;
        int32_t ctap;
        if (ci > 126u)
            ctap = (int32_t)FMINI_CNTR[127];
        else
            ctap = (int32_t)FMINI_CNTR[ci];
        lc += (int32_t)(((int64_t)env15 * ctap * FMINI_CNTR_FULL16) >> 30);
    }
    lc += ((v->pitch_cur - FMINI_NOTE0 * 16) * (int32_t)g[FG_KBD] * 516) >> 16;
    if (sw & FS_MFLT)
        lc += (mod * 547) >> 15;
    if (g[FG_SW2] & FT_MWF)
        lc += mw * 4;                        /* roda no alto: 2,6 oitavas, como no PAD LOW */
    lc = fy_clamp(lc, FMINI_GM0 * 16, FMINI_FOSC_MAX16);
    {
        uint32_t ix = (uint32_t)((lc >> 4) - FMINI_GM0), fr = (uint32_t)lc & 15u, gq, gxq, g2, g3, g4, om;
        gq = FMINI_G[ix] + (uint32_t)(((int32_t)(FMINI_G[ix + 1] - FMINI_G[ix]) * (int32_t)fr) >> 4);
        gxq = FMINI_GX[ix] + (uint32_t)(((int32_t)(FMINI_GX[ix + 1] - FMINI_GX[ix]) * (int32_t)fr) >> 4);
        G16 = (int32_t)((gq + 128u) >> 8);
        gx16 = (int32_t)((gxq + 128u) >> 8);
        om = 65536u - (uint32_t)G16;
        g2 = ((uint32_t)G16 * (uint32_t)G16) >> 16;
        g3 = (g2 * (uint32_t)G16) >> 16;
        g4 = (g3 * (uint32_t)G16) >> 16;
        c3 = (int32_t)(om >> 2);
        c2 = (int32_t)(((uint32_t)G16 * om) >> 18);
        c1 = (int32_t)((g2 * om) >> 18);
        c0 = (int32_t)((g3 * om) >> 18);
        {
            int32_t i0 = P[33] & 127, den;
            k12 = FMINI_K[i0];
            trim12 = FMINI_TRIM[i0];
            den = 65536 + ((k12 * (int32_t)((((uint32_t)gxq >> 8) * g4) >> 16)) >> 12);
            inv14 = (int32_t)((1u << 30) / (uint32_t)den);
            kinv12 = (k12 * inv14) >> 14;
        }
    }
    pair_off = fy_softclip(FMINI_PAIR_BIAS);
    sc = gain * (0.35f + 0.65f * vel) * (float)(P[47] & 127) * (1.0f / 127.0f) * (1.0f / 32768.0f);
    {
        uint32_t xa = 0, da = (uint32_t)(amp1 - amp0);
        for (i = 0; i < n; i++) {
            int32_t x = (mix[i] > (32767 << FMINI_LADDER_IN) ? (32767 << FMINI_LADDER_IN) : mix[i] < -(32767 << FMINI_LADDER_IN) ? -(32767 << FMINI_LADDER_IN) : mix[i]) >> FMINI_LADDER_IN;
            int32_t S, fbc, u, xin, v1, v2, v3, v4, y1, y2, y3, y4, w, o;
            S = (c0 * ((s0 + 128) >> 8) + c1 * ((s1 + 128) >> 8) + c2 * ((s2 + 128) >> 8) + c3 * ((s3 + 128) >> 8)) >> 14;
            fbc = sx + fmini_mulr((S << 8) - sx, (uint32_t)gx16);
            u = ((x * inv14) >> 14) - ((kinv12 * ((fbc + 128) >> 8)) >> 12);
            xin = (pairb(u, pair_off)) << 8;
            v1 = fmini_mulr(xin - s0, (uint32_t)G16);
            y1 = v1 + s0;
            s0 = y1 + v1;
            v2 = fmini_mulr((pairb((y1 + 128) >> 8, pair_off) << 8) - s1, (uint32_t)G16);
            y2 = v2 + s1;
            s1 = y2 + v2;
            v3 = fmini_mulr((pairb((y2 + 128) >> 8, pair_off) << 8) - s2, (uint32_t)G16);
            y3 = v3 + s2;
            s2 = y3 + v3;
            v4 = fmini_mulr((pairb((y3 + 128) >> 8, pair_off) << 8) - s3, (uint32_t)G16);
            y4 = v4 + s3;
            s3 = y4 + v4;
            w = fmini_mulr(y4 - sx, (uint32_t)gx16);
            sx += w + w;
            o = hp ? xin - 4 * y1 + 6 * y2 - 4 * y3 + y4 : y4;
            {
                int32_t xr = (int32_t)xa, amp = amp0 + ((xr + ((xr >> 31) & (FY_CTL - 1))) >> 5);
                xa += da;
                out[i] += (float)(fy_mulq15(fy_mulq15((((o + 128) >> 8) * trim12) >> 12, amp), FY_VOICE_FS) << (1 + FMINI_LADDER_IN)) * sc;
            }
        }
    }
    v->ph[0] = ph0, v->ph[1] = ph1, v->ph[2] = ph2;
    v->s[0] = s0, v->s[1] = s1, v->s[2] = s2, v->s[3] = s3, v->s[4] = sx;
    return v->stage != 0 || amp0 != 0;
}
