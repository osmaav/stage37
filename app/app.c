/* SPDX-License-Identifier: GPL-3.0-only */
/* PALCO: oito timbres escolhidos no site (um por pad) para o SMK-37, com uma camada opcional de dois deles, e um modo
 * controlador. A leitura das teclas, do pedal e das rodas segue a do Erik37 (Copyright (C) 2026 M. Geisler, MPL-2.0).
 *   pads de cima 1-8             o timbre principal
 *   pads de baixo 1-8            a camada; o mesmo pad de novo: desliga
 *   K1 cutoff do principal  K2 cutoff do layer  K3 release (so piano)  K4 efeito do timbre  K6 oitava do layer  K7 toque
 *   faders                       volume do principal, volume do layer, reverb do principal, reverb do layer
 *   < >                          de qual dos dois timbres o K4 ajusta o efeito
 *   NOTE REPEAT                  Leslie lento / rapido (a roda de modulacao no alto tambem acelera)
 *   GLOBE                        timbres internos <-> controlador MIDI (pads = notas no canal 10, botoes e faders = CC) */
#include "fastmath.h"
#include "dsp/palco.h"
#include "tela_arte.h"
#include "banco_padrao.h"

#if STAGE37_EN
#define UI_TEXT(pt, en) (en)
#else
#define UI_TEXT(pt, en) (pt)
#endif

#define K_FUNDO RGB(6, 9, 8)
#define K_CARTA RGB(18, 25, 22)
#define K_LINHA RGB(38, 52, 45)
#define K_FRACO RGB(96, 112, 104)
#define K_TEXTO RGB(176, 192, 184)
#define K_BRANCO RGB(244, 250, 246)
#define K_VERDE RGB(46, 230, 112)
#define K_VERDE2 RGB(16, 74, 42)

/* --------------------------------------------------------------- ajustes */
#define SET_MAGIC 0x41434C50u                /* "PLCA" */
typedef struct {
    uint32_t magic;
    uint8_t main, layer;                     /* pad do timbre; layer S_OFF: desligada */
    uint8_t lmain, llayer, reverb, curve;
    int8_t octave, loct;
    uint8_t ctrl, fast;                      /* ctrl: modo controlador */
    uint8_t tone[NSLOT], fx[NSLOT];
    uint8_t reverb2, release;                /* reverb2: o do layer; release: o do piano (25 = natural) */
    int8_t moct, transp;                     /* transp: o tom, em semitons (K8) */
    uint8_t rsize, master;                   /* rsize: o tamanho do reverb (K6), 50 = o padrao; master: o volume geral (K1) */
    /* o que foi guardado para cada timbre (segurar o pad dele 3 s): volume, reverb, release, oitava, cutoff e efeito;
     * has: quais tem. Sem isso, o timbre volta ao padrao de fabrica cada vez que e escolhido */
    uint8_t has, s_lvl[NSLOT], s_rev[NSLOT], s_rel[NSLOT], s_tone[NSLOT], s_fx[NSLOT];
    int8_t s_oct[NSLOT];
    uint8_t rsv[3];
    /* moct: a oitava so do timbre principal (octave: a das teclas, no controlador) */
} settings_t;
static settings_t set;
static uint8_t set_dirty;
static uint32_t set_at;

static const char *const FXN[7] = {
    UI_TEXT("EFEITO", "FX"), "CHORUS", "TREMOLO", "LESLIE",
    UI_TEXT("ABERTURA", "WIDTH"), UI_TEXT("AMBIENTE", "AMBIENCE"), "SHIMMER"
};
static const uint8_t FXD[7] = {50, 45, 35, 0, 50, 60, 60};   /* Leslie: comeca lento */
static const char *const CURVA[4] = {UI_TEXT("LEVE", "LIGHT"), "NORMAL", UI_TEXT("PESADO", "HEAVY"), UI_TEXT("FIXO", "FIXED")};
/* modo controlador: o mapa vem do banco (montado no site); sem ele, estes valores. Botoes: K1..K8 (o K5 e o volume
 * geral do aparelho e nao manda MIDI). Pads: 0..7 em cima, 8..15 embaixo. */
typedef struct { uint8_t mode, num, ch, cor, msb, lsb; } cpad_t;
enum { CP_NOTE, CP_CC, CP_TOGGLE, CP_PC };
/* as cores dos pads (o site mostra as mesmas): 0 verde, vermelho, laranja, amarelo, azul, ciano, roxo, rosa, branco */
#define NCOR 9
static const uint8_t PK_CORES[NCOR][3] = {{10, 255, 70}, {255, 20, 10}, {255, 90, 0}, {255, 200, 0}, {10, 60, 255},
                                           {0, 220, 255}, {150, 30, 255}, {255, 40, 160}, {220, 255, 220}};
static struct { uint8_t kcc[8], kch[8], fcc[4], fch[4]; cpad_t pad[16]; } cm;
static void ctl_load(void)
{
    static const uint8_t K[8] = {74, 71, 73, 72, 70, 75, 76, 77}, F[4] = {7, 11, 91, 93};
    const uint8_t *m = pk_ctlmap();
    int i;
    for (i = 0; i < 8; i++)
        cm.kcc[i] = m ? m[4 + i * 2] & 127 : K[i], cm.kch[i] = m ? m[5 + i * 2] & 15 : 0;
    for (i = 0; i < 4; i++)
        cm.fcc[i] = m ? m[20 + i * 2] & 127 : F[i], cm.fch[i] = m ? m[21 + i * 2] & 15 : 0;
    for (i = 0; i < 16; i++) {
        cm.pad[i].mode = m && m[28 + i * 4] <= CP_PC ? m[28 + i * 4] : CP_NOTE;
        cm.pad[i].num = m ? m[29 + i * 4] & 127 : (uint8_t)(36 + (i < 8 ? i + 8 : i - 8));
        cm.pad[i].ch = m ? m[30 + i * 4] & 15 : 9;
        cm.pad[i].cor = m && m[31 + i * 4] < NCOR ? m[31 + i * 4] : 0;
        cm.pad[i].msb = m ? m[92 + i * 4] : 255;
        cm.pad[i].lsb = m ? m[93 + i * 4] : 255;
    }
}

static int first_slot(void)
{
    int i;
    for (i = 0; i < NSLOT && !pk_slot(i); i++)
        ;
    return i < NSLOT ? i : 0;
}
/* o timbre s entra como principal (part 0) ou camada (1): os seus ajustes guardados, ou os de fabrica */
static void slot_load(int s, int part)
{
    const uint8_t *m = pk_ctlmap();
    const pkb_slot *S = pk_slot(s);
    int h = set.has >> s & 1u;
    int t0 = m && m[156 + 2 * s] <= 100 ? m[156 + 2 * s] : 50, r0 = m && m[157 + 2 * s] <= 100 ? m[157 + 2 * s] : 30;
    set.tone[s] = (uint8_t)(h ? set.s_tone[s] : t0);
    set.fx[s] = h ? set.s_fx[s] : FXD[S && S->fx < 7 ? S->fx : 0];
    if (part == 0) {
        set.reverb = (uint8_t)(h ? set.s_rev[s] : r0);
        set.release = h ? set.s_rel[s] : 25;
        set.moct = h ? set.s_oct[s] : 0;
        if (h)
            set.lmain = set.s_lvl[s];
    } else {
        set.reverb2 = (uint8_t)(h ? set.s_rev[s] : r0);
    }
}
static void settings_defaults(void)
{
    int i;
    memset(&set, 0, sizeof set);
    set.magic = SET_MAGIC;
    set.main = (uint8_t)first_slot();
    set.layer = S_OFF;
    set.lmain = 85;
    set.llayer = 60;
    set.reverb = 30;
    set.reverb2 = 30;
    set.release = 25;
    set.rsize = 50;
    set.master = 80;
    set.curve = 1;
    for (i = 0; i < NSLOT; i++)
        set.tone[i] = 50, set.fx[i] = FXD[pk_slot(i) && pk_slot(i)->fx < 7 ? pk_slot(i)->fx : 0];
    slot_load(set.main, 0);
}
static int settings_ok(void)
{
    int i;
    if (set.magic != SET_MAGIC || !pk_slot(set.main) || (set.layer != S_OFF && !pk_slot(set.layer)) || set.layer == set.main ||
        set.lmain > 100 || set.llayer > 100 || set.reverb > 100 || set.reverb2 > 100 || set.release > 100 || set.curve > 3 || set.octave < -2 || set.octave > 2 ||
        set.loct < -2 || set.loct > 2 || set.moct < -2 || set.moct > 2 || set.transp < -12 || set.transp > 12 || set.rsize > 100 || set.master > 100 || set.ctrl > 1 || set.fast > 1)
        return 0;
    for (i = 0; i < NSLOT; i++)
        if (set.tone[i] > 100 || set.fx[i] > 100)
            return 0;
    return 1;
}
static uint8_t touch_tab[128];
static volatile float master_g = 0.64f;     /* o volume geral (K1), ja ao quadrado; o botao MASTER do aparelho virou o efeito */
static void apply(void)
{
    static const float EXP[4] = {0.60f, 0.95f, 1.6f, 0.0f};
    int i;
    for (i = 0; i < 128; i++)
        touch_tab[i] = set.curve == 3 ? 100u : (uint8_t)clamp((int32_t)(1.0f + 126.0f * fm_powf((float)(i ? i : 1) / 127.0f, EXP[set.curve]) + 0.5f), 1, 127);
    for (i = 0; i < NSLOT; i++) {
        pk_tone(i, (float)set.tone[i] * 0.01f);
        pk_fx(i, (float)set.fx[i] * 0.01f);
    }
    pk_reverb2(0, (float)set.reverb * 0.01f);
    pk_reverb2(1, (float)set.reverb2 * 0.01f);
    pk_release((float)set.release * 0.01f);
    pk_revsize((float)set.rsize * 0.01f);
    master_g = (float)(set.master * set.master) * 1e-4f;
    pk_level(0, (float)(set.lmain * set.lmain) * 1e-4f);
    pk_level(1, (float)(set.llayer * set.llayer) * 1e-4f);
}
static void changed(void)
{
    set_dirty = 1;
    set_at = plat_ms();
    apply();
}

/* --------------------------------------- do laco principal para o audio */
enum { EV_MAIN, EV_LAYER, EV_LOCT, EV_OFF, EV_MOCT };
#define EVQ 32u
static volatile uint32_t evq[EVQ], evq_w, evq_r;
static void ev_put(uint32_t type, uint32_t v)
{
    uint32_t w = evq_w;
    if (w - evq_r < EVQ) {
        evq[w % EVQ] = type << 24 | (v & 0xFFFFu);
        evq_w = w + 1u;
    }
}

/* ----------------------------------------------------------------- audio */
static struct {
    uint8_t key_note[SMK_NKEYBED];
    uint64_t held;
    uint32_t kb_note[4];
    int jack, midi_sus, sus;
    int rest, init, cand, n;
    int bend_sent, mod_sent;
} au;
static float gain_now;

static void midi_ch(uint32_t st, uint32_t d1, uint32_t d2) { plat_midi_send((st >> 4) | st << 8 | d1 << 16 | d2 << 24, TO_USB); }
static void keybed_poll(void)
{
    uint64_t hits = plat_keybed_hits(), now = plat_keybed(), off = au.held & ~now;
    uint32_t k;
    int32_t pw, mw;
    int snd = !set.ctrl;
    for (k = 0; (hits | off) && k < SMK_NKEYBED; k++) {
        uint64_t b = (uint64_t)1u << k;
        uint32_t nt = au.key_note[k];
        if ((off & b) || ((hits & b) && (au.held & b))) {
            au.kb_note[nt >> 5] &= ~(1u << (nt & 31u));
            pk_note_off((int)nt);
            midi_ch(0x80u, nt, 0u);
        }
        if (hits & b) {
            uint32_t v = touch_tab[plat_keybed_vel((int)k) & 127];
            nt = (uint32_t)clamp(48 + (int)k + set.transp + (snd ? 0 : 12 * set.octave), 0, 127);   /* nos timbres a oitava e de cada camada */
            au.key_note[k] = (uint8_t)nt;
            if (snd)
                pk_note_on((int)nt, (int)v);
            midi_ch(0x90u, nt, v);
            if (now & b) {
                au.kb_note[nt >> 5] |= 1u << (nt & 31u);
            } else {
                pk_note_off((int)nt);
                midi_ch(0x80u, nt, 0u);
            }
        }
    }
    au.held = now;
    if (plat_wheels(&pw, &mw)) {
        int32_t b = pw < -3 ? pw + 3 : pw > 3 ? pw - 3 : 0, m = mw < 8 ? 0 : mw > 127 ? 127 : mw;
        pk_bend((float)b * (2.0f / 124.0f));
        pk_mod(m ? (float)(m - 8) * (1.0f / 119.0f) : 0.0f);
        pk_leslie(set.fast || m > 76);
        if (b != au.bend_sent) {
            uint32_t o = (uint32_t)clamp(8192 + b * 8191 / 124, 0, 16383);
            au.bend_sent = b;
            midi_ch(0xE0u, o & 127u, o >> 7);
        }
        if (m != au.mod_sent) {
            au.mod_sent = m;
            midi_ch(0xB0u, 1u, (uint32_t)m);
        }
    }
    {                                        /* o pedal: o repouso e aprendido quando a leitura para quieta numa ponta */
        int raw = plat_pedal_raw(), d;
        if (raw < 0) {
            au.jack = 0;
        } else if (!au.init) {
            d = raw - au.cand;
            if (d < -24 || d > 24) {
                au.cand = raw;
                au.n = 0;
            } else if (++au.n >= 128 && (au.cand < 200 || au.cand > 823)) {
                au.rest = au.cand;
                au.init = 1;
            }
        } else {
            d = raw - au.rest;
            d = d < 0 ? -d : d;
            au.jack = d > (au.jack ? 220 : 320);
        }
    }
}
static void midi_poll(void)
{
    uint32_t pkt;
    int port;
    while (plat_midi_in(&pkt, &port)) {
        uint32_t st = (pkt >> 8) & 0xF0u, d1 = (pkt >> 16) & 0x7Fu, d2 = (pkt >> 24) & 0x7Fu;
        if (set.ctrl)
            continue;                        /* no modo controlador o som interno fica calado */
        if ((st == 0x90u || st == 0x80u) && (au.kb_note[d1 >> 5] >> (d1 & 31u) & 1u))
            continue;                        /* eco do computador */
        if (st == 0x90u && d2)
            pk_note_on((int)d1, touch_tab[d2]);
        else if (st == 0x80u || st == 0x90u)
            pk_note_off((int)d1);
        else if (st == 0xB0u && d1 == 64u)
            au.midi_sus = d2 >= 64u;
        else if (st == 0xB0u && d1 == 1u)
            pk_mod((float)d2 / 127.0f);
        else if (st == 0xB0u && (d1 == 120u || d1 == 123u))
            pk_all_off();
        else if (st == 0xE0u)
            pk_bend((float)((int)(d1 | d2 << 7) - 8192) * (2.0f / 8192.0f));
    }
}
static void events_poll(void)
{
    while (evq_r != evq_w) {
        uint32_t e = evq[evq_r % EVQ];
        int v = (int)(e & 0xFFFFu);
        evq_r = evq_r + 1u;
        switch (e >> 24) {
        case EV_MAIN: pk_part(0, v); break;
        case EV_LAYER: pk_part(1, v); break;
        case EV_LOCT: pk_part_oct(1, (v - 2) * 12); break;
        case EV_MOCT: pk_part_oct(0, (v - 2) * 12); break;
        case EV_OFF: pk_all_off(); break;
        }
    }
}
void app_render(int32_t *lr, uint32_t n, uint32_t master_q12)
{
    static float l[PK_BLK], r[PK_BLK];
    uint32_t s, i;
    float g = master_g * 8300000.0f;
    (void)master_q12;
    for (s = 0; s + PK_BLK <= n; s += PK_BLK) {
        int sus;
        if (!(s & 63u)) {
            events_poll();
            keybed_poll();
            midi_poll();
            sus = au.jack | au.midi_sus;
            if (sus != au.sus) {
                au.sus = sus;
                pk_sustain(sus && !set.ctrl);
                midi_ch(0xB0u, 64u, sus ? 127u : 0u);
            }
        }
        pk_render(l, r);
        for (i = 0; i < PK_BLK; i++) {
            gain_now += (g - gain_now) * 0.004f;
            lr[2u * (s + i)] = (int32_t)(l[i] * gain_now);
            lr[2u * (s + i) + 1u] = (int32_t)(r[i] * gain_now);
        }
    }
}
void app_panic(void) { pk_panic(); }
void app_overload(void) { pk_shed(); }
static uint8_t sem_banco;                    /* nenhum timbre no teclado: a tela avisa */
/* o banco externo so troca o embutido quando tem o mesmo idioma do firmware; sem idioma (arquivo antigo), fica o embutido */
static int banco_lang_ok(const void *b)
{
    uint32_t lang = ((const pkb_head *)b)->version >> 16;
    if (!lang)
        return 0;
#if STAGE37_EN
    return lang == PKB_LANG_EN;
#else
    return lang == PKB_LANG_PT;
#endif
}
void app_init(void)
{
    const void *bank = BANCO_PADRAO;
#ifdef PLAT_HOST
    static uint8_t outro[1 << 20];           /* no simulador: PALCO_BANCO=arquivo.plb testa um banco montado pelo site */
    if (getenv("PALCO_BANCO")) {
        FILE *f = fopen(getenv("PALCO_BANCO"), "rb");
        if (f && fread(outro, 1, sizeof outro, f) > 400)
            bank = outro;
        if (f)
            fclose(f);
    }
#endif
    pk_init();
    {
        const void *ext = pk_bank_ext();
        if (ext && banco_lang_ok(ext))
            bank = ext;
    }
#ifdef PLAT_HOST
    if (getenv("PALCO_SEM_BANCO"))           /* testa um firmware sem banco nenhum */
        bank = "nada";
    if (pk_bank(bank) != 0 && !getenv("PALCO_SEM_BANCO"))
#else
    if (pk_bank(bank) != 0)
#endif
        pk_bank(BANCO_PADRAO);
    ctl_load();
    if (plat_store_load(OBJ_SETTINGS, &set, sizeof set) != (int)sizeof set || !settings_ok())
        settings_defaults();
    apply();
    pk_leslie(set.fast);
    pk_part(0, set.main);
    pk_part(1, set.layer);
    pk_part_oct(0, set.moct * 12);
    pk_part_oct(1, set.loct * 12);
    sem_banco = !pk_slot(first_slot());
}

/* ------------------------------------------------------------------ tela */
static struct {
    char msg[2][24];
    uint32_t msg_until, btn, sbtn;
    int edit;                                /* que parte K1 e K2 ajustam */
    int fad[4], pot;                         /* pot: a ultima leitura do K5 (so age depois de mexido) */
    int hold_k;                              /* pad do timbre que esta sendo segurado (-1: nenhum) */
    uint32_t hold_t, rst_t;                  /* rst_t: desde quando as duas setas estao apertadas (0: nao estao) */
    uint8_t rst_done;
    uint8_t full, knobs, cards, head, page;  /* page: a tela mostra os knobs 1 a 4 (0) ou 5 a 8 (1) */
    uint32_t page_t;                         /* desde quando a pagina 2 esta aberta por um knob (0: pelo botao, fica) */
    int mq[2];
    uint8_t cc[7];                           /* modo controlador: o valor de cada botao */
    uint32_t pads, tog;                      /* tog: pads de liga/desliga que estao ligados */
    char last[2][24];
} ui;

static void cat_(char *d, const char *s)
{
    while (*d) d++;
    while ((*d++ = *s++)) ;
}
static void unum_(char *d, uint32_t u)
{
    char t[10];                             /* uint32_t has up to ten decimal digits */
    int n = 0;
    while (*d) d++;
    do t[n++] = (char)('0' + u % 10u); while (u /= 10u);
    while (n) *d++ = t[--n];
    *d = 0;
}
static void num_(char *d, int v)
{
    if (v < 0) cat_(d, "-");
    unum_(d, v < 0 ? 0u - (uint32_t)v : (uint32_t)v);
}
void app_say(const char *a, const char *b)
{
    int i;
    for (i = 0; i < 23 && a[i]; i++) ui.msg[0][i] = a[i];
    ui.msg[0][i] = 0;
    for (i = 0; i < 23 && b[i]; i++) ui.msg[1][i] = b[i];
    ui.msg[1][i] = 0;
    ui.msg_until = plat_ms() + 1400u;
    ui.head = 1;
}
static void say_n(const char *a, int v, int sign)
{
    char t[12] = "";
    if (sign && v > 0) cat_(t, "+");
    num_(t, v);
    app_say(a, t);
}
static uint16_t mix(uint16_t a, uint16_t b, uint32_t t)      /* t 0..15: de a para b */
{
    uint32_t r = ((a >> 11) * (15u - t) + (b >> 11) * t) / 15u, g = (((a >> 5) & 63u) * (15u - t) + ((b >> 5) & 63u) * t) / 15u;
    return (uint16_t)(r << 11 | g << 5 | ((a & 31u) * (15u - t) + (b & 31u) * t) / 15u);
}
static void px_mix(int32_t x, int32_t y, uint16_t c, uint32_t a)
{
    uint16_t *p;
    if (!a || (uint32_t)x >= cv_w || (uint32_t)y >= cv_h)
        return;
    p = &cv_px[(uint32_t)y * cv_w + (uint32_t)x];
    *p = swap16(mix((uint16_t)swap16(*p), c, a));
}
static uint32_t nib(const uint8_t *d, int32_t w, int32_t x, int32_t y) { return d[y * ((w + 1) / 2) + x / 2] >> ((x & 1) ? 0 : 4) & 15u; }
static void arte(int32_t x, int32_t y, const uint8_t *d, int half, uint16_t c)   /* icone de 64, inteiro ou pela metade */
{
    int32_t i, j;
    for (j = 0; j < (half ? 32 : 64); j++)
        for (i = 0; i < (half ? 32 : 64); i++)
            px_mix(x + i, y + j, c, half ? (nib(d, 64, 2 * i, 2 * j) + nib(d, 64, 2 * i + 1, 2 * j) + nib(d, 64, 2 * i, 2 * j + 1) +
                                            nib(d, 64, 2 * i + 1, 2 * j + 1) + 2u) / 4u : nib(d, 64, i, j));
}
static void carta(int32_t x, int32_t y, int32_t w, int32_t h, uint16_t c)        /* cantos arredondados */
{
    static const uint8_t IN[6] = {6, 4, 2, 2, 1, 1};
    int32_t i;
    cv_rect(x, y + 6, w, h - 12, c);
    for (i = 0; i < 6; i++) {
        cv_rect(x + IN[i], y + i, w - 2 * IN[i], 1, c);
        cv_rect(x + IN[i], y + h - 1 - i, w - 2 * IN[i], 1, c);
        px_mix(x + IN[i] - 1, y + i, c, 7);
        px_mix(x + w - IN[i], y + i, c, 7);
        px_mix(x + IN[i] - 1, y + h - 1 - i, c, 7);
        px_mix(x + w - IN[i], y + h - 1 - i, c, 7);
    }
}
static void medidor(int32_t x, int32_t y, int32_t w, int q, uint16_t c)
{
    int32_t i, n = w / 6;
    for (i = 0; i < n; i++)
        cv_rect(x + i * 6, y, 4, 4, i < q ? c : K_LINHA);
}
static const uint8_t *icone(const pkb_slot *s) { return ICONE[s->icon < 6 ? s->icon : 5]; }
void app_splash(void)                        /* ao ligar: a arte de abertura (tools/abertura.png), desenhada em 4 faixas */
{
    const uint8_t *r = AB_RLE, *end = AB_RLE + sizeof AB_RLE;
    uint32_t run = 0, y, i;
    uint16_t c = 0;
    for (y = 0; y < 240u; y += 60u) {
        cv_begin(240, 60, K_FUNDO);
        for (i = 0; i < 240u * 60u; i++) {
            if (!run) {
                if (r >= end)
                    break;
                c = swap16(AB_PAL[*r & 31u]);
                run = (uint32_t)(*r >> 5) + 1u;
                if (run == 8u && r + 1 < end)
                    run += *++r;
                r++;
            }
            cv_px[i] = c;
            run--;
        }
        cv_blit(0, (int32_t)y);
    }
}
static void draw_head(void)
{
    char t[24] = "";
    cv_begin(240, 24, K_FUNDO);
    if (ui.msg_until) {
        int32_t x = cv_text(12, 4, &F_TXT, ui.msg[0], K_TEXTO);
        cv_text(x + 6, 4, &F_TXT, ui.msg[1], K_VERDE);
    } else {
        cv_text(12, 4, &F_TXT, set.ctrl ? UI_TEXT("STAGE 37  \xB7  CONTROLADOR", "STAGE 37  \xB7  MIDI") : sem_banco ? UI_TEXT("SEM TIMBRES: INSTALE PELO SITE", "NO SOUNDS") : "STAGE 37", K_VERDE);
        int o = set.ctrl ? set.octave : set.moct;
        if (set.transp) {
            cat_(t, UI_TEXT("TOM ", "TRANS "));
            if (set.transp > 0) cat_(t, "+");
            num_(t, set.transp);
            if (o) cat_(t, "  ");
        }
        if (o) {
            cat_(t, UI_TEXT("OITAVA ", "OCT "));
            if (o > 0) cat_(t, "+");
            num_(t, o);
        }
        cv_text(228 - text_w(&F_TXT, t), 4, &F_TXT, t, K_TEXTO);
    }
    cv_blit(0, 0);
}
static void draw_main(void)
{
    const pkb_slot *s = pk_slot(set.main);
    cv_begin(240, 92, K_FUNDO);
    carta(6, 0, 228, 90, K_CARTA);
    if (set.ctrl) {
        cv_text(18, 16, &F_CAMADA, UI_TEXT("CONTROLADOR", "CONTROLLER"), K_BRANCO);
        cv_text(19, 50, &F_TXT, UI_TEXT("MIDI por USB \xB7 teclas no canal 1", "USB MIDI \xB7 keys on channel 1"), K_TEXTO);
        cv_text(19, 68, &F_TXT, UI_TEXT("GLOBE volta para os timbres", "GLOBE returns to sounds"), K_FRACO);
    } else if (s) {
        int big = text_w(&F_NOME, s->name) <= 138;       /* o nome grande, se couber ao lado do icone */
        if (ui.edit == 0 && set.layer != S_OFF)
            cv_rect(6, 14, 3, 62, K_VERDE);
        cv_text(18, big ? 7 : 18, big ? &F_NOME : &F_CAMADA, s->name, K_BRANCO);
        cv_text(19, 52, &F_TXT, s->sub, K_TEXTO);
        arte(162, 10, icone(s), 0, K_VERDE);
        medidor(19, 77, 204, ui.mq[0], K_VERDE);
#if STAGE37_EN
    } else if (sem_banco) {
        cv_text(19, 52, &F_TXT, "Install sounds from the website", K_TEXTO);
#endif
    }
    cv_blit(0, 26);
}
static void draw_layer(void)
{
    const pkb_slot *s = pk_slot(set.layer);
    cv_begin(240, 48, K_FUNDO);
    if (set.ctrl) {
        carta(6, 0, 228, 46, K_CARTA);
        cv_text(19, 6, &F_TXT, ui.last[0][0] ? ui.last[0] : UI_TEXT("Mexa em um controle", "Move a control"), K_TEXTO);
        cv_text(19, 24, &F_TXT, ui.last[1], K_VERDE);
    } else if (!s) {
        const char *lower = UI_TEXT("pads de baixo", "lower pads");
        carta(6, 0, 228, 46, K_LINHA);
        carta(7, 1, 226, 44, K_FUNDO);
        cv_text(19, 15, &F_TXT, UI_TEXT("+  CAMADA", "+  LAYER"), K_TEXTO);
        cv_text(228 - 9 - text_w(&F_TXT, lower), 15, &F_TXT, lower, K_FRACO);
    } else {
        char t[16] = "";
        carta(6, 0, 228, 46, K_CARTA);
        if (ui.edit == 1)
            cv_rect(6, 10, 3, 26, K_VERDE);
        arte(16, 7, icone(s), 1, K_VERDE);
        cv_text(58, 4, &F_CAMADA, s->name, K_BRANCO);
        medidor(59, 35, 162, ui.mq[1], K_VERDE);
        if (set.loct) {
            cat_(t, set.loct > 0 ? "+" : "");
            num_(t, set.loct);
            cat_(t, UI_TEXT(" oit", " oct"));
            cv_text(UI_TEXT(221, 229) - text_w(&F_TXT, t), 12, &F_TXT, t, K_TEXTO);
        }
    }
    cv_blit(0, 120);
}
static int has_piano(void)                   /* o release so age no piano */
{
    const pkb_slot *a = pk_slot(set.main), *b = set.layer != S_OFF ? pk_slot(set.layer) : 0;
    return (a && a->type == T_PIANO) || (b && b->type == T_PIANO);
}
static int edit_slot(void) { return ui.edit && set.layer != S_OFF ? set.layer : set.main; }
static void draw_knobs(void)
{
    const pkb_slot *s = pk_slot(edit_slot());
    const char *lab[4];
    char cc[4][8];
    int val[4], i, on, fx = s && s->fx < 7 ? s->fx : 0;
    if (set.ctrl) {
        for (i = 0; i < 4; i++) {
            cc[i][0] = 0;
            cat_(cc[i], "CC ");
            num_(cc[i], cm.kcc[i]);
            lab[i] = cc[i];
            val[i] = ui.cc[i];
        }
    } else if (ui.page) {
        lab[0] = UI_TEXT("SALA", "ROOM"), lab[1] = UI_TEXT("TOQUE", "TOUCH"), lab[2] = UI_TEXT("TOM", "TRANS"), lab[3] = "MASTER";
        val[0] = set.rsize;
        val[1] = set.curve == 3 ? 100 : 25 + 25 * set.curve;
        val[2] = set.transp;
        val[3] = set.master;
    } else {
        lab[0] = "CUTOFF 1", lab[1] = "CUTOFF 2", lab[2] = "RELEASE", lab[3] = FXN[fx];
        val[0] = set.tone[set.main];
        val[1] = set.layer != S_OFF ? set.tone[set.layer] : 0;
        val[2] = set.release;
        val[3] = set.fx[edit_slot()];
    }
    cv_begin(240, 70, K_FUNDO);
    for (i = 0; i < 4; i++) {
        int32_t x = 8 + i * 58, a, b, pc = set.ctrl ? val[i] * 100 / 127 : val[i];
        int p2 = !set.ctrl && ui.page;
        char t[8] = "";
        on = set.ctrl || p2 || (i != 1 || set.layer != S_OFF) && (i != 2 || has_piano()) && (i != 3 || fx);
        if (p2 && i == 2)
            pc = (set.transp + 12) * 100 / 24;
        for (b = 0; b < 44; b++)
            for (a = 0; a < 44; a++) {
                uint32_t al = nib(ANEL_A, 44, a, b);
                if (al)
                    px_mix(x + 3 + a, b, on && ANEL_G[b * 44 + a] <= pc && pc ? K_VERDE : K_LINHA, al);
            }
        if (p2 && i == 1) {
            cat_(t, set.curve == 0 ? UI_TEXT("LEV", "LGT") : set.curve == 1 ? UI_TEXT("NOR", "NRM") : set.curve == 2 ? UI_TEXT("PES", "HVY") : "FIX");
        } else {
            if (p2 && i == 2 && val[i] > 0) cat_(t, "+");
            num_(t, val[i]);
        }
        cv_text(x + 25 - text_w(&F_VAL, t) / 2, 16, &F_VAL, t, on ? K_BRANCO : K_FRACO);
        cv_text(x + 25 - text_w(&F_TXT, lab[i]) / 2, 47, &F_TXT, lab[i], on ? K_TEXTO : K_FRACO);
    }
    cv_blit(0, 172);
}

static void pads_light(void)
{
    int i;
    plat_pad_lights(1);
    for (i = 0; i < 16; i++) {
        int top = i < 8, s = i & 7, sel;
        if (set.ctrl) {                      /* a cor do mapa: fraca em repouso, cheia apertado ou ligado */
            int h = (ui.pads | ui.tog) >> i & 1u;
            const uint8_t *c = PK_CORES[cm.pad[i].cor];
            plat_pad_rgb(i, h ? c[0] : c[0] / 10, h ? c[1] : c[1] / 10, h ? c[2] : c[2] / 10);
        } else if (pk_slot(s)) {             /* a cor do timbre: cheia no escolhido (o layer, clareada), fraca nos outros */
            const uint8_t *c = PK_CORES[pk_slot(s)->cor < NCOR ? pk_slot(s)->cor : 0];
            sel = top ? set.main == s : set.layer == s;
            if (sel && top)
                plat_pad_rgb(i, c[0], c[1], c[2]);
            else if (sel)
                plat_pad_rgb(i, (c[0] + 255) / 2, (c[1] + 255) / 2, (c[2] + 255) / 2);
            else
                plat_pad_rgb(i, c[0] / (top ? 8 : 16), c[1] / (top ? 8 : 16), c[2] / (top ? 8 : 16));
        } else {
            plat_pad_rgb(i, 0, 0, 0);
        }
    }
}
static int is_organ(int s) { return pk_slot(s) && pk_slot(s)->type == T_ORGAN; }
/* a camada mudou de timbre: a oitava dela e a que foi salva nesse timbre, ou a normal (nao herda a do timbre anterior) */
static void layer_oct(void)
{
    set.loct = set.layer != S_OFF && (set.has >> set.layer & 1u) ? set.s_oct[set.layer] : 0;
    ev_put(EV_LOCT, (uint32_t)(set.loct + 2));
}
static void choose(int part, int s)
{
    if (!pk_slot(s))
        return;
    if (part == 0) {
        if (s == set.main)
            return;
        if (s == set.layer) {                /* era a camada: os dois trocam de lugar */
            set.layer = set.main;
            ev_put(EV_LAYER, S_OFF);
            ev_put(EV_MAIN, (uint32_t)s);
            ev_put(EV_LAYER, set.layer);
            layer_oct();
        } else {
            if (is_organ(s) && is_organ(set.layer)) {    /* um orgao so: a camada sai */
                set.layer = S_OFF;
                ev_put(EV_LAYER, S_OFF);
            }
            ev_put(EV_MAIN, (uint32_t)s);
        }
        set.main = (uint8_t)s;
        slot_load(s, 0);
        ev_put(EV_MOCT, (uint32_t)(set.moct + 2));
        if (set.layer != S_OFF)
            slot_load(set.layer, 1);
        ui.head = 1;
    } else {
        if (s == set.main) {
            app_say(UI_TEXT("CAMADA", "LAYER"), UI_TEXT("ESCOLHA OUTRO TIMBRE", "CHOOSE ANOTHER SOUND"));
            return;
        }
        if (s != set.layer && is_organ(s) && is_organ(set.main)) {
            app_say(UI_TEXT("CAMADA", "LAYER"), UI_TEXT("S\xD3 UM \xD3RG\xC3O POR VEZ", "ONE ORGAN AT A TIME"));
            return;
        }
        set.layer = (uint8_t)(s == set.layer ? S_OFF : s);
        if (set.layer != S_OFF)
            slot_load(s, 1);
        ev_put(EV_LAYER, set.layer);
        layer_oct();
    }
    if (set.layer == S_OFF)
        ui.edit = 0;
    changed();
    ui.cards = ui.knobs = 1;
    pads_light();
}
static void pg(int p) { (void)p; ui.knobs = 1; }   /* a tela dos knobs so troca pelo botao KNOB BANK */
static void step(uint8_t *v, int e)
{
    *v = (uint8_t)clamp(*v + 2 * e, 0, 100);
    changed();
    ui.knobs = 1;
}
static void sent(const char *what, int n, int v)            /* modo controlador: mostra o que saiu */
{
    ui.last[0][0] = ui.last[1][0] = 0;
    cat_(ui.last[0], what);
    num_(ui.last[0], n);
    if (v >= 0) {
        cat_(ui.last[1], UI_TEXT("valor ", "value "));
        num_(ui.last[1], v);
    }
    ui.cards = 1;
}
static void input_ctrl(uint32_t pads)
{
    static const int ENC[7] = {EN_K1, EN_K2, EN_K3, EN_K4, EN_SELECT, EN_ALGO, EN_PRESET};
    uint32_t held = plat_pads_held() | pads, k;
    int i, e;
    static const uint8_t KN[7] = {0, 1, 2, 3, 5, 6, 7};      /* qual botao do aparelho cada leitura e */
    uint32_t tog0 = ui.tog;
    for (k = 0; k < 16u; k++) {              /* pads: nota, CC enquanto aperta ou CC liga/desliga, como no mapa */
        uint32_t b = 1u << k, n = cm.pad[k].num, ch = cm.pad[k].ch;
        int hit = (pads & b) != 0, up = !hit && (ui.pads & b) && !(held & b);
        if (cm.pad[k].mode == CP_NOTE) {
            if (hit && (ui.pads & b))
                midi_ch(0x80u | ch, n, 0u);
            if (hit)
                midi_ch(0x90u | ch, n, 100u);
            else if (up)
                midi_ch(0x80u | ch, n, 0u);
        } else if (cm.pad[k].mode == CP_CC) {
            if (hit)
                midi_ch(0xB0u | ch, n, 127u);
            else if (up)
                midi_ch(0xB0u | ch, n, 0u);
        } else if (cm.pad[k].mode == CP_PC) {    /* banco (MSB = CC 0, LSB = CC 32, se o mapa pedir) e o programa */
            if (hit) {
                if (cm.pad[k].msb < 128u)
                    midi_ch(0xB0u | ch, 0u, cm.pad[k].msb);
                if (cm.pad[k].lsb < 128u)
                    midi_ch(0xB0u | ch, 32u, cm.pad[k].lsb);
                midi_ch(0xC0u | ch, n, 0u);
            }
        } else if (hit) {
            ui.tog ^= b;
            midi_ch(0xB0u | ch, n, ui.tog & b ? 127u : 0u);
        }
        if (hit) {
            sent(cm.pad[k].mode == CP_NOTE ? "PAD \xB7 NOTE " : cm.pad[k].mode == CP_PC ? "PAD \xB7 PROGRAM " : "PAD \xB7 CC ", (int)n + (cm.pad[k].mode == CP_PC), -1);
            cat_(ui.last[1], UI_TEXT("canal ", "channel "));
            num_(ui.last[1], (int)ch + 1);
            if (cm.pad[k].mode == CP_TOGGLE)
                cat_(ui.last[1], ui.tog & b ? "  ON" : "  OFF");
        }
    }
    if (tog0 != ui.tog)
        pads_light();
    if (held != ui.pads) {
        ui.pads = held;
        pads_light();
    }
    for (i = 0; i < 7; i++)
        if ((e = plat_enc(ENC[i]))) {
            ui.cc[i] = (uint8_t)clamp(ui.cc[i] + 2 * e, 0, 127);
            midi_ch(0xB0u | cm.kch[KN[i]], cm.kcc[KN[i]], ui.cc[i]);
            sent("KNOB CC ", cm.kcc[KN[i]], ui.cc[i]);
            ui.knobs = 1;
        }
    for (i = 0; i < 4; i++) {
        int v = plat_fader(i), d;
        if (v < 0)
            continue;
        if (ui.fad[i] < 0)
            ui.fad[i] = v;
        d = v - ui.fad[i];
        if (d > -2 && d < 2)
            continue;
        ui.fad[i] = v;
        midi_ch(0xB0u | cm.fch[i], cm.fcc[i], (uint32_t)clamp(v, 0, 127));
        sent("FADER CC ", cm.fcc[i], clamp(v, 0, 127));
    }
}
/* o botao de oitava fica aceso enquanto a oitava (da camada que as setas escolheram) estiver fora do lugar */
static uint32_t oct_leds(int o) { return o < 0 ? 1u << B_OCTDN : o > 0 ? 1u << B_OCTUP : 0u; }
static void input(void)
{
    uint32_t btn = plat_buttons(), sb = plat_smk_buttons(), hit = btn & ~ui.btn, sh = sb & ~ui.sbtn, pads = plat_pad_hits(), k;
    int e, i;
    if (hit & (1u << B_OCTDN | 1u << B_OCTUP)) {
        int d = hit >> B_OCTUP & 1u ? 1 : -1;
        if (set.ctrl) {                      /* controlador: a oitava das teclas */
            set.octave = (int8_t)clamp(set.octave + d, -2, 2);
        } else if (ui.edit && set.layer != S_OFF) {   /* as setas escolheram a camada: so a oitava dela */
            set.loct = (int8_t)clamp(set.loct + d, -2, 2);
            ev_put(EV_LOCT, (uint32_t)(set.loct + 2));
            say_n(UI_TEXT("OITAVA DA CAMADA", "LAYER OCTAVE"), set.loct, 1);
        } else {                             /* so a do timbre principal */
            set.moct = (int8_t)clamp(set.moct + d, -2, 2);
            ev_put(EV_MOCT, (uint32_t)(set.moct + 2));
            if (set.layer != S_OFF)
                say_n(UI_TEXT("OITAVA DO TIMBRE", "SOUND OCTAVE"), set.moct, 1);
        }
        changed();
        ui.head = ui.cards = 1;
    }
    if (hit >> B_GLO & 1u) {                 /* GLOBE: timbres internos <-> controlador */
        set.ctrl ^= 1u;
        ev_put(EV_OFF, 0);
        ui.edit = 0;
        ui.pads = 0;
        changed();
        ui.full = 1;
        pads_light();
    }
    if (hit >> B_FX & 1u)
        ev_put(EV_OFF, 0);
    if (hit >> B_HOME & 1u) {                /* PATCH: a carga do processador e as notas soando */
        char t[42] = "";                    /* 3 x 10 digits + 11 separators + NUL */
        unum_(t, plat_cpu_pct());
        cat_(t, "% N");
        unum_(t, (uint32_t)pk_voices());
        cat_(t, UI_TEXT(" FALHAS ", " DROPS "));                 /* blocos de som que atrasaram desde que ligou (estalos) */
        unum_(t, plat_xruns());
        app_say("CPU", t);
    }
    ui.btn = btn;
    ui.sbtn = sb;
    if (set.ctrl) {
        input_ctrl(pads);
        plat_smk_leds(0u);
        plat_leds(btn | 1u << B_GLO | oct_leds(set.octave), 0);
        return;
    }
    if (hit >> B_LFO & 1u) {                 /* NOTE REPEAT: Leslie */
        set.fast ^= 1u;
        changed();
        app_say("LESLIE", set.fast ? UI_TEXT("R\xC1PIDO", "FAST") : UI_TEXT("LENTO", "SLOW"));
    }
    if ((sh & (1u << SB_LEFT | 1u << SB_RIGHT)) && set.layer != S_OFF) {
        ui.edit ^= 1;
        ui.cards = ui.knobs = 1;
    }
    for (k = 0; k < 16u; k++)
        if (pads >> k & 1u) {
            choose(k >= 8u, (int)(k & 7u));
            ui.hold_k = k < 8u && (int)k == set.main ? (int)k : -1;
            ui.hold_t = plat_ms();
        }
    if ((sb & (1u << SB_LEFT | 1u << SB_RIGHT)) == (1u << SB_LEFT | 1u << SB_RIGHT)) {   /* as duas setas 3 s: o timbre volta ao de fabrica */
        if (!ui.rst_t)
            ui.rst_t = plat_ms() | 1u, ui.rst_done = 0;
        else if (!ui.rst_done && plat_ms() - ui.rst_t >= 3000u) {
            ui.rst_done = 1;
            set.has &= (uint8_t)~(1u << set.main);
            slot_load(set.main, 0);
            ev_put(EV_MOCT, (uint32_t)(set.moct + 2));
            changed();
            ui.head = ui.cards = ui.knobs = 1;
            app_say(UI_TEXT("TIMBRE", "SOUND"), UI_TEXT("PADR\xC3O DE F\xC1" "BRICA", "FACTORY DEFAULTS"));
        }
    } else {
        ui.rst_t = 0;
    }
    if (ui.hold_k >= 0) {                    /* segurar o pad do timbre 3 s: guarda os ajustes dele */
        if (!(plat_pads_held() >> ui.hold_k & 1u) || ui.hold_k != set.main) {
            ui.hold_k = -1;
        } else if (plat_ms() - ui.hold_t >= 3000u) {
            int s = ui.hold_k;
            set.s_lvl[s] = set.lmain;
            set.s_rev[s] = set.reverb;
            set.s_rel[s] = set.release;
            set.s_oct[s] = set.moct;
            set.s_tone[s] = set.tone[s];
            set.s_fx[s] = set.fx[s];
            set.has |= (uint8_t)(1u << s);
            ui.hold_k = -1;
            changed();
            app_say(UI_TEXT("TIMBRE", "SOUND"), UI_TEXT("AJUSTES SALVOS", "SETTINGS SAVED"));
        }
    }
    if (sh >> SB_KNOB_BANK & 1u) {           /* KNOB BANK: a tela mostra os knobs 1 a 4 ou os 5 a 8 */
        ui.page ^= 1;
        ui.knobs = 1;
        app_say("KNOBS", ui.page ? UI_TEXT("5 A 8", "5 TO 8") : UI_TEXT("1 A 4", "1 TO 4"));
    }
    if ((e = plat_enc(EN_K1))) step(&set.tone[set.main], e), pg(0);
    if ((e = plat_enc(EN_K2)) && set.layer != S_OFF) step(&set.tone[set.layer], e), pg(0);
    if ((e = plat_enc(EN_K3)) && has_piano()) step(&set.release, e), pg(0);
    if ((e = plat_enc(EN_K4))) step(&set.fx[edit_slot()], e), pg(0);
    {                                        /* K5 (o unico com comeco e fim): o tamanho da sala; so age depois de mexido */
        int v = (int)plat_master(), d;
        if (ui.pot < 0)
            ui.pot = v;
        d = v - ui.pot;
        if (d <= -48 || d >= 48) {
            ui.pot = v;
            set.rsize = (uint8_t)(v >= 4000 ? 100 : v <= 96 ? 0 : v * 100 / 4096);
            changed();
            pg(1);
            if (!ui.page) say_n(UI_TEXT("SALA DO REVERB", "REVERB ROOM"), set.rsize, 0);
        }
    }
    if ((e = plat_enc(EN_SELECT))) {         /* K6: o toque */
        set.curve = (uint8_t)clamp(set.curve + (e > 0 ? 1 : -1), 0, 3);
        changed();
        pg(1);
        if (!ui.page) app_say(UI_TEXT("TOQUE", "TOUCH"), CURVA[set.curve]);
    }
    if ((e = plat_enc(EN_ALGO))) {           /* K7: o tom, em semitons (vale para as proximas notas) */
        set.transp = (int8_t)clamp(set.transp + (e > 0 ? 1 : -1), -12, 12);
        changed();
        ui.head = 1;
        pg(1);
        if (!ui.page) say_n(UI_TEXT("TOM", "TRANSPOSE"), set.transp, 1);
    }
    if ((e = plat_enc(EN_PRESET))) {         /* K8: o volume geral */
        step(&set.master, e);
        if (!ui.page) say_n(UI_TEXT("VOLUME MASTER", "MASTER VOLUME"), set.master, 0);
    }
    for (i = 0; i < 4; i++) {                /* um fader so age depois de mexido: ligar o teclado nao muda nada */
        int v = plat_fader(i), d, p;
        if (v < 0)
            continue;
        if (ui.fad[i] < 0)
            ui.fad[i] = v;
        d = v - ui.fad[i];
        if (d > -3 && d < 3)
            continue;
        ui.fad[i] = v;
        p = v >= 125 ? 100 : v <= 2 ? 0 : v * 100 / 127;
        if (i == 0) set.lmain = (uint8_t)p;
        else if (i == 1) set.llayer = (uint8_t)p;
        else if (i == 2) set.reverb = (uint8_t)p;
        else set.reverb2 = (uint8_t)p;
        changed();
        ui.knobs = 1;
        say_n(i == 0 ? "VOLUME 1" : i == 1 ? UI_TEXT("VOLUME LAYER", "LAYER VOLUME") : i == 2 ? "REVERB 1" : UI_TEXT("REVERB LAYER", "LAYER REVERB"), p, 0);
    }
    plat_smk_leds(set.layer != S_OFF ? 1u << SB_LEFT | 1u << SB_RIGHT : 0u);
    plat_leds(btn | (set.fast ? 1u << B_LFO : 0u) | oct_leds(ui.edit && set.layer != S_OFF ? set.loct : set.moct), 0);
}
void app_input_only(void) { input(); }
void app_ui_init(void)
{
    int i;
    for (i = 0; i < 4; i++)
        ui.fad[i] = -1, ui.pot = -1, ui.hold_k = -1;
    for (i = 0; i < 7; i++)
        ui.cc[i] = 64;
    plat_smk_pads(SMK_PADS_OWN);
    plat_glow(1);
    pads_light();
    lcd_fill(0, 0, 240, 240, K_FUNDO);
    ui.full = 1;
}
static int quant(float m, int n)             /* medidor em dB: 48 dB na barra */
{
    float d = m > 0.003f ? (20.0f * 0.30103f * fm_log2f(m) + 50.0f) / 48.0f * (float)n : 0.0f;
    return clamp((int32_t)d, 0, n);
}
void app_frame(void)
{
    uint32_t now = plat_ms();
    int a, b;
#ifdef PLAT_HOST
    if (getenv("PALCO_ABERTURA")) {          /* no simulador: ver a tela de abertura */
        app_splash();
        return;
    }
#endif
    input();
    if (ui.msg_until && (int32_t)(now - ui.msg_until) >= 0) {
        ui.msg_until = 0;
        ui.head = 1;
    }
    a = set.ctrl ? 0 : quant(pk_meter(0), 34);
    b = set.ctrl || set.layer == S_OFF ? 0 : quant(pk_meter(1), 27);
    if (ui.full)
        ui.head = ui.cards = ui.knobs = 1, ui.full = 0;
    if (ui.head) ui.head = 0, draw_head();
    if (ui.cards) {
        ui.cards = 0;
        ui.mq[0] = a, ui.mq[1] = b;
        draw_main();
        draw_layer();
    } else if (!set.ctrl) {
        if (a != ui.mq[0]) {                 /* so a barrinha */
            ui.mq[0] = a;
            cv_begin(204, 4, K_CARTA);
            medidor(0, 0, 204, a, K_VERDE);
            cv_blit(19, 26 + 77);
        }
        if (b != ui.mq[1] && set.layer != S_OFF) {
            ui.mq[1] = b;
            cv_begin(162, 4, K_CARTA);
            medidor(0, 0, 162, b, K_VERDE);
            cv_blit(59, 120 + 35);
        }
    }
    if (ui.knobs) ui.knobs = 0, draw_knobs();
    pk_load((int)plat_cpu_pct());
    if (set_dirty && now - set_at > 3000u && pk_voices() == 0) {   /* guarda sozinho, com o teclado em silencio */
        set_dirty = 0;
        if (plat_store_save(OBJ_SETTINGS, &set, sizeof set) != 0)
            app_say(UI_TEXT("N\xC3O SALVOU", "SAVE FAILED"), "");
    }
}
#ifdef PLAT_HOST
int app_expect(const char *what, int *got)
{
    if (!strcmp(what, "main")) *got = set.main;
    else if (!strcmp(what, "layer")) *got = set.layer;
    else if (!strcmp(what, "voices")) *got = pk_voices();
    else if (!strcmp(what, "ctrl")) *got = set.ctrl;
    else if (!strcmp(what, "octave")) *got = set.octave;
    else if (!strcmp(what, "moct")) *got = set.moct;
    else if (!strcmp(what, "transp")) *got = set.transp;
    else if (!strcmp(what, "master")) *got = set.master;
    else if (!strcmp(what, "reverb")) *got = set.reverb;
    else if (!strcmp(what, "tone")) *got = set.tone[set.main];
    else if (!strcmp(what, "fx")) *got = set.fx[set.main];
    else if (!strcmp(what, "has")) *got = set.has;
    else if (!strcmp(what, "lmain")) *got = set.lmain;
    else if (!strcmp(what, "rsize")) *got = set.rsize;
    else if (!strcmp(what, "loct")) *got = set.loct;
    else if (!strcmp(what, "curve")) *got = set.curve;
    else if (!strcmp(what, "voices")) *got = pk_voices();
    else return 0;
    return 1;
}
#endif
