/* SPDX-License-Identifier: GPL-3.0-only */
/* PALCO: oito timbres escolhidos no site (um por pad) para o SMK-37, com uma camada opcional de dois deles, e um modo
 * controlador. A leitura das teclas, do pedal e das rodas segue a do Erik37 (Copyright (C) 2026 M. Geisler, MPL-2.0).
 *   pads de cima 1-8             o timbre principal
 *   pads de baixo 1-8            a camada; o mesmo pad de novo: desliga
 *   K1 cutoff  K2 ataque  K3 release  K4 efeito: do timbre (KNOB BANK apagado, banco A) ou da camada (aceso, banco B)
 *   K5 sala do reverb  K6 toque  K7 livre  K8 volume geral (so aparecem na tela com o FADER BANK aceso)
 *   (no SMK-37 o tom saiu do K7: um esbarrao mudava o tom e ficava gravado. Agora e o K8 da tela do GLOBE)
 *   no banco B: K5 grave  K6 medio  K7 agudo (o equalizador do som todo); sem camada, K1-K4 ficam apagados
 *   faders                       volume do principal, volume do layer, reverb do principal, reverb do layer
 *   KNOB BANK                    banco A/B dos knobs K1-K4; tambem escolhe de quem e a oitava (OCTAVE -/+)
 *   < > juntos por 3 s           o timbre volta ao padrao de fabrica
 *   NOTE REPEAT                  repete as notas seguras no andamento do ARP (o Leslie: K4, ou a roda de modulacao no alto)
 *   PATCH                        timbres internos <-> controlador MIDI (pads = notas no canal 10, botoes e faders = CC)
 *   SCALE / CHORD                a escala / o acorde de um dedo: um toque liga e abre os ajustes, outro sai (fica ligado), segurar 1,5 s desliga
 *   ARP                          o arpejador, do mesmo jeito (e o NOTE REPEAT)
 *   GLOBE                        abre e fecha os ajustes: K1 a K8 mudam os canais, o pedal e o toque
 *   KNOB BANK + FADER BANK       no controlador: o banco dos pads (1 a 16 ou 17 a 32)
 *   pads com sample (site, banco 2)  o de cima toca o som sem mexer nas teclas; o de baixo para. Segurar o de cima: K1 volume, K2 reverb
 *   FX                           panico: corta o som e manda soltar tudo nos 16 canais
 * O MIDI sai por USB e pela saida MIDI OUT (TRS). */
#include "fastmath.h"
#include "dsp/palco.h"
#include "tela_arte.h"
#include "banco_padrao.h"

/* O mesmo firmware no FM-1, como MODULO DE SOM: as notas chegam pela entrada MIDI IN (TRS) ou pelo USB, de outro
 * teclado; o FM-1 nao toca pelas proprias teclas e nao tem modo controlador.
 *   teclas brancas 1-16          um timbre em cada uma. Uma sozinha: so ele (o layer sai); outra junto com a do timbre: o layer.
 *                                Segurar a do timbre 3 s: salva os ajustes dele (e nao mexe no layer)
 *   teclas pretas                segurar a primeira 1 s abre a tela do Bluetooth; a segunda, a do pendrive; as outras, sem funcao
 *   K1-K4                        3 paginas (SELECT ou EDIT): TIMBRE cutoff, ataque, release, efeito (do timbre ou do layer: SEL)
 *                                MISTURA volume e reverb do timbre e do layer; EQ grave, medio, agudo
 *   ARP  SEQ  PLAY  REC          arpejador, repetir notas, escala e acorde: um toque liga e abre os ajustes, outro sai, segurar 1,5 s desliga
 *                                (PLAY seguro + uma nota do outro teclado: a tonica)
 *   GLO                          os ajustes: canal MIDI que ele ouve, velocity, tom e sala do reverb; tambem a carga do processador
 *   PRESET / ALGORITHM           o timbre / o layer, um a um        MASTER  o volume geral
 *   OCTAVE -/+  a oitava do timbre (ou do layer, SEL)   LFO  Leslie   HOME  segura as notas   FX  panico
 *   SAVE 3 s  salva os ajustes do timbre   ENV 3 s  o timbre volta ao de fabrica
 * As notas que chegam entram em "dedos" (plat_keybed, aqui embaixo) e dai seguem o caminho das teclas do SMK-37. */
#if defined(BOARD_SMK37) && BOARD_SMK37
#define STAGE_SMK 1
#define fm_hold 0u
#define K_NOTA(k) (48 + (int)(k))
#else
#define STAGE_SMK 0
#define SMK_NKEYBED 32                       /* os dedos: as notas do outro teclado que estao seguras */
#define K_NOTA(k) ((int)dedo_n[k])
enum { SB_KNOB_BANK, SB_FADER_BANK, SB_LEFT, SB_RIGHT, NSB };
enum { SMK_PADS_OWN = 2 };
static uint8_t dedo_n[SMK_NKEYBED], dedo_v[SMK_NKEYBED];   /* so o audio mexe: a nota e a forca de cada dedo */
static uint32_t dedo_ag, dedo_hit;           /* os seguros; os que tocaram desde a ultima leitura */
static uint64_t plat_keybed(void) { return dedo_ag; }
static uint64_t plat_keybed_hits(void) { uint32_t h = dedo_hit; dedo_hit = 0; return h; }
static int plat_keybed_vel(int k) { return dedo_v[k]; }
static int plat_battery_raw(void) { return 0; }
static uint32_t plat_smk_buttons(void) { return 0u; }
static void plat_smk_leds(uint32_t lit) { (void)lit; }
static int32_t plat_k5(int on) { (void)on; return 0; }
static void plat_smk_pads(int layout) { (void)layout; }
static uint32_t plat_pad_hits(void) { return 0u; }
static uint32_t plat_pads_held(void) { return 0u; }
static int plat_fader(int i) { (void)i; return -1; }
static int plat_wheels(int32_t *pitch, int32_t *modw) { (void)pitch; (void)modw; return 0; }
static int plat_pedal_raw(void) { return -1; }
static void plat_pad_rgb(int pad, uint8_t r, uint8_t g, uint8_t b) { (void)pad; (void)r; (void)g; (void)b; }
static void plat_pad_lights(int app) { (void)app; }
static volatile uint32_t fm_hold;            /* o botao ARP segura as notas, como um pedal */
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
#define NB1 8                                /* os timbres do banco 1; os do banco 2 ficam no fim dos ajustes (S8) */
#define SET_MAGIC 0x41434C50u                /* "PLCA" */
typedef struct {
    uint32_t magic;
    uint8_t main, layer;                     /* pad do timbre; layer S_OFF: desligada */
    uint8_t lmain, llayer, reverb, curve;
    int8_t octave, loct;
    uint8_t ctrl, fast;                      /* ctrl: modo controlador */
    uint8_t tone[NB1], fx[NB1];
    uint8_t reverb2, release;                /* reverb2: o do layer; release: o do piano (25 = natural) */
    int8_t moct, transp;                     /* transp: o tom, em semitons (SMK-37: K8 no GLOBE; FM-1: K3 no GLO) */
    uint8_t rsize, master;                   /* rsize: o tamanho do reverb (K6), 50 = o padrao; master: o volume geral (K1) */
    /* o que foi guardado para cada timbre (segurar o pad dele 3 s): volume, reverb, release, oitava, cutoff e efeito;
     * has: quais tem. Sem isso, o timbre volta ao padrao de fabrica cada vez que e escolhido */
    uint8_t has, s_lvl[NB1], s_rev[NB1], s_rel[NB1], s_tone[NB1], s_fx[NB1];
    int8_t s_oct[NB1];
    uint8_t cur_fab;                         /* 1: estes ajustes ja passaram pelo toque de fabrica novo (CUR_FAB); 2 (SMK-37): e pelo tom zerado (TOM_FAB) */
    uint8_t km_lo, km_hi;                    /* os canais das teclas (bit c: canal c + 1); 0: so o canal 1 */
    /* moct: a oitava so do timbre principal (octave: a das teclas, no controlador) */
    /* da 1.1: ataque e release de cada timbre (K2 e K3, nos dois bancos de knobs) e o ataque guardado (s_rel ja existia);
     * release (o campo antigo, so do piano) fica sem uso */
    uint8_t atk[NB1], rel[NB1], s_atk[NB1];
    /* o pedal (GLOBE + K7 ou o site): 0 aprende o repouso ao ligar, 1 solto le alto, 2 solto le baixo, 3 expressao; ped_site: o que o
     * mapa do site pedia da ultima vez (um mapa novo com outro valor vale; mexer no teclado depois vale tambem) */
    uint8_t ped, ped_site, cur_site;         /* cur_site: o toque que o mapa do site pedia (como ped_site) */
    int8_t eq[3];                            /* o equalizador (banco B: K5 grave, K6 medio, K7 agudo), -12..12 dB */
    /* o canal de cada grupo no controlador, mexido no GLOBE (GC_*): 0 o do mapa do site, 1..16, 17 o das teclas; och_lo/hi: a
     * marca dos canais do mapa em que isso foi mexido (um mapa novo com outros canais vale, como ped_site) */
    uint8_t och[5], och_lo, och_hi;
    uint8_t esc_t, esc_k, ac_q, ac_n;        /* SCALE: a tonica e a escala; CHORD: o acorde e o tipo (ligado ou nao, comeca sempre desligado) */
    /* ARP: andamento (0: nunca mexido, vale o padrao), divisao, sentido, oitavas - 1, duracao da nota em %, segurar, swing (50: reto) */
    uint8_t ar_bpm, ar_div, ar_modo, ar_oct, ar_dur, ar_seg, ar_sw;
    uint8_t nr_div;                          /* NOTE REPEAT: a divisao + 1 (0: nunca mexida, 1/16) */
    /* o mesmo que tone, fx... la em cima, para os timbres do banco 2 dos pads */
    uint8_t has2, tone2[NB1], fx2[NB1], atk2[NB1], rel2[NB1], s_lvl2[NB1], s_rev2[NB1], s_rel2[NB1], s_tone2[NB1], s_fx2[NB1], s_atk2[NB1];
    int8_t s_oct2[NB1];
    uint8_t s_quem[NSLOT];                   /* de que timbre sao os ajustes guardados em cada pad (nome_marca); 0: gravado antes da 1.2.1 */
    /* a tela FX: os parametros de cada timbre (pk_x) e os guardados com ele; 0 = o do timbre, senao valor + 1 */
    uint8_t x[NSLOT][PK_NX], s_x[NSLOT][PK_NX], x_de[NSLOT];   /* x_de: a marca do conteudo do timbre (dados_marca); mudou: o site editou */
    /* os presets do controlador: o de agora e, de cada um, a oitava, os canais dos grupos, a marca do mapa e os canais das
     * teclas (cp_tem, bit i: ja foi usado). Guardados sozinhos, como o resto */
    uint8_t cpre, cp_tem;
    struct { int8_t oct; uint8_t och[5], och_lo, och_hi, km_lo, km_hi; } cp[8];
    /* com um teclado na porta USB: junto = 1: os dois tocam o mesmo som; 0: cada um com o seu timbre e o seu layer. O teclado da
     * vez (lado: 0 as teclas daqui, 1 o USB) usa main, layer, lmain... la em cima, e o outro espera em u (lado_troca); u_ok: ja
     * foi escolhido */
    uint8_t junto, lado, u_ok, u[8];
    /* SMK-37: 1 = o Program Change do outro teclado troca o timbre (1 a 16 = os pads). Mora no byte que sobrava no fim: o tamanho
     * gravado nao muda, e quem volta para uma versao de antes nao perde os ajustes */
    uint8_t pc_fora;
} settings_t;
enum { GC_PITCH, GC_MOD, GC_KNOB, GC_FADER, GC_PAD, NGC };
#define CH_TECLAS 17
#define SET_SEM_OCH ((__builtin_offsetof(settings_t, och) + 3u) & ~3u)   /* a 1.1 publicada em 21/12 */
#define SET_SEM_EQ ((__builtin_offsetof(settings_t, eq) + 3u) & ~3u)   /* os testes da 1.1 de antes do equalizador */
#define TOM_FAB (STAGE_SMK ? 2 : 1)          /* a marca de cur_fab dos ajustes de agora */
#define CUR_FAB (STAGE_SMK ? 2 : 1)          /* o toque de fabrica: PESADO no SMK-37, NORMAL no FM-1 */
#define SET_V10 __builtin_offsetof(settings_t, atk)   /* o tamanho dos ajustes gravados pela 1.0 */
static settings_t set;
#define ENXUTA __attribute__((minsize))     /* telas e botoes: vale mais o tamanho */
#define DOIS (STAGE_SMK && PK_NP > 2)
#if DOIS
static volatile uint8_t dois_on;            /* os dois teclados separados, agora */
#define LADO set.lado
#else
#define dois_on 0
#define LADO 0
#endif
/* a hora de agora para guardar como "desde quando": nunca 0 (que quer dizer parado) e nunca depois de plat_ms(), senao a conta
 * de quanto tempo passou daria a volta e o toque ja contaria como segurar */
static uint32_t desde_ja(void) { return (plat_ms() - 1u) | 1u; }
#define S8(f, s) (*((s) < NB1 ? &set.f[s] : &set.f##2[(s) - NB1]))   /* o ajuste f do timbre s (0..15) */
static int tem_salvo(int s) { return (s < NB1 ? set.has >> s : set.has2 >> (s - NB1)) & 1; }
static void poe_salvo(int s, int v)
{
    uint8_t *h = s < NB1 ? &set.has : &set.has2, b = (uint8_t)(1u << (s & 7));
    *h = (uint8_t)(v ? *h | b : *h & ~b);
}
#define NUSO NSLOT
static uint8_t set_dirty;
static uint32_t set_at;

#if STAGE_SMK
#define ROT_ABERTURA "ABERTURA"
#else
#define ROT_ABERTURA "EST\xC9" "REO"     /* no FM-1 os quatro nomes ficam lado a lado: ABERTURA encostava em RELEASE */
#endif
static const char *const FXN[7] = {"EFEITO", "CHORUS", "TREMOLO", "LESLIE", ROT_ABERTURA, "AMBIENTE", "SHIMMER"};
static const uint8_t FXD[7] = {50, 45, 35, 0, 50, 60, 60};   /* Leslie: comeca lento */
static const char *const CURVA[4] = {"LEVE", "NORMAL", "PESADO", "FIXO"};
/* modo controlador: o mapa vem do banco (montado no site); sem ele, estes valores. Botoes: K1..K8 (o K5 e o volume
 * geral do aparelho e nao manda MIDI). Pads: 0..7 em cima, 8..15 embaixo. */
typedef struct { uint8_t mode, num, ch, cor, v1, v2, clen; const uint8_t *cus; } cpad_t;
enum { CP_NOTE, CP_CC, CP_TOGGLE, CP_PC, CP_CUSTOM };
/* as cores dos pads (o site mostra as mesmas): 0 verde, vermelho, laranja, amarelo, azul, ciano, roxo, rosa, branco */
#define NCOR 9
static const uint8_t PK_CORES[NCOR][3] = {{10, 255, 70}, {255, 20, 10}, {255, 90, 0}, {255, 200, 0}, {10, 60, 255},
                                           {0, 220, 255}, {150, 30, 255}, {255, 40, 160}, {220, 255, 220}};
/* o mapa e lido direto do banco, sem copia (a RAM pequena esta no limite): "PKC3" (1.0, um banco so; o banco 2 fica no
 * padrao) ou "PKC4" (dois bancos, faixas min/max, valores dos pads e Custom). Sem mapa, o padrao abaixo. */
static const uint8_t *cmap;
static uint8_t cmap4;
static ENXUTA void ctl_load(void)
{
    cmap = pk_ctlde(set.cpre);
    cmap4 = cmap && cmap[3] == '4';
}
static void knob_of(int i, uint8_t *o)       /* i: 0..7 banco 1, 8..15 banco 2; o: CC, canal, min, max */
{
    static const uint8_t K[16] = {74, 71, 73, 72, 70, 75, 76, 77, 102, 103, 104, 105, 106, 107, 108, 109};
    const uint8_t *m = cmap, *p;
    int b = i >> 3, j = i & 7;
    o[0] = K[i], o[1] = 0, o[2] = 0, o[3] = 127;
    if (m && (b == 0 || cmap4)) {
        p = m + (b ? 196 : 4) + j * 2;
        o[0] = p[0] & 127, o[1] = p[1] & 15;
        if (cmap4)
            p = m + (b ? 212 : 172) + j * 2, o[2] = p[0] & 127, o[3] = p[1] & 127;
    }
}
static void fader_of(int i, uint8_t *o)      /* i: 0..3 banco 1, 4..7 banco 2 */
{
    static const uint8_t F[8] = {7, 11, 91, 93, 110, 111, 112, 113};
    const uint8_t *m = cmap, *p;
    int b = i >> 2, j = i & 3;
    o[0] = F[i], o[1] = 0, o[2] = 0, o[3] = 127;
    if (m && (b == 0 || cmap4)) {
        p = m + (b ? 228 : 20) + j * 2;
        o[0] = p[0] & 127, o[1] = p[1] & 15;
        if (cmap4)
            p = m + (b ? 236 : 188) + j * 2, o[2] = p[0] & 127, o[3] = p[1] & 127;
    }
}
static void pad_of(int i, cpad_t *p)         /* i: 0..15 banco 1, 16..31 banco 2 (0..7 em cima, 8..15 embaixo) */
{
    const uint8_t *m = cmap, *a, *x;
    int b = i >> 4, j = i & 15;
    p->mode = CP_NOTE, p->num = (uint8_t)((b ? 52 : 36) + (j < 8 ? j + 8 : j - 8)), p->ch = 9, p->cor = (uint8_t)(b ? 4 : 0);
    p->v1 = 0, p->v2 = 127, p->clen = 0, p->cus = 0;
    if (m && (b == 0 || cmap4)) {
        a = m + (b ? 244 : 28) + j * 4;
        x = m + (b ? 308 : 92) + j * 4;
        p->mode = a[0] <= (cmap4 ? CP_CUSTOM : CP_PC) ? a[0] : CP_NOTE;
        p->num = a[1] & 127, p->ch = a[2] & 15, p->cor = a[3] < NCOR ? a[3] : 0;
        if (p->mode == CP_PC)            /* MSB e LSB do banco: 255 = nao manda */
            p->v1 = x[0], p->v2 = x[1];
        else if (cmap4)
            p->v1 = x[0] & 127, p->v2 = x[1] & 127;
        if (p->mode == CP_CUSTOM)
            p->clen = x[2] <= 16u ? x[2] : 0, p->cus = m + 372 + i * 16;
    }
}
/* o canal de um grupo no mapa: 1..16 se todos usam o mesmo, CH_TECLAS, ou 0 se sao varios. *h: a marca de todos os canais */
static int ch_mapa(int g, uint32_t *h)
{
    int i, c, v = -1, n = g == GC_PAD ? 32 : g == GC_KNOB ? 16 : g == GC_FADER ? 8 : 1;
    uint8_t o[4];
    cpad_t p;
    for (i = 0; i < n; i++) {
        if (g == GC_PAD) {
            pad_of(i, &p);
            c = p.ch + 1;
        } else if (g == GC_KNOB || g == GC_FADER) {
            if (g == GC_KNOB)
                knob_of(i, o);
            else
                fader_of(i, o);
            c = o[1] + 1;
        } else {
            c = cmap4 && cmap[885 + g] < 16u ? cmap[885 + g] + 1 : CH_TECLAS;
        }
        if (h)
            *h = *h * 31u + (uint32_t)c;
        if (g == GC_PAD && p.mode == CP_CUSTOM)   /* os bytes do Custom ja trazem o canal */
            continue;
        v = v < 0 || v == c ? c : 0;
    }
    return v < 0 ? 0 : v;
}
static uint32_t ch_mask(int g, uint32_t ch, uint32_t km)   /* em que canais sai: ch e o do mapa (0..15) */
{
    int v = set.och[g];
    return v == CH_TECLAS ? km : 1u << (v ? (uint32_t)v - 1u : ch);
}
static int ctl_ped(void) { return cmap4 && cmap[884] <= 3u ? cmap[884] : 255; }   /* o pedal que o site pediu (255: nada) */
static int ctl_cur(void) { return cmap4 && cmap[888] <= 3u ? cmap[888] : 255; }   /* o toque que o site pediu */
/* as rodas no controlador: o canal do mapa (bit c) ou os das teclas; o CC do modulation */
static uint32_t roda_mask(int w, uint32_t km) { return set.ctrl && set.och[w] ? ch_mask(w, 0, km) : set.ctrl && cmap4 && cmap[885 + w] < 16u ? 1u << cmap[885 + w] : km; }
static uint32_t mod_cc(void) { return set.ctrl && cmap4 && cmap[887] < 128u ? cmap[887] : 1u; }
/* o pedal de expressao: CC (11), canal (o das teclas), min, max */
static void exp_of(uint8_t *o, uint32_t km, uint32_t *mask)
{
    o[0] = cmap4 && cmap[889] < 128u ? cmap[889] : 11u;
    o[1] = 0, o[2] = cmap4 ? cmap[891] & 127u : 0u, o[3] = cmap4 ? cmap[892] & 127u : 127u;
    *mask = cmap4 && cmap[890] < 16u ? 1u << cmap[890] : km;
}

static int first_slot(void)
{
    int i;
    for (i = 0; i < NUSO && !pk_slot(i); i++)
        ;
    return i < NUSO ? i : 0;
}
#define LMAIN_FAB 85
/* a marca do timbre que esta no pad s (1..255): se o site puser outro ali, os ajustes guardados do antigo nao valem para ele */
static uint8_t nome_marca(int s)
{
    const pkb_slot *S = pk_slot(s);
    uint32_t h = 2166136261u;
    int i;
    if (!S)
        return 0;
    for (i = 0; i < 12 && S->name[i]; i++)
        h = (h ^ (uint8_t)S->name[i]) * 16777619u;
    return (uint8_t)(1u + ((h ^ S->type) * 16777619u >> 8) % 255u);
}
/* o cutoff e o reverb de fabrica do timbre s: no banco 2 vem junto dele, no 1 vem no mapa */
static ENXUTA void fabrica(int s, int *t0, int *r0)
{
    const uint8_t *m = pk_ctlmap(), *q = pk_slot(s) ? (const uint8_t *)pk_slot(s)->sub : 0;
    int t = 255, r = 255;
    if (s >= NB1) {
        if (q)
            t = q[22] - 1, r = q[23] - 1;
    } else if (m) {
        t = m[156 + 2 * s], r = m[157 + 2 * s];
    }
    *t0 = t >= 0 && t <= 100 ? t : 50;
    *r0 = r >= 0 && r <= 100 ? r : 30;
}
/* a marca do que o timbre e por dentro (1..255; 0: pad vazio): o editor do site muda os dados e deixa o nome */
static uint8_t dados_marca(int s)
{
    const pkb_slot *q = pk_slot(s);
    const uint8_t *p;
    uint32_t h = 2166136261u, i, n;
    int t0, r0;
#if STAGE_SMK
    if (!q)
        q = s >= NB1 && !pk_pad(s) ? pk_pad(s + 8) : pk_pad(s);   /* um sample: o volume e o reverb mexidos no teclado valem ate o site mudar o som */
#endif
    if (!q)
        return 0;
    p = (const uint8_t *)pk_dados(s);
    n = q->len < 160u ? q->len : 160u;
    for (i = 0; i < n; i++)
        h = (h ^ p[i]) * 16777619u;
    fabrica(s, &t0, &r0);
    h = (h ^ q->fx) * 16777619u;
    h = (h ^ (uint32_t)t0) * 16777619u;
    h = (h ^ (uint32_t)r0) * 16777619u;
    return (uint8_t)(1u + (h >> 8) % 255u);
}
/* o timbre s entra como principal (part 0) ou camada (1): os seus ajustes guardados, ou os de fabrica */
static ENXUTA void slot_load(int s, int part)
{
    const pkb_slot *S = pk_slot(s);
    int h = tem_salvo(s), t0, r0;
    fabrica(s, &t0, &r0);
    S8(tone, s) = (uint8_t)(h ? S8(s_tone, s) : t0);
    S8(fx, s) = h ? S8(s_fx, s) : FXD[S && S->fx < 7 ? S->fx : 0];
    S8(atk, s) = h ? S8(s_atk, s) : 0;
    S8(rel, s) = h ? S8(s_rel, s) : 25;
#if STAGE_SMK
    for (t0 = 0; t0 < PK_NX; t0++)
        set.x[s][t0] = h ? set.s_x[s][t0] : 0;
#endif
    if (part == 0) {
        set.reverb = (uint8_t)(h ? S8(s_rev, s) : r0);
        set.moct = h ? S8(s_oct, s) : 0;
        set.lmain = (uint8_t)(h ? S8(s_lvl, s) : LMAIN_FAB);   /* sem nada salvo: o de fabrica, nao o do timbre anterior */
    } else if (part == 1) {
        set.reverb2 = (uint8_t)(h ? S8(s_rev, s) : r0);
    }
}
static void arp_padrao(void)
{
    set.ar_bpm = 120, set.ar_div = 1, set.ar_modo = set.ar_oct = set.ar_seg = 0, set.ar_dur = 60, set.ar_sw = 50;
}
static void ajustes_neutros(int i)           /* dos timbres i em diante */
{
    for (; i < NSLOT; i++)
        S8(tone, i) = 50, S8(fx, i) = FXD[pk_slot(i) && pk_slot(i)->fx < 7 ? pk_slot(i)->fx : 0], S8(rel, i) = 25;
}
static ENXUTA void settings_defaults(void)
{
    memset(&set, 0, sizeof set);
    set.magic = SET_MAGIC;
    set.main = (uint8_t)first_slot();
    set.layer = S_OFF;
    set.lmain = LMAIN_FAB;
    set.llayer = 60;
    set.reverb = 30;
    set.reverb2 = 30;
    set.release = 25;
    set.rsize = 50;
    set.master = 80;
    set.curve = CUR_FAB;
    set.cur_fab = TOM_FAB;
    set.ped_site = set.cur_site = 255;
    arp_padrao();
    ajustes_neutros(0);
    slot_load(set.main, 0);
}
#define NESC 14
#define NACO 6
#define NTIP 5
#define NDIV 6
#define NSEN 6
static ENXUTA int settings_ok(void)
{
    int i;
    if (set.magic != SET_MAGIC || set.main >= NUSO || (set.layer != S_OFF && set.layer >= NUSO) || !pk_slot(set.main) || (set.layer != S_OFF && !pk_slot(set.layer)) || set.layer == set.main ||
        set.lmain > 100 || set.llayer > 100 || set.reverb > 100 || set.reverb2 > 100 || set.release > 100 || set.curve > 3 || set.octave < -2 || set.octave > 2 ||
        set.loct < -2 || set.loct > 2 || set.moct < -2 || set.moct > 2 || set.transp < -12 || set.transp > 12 || set.rsize > 100 || set.master > 100 || set.ctrl > 1 || set.fast > 1 || set.ped > 3 ||
        set.nr_div > NDIV || set.ar_bpm < 40 || set.ar_bpm > 240 || set.ar_div >= NDIV || set.ar_modo >= NSEN || set.ar_oct > 3 || set.ar_dur < 10 || set.ar_dur > 100 || set.ar_seg > 1 || set.ar_sw < 50 || set.ar_sw > 75 ||
        set.esc_t > 11 || set.esc_k >= NESC || set.ac_q >= NACO || set.ac_n >= NTIP || set.och[0] > 17 || set.och[1] > 17 || set.och[2] > 17 || set.och[3] > 17 || set.och[4] > 16 ||
        set.eq[0] < -12 || set.eq[0] > 12 || set.eq[1] < -12 || set.eq[1] > 12 || set.eq[2] < -12 || set.eq[2] > 12)
        return 0;
    for (i = 0; i < NSLOT; i++)
        if (S8(tone, i) > 100 || S8(fx, i) > 100 || S8(atk, i) > 100 || S8(rel, i) > 100 || S8(s_atk, i) > 100 || S8(s_rel, i) > 100)
            return 0;
#if STAGE_SMK
    for (i = 0; i < NSLOT * PK_NX; i++)
        if (set.x[i / PK_NX][i % PK_NX] > 101 || set.s_x[i / PK_NX][i % PK_NX] > 101)
            return 0;
#endif
    return 1;
}
static uint8_t touch_tab[128];
static volatile float master_g = 0.80f;     /* o volume geral (K1), ja na curva dele; o botao MASTER do aparelho virou o efeito */
static uint8_t vol_fora = 100;               /* o knob de volume do outro teclado (CC 7): por cima dos volumes daqui; nao e guardado */
static ENXUTA void apply(void)
{
    static const float EXP[4] = {0.60f, 0.95f, 1.6f, 0.0f};
    int i;
    for (i = 0; i < 128; i++)
        touch_tab[i] = set.curve == 3 ? 100u : (uint8_t)clamp((int32_t)(1.0f + 126.0f * fm_powf((float)(i ? i : 1) / 127.0f, EXP[set.curve]) + 0.5f), 1, 127);
    for (i = 0; i < NSLOT; i++) {
        pk_tone(i, (float)S8(tone, i) * 0.01f);
        pk_fx(i, (float)S8(fx, i) * 0.01f);
        pk_atk(i, (float)S8(atk, i) * 0.01f);
        pk_rel(i, (float)S8(rel, i) * 0.01f);
    }
    pk_reverb2(2 * LADO, (float)set.reverb * 0.01f);
    pk_reverb2(2 * LADO + 1, (float)set.reverb2 * 0.01f);
    pk_revsize((float)set.rsize * 0.01f);
    pk_eq(0, set.eq[0]), pk_eq(1, set.eq[1]), pk_eq(2, set.eq[2]);
    {   /* o som entra 3 dB mais baixo no limitador (PRE, em palco.c) e a curva do volume geral devolve quase tudo no meio
         * do curso; no maximo continua 1,0. Com layer e os dois faders altos, as duas partes descem juntas ate 3 dB */
        float m = (float)set.master * 0.01f, a = (float)(set.lmain * set.lmain) * 1e-4f, b = (float)(set.llayer * set.llayer) * 1e-4f, s;
        master_g = m * m * (1.43f - 0.43f * m * m * m * m);
        s = set.layer != S_OFF ? a * a + b * b : 0.0f;
#if DOIS
        int o = 2 * !LADO;                   /* o outro teclado */
        float c = (float)(set.u[2] * set.u[2]) * 1e-4f, d = (float)(set.u[3] * set.u[3]) * 1e-4f;
        if (dois_on)
            s = a * a + (set.layer != S_OFF ? b * b : 0.0f) + c * c + (set.u[1] != S_OFF ? d * d : 0.0f);
#endif
        s = s > 1.0f ? fm_rsqrtf(s) : 1.0f;
        {
            float f = (float)(vol_fora * vol_fora) * 1e-4f;
#if DOIS
            if (dois_on && LADO == 0)
                c *= f, d *= f;
            else
#endif
                a *= f, b *= f;
        }
        pk_level(2 * LADO, a * s);
        pk_level(2 * LADO + 1, b * s);
#if DOIS
        pk_level(o, c * s);
        pk_level(o + 1, d * s);
        pk_reverb2(o, dois_on ? (float)set.u[4] * 0.01f : 0.0f);
        pk_reverb2(o + 1, dois_on ? (float)set.u[5] * 0.01f : 0.0f);
#endif
    }
}
static void changed(void)
{
    set_dirty = 1;
    set_at = plat_ms();
    apply();
}

#if DOIS
static ENXUTA void lado_troca(void)                 /* o teclado da vez e o que espera trocam de lugar */
{
    uint8_t *q[8] = {&set.main, &set.layer, &set.lmain, &set.llayer, &set.reverb, &set.reverb2, (uint8_t *)&set.moct, (uint8_t *)&set.loct}, t;
    int i;
    for (i = 0; i < 8; i++)
        t = *q[i], *q[i] = set.u[i], set.u[i] = t;
    set.lado ^= 1u;
}
#endif
/* --------------------------------------- do laco principal para o audio */
enum { EV_MAIN, EV_LAYER, EV_LOCT, EV_OFF, EV_MOCT, EV_PEN };   /* EV_PEN: o timbre do pendrive no lugar v (255: tira) */
#define EVQ 32u
static volatile uint32_t evq[EVQ], evq_w, evq_r;
static void ev_put(uint32_t type, uint32_t v)
{
    uint32_t w = evq_w;
    if (w - evq_r < EVQ) {
        evq[w % EVQ] = type << 24 | (uint32_t)LADO << 8 | (v & 0xFFu);   /* bit 8: de que teclado */
        evq_w = w + 1u;
    }
}

/* ------------------------------------------------- SCALE e CHORD (o SMK-37) */
#define ACO_MAX 6
static volatile uint8_t esc_on, ac_on;
static volatile uint32_t esc_held, esc_req;  /* SCALE seguro: as teclas SC C a SC B (a ultima oitava) escolhem a tonica */
static const uint16_t ESC_M[NESC] = {0xAB5, 0x5AD, 0x9AD, 0xAAD, 0x6AD, 0x5AB, 0xAD5, 0x6B5, 0x56B, 0x295, 0x4A9, 0x4E9, 0x555, 0xB6D};
static const char *const ESC_N[NESC] = {"MAIOR", "MENOR", "MENOR HARM.", "MENOR MEL.", "D\xD3RICA", "FR\xCDGIA", "L\xCD" "DIA", "MIXOL\xCD" "DIA",
                                         "L\xD3" "CRIA", "PENTA MAIOR", "PENTA MENOR", "BLUES", "TONS INTEIROS", "DIMINUTA"};
static const char *const TONICA[12] = {"C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"};
/* terca, quinta, setima, nona, 11a e 13a de cada acorde, em semitons */
static const uint8_t ACO_I[NACO][6] = {{4, 7, 11, 14, 18, 21}, {3, 7, 10, 14, 17, 21}, {4, 7, 10, 14, 17, 21},
                                        {3, 6, 9, 14, 17, 20}, {4, 8, 10, 14, 18, 21}, {5, 7, 10, 14, 17, 21}};
static const char *const ACO_N[NACO] = {"MAIOR", "MENOR", "DOMINANTE", "DIMINUTO", "AUMENTADO", "SUS4"};
static const char *const TIP_N[NTIP] = {"TR\xCD" "ADE", "S\xC9TIMA", "NONA", "11\xAA", "13\xAA"};
static int na_escala(int n) { return ESC_M[set.esc_k] >> ((n + 120 - set.esc_t) % 12) & 1; }
static int esc_puxa(int n)                   /* a nota de fora da escala desce para a vizinha */
{
    while (!na_escala(n))
        n--;
    return n;
}
static int esc_sete(void)                    /* a escala tem 7 notas: os acordes saem dela, em tercas */
{
    int i, c = 0;
    for (i = 0; i < 12; i++)
        c += ESC_M[set.esc_k] >> i & 1;
    return c == 7;
}
/* as notas que a tecla n (antes do TOM) toca; devolve quantas. No 13a a 11a fica de fora, como se toca no teclado */
static int notas_de(int n, uint8_t *o)
{
    int c = 0, j, i, m, x, sete = esc_on && esc_sete(), nt = ac_on ? 2 + (set.ac_n > 3 ? 3 : set.ac_n) : 0;
    if (esc_on)
        n = esc_puxa(n);
    o[c++] = (uint8_t)clamp(n + set.transp, 0, 127);
    for (j = 0; j < nt; j++) {
        i = set.ac_n == 4 && j == 4 ? 5 : j;
        if (sete) {
            for (m = n, x = 0; x < 2 * (i + 1); x += na_escala(m))
                m++;
        } else {
            m = n + ACO_I[set.ac_q][i];
            if (esc_on)
                m = esc_puxa(m);
        }
        m += set.transp;
        if (m > o[c - 1] && m < 128)         /* (duas notas do acorde podem cair na mesma da escala) */
            o[c++] = (uint8_t)m;
    }
    return c;
}

/* ----------------------------------------------------------------- audio */
static struct {
    uint8_t key_note[SMK_NKEYBED][ACO_MAX], key_n[SMK_NKEYBED];   /* as notas que cada tecla segura soltou: uma, ou o acorde */
    uint16_t key_mask[SMK_NKEYBED];          /* em que canais a nota de cada tecla saiu (o soltar vai para os mesmos) */
    uint32_t km, sus_mask;                   /* os canais na ultima leitura; os que receberam o pedal apertado */
    uint64_t held;
    uint32_t kb_note[4];
    int jack, midi_sus, sus, sus1;           /* sus1: o do layer (so difere com os dois teclados separados) */
    int rest, init, cand, n;
    int bend_sent, mod_sent;
    uint32_t gk;                             /* GLOBE + teclas: os canais que as teclas 1 a 16 estao escolhendo */
    int emin, emax, eavg, esent;             /* o pedal de expressao: a faixa que ele ja mostrou, a media e o ultimo valor (-1: nada) */
} au;
/* GLOBE seguro (a tela escreve, o audio le): as teclas nao tocam; as 16 primeiras escolhem os canais (glob_req, que a
 * tela aplica: bit 31 = tem pedido) */
static volatile uint32_t glob_held, glob_req, exp_new;   /* exp_new: o pedal de expressao mandou (a tela mostra) */
static float gain_now;

/* A saida MIDI OUT (TRS) do SMK-37: quem manda (o laco principal ou o audio) poe os bytes numa fila; o temporizador, a
 * 10 kHz, entrega um de cada vez a UART e nunca espera por ela (o modelo do SMKSYNTH, de Marcus Padrini, GPL-3.0). */
#define TRS_N 512u
#ifdef STAGE_TROCA_RAM
static uint8_t trs_q[TRS_N];
#else
static uint8_t trs_q[TRS_N] PLAT_POOL;      /* na area grande: a RAM pequena esta quase cheia */
#endif
static volatile uint32_t trs_w, trs_r;
static uint32_t trs_msgs, trs_last;          /* quantas mensagens entraram na fila e a ultima (o simulador confere) */
#ifdef APP_FAST
#include "hal/smk_uart_tx.h"
static uint8_t trs_busy;
void app_fast(void)
{
    if (trs_busy && !smk_uart1_tx_done())
        return;
    if (trs_r == trs_w) {
        trs_busy = 0;
        return;
    }
    smk_uart1_tx_put(trs_q[trs_r % TRS_N]);
    trs_r = trs_r + 1u;
    trs_busy = 1;
}
#endif
static void trs_msg(uint32_t st, uint32_t d1, uint32_t d2)
{
    uint32_t f = plat_lock(), w = trs_w;
    if (w - trs_r <= TRS_N - 3u) {           /* fila cheia (cabo lento demais para o que se pede): a mensagem se perde */
        trs_q[w++ % TRS_N] = (uint8_t)st;
        trs_q[w++ % TRS_N] = (uint8_t)(d1 & 127u);
        if ((st & 0xE0u) != 0xC0u)           /* Program Change tem um byte so */
            trs_q[w++ % TRS_N] = (uint8_t)(d2 & 127u);
#ifdef APP_FAST
        RING_PUBLISH();                      /* os bytes na memoria antes de o temporizador ver o indice novo */
#endif
        trs_w = w;
        trs_msgs++;
        trs_last = st << 16 | (d1 & 127u) << 8 | (d2 & 127u);
    }
#ifndef APP_FAST
    trs_r = trs_w;                           /* sem a UART (simulador): a fila esvazia na hora */
#endif
    plat_unlock(f);
}
/* o radio: no FM-1, quando pedido; no SMK-37, um pedido para o modo controlador e outro para o dos timbres */
#define BT_LIGADO (STAGE_SMK && !set.ctrl ? bt_tq : ble_quer)
#if defined(APP_LOOP) && defined(STAGE_BLE)
/* o Bluetooth MIDI do modo controlador (app/radio/ble_own.c, a pilha propria da fm1-base como no SMKSYNTH) */
int stage_ble_liga(int on);
void stage_ble_poll(void);
int stage_ble_estado(void);
int stage_ble_envia(uint32_t st, uint32_t d1, uint32_t d2);
/* recebe notas e procura teclados (no SMK-37, no modo dos timbres) */
int stage_ble_recebe(uint32_t *pkt);
int stage_ble_mudo(void);
void stage_ble_procura(int on);
int stage_ble_achado(int i, char *nome);
int stage_ble_conecta(int i);
void stage_ble_solta(void);
int stage_ble_aparelho(void);
int stage_ble_codigo(void);
#define BLE_ENVIA(st, d1, d2) stage_ble_envia(st, d1, d2)
#else
#define BLE_ENVIA(st, d1, d2) ((void)0)
#ifdef PLAT_HOST
static uint8_t ble_quer, bt_tq, ble_faz;            /* ble_faz: um aparelho de mentira conectado ("expect ble_conecta 1" / "ble_sai 0" no roteiro) */
static int stage_ble_estado(void) { return !BT_LIGADO ? 0 : ble_faz ? 2 : 1; }
/* dois teclados de mentira; as notas deles sao o "midi BLE" do roteiro */
static uint8_t ble_ap;
static uint32_t ble_ap_t;                    /* desde quando procura: um aparelho aparece com 1 s, o outro com 2 s */
static int stage_ble_recebe(uint32_t *pkt) { (void)pkt; return 0; }
static int stage_ble_mudo(void) { return 0; }
static void stage_ble_procura(int on) { if (ble_ap < 2) ble_ap = on ? 1 : 0, ble_ap_t = plat_ms(); }
static int stage_ble_achado(int i, char *nome)
{
    static const char *const N[2] = {"Stage 37", "Teclado BT"};
    int k = 0;
    if (!BT_LIGADO || i < 0 || i > 1 || plat_ms() - ble_ap_t < (i ? 2000u : 1000u))
        return 0;
    do nome[k] = N[i][k]; while (N[i][k++]);
    return 1;
}
static int stage_ble_conecta(int i) { (void)i; ble_ap = 4; return 0; }
static void stage_ble_solta(void) { ble_ap = 0; }
static int stage_ble_aparelho(void) { return BT_LIGADO ? ble_ap : (ble_ap = 0); }
static int stage_ble_codigo(void) { return -1; }
#else
static int stage_ble_estado(void) { return 0; }
#endif
#endif
/* o botao BT e a linha BLUETOOTH dos ajustes: so no firmware com Bluetooth (compila.py --ble) e no simulador */
#if defined(STAGE_BLE) || (defined(PLAT_HOST) && !defined(SIM_SEM_BT))
#define TEM_BLE 1
#else
#define TEM_BLE 0
#endif
#define BT_MOD (TEM_BLE && !STAGE_SMK)       /* o Bluetooth do FM-1: recebe (a segunda pagina do GLO) */
#define BT_SMK (TEM_BLE && STAGE_SMK)        /* o do SMK-37 nos timbres: um teclado sem fio (o botao BT abre a tela, ui.menu 5) */
#ifdef STAGE_BLE
static uint8_t ble_quer;                     /* o Bluetooth no modo controlador (segurar o botao BT). Comeca desligado a cada partida: se o radio
                                             * derrubar o teclado, ele volta sem radio (nada de reiniciar em roda) */
static uint8_t bt_tq;                        /* SMK-37: o mesmo no modo dos timbres, para um teclado sem fio */
#endif
static volatile uint8_t tecl_bt;             /* SMK-37: 1 um teclado (ou celular) conectado sem fio toca os timbres daqui; 2: saiu */
#if TEM_BLE
static uint8_t bt_on;                        /* 1: um celular, computador ou teclado esta conectado */
static uint8_t bt_sel;                       /* a linha escolhida na tela do Bluetooth */
static char bt_nome[21];                     /* o que esta conectado (ou tentando) */
static uint8_t bt_espera;                    /* 1: parou de procurar para um celular ou computador achar o FM-1 (os dois juntos nao dao) */
#endif
#if TEM_PENT && (defined(STAGE_PENDRIVE) || defined(PLAT_HOST))
static pk_pent pn_t PLAT_POOL;                       /* o timbre que toca do pendrive (pen_som.h) */
static void pn_inicio(void);
static int pn_do_pad(int k);
#endif
static volatile uint8_t tecl_usb;            /* um teclado MIDI ligado na porta USB (pen_toca.h): ele toca os timbres daqui. 2: saiu */
static void midi_ch(uint32_t st, uint32_t d1, uint32_t d2)
{
    if (!tecl_usb)                           /* (as teclas daqui nao tocam o som do teclado de la) */
        plat_midi_send((st >> 4) | st << 8 | d1 << 16 | d2 << 24, TO_USB);
    trs_msg(st, d1, d2);
    if (set.ctrl)
        BLE_ENVIA(st, d1, d2);
}
/* pad Custom: os bytes do mapa como estao (SysEx ou mensagens comuns). No USB vao em pacotes de 3 (o SysEx com CIN 4 e o
 * fim com 5, 6 ou 7); no MIDI OUT, um atras do outro */
static void midi_raw(const uint8_t *b, uint32_t n)
{
    uint32_t i = 0, f, w;
    while (i < n) {
        uint32_t s = b[i], x[3] = {0, 0, 0}, c = 0, cin;
        if (s == 0xF0u) {
            while (i < n) {
                c = 0, x[0] = x[1] = x[2] = 0;
                while (c < 3u && i < n)
                    if ((x[c++] = b[i++]) == 0xF7u)
                        break;
                cin = x[c - 1] == 0xF7u || i >= n ? 4u + c : 4u;
                plat_midi_send(cin | x[0] << 8 | x[1] << 16 | x[2] << 24, TO_USB);
                if (cin != 4u)
                    break;
            }
            continue;
        }
        c = s < 0x80u ? 1u : s < 0xF0u ? ((s & 0xE0u) == 0xC0u ? 2u : 3u) : s == 0xF2u ? 3u : s == 0xF1u || s == 0xF3u ? 2u : 1u;
        cin = s < 0x80u ? 0u : s < 0xF0u ? s >> 4 : c == 3u ? 3u : c == 2u ? 2u : s >= 0xF8u ? 15u : 5u;
        for (w = 0; w < c && i < n; w++)
            x[w] = b[i++];
        if (cin) {
            plat_midi_send(cin | x[0] << 8 | x[1] << 16 | x[2] << 24, TO_USB);
            if (x[0] >= 0x80u && x[0] < 0xF0u)
                BLE_ENVIA(x[0], x[1], x[2]);
        }
    }
    f = plat_lock(), w = trs_w;
    if (w - trs_r <= TRS_N - n) {
        for (i = 0; i < n; i++)
            trs_q[w++ % TRS_N] = b[i];
#ifdef APP_FAST
        RING_PUBLISH();
#endif
        trs_w = w;
        trs_msgs++;
    }
#ifndef APP_FAST
    trs_r = trs_w;
#endif
    plat_unlock(f);
}
/* os canais das teclas, das rodas e do pedal (bit c: canal c + 1): um, ou varios empilhados pelos pads de canal */
static volatile uint32_t kmask = 1u;
static uint32_t kmask_get(void)
{
    uint32_t m = (uint32_t)set.km_lo | (uint32_t)set.km_hi << 8;
    return m ? m : 1u;
}
static void midi_many(uint32_t mask, uint32_t st, uint32_t d1, uint32_t d2)   /* a mesma mensagem em cada canal de mask */
{
    uint32_t c;
    if (!STAGE_SMK)                          /* o FM-1 e um modulo: nao manda MIDI */
        return;
    for (c = 0; c < 16u; c++)
        if (mask >> c & 1u)
            midi_ch(st | c, d1, d2);
}
static uint32_t outra_tecla(uint32_t k, uint32_t nt)   /* os canais em que outra tecla segura a nota nt (0: nenhuma) */
{
    uint32_t j, m = 0;
    int i;
    for (j = 0; j < SMK_NKEYBED; j++)
        for (i = 0; j != k && au.key_mask[j] && i < au.key_n[j]; i++)
            if (au.key_note[j][i] == nt)
                m |= au.key_mask[j];
    return m;
}
static void tecla_solta(uint32_t k)          /* solta as notas da tecla k, menos as que outra tecla ainda segura */
{
    uint32_t m = au.key_mask[k], nt, x;
    int i;
    for (i = 0; m && i < au.key_n[k]; i++) {
        nt = au.key_note[k][i];
        x = outra_tecla(k, nt);
        if (!x) {
            au.kb_note[nt >> 5] &= ~(1u << (nt & 31u));
            pk_note_off((int)nt);
        }
        midi_many(m & ~x, 0x80u, nt, 0u);
    }
    au.key_mask[k] = 0;
}
/* ARP: as teclas seguras entram numa lista e o arpejador toca as notas delas (ja com a escala e o acorde), uma por passo.
 * O tempo e contado em amostras: acc soma amostras x andamento x passos por batida e um passo e completo em 44100 x 60. As
 * notas saem da tecla a cada passo: mudar a escala, o acorde ou o tom com o SEGURAR ligado vale na hora. */
#define ARP_JUNTA 882                        /* 20 ms antes do primeiro passo: as teclas de um acorde entram juntas */
#define ARP_VOZES 16
#define ARP_PASSO 2646000u
static volatile uint8_t ar_on, nr_on;        /* ARP e NOTE REPEAT: um ou outro. O NOTE REPEAT e o arpejador no ACORDE, sem oitavas nem SEGURAR */
static int nr_d(void) { return set.nr_div ? set.nr_div - 1 : 3; }
static const uint8_t DIV_P[NDIV] = {1, 2, 3, 4, 6, 8};
static struct {
    uint8_t k[SMK_NKEYBED], v[SMK_NKEYBED], n;   /* as teclas, na ordem em que foram tocadas, e a forca delas */
    uint8_t on, nn, nt[ARP_VOZES], ult;          /* as notas que estao soando */
    uint16_t mask;                           /* em que canais elas sairam */
    int32_t espera;
    uint32_t am, acc, passo, rnd;            /* am: amostras desde a ultima leitura */
#ifdef PLAT_HOST
    uint8_t log[64];
    uint32_t am_log[64], rel;
#endif
} arp;
static void arp_cala(void)
{
    int i;
    for (i = 0; i < arp.nn; i++) {
        uint32_t nt = arp.nt[i];
        au.kb_note[nt >> 5] &= ~(1u << (nt & 31u));
        pk_note_off((int)nt);
        midi_many(arp.mask, 0x80u, nt, 0u);
    }
    arp.nn = 0;
}
static void arp_limpa(void) { arp_cala(), arp.n = 0; }
static void arp_poe(uint32_t k)
{
    int i;
    if (!arp.n)
        arp.passo = arp.acc = 0, arp.espera = ARP_JUNTA;
    for (i = 0; i < arp.n && arp.k[i] != k; i++)
        ;
    if (i == arp.n)
        arp.n++;
    arp.k[i] = (uint8_t)k;
    arp.v[i] = touch_tab[plat_keybed_vel((int)k) & 127];
}
static void arp_troca(void)                  /* ligou: as teclas que ja soam passam para ele; desligou: para tudo */
{
    uint32_t k, on = nr_on ? 2u : ar_on ? 1u : 0u;
    if (arp.on == on)
        return;
    if (arp.on && on) {                      /* de um para o outro: as teclas ficam */
        arp.on = (uint8_t)on;
        arp_cala();
        arp.passo = arp.acc = 0, arp.espera = 1;
        return;
    }
    arp.on = (uint8_t)on;
    arp_limpa();
    for (k = 0; arp.on && k < SMK_NKEYBED; k++)
        if (au.key_mask[k])
            tecla_solta(k), arp_poe(k);
}
static void arp_toca(uint32_t km, int snd)   /* um passo */
{
    uint8_t nt[48], vl[48], t[ACO_MAX];
    int c = 0, i, j, h, m, tot, per, a = 0, b, modo = arp.on == 2 ? 5 : set.ar_modo, no = arp.on == 2 ? 1 : set.ar_oct + 1;
    for (i = 0; i < arp.n; i++) {
        m = notas_de(K_NOTA(arp.k[i]) + (snd ? 0 : 12 * set.octave), t);
        for (j = 0; j < m; j++) {
            for (h = 0; h < c && nt[h] != t[j]; h++)
                ;
            if (h < c || c == 48)
                continue;
            for (h = c++; modo != 4 && h && nt[h - 1] > t[j]; h--)   /* em ordem de altura (menos no ORDEM) */
                nt[h] = nt[h - 1], vl[h] = vl[h - 1];
            nt[h] = t[j], vl[h] = arp.v[i];
        }
    }
    arp_cala();
    if (!c)
        return;
    tot = c * no;
    switch (modo) {
    case 1: a = tot - 1 - (int)(arp.passo % (uint32_t)tot); break;
    case 2:                                  /* sobe e desce, sem repetir as pontas */
        per = tot > 1 ? 2 * tot - 2 : 1;
        a = (int)(arp.passo % (uint32_t)per);
        a = a < tot ? a : per - a;
        break;
    case 3:
        arp.rnd = arp.rnd * 1664525u + 1013904223u;
        a = (int)((arp.rnd >> 16) % (uint32_t)tot);
        if (a == arp.ult && tot > 1)         /* nunca a mesma duas vezes seguidas */
            a = (a + 1) % tot;
        arp.ult = (uint8_t)a;
        break;
    case 5: a = (int)(arp.passo % (uint32_t)no) * c; break;
    default: a = (int)(arp.passo % (uint32_t)tot);
    }
    b = modo == 5 ? a + (c > ARP_VOZES ? ARP_VOZES : c) : a + 1;
    arp.mask = (uint16_t)km;
    for (; a < b; a++) {
        m = nt[a % c] + 12 * (a / c);
        while (m > 127)
            m -= 12;
        for (h = 0; h < arp.nn && arp.nt[h] != m; h++)
            ;
        if (h < arp.nn)
            continue;
        arp.nt[arp.nn++] = (uint8_t)m;
        if (snd)
            pk_note_on(m, vl[a % c]);
        midi_many(km, 0x90u, (uint32_t)m, vl[a % c]);
        au.kb_note[m >> 5] |= 1u << (m & 31);
    }
#ifdef PLAT_HOST
    if (arp.passo < 64u)
        arp.log[arp.passo] = arp.nt[0], arp.am_log[arp.passo] = arp.rel;
#endif
}
static void arp_anda(uint64_t now, uint32_t km, int snd)   /* depois de ler as teclas */
{
    uint32_t am = arp.am, dur = ARP_PASSO, i, j;
    int div = arp.on == 2 ? nr_d() : set.ar_div;
    arp.am = 0;
#ifdef PLAT_HOST
    arp.rel += am;
#endif
    if (!arp.on)
        return;
    for (i = j = 0; i < arp.n; i++)          /* sem o SEGURAR, a tecla solta sai da lista */
        if ((set.ar_seg && arp.on == 1) || (now >> arp.k[i] & 1u))
            arp.k[j] = arp.k[i], arp.v[j++] = arp.v[i];
    arp.n = (uint8_t)j;
    if (!arp.n) {
        arp_cala();
        return;
    }
    if (arp.espera > 0) {
        if ((arp.espera -= (int32_t)am) <= 0)
            arp_toca(km, snd);
        return;
    }
    if (div == 1 || div == 3 || div == 5)   /* swing: o passo par mais longo (nas tercinas e no 1/4, reto) */
        dur = ARP_PASSO / 50u * (arp.passo & 1u ? 100u - set.ar_sw : set.ar_sw);
    arp.acc += am * set.ar_bpm * DIV_P[div];
    if (arp.nn && set.ar_dur < 100 && arp.acc >= dur / 100u * set.ar_dur)
        arp_cala();
    if (arp.acc >= dur) {
        arp.acc -= dur;
        arp.passo++;
        arp_toca(km, snd);
    }
}
static void keybed_poll(void)
{
    uint64_t hits = plat_keybed_hits(), now = plat_keybed(), off = au.held & ~now;
    uint32_t k;
    int32_t pw, mw;
    int snd = !set.ctrl;
    uint32_t km = kmask;
#if !STAGE_SMK
    pk_leslie(set.fast || au.mod_sent > 76); /* FM-1: o Leslie pelo LFO ou pela roda do outro teclado */
#endif
    if (km != au.km) {                       /* os canais mudaram: os que sairam voltam ao repouso, os que entraram recebem as rodas e o pedal de agora */
        uint32_t out = au.km & ~km, in = km & ~au.km;
        if (au.bend_sent && roda_mask(0, km) == km) {
            uint32_t o = (uint32_t)clamp(8192 + au.bend_sent * 8191 / 124, 0, 16383);
            midi_many(out, 0xE0u, 0u, 64u);
            midi_many(in, 0xE0u, o & 127u, o >> 7);
        }
        if (au.mod_sent && roda_mask(1, km) == km) {
            midi_many(out, 0xB0u, mod_cc(), 0u);
            midi_many(in, 0xB0u, mod_cc(), (uint32_t)au.mod_sent);
        }
        if (au.sus) {
            midi_many(in, 0xB0u, 64u, 127u);
            au.sus_mask |= in;
        }
        au.km = km;
    }
    arp_troca();
    if (arp.on == 1 && set.ar_seg && !au.held && hits && !glob_held && !esc_held)
        arp_limpa();                         /* SEGURAR: tocar de novo, com tudo solto, comeca outro */
    for (k = 0; (hits | off) && k < SMK_NKEYBED; k++) {
        uint64_t b = (uint64_t)1u << k;
        if ((off & b) || ((hits & b) && (au.held & b)))
            tecla_solta(k);
        if ((hits & b) && glob_held) {       /* GLOBE + tecla: um canal; com outra das 16 segura, soma */
            if (k < 16u) {
                au.gk = (now & 0xFFFFu & ~(uint32_t)b) ? au.gk | 1u << k : 1u << k;
                glob_req = au.gk | 1u << 31;
            }
        } else if ((hits & b) && esc_held && (!STAGE_SMK || (k >= 24u && k < 36u))) {
            esc_req = (STAGE_SMK ? k - 24u : (uint32_t)K_NOTA(k) % 12u) | 1u << 31;
        } else if ((hits & b) && arp.on) {
            arp_poe(k);
        } else if (hits & b) {
            uint32_t v = touch_tab[plat_keybed_vel((int)k) & 127], nt, x;
            int i;
            au.key_n[k] = (uint8_t)notas_de(K_NOTA(k) + (snd ? 0 : 12 * set.octave), au.key_note[k]);   /* nos timbres a oitava e de cada camada */
            for (i = 0; i < au.key_n[k]; i++) {
                nt = au.key_note[k][i];
                x = outra_tecla(k, nt);      /* ja soa por outra tecla: toca de novo */
                if (snd)
                    pk_note_on((int)nt, (int)v);
                midi_many(km & x, 0x80u, nt, 0u);
                midi_many(km, 0x90u, nt, v);
                au.kb_note[nt >> 5] |= 1u << (nt & 31u);
            }
            au.key_mask[k] = (uint16_t)km;
            if (!(now & b))
                tecla_solta(k);
        }
    }
    au.held = now;
    arp_anda(now, km, snd);
    if (plat_wheels(&pw, &mw)) {
        int32_t b = pw < -3 ? pw + 3 : pw > 3 ? pw - 3 : 0, m = mw < 8 ? 0 : mw > 127 ? 127 : mw;
        for (int k = 0; k < (pk_separado() ? 1 : 2); k++) {   /* so a roda que mexeu: a outra pode ser a do teclado de la */
            if (b != au.bend_sent)
                pk_bend2(k, (float)b * (2.0f / 124.0f));
            if (m != au.mod_sent)
                pk_mod2(k, m ? (float)(m - 8) * (1.0f / 119.0f) : 0.0f);
        }
        pk_leslie(set.fast || m > 76);
        if (b != au.bend_sent) {
            uint32_t o = (uint32_t)clamp(8192 + b * 8191 / 124, 0, 16383);
            au.bend_sent = b;
            midi_many(roda_mask(0, km), 0xE0u, o & 127u, o >> 7);
        }
        if (m != au.mod_sent) {
            au.mod_sent = m;
            midi_many(roda_mask(1, km), 0xB0u, mod_cc(), (uint32_t)m);
        }
    }
    {                                        /* o pedal: o repouso e aprendido quando a leitura para quieta numa ponta */
        int raw = plat_pedal_raw(), d;
        if (set.ped == 3) {                  /* expressao: a faixa e aprendida pisando ate o fim nos dois lados */
            au.jack = 0;
            if (raw >= 0) {
                au.eavg = au.eavg < 0 ? raw << 2 : (au.eavg * 3 + (raw << 2)) >> 2;
                raw = au.eavg >> 2;
                if (au.emin < 0)
                    au.emin = au.emax = raw;
                au.emin = raw < au.emin ? raw : au.emin;
                au.emax = raw > au.emax ? raw : au.emax;
                if (au.emax - au.emin >= 160) {   /* ja andou o bastante: manda */
                    uint8_t o[4];
                    uint32_t m;
                    int dz = (au.emax - au.emin) >> 5;    /* uma folga em cada ponta: o fim do curso chega a 0 e a 127 */
                    int q = clamp((raw - au.emin - dz) * 127 / (au.emax - au.emin - 2 * dz), 0, 127);
                    exp_of(o, km, &m);
                    q = o[2] + ((int)o[3] - o[2]) * q / 127;
                    if (au.esent < 0 || q - au.esent >= 2 || au.esent - q >= 2 || ((q == o[2] || q == o[3]) && q != au.esent)) {
                        au.esent = q;
                        midi_many(m, 0xB0u, o[0], (uint32_t)q);
                        exp_new = 1;
                    }
                }
            }
            raw = -1;
        } else if (set.ped)                  /* escolhido (GLOBE + K7 ou o site): o repouso e fixo */
            au.rest = set.ped == 1 ? 1023 : 0, au.init = 1;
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
static volatile uint32_t pc_req;             /* Program Change do outro teclado: o timbre + 1 (a tela troca) */
#if !STAGE_SMK
static void dedo_toca(uint32_t n, uint32_t v)
{
    uint32_t k, a, usa = 0;
    for (k = 0; k < SMK_NKEYBED && !((dedo_ag >> k & 1u) && dedo_n[k] == n); k++)
        ;
    if (k == SMK_NKEYBED) {                  /* um dedo livre; os que o arpejador guarda (SEGURAR) por ultimo */
        for (a = 0; a < arp.n; a++)
            usa |= 1u << arp.k[a];
        a = dedo_ag | dedo_hit;
        if (!~(a | usa))
            usa = 0;
        for (k = 0; k < SMK_NKEYBED && ((a | usa) >> k & 1u); k++)
            ;
        if (k == SMK_NKEYBED)
            return;
    }
    dedo_n[k] = (uint8_t)n, dedo_v[k] = (uint8_t)v;
    dedo_ag |= 1u << k, dedo_hit |= 1u << k;
}
static void dedo_solta(uint32_t n)
{
    uint32_t k;
    for (k = 0; k < SMK_NKEYBED; k++)
        if (dedo_n[k] == n)
            dedo_ag &= ~(1u << k);
}
#endif
#if STAGE_SMK
static void rodas_daqui(void)                /* pitch e modulacao: as posicoes de agora, nos dois timbres */
{
    pk_bend((float)au.bend_sent * (2.0f / 124.0f));
    pk_mod(au.mod_sent > 8 ? (float)(au.mod_sent - 8) * (1.0f / 119.0f) : 0.0f);
}
#endif
/* os knobs do outro teclado (USB, Bluetooth ou MIDI IN): volume, cutoff, ataque, release e reverb. O audio anota aqui (valor + 1)
 * e o laco da tela aplica (fora_ajusta). So vale o knob que se mexe: dois valores diferentes seguidos, no mesmo canal. Ao trocar de
 * timbre ou ao ligar, muito teclado manda esses numeros sozinho, um de cada, e isso nao pode mudar o som daqui */
#define NFORA 5
#define FORA_VOLTA 255u                      /* o outro teclado saiu: o volume dele volta ao cheio */
static volatile uint8_t de_fora[NFORA];
static struct { uint32_t t; uint8_t v, ch, vivo; } fora_k[NFORA];
static void fora_esquece(void)
{
    int i;
    for (i = 0; i < NFORA; i++)
        fora_k[i].ch = fora_k[i].vivo = 0;
}
static void fora_cc(uint32_t ch, uint32_t cc, uint32_t v)
{
    static const uint8_t N[NFORA] = {7, 74, 73, 72, 91};
    uint32_t now = plat_ms();
    int i;
    if (cc == 0u || cc == 32u || cc == 121u)
        fora_esquece();                      /* banco de timbres ou "volta ao padrao": o que vier junto nao e a mao de ninguem */
    for (i = 0; i < NFORA; i++)
        if (N[i] == cc) {
            if (fora_k[i].ch != ch + 1u || now - fora_k[i].t > (fora_k[i].vivo ? 10000u : 1500u))
                fora_k[i].vivo = 0;
            else if (v != fora_k[i].v)
                fora_k[i].vivo = 1, de_fora[i] = (uint8_t)(v + 1u);
            fora_k[i].ch = (uint8_t)(ch + 1u), fora_k[i].v = (uint8_t)v, fora_k[i].t = now;
        }
}
static void midi_poll(void)
{
    uint32_t pkt;
    int port;
#if STAGE_SMK
    static int era_tom, era_sep;
    int sep;
    pk_separa(dois_on);
    sep = pk_separado();
    if (era_sep && !sep)                     /* juntou: as rodas daqui voltam a valer para os dois timbres */
        rodas_daqui();
    era_sep = sep;
    if (era_tom != set.transp)               /* mudou o tom: as notas do teclado de la soltam no tom em que tocaram */
        pk_solta_tudo(1), era_tom = set.transp;
#endif
    if (tecl_bt == 2u) {                     /* o teclado sem fio saiu */
        tecl_bt = 0;
        pk_solta_tudo(1);
        au.midi_sus = 0;
        fora_esquece(), de_fora[0] = FORA_VOLTA;
#if STAGE_SMK
        rodas_daqui();
#endif
    }
    if (tecl_usb == 2u) {                    /* o teclado de la saiu (ou o cabo falhou): nada fica preso */
#if STAGE_SMK
        pk_solta_tudo(1);
        rodas_daqui();
#else
        dedo_ag = dedo_hit = 0, arp_limpa(), pk_all_off();
#endif
        au.midi_sus = 0;
        fora_esquece(), de_fora[0] = FORA_VOLTA;
        tecl_usb = 0;
    }
#if TEM_BLE
    while (plat_midi_in(&pkt, &port) || (port = PORT_BLE, stage_ble_recebe(&pkt))) {
#else
    while (plat_midi_in(&pkt, &port)) {
#endif
        uint32_t st = (pkt >> 8) & 0xF0u, d1 = (pkt >> 16) & 0x7Fu, d2 = (pkt >> 24) & 0x7Fu;
        int fora = port == PORT_USB ? tecl_usb : STAGE_SMK && port == PORT_BLE;   /* veio de outro teclado, e nao do computador */
        if (fora && (pkt >> 8 & 15u) == 9u && set.och[0] != 10u)
            continue;                        /* a bateria dos ritmos do teclado de la (canal 10) */
#if !STAGE_SMK
        if (st < 0x80u || st == 0xF0u || (set.och[0] && ((pkt >> 8) & 15u) + 1u != set.och[0]))
            continue;                        /* so o canal escolhido no GLO (0: todos) */
        if (st == 0x90u || st == 0x80u) {
            if (st == 0x90u && d2)
                dedo_toca(d1, d2);
            else
                dedo_solta(d1);
            continue;
        }
        if (st == 0xC0u)
            pc_req = d1 + 1u;
        if (st == 0xB0u && (d1 == 120u || d1 == 123u))
            dedo_ag = dedo_hit = 0, arp_limpa();
#endif
        if (set.ctrl)
            continue;                        /* no modo controlador o som interno fica calado */
        if (!STAGE_SMK || fora) {
            if (st == 0xC0u) {
                fora_esquece();
                if (STAGE_SMK && set.pc_fora == 1u)
                    pc_req = d1 + 1u;        /* (no FM-1 quem anota e a parte dele, mais acima) */
            } else if (st == 0xB0u)
                fora_cc(pkt >> 8 & 15u, d1, d2);
        }
        if (!fora && (st == 0x90u || st == 0x80u) && (au.kb_note[d1 >> 5] >> (d1 & 31u) & 1u))
            continue;                        /* eco do computador */
#if STAGE_SMK
        if (fora) {                          /* o teclado de la: no mesmo tom daqui, com a forca que ele manda (a curva e das teclas daqui) */
            int nt = (int)d1 + set.transp;
            float v;
            if (st == 0x90u && d2)
                pk_toca(1, nt, set.curve == 3 ? 100 : (int)d2);
            else if (st == 0x80u || st == 0x90u)
                pk_solta(1, nt);
            else if (st == 0xB0u && d1 == 64u)
                au.midi_sus = d2 >= 64u;
            else if (st == 0xB0u && (d1 == 120u || d1 == 123u))
                pk_solta_tudo(1);
            else if (st == 0xB0u && d1 == 1u) {
                v = (float)d2 / 127.0f;
                pk_mod2(1, v);
                if (!sep)
                    pk_mod2(0, v);
            } else if (st == 0xE0u) {
                v = (float)((int)(d1 | d2 << 7) - 8192) * (2.0f / 8192.0f);
                pk_bend2(1, v);
                if (!sep)
                    pk_bend2(0, v);
            }
            continue;
        }
#endif
        if (st == 0x90u && d2)
            pk_note_on((int)d1, touch_tab[d2]);
        else if (st == 0x80u || st == 0x90u)
            pk_note_off((int)d1);
        else if (st == 0xB0u && d1 == 64u)
            au.midi_sus = d2 >= 64u;
        else if (st == 0xB0u && d1 == 1u) {
            pk_mod((float)d2 / 127.0f);
            if (!STAGE_SMK)
                au.mod_sent = (int)d2;       /* FM-1: a roda do outro teclado no alto acelera o Leslie */
        }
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
        int v = (int)(e & 0xFFu), p = (int)(e >> 8 & 1u) * 2;
        evq_r = evq_r + 1u;
        switch (e >> 24) {
        case EV_MAIN: pk_part(p, v); break;
        case EV_LAYER: pk_part(p + 1, v); break;
        case EV_LOCT: pk_part_oct(p + 1, (v - 2) * 12); break;
        case EV_MOCT: pk_part_oct(p, (v - 2) * 12); break;
#if TEM_PENT && (defined(STAGE_PENDRIVE) || defined(PLAT_HOST))
        case EV_PEN: pk_pen_poe(v == 255 ? 0 : &pn_t, v == 255 ? -1 : v); break;
#endif
        case EV_OFF:
#if !STAGE_SMK
            dedo_ag = dedo_hit = 0, au.midi_sus = 0;
#endif
            arp_limpa(), pk_all_off(); break;
        }
    }
}
#if STAGE_SMK
/* os samples dos pads: a batida e vista aqui, no audio (a cada 1,5 ms), e nao na volta da tela, que atrasaria */
static volatile uint8_t sp_ouve;             /* a tela esta no banco 2 dos timbres (input) */
static struct {                              /* as vinhetas (pen_vin.h): pads 0 a 7 os de cima, 8 a 15 os de baixo */
    volatile uint16_t m;                     /* bit = o pad que toca um WAV do pendrive em vez do sample; o audio olha */
    int8_t idx[16], k;                       /* onde ele esta na lista; k: o pad seguro */
    uint8_t sel, feito;
    uint32_t t;
} vin PLAT_POOL;
static int pad_forca(uint32_t p)             /* a forca do pad fica na sua tecla branca (fm1_input.h) */
{
    static const uint8_t W[16] = PLAT_WHITE_KEYS;
    int v = plat_keybed_vel(5 + W[p & 15u]);
    return v > 0 ? v : 100;
}
static __attribute__((minsize, noinline)) void spads_poll(void)
{
    static uint32_t antes;
    uint32_t h = plat_pads_held(), novo = h & ~antes, sobe = antes & ~h, k;
    antes = h;
    for (k = 0; k < 16u && (novo | sobe); k++) {
        int s = NB1 + (int)k;                /* o de baixo: o sample dele ou, sem um, para o de cima */
        if ((novo >> k & 1u) && sp_ouve && !(vin.m >> k & 1u)) {
            if (k < 8u || pk_pad(s)) pk_pad_on(s, pad_forca(k));
            else pk_pad_off(s - 8);
        }
        if (sobe >> k & 1u)
            pk_pad_up(s);
    }
}
#endif
#include "pen_toca.h"                        /* o pendrive: tocar WAV junto (compila.py --pendrive; no simulador, PALCO_PEN) */
void app_render(int32_t *lr, uint32_t n, uint32_t master_q12)
{
    static float l[PK_BLK], r[PK_BLK];
    uint32_t s, i;
    float g = master_g * 8300000.0f;
    (void)master_q12;
#if TEM_BLE
    if (stage_ble_mudo()) {                  /* o radio calibrando (1 s): silencio, sem ler a flash dos timbres */
        for (i = 0; i < 2u * n; i++)
            lr[i] = 0;
        gain_now = 0.0f;
        return;
    }
#endif
    for (s = 0; s + PK_BLK <= n; s += PK_BLK) {
        int sus;
        if (!(s & 63u)) {
            events_poll();
#if STAGE_SMK
            spads_poll();
#endif
            if (!STAGE_SMK)
                midi_poll();                 /* FM-1: as notas que chegaram tocam neste bloco */
            keybed_poll();
            if (STAGE_SMK)
                midi_poll();
            sus = au.jack | (int)fm_hold;
            i = pk_separado() ? au.midi_sus : (sus |= au.midi_sus);   /* separados: cada teclado com o seu pedal */
            if (i != au.sus1)
                au.sus1 = i, pk_sustain2(1, i && !set.ctrl);
            if (sus != au.sus) {
                au.sus = sus;
                pk_sustain2(0, sus && !set.ctrl);
                if (!STAGE_SMK) {                /* FM-1: modulo, nao manda MIDI */
                } else if (sus) {
                    au.sus_mask = kmask;
                    midi_many(au.sus_mask, 0xB0u, 64u, 127u);
                } else {                     /* solta tambem nos canais que as teclas ja deixaram */
                    midi_many(au.sus_mask | kmask, 0xB0u, 64u, 0u);
                    au.sus_mask = 0;
                }
            }
        }
        arp.am += PK_BLK;
        pk_render(l, r);                     /* a musica do pendrive entra la dentro, antes do limitador (pk_junto) */
        for (i = 0; i < PK_BLK; i++) {
            gain_now += (g - gain_now) * 0.004f;
            lr[2u * (s + i)] = (int32_t)(l[i] * gain_now);
            lr[2u * (s + i) + 1u] = (int32_t)(r[i] * gain_now);
        }
    }
}
#if defined(BOARD_SMK37) && BOARD_SMK37
/* o som que entra pelo cabo USB (computador ou celular tocando pelo teclado): segue o volume geral (K8) e, no modo dos timbres, o K7
 * (usb_ent, 0 a 100: nao fica guardado, liga sempre em 100, como veio). 4096: como veio do computador */
static uint8_t usb_ent = 100;
uint32_t app_usb_vol(void)
{
    float f = (float)usb_ent * (float)usb_ent * 1e-4f;
    return (uint32_t)(gain_now * f * (4096.0f / 8300000.0f) + 0.5f);
}
#endif
void app_panic(void) { pk_panic(); }
void app_overload(void) { pk_shed(); }
static uint8_t sem_banco;                    /* nenhum timbre no teclado: a tela avisa */
/* o que o mapa do site pede e o teclado tambem muda: vale o do site quando o mapa e outro */
static ENXUTA void ctl_ped_site(void)
{
    if (ctl_ped() != 255 && ctl_ped() != set.ped_site)
        set.ped = set.ped_site = (uint8_t)ctl_ped();
}
static ENXUTA void ctl_marca(void)                  /* os canais: um mapa com outros canais apaga o que foi mexido no GLOBE; e o toque */
{
    uint32_t h = 7u;
    int k;
    for (k = 0; k < NGC; k++)
        ch_mapa(k, &h);
    h = (h ^ h >> 16) & 0xFFFFu;
    if (h != ((uint32_t)set.och_lo | (uint32_t)set.och_hi << 8)) {
        for (k = 0; k < NGC; k++)
            set.och[k] = 0;
        set.och_lo = (uint8_t)h, set.och_hi = (uint8_t)(h >> 8);
    }
    if (ctl_cur() != 255 && ctl_cur() != set.cur_site)
        set.curve = set.cur_site = (uint8_t)ctl_cur();
}
ENXUTA void app_init(void)
{
    const void *bank = BANCO_PADRAO;
    int i, k;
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
    au.emin = au.eavg = au.esent = -1;
    pk_init();
    if (pk_bank_ext())
        bank = pk_bank_ext();
#ifdef PLAT_HOST
    if (getenv("PALCO_SEM_BANCO"))           /* testa um firmware sem banco nenhum */
        bank = "nada";
    if (pk_bank(bank) != 0 && !getenv("PALCO_SEM_BANCO"))
#else
    if (pk_bank(bank) != 0)
#endif
        pk_bank(BANCO_PADRAO);
#if PEN
    pk_junto = pen_mistura;
#endif
#if PEN && TEM_PENT
    pn_inicio();
#endif
    i = plat_store_load(OBJ_SETTINGS, &set, sizeof set);
    if (i == (int)SET_V10) {                 /* ajustes da 1.0: o release era so do piano principal; o resto comeca no natural */
        for (k = 0; k < NSLOT; k++)
            S8(atk, k) = S8(s_atk, k) = 0, S8(rel, k) = 25;
        if (set.release <= 100)
            S8(rel, set.main) = set.release;
        set.ped = 0, set.ped_site = set.cur_site = 255;
        i = (int)SET_SEM_EQ;
    }
    if (i == (int)SET_SEM_EQ && SET_SEM_EQ != SET_SEM_OCH) {
        set.eq[0] = set.eq[1] = set.eq[2] = 0;
        i = (int)SET_SEM_OCH;
    }
    if (i == (int)SET_SEM_OCH) {             /* a 1.1 sem os canais no GLOBE: todos os do mapa */
        for (k = 0; k < NGC; k++)
            set.och[k] = 0;
        set.och_lo = set.och_hi = 0;
    }
    if (i >= (int)SET_SEM_OCH && i < (int)sizeof set) {   /* os campos que vieram depois: em zero (escala de C maior, acorde maior) */
        memset((uint8_t *)&set + i, 0, sizeof set - (uint32_t)i);
        if (i <= (int)__builtin_offsetof(settings_t, has2))   /* (a 1.2.0 ja tinha os do banco 2) */
            ajustes_neutros(NB1);
        i = (int)sizeof set;
    }
    if (!set.ar_bpm)
        arp_padrao();                        /* ajustes de antes do arpejador */
#if DOIS
    if (i == (int)sizeof set && set.lado == 1u)
        lado_troca();                        /* desligou com o teclado USB na tela: as teclas daqui voltam ao lugar */
    set.lado = 0, dois_on = 0;
#endif
    if (set.pc_fora != 1u)
        set.pc_fora = 0;                     /* (o byte e novo: o que nao for "ligado" e desligado) */
    if (STAGE_SMK)
        set.fast = 0;                        /* o NOTE REPEAT nao liga mais o Leslie: quem deixou no rapido volta ao K4 */
    if (i == (int)sizeof set && set.magic == SET_MAGIC && pk_slot(first_slot())) {   /* o timbre de agora saiu do banco (outra instalacao): */
        if (set.layer != S_OFF && (set.layer >= NUSO || !pk_slot(set.layer)))        /* vai para o primeiro, e os outros ajustes ficam */
            set.layer = S_OFF;
        if (set.main >= NUSO || !pk_slot(set.main)) {
            set.main = (uint8_t)first_slot();
            if (set.layer == set.main || (set.layer != S_OFF && pk_slot(set.main)->type == T_ORGAN && pk_slot(set.layer)->type == T_ORGAN))
                set.layer = S_OFF;
            slot_load(set.main, 0);
        }
    }
    if (i != (int)sizeof set || !settings_ok())
        settings_defaults();
    for (k = 0; k < NSLOT; k++) {            /* o site trocou o timbre deste pad: os ajustes guardados eram do outro */
        uint8_t q = nome_marca(k);
        if (!tem_salvo(k) || !q || set.s_quem[k] == q)
            continue;
#if PEN && TEM_PENT
        if (set.s_quem[k] && pn_do_pad(k))   /* guardados com o timbre do pendrive deste pad, que ao ligar ainda nao abriu */
            continue;
#endif
        if (set.s_quem[k]) {
            poe_salvo(k, 0);
            slot_load(k, k == set.main ? 0 : k == set.layer ? 1 : 2);
        }
        set.s_quem[k] = q;                   /* 0: gravado antes da 1.2.1, sem saber de quem: fica valendo */
    }
    for (k = 0; k < NSLOT; k++) {            /* o site mexeu por dentro do timbre (o editor): vale o do site */
        uint8_t q = dados_marca(k);
        if (!q || set.x_de[k] == q)          /* pad vazio: guarda, para quando o timbre voltar */
            continue;
        if (set.x_de[k]) {
            poe_salvo(k, 0);
            slot_load(k, k == set.main ? 0 : k == set.layer ? 1 : 2);
        }
        set.x_de[k] = q;                     /* 0: gravado antes da 1.3 ou pad que estava vazio */
    }
#if STAGE_SMK
    if (set.cpre >= (unsigned)pk_ctln())
        set.cpre = 0;
    pk_x(&set.x[0][0]);
#endif
    ctl_load();
    ctl_ped_site();
    if (!set.cur_fab) {                      /* ajustes gravados quando o toque de fabrica era NORMAL: quem estava nele passa
                                              * uma vez para o de agora (LEVE, FIXO e o NORMAL pedido no site ficam) */
        if (set.curve == 1 && set.cur_site != 1)
            set.curve = CUR_FAB;
        set.cur_fab = 1;
    }
#if STAGE_SMK
    if (set.cur_fab < TOM_FAB) {             /* ajustes de quando o K7 mudava o tom: muita gente ficou num tom que nao escolheu. Volta
                                              * a zero uma vez; dali em diante vale o que a pessoa puser no GLOBE */
        set.transp = 0;
        set.cur_fab = TOM_FAB;
    }
#endif
    ctl_marca();
    apply();
    kmask = kmask_get();
#ifdef APP_FAST
    smk_uart1_tx_init();                     /* a UART da saida MIDI OUT; aqui o temporizador ainda nao comecou (main_fm1.c) */
#endif
    pk_leslie(set.fast);
    pk_part(0, set.main);
    pk_part(1, set.layer);
    pk_part_oct(0, set.moct * 12);
    pk_part_oct(1, set.loct * 12);
    sem_banco = !pk_slot(first_slot());
#ifdef STAGE_TESTE_DOIS                      /* medir no emulador, que nao simula a porta USB como anfitria: o MIDI do computador faz o outro teclado */
    tecl_usb = 1;
#endif
}

/* ------------------------------------------------------------------ tela */
static struct {
    char msg[2][24];
    uint32_t msg_until, btn, sbtn;
    int edit;                                /* que parte K1 e K2 ajustam */
    int fad[4], pot;                         /* pot: a ultima leitura do K5 (so age depois de mexido) */
    uint8_t tira;                            /* dois teclados: soltar o pad do timbre tira o layer */
    int hold_k;                              /* pad do timbre que esta sendo segurado (-1: nenhum) */
    uint32_t hold_t, rst_t;                  /* rst_t: desde quando as duas setas estao apertadas (0: nao estao) */
    uint8_t rst_done;
    uint8_t full, knobs, cards, head, page;  /* page: a tela mostra os knobs 1 a 4 (0) ou 5 a 8 (1) */
    uint8_t fix58;                           /* SMK-37, FADER BANK: a tela fica nos knobs 5 a 8 (1) ou nos 1 a 4 (0) */
    uint32_t page_t;                         /* desde quando a outra fileira esta na tela por um knob (0: e a fileira fixa, fica) */
    int mq[2];
    uint8_t cc[16];                          /* modo controlador: o valor de cada knob (16 = os 2 bancos); 0..127 */
    uint32_t pads, tog;                      /* pads: os seguros (fisicos); tog: os Toggle ligados (bit = pad 1..32 do mapa) */
    uint8_t tb;                              /* o banco dos pads no modo dos timbres (0 ou 1): so diz o que os pads escolhem */
    uint8_t kb, fb, pb, combo, panic;        /* os bancos de knobs, faders e pads (0 ou 1); combo: KNOB + FADER juntos */
    uint8_t menu, mdraw, mpag;               /* menu: a tela de ajustes (GLOBE abre e fecha); mdraw: redesenhar; mpag: a pagina (0: K1 a K4, 1: K5 a K8) */
    uint8_t mfecha;                          /* o GLOBE foi apertado com a tela aberta: soltar fecha (se nao escolheu um canal) */
    uint32_t menu_t;
    uint8_t fz, fzp, fzd, fzty;              /* a tela FX: aberta, a pagina, os quadros a redesenhar (bit 0 a 3; bit 4: tudo), o tipo do timbre dela */
    uint8_t fz_era, fx_ok;                   /* fz_era: ela era a ultima tela; fx_ok: o panico ja saiu neste aperto do FX */
    uint32_t fx_t, cp_t;                     /* desde quando o FX esta apertado; as duas setas, no controlador */
    char last[2][24];
} ui;

static void cat_(char *d, const char *s)
{
    while (*d) d++;
    while ((*d++ = *s++)) ;
}
static void num_(char *d, int v)
{
    char t[8];
    int n = 0;
    uint32_t u = (uint32_t)(v < 0 ? -v : v);
    while (*d) d++;
    if (v < 0) *d++ = '-';
    do t[n++] = (char)('0' + u % 10u); while (u /= 10u);
    while (n) *d++ = t[--n];
    *d = 0;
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
        if (y == 180u)                       /* a versao embaixo, para quem testa saber qual instalou */
            cv_text(120 - text_w(&F_TXT, APP_VERSION) / 2, 40, &F_TXT, APP_VERSION, K_TEXTO);
        cv_blit(0, (int32_t)y);
    }
}
/* bateria: 4 faixas da leitura do divisor do SMK-37 (530 / 560 / 602, medidas no firmware original e documentadas no
 * fm1-to-smk37 de genkigenki, secao 6.6); media lenta e 3 leituras iguais antes de mudar. 0 = sem leitura (nao desenha) */
static uint8_t bat_lvl, bat_next, bat_cnt;
static uint32_t bat_ms, bat_avg;
static int bat_poll(void)
{
    uint32_t raw = (uint32_t)plat_battery_raw(), v, n;
    uint8_t old = bat_lvl;
    if (plat_ms() - bat_ms < 1000u)
        return 0;
    if (bat_lvl && au.jack && plat_ms() - bat_ms < 60000u)   /* com o pedal pisado a leitura pode mentir (ate 1 minuto) */
        return 0;
    bat_ms = plat_ms();
    if (!raw || raw >= 1023u) {
        bat_lvl = bat_next = bat_cnt = 0, bat_avg = 0;
        return old != 0;
    }
    bat_avg = bat_avg ? (bat_avg * 7u + (raw << 3)) / 8u : raw << 3;
    v = bat_avg >> 3;
    n = 1u + (v >= 530u) + (v >= 560u) + (v >= 602u);
    if (n != bat_next)
        bat_next = (uint8_t)n, bat_cnt = 0;
    if (!old)                                /* a primeira leitura ja vale */
        bat_lvl = (uint8_t)n;
    else if (n != old && ++bat_cnt >= 3u)
        bat_lvl = (uint8_t)n;
    return old != bat_lvl;
}
static ENXUTA void draw_bat(int32_t x, int32_t y)   /* 22 x 11: a pilha com 1 a 4 barras; vermelha na ultima */
{
    uint16_t c = bat_lvl == 1 ? RGB(235, 64, 52) : K_TEXTO;
    uint32_t i;
    cv_rect(x, y, 19, 1, c), cv_rect(x, y + 10, 19, 1, c), cv_rect(x, y, 1, 11, c), cv_rect(x + 18, y, 1, 11, c);
    cv_rect(x + 19, y + 3, 3, 5, c);
    for (i = 0; i < bat_lvl; i++)
        cv_rect(x + 2 + (int32_t)i * 4, y + 2, 3, 7, c);
}
#if STAGE_SMK
static void fz_titulo(void);
#endif
static ENXUTA void draw_head(void)
{
    char t[24] = "";
    int32_t fim = bat_lvl ? 206 : 228;    /* com a pilha, o texto da direita anda para a esquerda */
    cv_begin(240, 24, K_FUNDO);
    if (ui.msg_until) {
        int32_t x = cv_text(12, 4, &F_TXT, ui.msg[0], K_TEXTO);
        cv_text(x + 6, 4, &F_TXT, ui.msg[1], K_VERDE);
#if STAGE_SMK
    } else if (ui.fz && !set.ctrl) {
        fz_titulo();
        fim = 0;
#endif
#if DOIS
    } else if (dois_on) {                    /* de que teclado a tela e os knobs sao: < e > (ou um pad) troca */
        int32_t x = cv_text(12, 4, &F_TXT, "< SMK-37", LADO ? K_FRACO : K_VERDE);
        cv_text(x + 14, 4, &F_TXT, tecl_usb == 1u ? "TECLADO USB >" : "TECLADO BT >", LADO ? K_VERDE : K_FRACO);
        if (bat_lvl)
            draw_bat(214, 7);
        fim = 1;
#endif
    } else {
        const char *e = set.ctrl ? (TEM_BLE && stage_ble_estado() == 2 ? "STAGE 37  \xB7  CONTROLADOR  \xB7  BT" : "STAGE 37  \xB7  CONTROLADOR") : sem_banco ? "SEM TIMBRES: INSTALE PELO SITE" :
#if PEN
                pen.atual >= 0 ? pen.pausa ? "STAGE 37  \xB7  PENDRIVE ||" : "STAGE 37  \xB7  PENDRIVE \xBB" :
                tecl_usb == 1u ? "STAGE 37  \xB7  TECLADO USB" :
#endif
                tecl_bt == 1u ? "STAGE 37  \xB7  TECLADO BT" :
#if BT_MOD
                bt_on == 1 ? "STAGE 37  \xB7  BT" :
#endif
                ui.tb ? "STAGE 37  \xB7  BANCO 2" : "STAGE 37";
        int o = set.ctrl ? set.octave : set.moct;
        if (set.transp) {
            cat_(t, "TRANSPOSE");        /* no topo so "TRANSP ": a palavra inteira nao cabe ao lado de PENDRIVE. E a mesma */
            t[6] = ' ', t[7] = 0;        /* palavra do GLOBE, cortada aqui, para nao gastar outra na memoria */
            if (set.transp > 0) cat_(t, "+");
            num_(t, set.transp);
            if (o) cat_(t, "  ");
        }
        if (o) {
            cat_(t, "OITAVA ");
            if (o > 0) cat_(t, "+");
            num_(t, o);
        }
#if !STAGE_SMK
        if (!t[0] && !sem_banco) {            /* FM-1: qual das tres paginas dos knobs (SELECT ou EDIT troca) */
            cat_(t, "KNOBS ");
            num_(t, ui.page + 1);
            cat_(t, "/3");
        }
#endif
        int32_t w = text_w(&F_TXT, t);
        if (e[8] == ' ' && text_w(&F_TXT, e) + w > fim - 20)   /* os dois nao cabem (pendrive tocando + transpose + oitava): */
            e += 13;                                           /* o nome da esquerda perde o "STAGE 37 . " da frente */
        cv_text(12, 4, &F_TXT, e, K_VERDE);
        cv_text(fim - w, 4, &F_TXT, t, K_TEXTO);
        if (bat_lvl)
            draw_bat(214, 7);
    }
    if (!fim && bat_lvl)
        draw_bat(214, 7);
    cv_blit(0, 0);
}
static ENXUTA void chan_text(char *t, int max)      /* "canal 3" ou "canais 1+3+6" (com ... se nao couber) */
{
    uint32_t m = kmask_get(), c;
    int n = 0, len, first = 1;
    for (c = 0; c < 16u; c++)
        n += (int)(m >> c & 1u);
    cat_(t, n > 1 ? "canais" : "canal");
    for (c = 0; c < 16u; c++)
        if (m >> c & 1u) {
            for (len = 0; t[len]; len++)
                ;
            if (len > max - 4) {
                cat_(t, "...");
                break;
            }
            cat_(t, first ? " " : "+");
            first = 0;
            num_(t, (int)c + 1);
        }
}
static ENXUTA void draw_main(void)
{
    const pkb_slot *s = pk_slot(set.main);
    cv_begin(240, 92, K_FUNDO);
    carta(6, 0, 228, 90, K_CARTA);
    if (set.ctrl) {
        const char *cn = pk_ctlnome(set.cpre);
        if (cn) {                            /* mais de um preset no banco: o nome dele e qual e */
            char nm[13], q[8] = "";
            int k;
            for (k = 0; k < 12 && cn[k]; k++)
                nm[k] = cn[k];
            nm[k] = 0;
            cv_text(18, 16, &F_CAMADA, nm, K_BRANCO);
            num_(q, set.cpre + 1), cat_(q, "/"), num_(q, pk_ctln());
            cv_text(221 - text_w(&F_CAMADA, q), 16, &F_CAMADA, q, K_VERDE);
        } else
            cv_text(18, 16, &F_CAMADA, "CONTROLADOR", K_BRANCO);
        char t[40] = "USB + MIDI OUT \xB7 ";
        chan_text(t, 34);
        cv_text(19, 50, &F_TXT, t, K_TEXTO);
        {
            char b[40] = "KNOBS ";
            num_(b, ui.kb + 1);
            cat_(b, " \xB7 FADERS ");
            num_(b, ui.fb + 1);
            cat_(b, " \xB7 PADS ");
            num_(b, ui.pb + 1);
            cv_text(19, 68, &F_TXT, b, ui.kb | ui.fb | ui.pb ? K_VERDE : K_FRACO);
        }
    } else if (s) {
        int big = text_w(&F_NOME, s->name) <= 138;       /* o nome grande, se couber ao lado do icone */
        if (ui.edit == 0 && set.layer != S_OFF)
            cv_rect(6, 14, 3, 62, K_VERDE);
        cv_text(18, big ? 7 : 18, big ? &F_NOME : &F_CAMADA, s->name, K_BRANCO);
        cv_text(19, 52, &F_TXT, s->sub, K_TEXTO);
        arte(!big && text_w(&F_CAMADA, s->name) > 140 ? 169 : 162, 10, icone(s), 0, K_VERDE);   /* nome comprido (PNO COMPACT): o icone abre espaco */
        medidor(19, 77, 204, ui.mq[0], K_VERDE);
    }
    cv_blit(0, 26);
}
static ENXUTA void draw_layer(void)
{
    const pkb_slot *s = pk_slot(set.layer);
    cv_begin(240, 48, K_FUNDO);
    if (set.ctrl) {
        carta(6, 0, 228, 46, K_CARTA);
        cv_text(19, 6, &F_TXT, ui.last[0][0] ? ui.last[0] : "Mexa em um controle", K_TEXTO);
        cv_text(19, 24, &F_TXT, ui.last[1], K_VERDE);
    } else if (!s) {
        carta(6, 0, 228, 46, K_LINHA);
        carta(7, 1, 226, 44, K_FUNDO);
        cv_text(19, 15, &F_TXT, "+  LAYER", K_TEXTO);
        {
            const char *dica = dois_on ? "dois pads juntos" : STAGE_SMK ? "pads de baixo" : "duas teclas juntas";
            cv_text(228 - 9 - text_w(&F_TXT, dica), 15, &F_TXT, dica, K_FRACO);
        }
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
            cat_(t, " oit");
        }
        cv_text(221 - text_w(&F_TXT, t), 12, &F_TXT, t, K_TEXTO);
    }
    cv_blit(0, 120);
}
static int kb_off(void) { return !set.ctrl && ui.edit && set.layer == S_OFF; }   /* banco B sem camada: K1..K4 sem efeito */
static int edit_slot(void) { return ui.edit && set.layer != S_OFF ? set.layer : set.main; }   /* banco A: o timbre; B: a camada */
static int edit_type(void) { const pkb_slot *s = pk_slot(edit_slot()); return s ? s->type : -1; }
static int has_atk(void) { int t = edit_type(); return t >= 0 && t != T_ORGAN && t != T_RHODES; }   /* o orgao e o Rhodes nao tem */
static int has_rel(void) { int t = edit_type(); return t >= 0 && t != T_ORGAN; }
static ENXUTA void draw_knobs(void)
{
    const pkb_slot *s = pk_slot(edit_slot());
    const char *lab[4];
    char cc[4][8];
    int val[4], i, on, fx = s ? pk_fxde(edit_slot()) : 0;
    if (set.ctrl) {
        for (i = 0; i < 4; i++) {
            uint8_t o[4];
            knob_of(ui.kb * 8 + i, o);
            cc[i][0] = 0;
            cat_(cc[i], "CC ");
            num_(cc[i], o[0]);
            lab[i] = cc[i];
            val[i] = o[2] + ((int)o[3] - o[2]) * ui.cc[ui.kb * 8 + i] / 127;
        }
    } else if (!STAGE_SMK && ui.page == 1) {   /* FM-1: a mistura (no SMK-37 sao os faders) */
        lab[0] = "VOL 1", lab[1] = "VOL 2", lab[2] = "REV 1", lab[3] = "REV 2";   /* 2: o layer */
        val[0] = set.lmain, val[1] = set.llayer, val[2] = set.reverb, val[3] = set.reverb2;
    } else if (!STAGE_SMK && ui.page == 2) {
        lab[0] = "GRAVE", lab[1] = "M\xC9" "DIO", lab[2] = "AGUDO", lab[3] = "";
        val[0] = set.eq[0], val[1] = set.eq[1], val[2] = set.eq[2], val[3] = 0;
    } else if (ui.page && ui.edit) {
        lab[0] = "GRAVE", lab[1] = "M\xC9" "DIO", lab[2] = "AGUDO", lab[3] = "MASTER";
        val[0] = set.eq[0], val[1] = set.eq[1], val[2] = set.eq[2], val[3] = set.master;
    } else if (ui.page) {
        lab[0] = "SALA", lab[1] = "VELOCITY", lab[2] = STAGE_SMK ? "SOM USB" : "TRANSP", lab[3] = "MASTER";   /* SMK-37: o K7 e o som que entra pelo USB */
        val[0] = set.rsize;
        val[1] = set.curve == 3 ? 100 : 25 + 25 * set.curve;
#if STAGE_SMK
        val[2] = usb_ent;
#else
        val[2] = set.transp;
#endif
        val[3] = set.master;
    } else {
        lab[0] = "CUTOFF", lab[1] = "ATAQUE", lab[2] = "RELEASE", lab[3] = FXN[fx];
        val[0] = S8(tone, edit_slot());
        val[1] = S8(atk, edit_slot());
        val[2] = S8(rel, edit_slot());
        val[3] = S8(fx, edit_slot());
    }
    cv_begin(240, 70, K_FUNDO);
    for (i = 0; i < 4; i++) {
        int32_t x = 8 + i * 58, a, b, pc = set.ctrl ? ui.cc[ui.kb * 8 + i] * 100 / 127 : val[i];
        int p2 = !set.ctrl && ui.page;
        int eqk = !set.ctrl && (STAGE_SMK ? ui.page && ui.edit : ui.page == 2) && i < 3;   /* o equalizador */
        int gk = !set.ctrl && STAGE_SMK && ui.page && !ui.edit;           /* sala, velocity */
        char t[8] = "";
        if (set.ctrl)
            on = 1;
        else if (!lab[i][0])
            on = 0;
        else if (!STAGE_SMK && ui.page == 1)
            on = !(i & 1) || set.layer != S_OFF;
        else
            on = p2 || (!kb_off() && (i != 1 || has_atk()) && (i != 2 || has_rel()) && (i != 3 || fx));
        if (eqk)
            pc = (set.eq[i] + 12) * 100 / 24;
        else if (gk && i == 1)
            pc = set.curve == 3 ? 100 : 25 + 25 * set.curve;
        for (b = 0; b < 44; b++)
            for (a = 0; a < 44; a++) {
                uint32_t al = nib(ANEL_A, 44, a, b);
                if (al)
                    px_mix(x + 3 + a, b, on && ANEL_G[b * 44 + a] <= pc && pc ? K_VERDE : K_LINHA, al);
            }
        if (!lab[i][0]) {
        } else if (eqk) {
            if (val[i] > 0) cat_(t, "+");
            num_(t, val[i]);
        } else if (gk && i == 1) {
            cat_(t, set.curve == 0 ? "LEV" : set.curve == 1 ? "NOR" : set.curve == 2 ? "PES" : "FIX");
        } else if (gk && i == 2 && !val[i]) {
            cat_(t, "DESL");                 /* o som do USB no zero: desligado */
        } else {
            num_(t, val[i]);
        }
        cv_text(x + 25 - text_w(&F_VAL, t) / 2, 16, &F_VAL, t, on ? K_BRANCO : K_FRACO);
        cv_text(x + 25 - text_w(&F_TXT, lab[i]) / 2, 47, &F_TXT, lab[i], on ? K_TEXTO : K_FRACO);
        if (STAGE_SMK && !set.ctrl) {            /* o numero do knob no canto de cada um (K1 a K4, K5 a K8) */
            char kn[3] = {'K', (char)('1' + i + (ui.page ? 4 : 0)), 0};
            cv_text(x - 6, 0, &F_TXT, kn, K_FRACO);
        }
    }
    cv_blit(0, 172);
}

static ENXUTA void pads_light(void)
{
    int i;
    plat_pad_lights(1);
    for (i = 0; i < 16; i++) {
        int top = i < 8, s = (i & 7) + 8 * ui.tb, sel;
        if (set.ctrl) {                      /* a cor do mapa: fraca em repouso, cheia apertado ou ligado */
            cpad_t p;
            int v = ui.pb * 16 + i, h = (ui.pads >> i & 1u) | (ui.tog >> v & 1u);
            const uint8_t *c;
            pad_of(v, &p);
            c = PK_CORES[p.cor];
            plat_pad_rgb(i, h ? c[0] : c[0] / 10, h ? c[1] : c[1] / 10, h ? c[2] : c[2] / 10);
#if PEN && STAGE_SMK
        } else if (ui.tb && ((vin.m >> i & 1u) || (!top && !pk_pad(NB1 + i) && (vin.m >> (i - 8) & 1u)))) {   /* a vinheta, como um sample */
            int p = vin.m >> i & 1u ? i : i - 8, cor = pk_pad(NB1 + p) ? pk_padcor(NB1 + p) : 0;
            const uint8_t *c = PK_CORES[cor < NCOR ? cor : 0];
            sel = p != i ? 24 : pen.atual >= 0 && pen.atual == vin.idx[p] ? 1 : 6;
            plat_pad_rgb(i, c[0] / sel, c[1] / sel, c[2] / sel);
#endif
        } else if (pk_slot(s)) {             /* a cor do timbre: cheia no escolhido (o layer, clareada), fraca nos outros */
            const uint8_t *c = PK_CORES[pk_slot(s)->cor < NCOR ? pk_slot(s)->cor : 0];
            int cheia = top;
            sel = top ? set.main == s : set.layer == s;
#if DOIS
            if (dois_on) {                   /* cada fileira e um teclado: cheia no timbre, clareada no layer */
                int o = top == LADO;         /* o teclado que esta esperando em u */
                cheia = (o ? set.u[0] : set.main) == s;
                sel = cheia || (o ? set.u[1] : set.layer) == s;
            }
#endif
            if (sel && cheia)
                plat_pad_rgb(i, c[0], c[1], c[2]);
            else if (sel)
                plat_pad_rgb(i, (c[0] + 255) / 2, (c[1] + 255) / 2, (c[2] + 255) / 2);
            else
                plat_pad_rgb(i, c[0] / (top ? 8 : 16), c[1] / (top ? 8 : 16), c[2] / (top ? 8 : 16));
        } else if (ui.tb && (pk_pad(s) || (!top && pk_pad(s + 8)))) {   /* um sample: aceso enquanto toca; o de baixo que so para, bem fraco */
            int p = !top && pk_pad(s + 8) ? s + 8 : s, cor = pk_padcor(p);
            const uint8_t *c = PK_CORES[cor < NCOR ? cor : 0];
            sel = !top && p == s ? 24 : pk_pads_on() >> p & 1u ? 1 : 6;
            plat_pad_rgb(i, c[0] / sel, c[1] / sel, c[2] / sel);
        } else {
            plat_pad_rgb(i, 0, 0, 0);
        }
    }
}
static int is_organ(int s) { return pk_slot(s) && pk_slot(s)->type == T_ORGAN; }
/* a camada mudou de timbre: a oitava dela e a que foi salva nesse timbre, ou a normal (nao herda a do timbre anterior) */
static void layer_oct(void)
{
    set.loct = set.layer != S_OFF && tem_salvo(set.layer) ? S8(s_oct, set.layer) : 0;
    ev_put(EV_LOCT, (uint32_t)(set.loct + 2));
}
static ENXUTA void choose(int part, int s)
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
            app_say("LAYER", "ESCOLHA OUTRO TIMBRE");
            return;
        }
        if (s != set.layer && is_organ(s) && is_organ(set.main)) {
            app_say("LAYER", "S\xD3 UM \xD3RG\xC3O POR VEZ");
            return;
        }
        set.layer = (uint8_t)(s == set.layer ? S_OFF : s);
        if (set.layer != S_OFF)
            slot_load(s, 1);
        ev_put(EV_LAYER, set.layer);
        layer_oct();
    }
    if (!STAGE_SMK && set.layer == S_OFF)   /* FM-1: sem layer, os knobs voltam ao timbre */
        ui.edit = 0;
    changed();
    ui.cards = ui.knobs = 1;
    pads_light();
}
static void apply_eq(void)                   /* changed() chama apply(), que passa o equalizador ao audio */
{
    changed();
    ui.knobs = 1;
}
/* a tela mostra uma fileira de knobs, que o FADER BANK escolhe: 1 a 4, ou 5 a 8 com o botao aceso. Mexer nos knobs 5 a 8
 * nao troca a fileira (pedido do William, 25/12/2026); com ela fixa em 5 a 8, mexer num knob de 1 a 4 mostra estes por PG_MS */
#define PG_MS 8000u
static void pg(int p)
{
    ui.page = (uint8_t)p;
    ui.page_t = p != ui.fix58 ? desde_ja() : 0u;
    ui.knobs = 1;
}
static void pg58(void) { if (ui.fix58) pg(1); }
static void fora_larga(void)                 /* mexeram aqui no volume do som que o outro teclado toca: volta a valer o daqui */
{
    if (!dois_on || LADO)
        vol_fora = 100;
}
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
        cat_(ui.last[1], "valor ");
        num_(ui.last[1], v);
    }
    ui.cards = 1;
}
/* os pads do mapa que estao apertados sao soltos (a nota termina, o Momentary volta ao solto): ao trocar de banco ou sair */
static void pads_release(void)
{
    uint32_t k;
    cpad_t p;
    for (k = 0; k < 16u; k++)
        if (ui.pads >> k & 1u) {
            pad_of(ui.pb * 16 + (int)k, &p);
            p.ch = set.och[GC_PAD] ? (uint8_t)(set.och[GC_PAD] - 1) : p.ch;
            if (p.mode == CP_NOTE)
                midi_ch(0x80u | p.ch, p.num, 0u);
            else if (p.mode == CP_CC)
                midi_ch(0xB0u | p.ch, p.num, p.v1);
        }
    ui.pads = 0;
}
static int scale(const uint8_t *o, int v) { return o[2] + ((int)o[3] - o[2]) * v / 127; }   /* 0..127 na faixa min..max */
static ENXUTA void input_ctrl(uint32_t pads)
{
    static const int ENC[7] = {EN_K1, EN_K2, EN_K3, EN_K4, EN_SELECT, EN_ALGO, EN_PRESET};
    static const uint8_t KN[7] = {0, 1, 2, 3, 5, 6, 7};      /* qual botao do aparelho cada leitura e (o K5 vem do pot) */
    uint32_t held = plat_pads_held() | pads, k;
    uint32_t tog0 = ui.tog;
    uint8_t o[4];
    int i, e;
    cpad_t p;
    for (k = 0; k < 16u; k++) {              /* pads: o tipo de cada um no mapa, do banco de pads de agora */
        uint32_t b = 1u << k, v = ui.pb * 16u + k;
        int hit = (pads & b) != 0, up = !hit && (ui.pads & b) && !(held & b);
        if (!hit && !up)
            continue;
        pad_of((int)v, &p);
        p.ch = set.och[GC_PAD] ? (uint8_t)(set.och[GC_PAD] - 1) : p.ch;
        if (p.mode == CP_NOTE) {
            if (hit && (ui.pads & b))
                midi_ch(0x80u | p.ch, p.num, 0u);
            if (hit)
                midi_ch(0x90u | p.ch, p.num, 100u);
            else
                midi_ch(0x80u | p.ch, p.num, 0u);
        } else if (p.mode == CP_CC) {        /* Momentary: apertado / solto */
            midi_ch(0xB0u | p.ch, p.num, hit ? p.v2 : p.v1);
        } else if (p.mode == CP_PC) {        /* banco (MSB = CC 0, LSB = CC 32, se o mapa pedir) e o programa */
            if (hit) {
                if (p.v1 < 128u)
                    midi_ch(0xB0u | p.ch, 0u, p.v1);
                if (p.v2 < 128u)
                    midi_ch(0xB0u | p.ch, 32u, p.v2);
                midi_ch(0xC0u | p.ch, p.num, 0u);
            }
        } else if (p.mode == CP_TOGGLE) {    /* um toque liga (valor 2), o outro desliga (valor 1) */
            if (hit) {
                ui.tog ^= 1u << v;
                midi_ch(0xB0u | p.ch, p.num, ui.tog >> v & 1u ? p.v2 : p.v1);
            }
        } else if (hit && p.clen) {          /* Custom: os bytes do mapa */
            midi_raw(p.cus, p.clen);
        }
        if (hit) {
            ui.last[0][0] = ui.last[1][0] = 0;
            cat_(ui.last[0], "PAD ");
            num_(ui.last[0], (int)v + 1);
            cat_(ui.last[0], p.mode == CP_NOTE ? " \xB7 NOTE " : p.mode == CP_PC ? " \xB7 PROGRAM " : p.mode == CP_CUSTOM ? " \xB7 CUSTOM" : " \xB7 CC ");
            if (p.mode != CP_CUSTOM)
                num_(ui.last[0], (int)p.num + (p.mode == CP_PC));
            cat_(ui.last[1], "canal ");
            num_(ui.last[1], (int)p.ch + 1);
            if (p.mode == CP_TOGGLE)
                cat_(ui.last[1], ui.tog >> v & 1u ? "  ON" : "  OFF");
            ui.cards = 1;
        }
    }
    if (exp_new) {                           /* o pedal de expressao (mandado pelo audio) */
        uint32_t m;
        exp_new = 0;
        exp_of(o, kmask, &m);
        sent("PEDAL CC ", o[0], au.esent);
    }
    if (tog0 != ui.tog)
        pads_light();
    if (held != ui.pads) {
        ui.pads = held;
        pads_light();
    }
    for (i = 0; i < 7; i++)
        if ((e = plat_enc(ENC[i]))) {
            int n = ui.kb * 8 + KN[i];
            knob_of(n, o);
            ui.cc[n] = (uint8_t)clamp(ui.cc[n] + 2 * e, 0, 127);
            midi_many(ch_mask(GC_KNOB, o[1], kmask), 0xB0u, o[0], (uint32_t)scale(o, ui.cc[n]));
            sent("KNOB CC ", o[0], scale(o, ui.cc[n]));
            ui.knobs = 1;
        }
    {                                        /* K5: o pot virtual (comeco e fim); so manda depois de mexido */
        int v = (int)plat_master() * 127 / 4096, n = ui.kb * 8 + 4;
        if (ui.pot < 0)
            ui.pot = v;
        if (v != ui.pot) {
            ui.pot = v;
            ui.cc[n] = (uint8_t)clamp(v, 0, 127);
            knob_of(n, o);
            midi_many(ch_mask(GC_KNOB, o[1], kmask), 0xB0u, o[0], (uint32_t)scale(o, ui.cc[n]));
            sent("KNOB CC ", o[0], scale(o, ui.cc[n]));
        }
    }
    for (i = 0; i < 4; i++) {
        int v = plat_fader(i), d;
        if (v < 0) {                         /* o pedal acabou de mexer (plat_fader): o que o fader ler depois vira o repouso */
            ui.fad[i] = -1;
            continue;
        }
        if (ui.fad[i] < 0)
            ui.fad[i] = v;
        d = v - ui.fad[i];
        if (d > -2 && d < 2)
            continue;
        ui.fad[i] = v;
        fader_of(ui.fb * 4 + i, o);
        midi_many(ch_mask(GC_FADER, o[1], kmask), 0xB0u, o[0], (uint32_t)scale(o, clamp(v, 0, 127)));
        sent("FADER CC ", o[0], scale(o, clamp(v, 0, 127)));
    }
}
/* GLOBE: a tela de ajustes. Um toque abre e ela fica; outro fecha. K1 a K4: os canais das teclas, dos pads, dos knobs e dos
 * faders; K5 a K8 (seta >, ou so girar): os do pitch e do modulation, o pedal e o toque. Com o GLOBE seguro, as teclas e os pads
 * 1 a 16 escolhem o canal deles (como no firmware de fabrica) e nao tocam; solto, tudo toca normalmente */
static const char *const PEDN[4] = {"AUTO", "NORMAL", "INVERTIDO", "EXPRESS\xC3O"};
static ENXUTA void menu_row(int32_t y, const char *k, const char *nome, const char *val)
{
    cv_text(19, y, &F_TXT, k, K_VERDE);
    cv_text(47, y, &F_TXT, nome, K_TEXTO);
    cv_text(221 - text_w(&F_TXT, val), y, &F_TXT, val, K_BRANCO);
}
static int ch_val(int g) { return set.och[g] ? set.och[g] : ch_mapa(g, 0); }   /* o canal de agora: 1..16, CH_TECLAS ou 0 (varios) */
static void ch_nome(char *t, int v)
{
    if (v == 0 || v == CH_TECLAS) {
        cat_(t, v ? "o das teclas" : "v\xE1rios");
        return;
    }
    cat_(t, "canal ");
    num_(t, v);
}
static const char *const GCN[NGC] = {"PITCH", "MODULATION", "KNOBS", "FADERS", "PADS"};
static ENXUTA void menu_canal(int l, const char *k, int g)
{
    char t[24] = "";
    ch_nome(t, ch_val(g));
    menu_row(8 + 20 * l, k, GCN[g], t);
}
static ENXUTA void draw_menu(void)
{
    char t[40] = "";
    const char *d = ui.mpag ? "< knobs 1 a 4" : "knobs 5 a 8 >";
    cv_begin(240, 58, K_FUNDO);
    carta(6, 0, 228, 56, K_CARTA);
    cv_text(18, 8, &F_CAMADA, "AJUSTES", K_BRANCO);
    cv_text(221 - text_w(&F_TXT, d), 14, &F_TXT, d, K_VERDE);
    num_(t, (int)plat_cpu_pct());
    cat_(t, "% CPU \xB7 ");
    num_(t, pk_voices());
    cat_(t, " notas \xB7 ");
    num_(t, (int)plat_xruns());
    cat_(t, " falhas");
    cv_text(19, 36, &F_TXT, t, K_FRACO);
    cv_blit(0, 26);
    cv_begin(240, 92, K_FUNDO);
    carta(6, 0, 228, 90, K_CARTA);
    if (ui.mpag) {
        menu_canal(0, "K5", GC_PITCH);
        menu_canal(1, "K6", GC_MOD);
        menu_row(48, "K7", "PEDAL", PEDN[set.ped]);
        t[0] = 0;
        cat_(t, set.transp > 0 ? "+" : "");
        num_(t, set.transp);
        menu_row(68, "K8", "TRANSPOSE", t);        /* (o velocity fica no K6 de tocar) */
    } else {
        t[0] = 0;
        chan_text(t, 14);
        menu_row(8, "K1", "TECLAS", t);
        menu_canal(1, "K2", GC_PAD);
        menu_canal(2, "K3", GC_KNOB);
        menu_canal(3, "K4", GC_FADER);
    }
    cv_blit(0, 84);
    cv_begin(240, 64, K_FUNDO);
    carta(6, 0, 228, 62, K_CARTA);
#if TEM_BLE
    {
        int e = stage_ble_estado();
        menu_row(6, "BT", "BLUETOOTH", !ble_quer ? "DESLIGADO" : !set.ctrl ? "NO CONTROLADOR" :
                 e == 2 ? "CONECTADO" : e == 1 ? "PROCURANDO" : e == 3 ? "SEM R\xC1" "DIO" : "LIGANDO");
    }
#endif
    cv_text(19, 26, &F_TXT, "GLOBE de novo: sair", K_TEXTO);
    cv_text(19, 43, &F_TXT, "GLOBE + tecla ou pad: canal", K_FRACO);
    cv_blit(0, 176);
}
static void ch_poe(int g, int v)             /* o grupo g passa para o canal v (1..16, CH_TECLAS, 0: os varios do mapa) */
{
    char t[24] = "";
    uint32_t m0 = g <= GC_MOD ? roda_mask(g, kmask) : 0u, m1;
    if (v == ch_val(g))
        return;
    if (g == GC_PAD && set.ctrl)
        pads_release();                      /* a nota de um pad seguro termina no canal em que comecou */
    set.och[g] = (uint8_t)(v == ch_mapa(g, 0) ? 0 : v);
    if (g <= GC_MOD && (m1 = roda_mask(g, kmask)) != m0) {   /* a roda fora do repouso: solta no canal de antes, vale no novo */
        uint32_t o = (uint32_t)clamp(8192 + au.bend_sent * 8191 / 124, 0, 16383);
        if (g == GC_PITCH && au.bend_sent) {
            midi_many(m0 & ~m1, 0xE0u, 0u, 64u);
            midi_many(m1 & ~m0, 0xE0u, o & 127u, o >> 7);
        } else if (g == GC_MOD && au.mod_sent) {
            midi_many(m0 & ~m1, 0xB0u, mod_cc(), 0u);
            midi_many(m1 & ~m0, 0xB0u, mod_cc(), (uint32_t)au.mod_sent);
        }
    }
    changed();
    ch_nome(t, v);
    app_say(GCN[g], t);
    ui.mdraw = 1;
}
static void ch_gira(int g, int e)            /* na ordem: varios (se o mapa tem), o das teclas (menos nos pads), 1 a 16 */
{
    int v = ch_val(g), varios = ch_mapa(g, 0) == 0, p = g == GC_PAD;
    int i = v == 0 ? p - 1 : v == CH_TECLAS ? 0 : v;
    i = clamp(i + (e > 0 ? 1 : -1), p - varios, 16);
    ch_poe(g, i == p - 1 ? 0 : i == 0 ? CH_TECLAS : i);
}
static void set_kmask(uint32_t m)
{
    char t[24] = "";
    if (!m || m == kmask_get())
        return;
    set.km_lo = (uint8_t)m;
    set.km_hi = (uint8_t)(m >> 8);
    kmask = m;
    changed();
    chan_text(t, 22);
    app_say("TECLAS", t);
    ui.mdraw = 1;
}
static ENXUTA void menu_fecha(void)
{
    ui.menu = ui.mfecha = 0;
    glob_held = 0;
    plat_k5(0);
    lcd_fill(0, 26, 240, 214, K_FUNDO);      /* os vaos entre os cartoes nao sao redesenhados */
    ui.full = 1;
}
static void mpag_(int p) { ui.mpag = (uint8_t)p, ui.mdraw = 1; }
static ENXUTA void input_menu(uint32_t sh, uint32_t pads)
{
    static const int EK[4] = {EN_K1, EN_K2, EN_K3, EN_K4};
    static const uint8_t GK[4] = {0, GC_PAD, GC_KNOB, GC_FADER};
    int e, c;
    uint32_t r = glob_req;
    if (r) {
        glob_req = 0;
        ui.mfecha = 0;
        mpag_(0);
        set_kmask(r & 0xFFFFu);
    }
    if (sh & (1u << SB_LEFT | 1u << SB_RIGHT))   /* as setas: que knobs a tela mostra (todos valem sempre) */
        mpag_(sh >> SB_RIGHT & 1u);
    for (c = 0; glob_held && c < 16; c++)    /* GLOBE + pad: o canal dos pads, como no firmware de fabrica */
        if (pads >> c & 1u) {
            ui.mfecha = 0;
            mpag_(0);
            ch_poe(GC_PAD, c + 1);
        }
    if ((e = plat_enc(EK[0]))) {             /* um canal so: o primeiro dos de agora, mais ou menos um */
        uint32_t m = kmask_get();
        for (c = 0; !(m >> c & 1u); c++)
            ;
        mpag_(0);
        set_kmask(1u << clamp(c + (e > 0 ? 1 : -1), 0, 15));
    }
    for (c = 1; c < 4; c++)
        if ((e = plat_enc(EK[c])))
            mpag_(0), ch_gira(GK[c], e);
    if ((e = plat_k5(1)))
        mpag_(1), ch_gira(GC_PITCH, e);
    if ((e = plat_enc(EN_SELECT)))
        mpag_(1), ch_gira(GC_MOD, e);
    if ((e = plat_enc(EN_ALGO))) {
        int v = clamp(set.ped + (e > 0 ? 1 : -1), 0, 3);
        mpag_(1);
        if (v != set.ped) {
            set.ped = (uint8_t)v;
            if (!v)
                au.init = 0, au.n = 0;       /* AUTO: aprende de novo com o pedal solto */
            au.emin = au.eavg = au.esent = -1;   /* expressao: aprende a faixa de novo */
            changed();
        }
    }
    if ((e = plat_enc(EN_PRESET))) {         /* K8: o tom, em semitons (vale para as proximas notas) */
        mpag_(1);
        set.transp = (int8_t)clamp(set.transp + (e > 0 ? 1 : -1), -12, 12);
        changed();
        ui.head = 1;
    }
    ui.pot = (int)plat_master();  /* o K5 nao pula ao sair */
    if (set.ctrl)
        ui.pot = ui.pot * 127 / 4096;
    if (plat_ms() - ui.menu_t >= 500u)       /* a CPU e as notas */
        ui.mdraw = 1;
}
/* SCALE, CHORD, ARP e NOTE REPEAT: um toque liga e abre a tela dos ajustes (vale ao apertar); outro sai dela e a funcao continua
 * ligada; segurar 1,5 s desliga. SCALE e CHORD dividem a tela: K1 a tonica, K2 a escala, K3 o acorde, K4 o tipo */
static void esc_nome(char *t) { cat_(t, TONICA[set.esc_t]), cat_(t, " "), cat_(t, ESC_N[set.esc_k]); }
static void aco_nome(char *t)
{
    cat_(t, esc_on && esc_sete() ? "DA ESCALA" : ACO_N[set.ac_q]);
    cat_(t, " \xB7 ");
    cat_(t, TIP_N[set.ac_n]);
}
static void esc_diz(int ac)
{
    char t[32] = "";
    if (ac ? !ac_on : !esc_on)
        cat_(t, ac ? "DESLIGADO" : "DESLIGADA");
    else if (ac)
        aco_nome(t);
    else
        esc_nome(t);
    app_say(ac ? "ACORDE" : "ESCALA", t);
    ui.mdraw = 1;
}
#define COMO_SAI "Clique: sai ligado \xB7 segure: desliga"
static ENXUTA void draw_esc(void)
{
    cv_begin(240, 58, K_FUNDO);
    carta(6, 0, 228, 56, K_CARTA);
    cv_text(18, 8, &F_CAMADA, "ESCALA E ACORDE", K_BRANCO);
    cv_text(19, 36, &F_TXT, COMO_SAI, K_FRACO);
    cv_blit(0, 26);
    cv_begin(240, 92, K_FUNDO);
    carta(6, 0, 228, 90, K_CARTA);
    menu_row(8, "K1", "T\xD4NICA", TONICA[set.esc_t]);
    menu_row(28, "K2", "ESCALA", ESC_N[set.esc_k]);
    menu_row(48, "K3", "ACORDE", esc_on && esc_sete() ? "o da escala" : ACO_N[set.ac_q]);
    menu_row(68, "K4", "TIPO", TIP_N[set.ac_n]);
    cv_blit(0, 84);
    cv_begin(240, 64, K_FUNDO);
    carta(6, 0, 228, 62, K_CARTA);
    menu_row(12, "", "", esc_on ? "LIGADA" : "DESLIGADA");
    cv_text(19, 12, &F_TXT, STAGE_SMK ? "SCALE" : "PLAY", K_VERDE);
    menu_row(34, "", "", ac_on ? "LIGADO" : "DESLIGADO");
    cv_text(19, 34, &F_TXT, STAGE_SMK ? "CHORD" : "REC", K_VERDE);
#if !STAGE_SMK
    cv_text(66, 12, &F_TXT, "ESCALA", K_TEXTO);
    cv_text(66, 34, &F_TXT, "ACORDE", K_TEXTO);
#endif
    cv_blit(0, 176);
}
static const char *const DIV_N[NDIV] = {"1/4", "1/8", "1/8 TERC.", "1/16", "1/16 TERC.", "1/32"};
static const char *const SEN_N[NSEN] = {"SOBE", "DESCE", "SOBE E DESCE", "ALEAT\xD3RIO", "ORDEM TOCADA", "ACORDE"};
static void arp_diz(int nr)
{
    char t[40] = "";
    int on = nr ? nr_on : ar_on;
    if (on) {
        num_(t, set.ar_bpm);
        cat_(t, " BPM \xB7 "), cat_(t, DIV_N[nr ? nr_d() : set.ar_div]);
    }
    app_say(nr ? "REPETIR" : "ARPEJADOR", on ? t : "DESLIGADO");
    ui.mdraw = 1;
}
/* o FM-1 tem 4 knobs: os 7 ajustes do arpejador ficam em duas paginas (SELECT), e a tela marca os knobs da pagina */
#define AR_P0(k) (STAGE_SMK || !ui.mpag ? (k) : "")
#define AR_P1(k, f) (STAGE_SMK ? (k) : ui.mpag ? (f) : "")
static ENXUTA void draw_arp(void)                   /* a do ARP (menu 3) e a do NOTE REPEAT (menu 4), que tem menos ajustes */
{
    char t[16] = "", o[4] = "", d[8] = "", w[8] = "";
    int nr = ui.menu == 4;
    num_(t, set.ar_bpm), cat_(t, " BPM");
    num_(o, set.ar_oct + 1);
    num_(d, set.ar_dur), cat_(d, "%");
    num_(w, set.ar_sw), cat_(w, "%");
    cv_begin(240, 58, K_FUNDO);
    carta(6, 0, 228, 56, K_CARTA);
    cv_text(18, 8, &F_CAMADA, nr ? "REPETIR NOTAS" : "ARPEJADOR", K_BRANCO);
#if !STAGE_SMK
    if (!nr)
        cv_text(221 - text_w(&F_TXT, ui.mpag ? "< SELECT" : "SELECT >"), 14, &F_TXT, ui.mpag ? "< SELECT" : "SELECT >", K_VERDE);
#endif
    cv_text(19, 36, &F_TXT, COMO_SAI, K_FRACO);
    cv_blit(0, 26);
    cv_begin(240, 92, K_FUNDO);
    carta(6, 0, 228, 90, K_CARTA);
    menu_row(8, AR_P0("K1"), "ANDAMENTO", t);
    menu_row(28, AR_P0("K2"), "DIVIS\xC3O", DIV_N[nr ? nr_d() : set.ar_div]);
    if (nr) {
        menu_row(48, STAGE_SMK ? "K5" : "K3", "DURA\xC7\xC3O", d);
        menu_row(68, STAGE_SMK ? "K7" : "K4", "SWING", set.ar_sw == 50 ? "RETO" : w);
    } else {
        menu_row(48, AR_P0("K3"), "SENTIDO", SEN_N[set.ar_modo]);
        menu_row(68, AR_P0("K4"), "OITAVAS", o);
    }
    cv_blit(0, 84);
    cv_begin(240, 64, K_FUNDO);
    carta(6, 0, 228, 62, K_CARTA);
    if (nr) {
        cv_text(19, 6, &F_TXT, "Repete enquanto voc\xEA segura", K_TEXTO);
        cv_text(19, 24, &F_TXT, "Andamento, dura\xE7\xE3o e swing:", K_FRACO);
        cv_text(19, 42, &F_TXT, "os mesmos do arpejador", K_FRACO);
    } else {
        menu_row(6, AR_P1("K5", "K1"), "DURA\xC7\xC3O", d);
        menu_row(24, AR_P1("K6", "K2"), "SEGURAR", set.ar_seg ? "SIM" : "N\xC3O");
        menu_row(42, AR_P1("K7", "K3"), "SWING", set.ar_sw == 50 ? "RETO" : w);
    }
    cv_blit(0, 176);
}
#define ESC_SEGURA 1500u                     /* eram 3 s; ele achou demorado para quem esta tocando (28/12) */
static ENXUTA void input_esc(uint32_t btn)          /* os quatro botoes */
{
    static const uint8_t BT[4] = {STAGE_SMK ? B_SEL : B_PLAY, STAGE_SMK ? B_ENV : B_REC, B_ARP, STAGE_SMK ? B_LFO : B_SEQ}, TELA[4] = {2, 2, 3, 4};
    static const char *const NOME[4] = {"ESCALA", "ACORDE", "ARPEJADOR", "REPETIR"};
    static volatile uint8_t *const ON[4] = {&esc_on, &ac_on, &ar_on, &nr_on};
    static uint32_t t[4];
    static uint8_t feito[4];                 /* 1: ja avisou que segurar desliga; 2: nada mais a fazer ate soltar */
    uint32_t r = esc_req, dt;
    int i;
    esc_held = btn >> BT[0] & 1u;
    if (r) {                                 /* SCALE + tecla SC: a tonica */
        esc_req = 0;
        set.esc_t = (uint8_t)(r & 15u);
        esc_on = 1, feito[0] = 2;
        changed();
        if (ui.menu == 2)                    /* (foi o atalho, e nao um toque para ver os ajustes) */
            menu_fecha();
        esc_diz(0);
    }
    for (i = 0; i < 4; i++) {
        if (!(btn >> BT[i] & 1u)) {
            t[i] = 0;
            continue;
        }
        if (!t[i]) {
            t[i] = desde_ja(), feito[i] = 0;
            if (ui.menu == TELA[i] && *ON[i]) {
                menu_fecha();                /* sai, e continua ligado */
            } else {
                *ON[i] = 1;
                if (i >= 2)
                    *ON[5 - i] = 0;          /* ARP ou NOTE REPEAT: ligar um desliga o outro */
                ui.menu = TELA[i], ui.mfecha = 0;
#if !STAGE_SMK
                ui.mpag = 0;
#endif
                glob_held = 0;
                ui.hold_k = -1, ui.rst_t = 0;
            }
            i >= 2 ? arp_diz(i == 3) : esc_diz(i);
        }
        dt = plat_ms() - t[i];
        if (!feito[i] && dt >= 600u) {
            feito[i] = 1;
            app_say(NOME[i], "SEGURE: DESLIGA");
        } else if (feito[i] == 1 && dt >= ESC_SEGURA) {
            feito[i] = 2;
            *ON[i] = 0;
            if (ui.menu == TELA[i])
                menu_fecha();
            i >= 2 ? arp_diz(i == 3) : esc_diz(i);
        }
    }
}
/* de que knob vem cada ajuste. No FM-1 os quatro ja foram lidos (fk) e a pagina diz para quem valem */
#if STAGE_SMK
#define AR_E1 plat_enc(EN_K1)
#define AR_E2 plat_enc(EN_K2)
#define AR_E3 plat_enc(EN_K3)
#define AR_E4 plat_enc(EN_K4)
#define AR_E5 plat_k5(1)
#define AR_E6 plat_enc(EN_SELECT)
#define AR_E7 plat_enc(EN_ALGO)
#define ES_E1 AR_E1
#define ES_E2 AR_E2
#define ES_E3 AR_E3
#define ES_E4 AR_E4
#else
static int fk[4];
#define AR_E1 (ui.mpag ? 0 : fk[0])
#define AR_E2 (ui.mpag ? 0 : fk[1])
#define AR_E3 (ui.mpag ? 0 : fk[2])
#define AR_E4 (ui.mpag ? 0 : fk[3])
#define AR_E5 (nr ? fk[2] : ui.mpag ? fk[0] : 0)
#define AR_E6 (ui.mpag ? fk[1] : 0)
#define AR_E7 (nr ? fk[3] : ui.mpag ? fk[2] : 0)
#define ES_E1 fk[0]
#define ES_E2 fk[1]
#define ES_E3 fk[2]
#define ES_E4 fk[3]
#endif
static ENXUTA void input_menu3(int nr)              /* os knobs na tela do arpejador (ou do NOTE REPEAT): mexer tambem liga */
{
    static uint32_t tk;
    uint32_t w = plat_ms();
    int e, x = 0;
    if ((e = AR_E1)) {             /* girando depressa anda de 5 em 5 */
        set.ar_bpm = (uint8_t)clamp(set.ar_bpm + (e > 0 ? 1 : -1) * (w - tk < 45u ? 5 : 1), 40, 240), tk = w, x = 1;
    }
    if ((e = AR_E2)) {
        int v = clamp((nr ? nr_d() : set.ar_div) + (e > 0 ? 1 : -1), 0, NDIV - 1);
        if (nr)
            set.nr_div = (uint8_t)(v + 1);
        else
            set.ar_div = (uint8_t)v;
        x = 1;
    }
    if ((e = AR_E3) && !nr)
        set.ar_modo = (uint8_t)clamp(set.ar_modo + (e > 0 ? 1 : -1), 0, NSEN - 1), x = 1;
    if ((e = AR_E4) && !nr)
        set.ar_oct = (uint8_t)clamp(set.ar_oct + (e > 0 ? 1 : -1), 0, 3), x = 1;
    if ((e = AR_E5))
        set.ar_dur = (uint8_t)clamp(set.ar_dur + (e > 0 ? 5 : -5), 10, 100), x = 1;
    if ((e = AR_E6) && !nr)
        set.ar_seg = e > 0, x = 1;
    if ((e = AR_E7))
        set.ar_sw = (uint8_t)clamp(set.ar_sw + (e > 0 ? 1 : -1), 50, 75), x = 1;
    if (STAGE_SMK)
        plat_enc(EN_PRESET);
    if (x)
        ar_on = !nr, nr_on = (uint8_t)nr, changed(), arp_diz(nr);
    if (STAGE_SMK)
        ui.pot = (int)plat_master();
    if (set.ctrl)
        ui.pot = ui.pot * 127 / 4096;
}
static ENXUTA void input_menu2(void)                /* os knobs, com a tela aberta: mexer tambem liga */
{
    int e;
    if ((e = ES_E1))
        set.esc_t = (uint8_t)((set.esc_t + (e > 0 ? 1 : 11)) % 12), esc_on = 1, changed(), esc_diz(0);
    if ((e = ES_E2))
        set.esc_k = (uint8_t)clamp(set.esc_k + (e > 0 ? 1 : -1), 0, NESC - 1), esc_on = 1, changed(), esc_diz(0);
    if ((e = ES_E3)) {
        if (!(esc_on && esc_sete()))         /* (com uma escala de 7 notas, quem escolhe o acorde e ela) */
            set.ac_q = (uint8_t)clamp(set.ac_q + (e > 0 ? 1 : -1), 0, NACO - 1), changed();
        ac_on = 1, esc_diz(1);
    }
    if ((e = ES_E4))
        set.ac_n = (uint8_t)clamp(set.ac_n + (e > 0 ? 1 : -1), 0, NTIP - 1), ac_on = 1, changed(), esc_diz(1);
    if (STAGE_SMK) {
        plat_k5(1), plat_enc(EN_SELECT), plat_enc(EN_ALGO), plat_enc(EN_PRESET);
        ui.pot = (int)plat_master();
    }
    if (set.ctrl)
        ui.pot = ui.pot * 127 / 4096;
}
#if DOIS
/* ---------------------------------------------- dois teclados, cada um com o seu timbre */
static ENXUTA void lado_eventos(void)               /* o audio recebe os timbres do teclado da vez */
{
    ev_put(EV_MAIN, set.main);
    ev_put(EV_LAYER, set.layer);
    ev_put(EV_MOCT, (uint32_t)(set.moct + 2));
    ev_put(EV_LOCT, (uint32_t)(set.loct + 2));
}
static ENXUTA void lado_vai(int l)
{
    if (l == set.lado)
        return;
    lado_troca();
    ui.hold_k = -1;
    ui.edit = 0;
    changed();
    ui.head = ui.cards = ui.knobs = 1;
    pads_light();
}
/* o orgao e o piano eletrico sao um motor so: nao tocam nos dois teclados ao mesmo tempo */
static int um_so(int a, int b)
{
    const pkb_slot *x = pk_slot(a), *y = pk_slot(b);
    return x && y && x->type == y->type && (x->type == T_ORGAN || x->type == T_RHODES);
}
static int ocupado(int s) { return um_so(s, set.u[0]) || um_so(s, set.u[1]); }   /* o outro teclado ja usa esse motor? */
static ENXUTA void dois_pad(int l, int s)           /* um pad: em cima, o timbre das teclas daqui; embaixo, o do teclado USB; dois juntos, o layer */
{
    if (!pk_slot(s))
        return;
    lado_vai(l);
    if (ocupado(s)) {
        app_say("OUTRO TECLADO", "J\xC1 USA ESSE TIPO");
        return;
    }
    if (s != set.main && set.main / 8 == ui.tb && (plat_pads_held() >> ((set.main & 7) + 8 * l) & 1u)) {
        ui.hold_k = -1;
        if (um_so(s, set.main))
            app_say("LAYER", "S\xD3 UM DESSE POR VEZ");
        else if (s != set.layer)
            choose(1, s);
        return;
    }
    ui.tira = s == set.main;
    if (!ui.tira) {
        if (set.layer != S_OFF)
            choose(1, set.layer);
        choose(0, s);
    }
    ui.hold_k = s;
    ui.hold_t = plat_ms();
}
static ENXUTA void dois_ajusta(void)                /* a cada volta: o teclado entrou, saiu, ou a escolha mudou */
{
    int i, quer = (tecl_usb == 1u || tecl_bt == 1u) && !set.junto && !set.ctrl;
    if (quer == dois_on)
        return;
    vol_fora = 100;                          /* juntou, separou ou o teclado saiu: o volume que o outro teclado mandou nao passa de um jeito para o outro */
    if (quer) {                              /* o teclado USB volta com os timbres dele; na primeira vez, com os daqui */
        for (i = 2; i < 6; i++)
            if (set.u[i] > 100u)
                set.u_ok = 0;
        if (!set.u_ok || !pk_slot(set.u[0]) || (int8_t)set.u[6] < -2 || (int8_t)set.u[6] > 2 || (int8_t)set.u[7] < -2 || (int8_t)set.u[7] > 2) {
            set.u[0] = set.main, set.u[1] = S_OFF, set.u[2] = set.lmain, set.u[3] = 60, set.u[4] = set.reverb, set.u[5] = 30, set.u[6] = (uint8_t)set.moct, set.u[7] = 0;
            set.u_ok = 1;
        }
        if (set.u[1] != S_OFF && (!pk_slot(set.u[1]) || set.u[1] == set.u[0] || um_so(set.u[1], set.main) || um_so(set.u[1], set.layer)))
            set.u[1] = S_OFF;
        for (i = 0; i < NUSO && (um_so(set.u[0], set.main) || um_so(set.u[0], set.layer)); i++)
            if (pk_slot(i) && i != set.u[1])
                set.u[0] = (uint8_t)i;       /* os dois no mesmo orgao: o de la vai para o primeiro que puder */
        dois_on = 1;
        lado_troca();
        lado_eventos();
        lado_troca();
    } else {
        if (set.lado)
            lado_troca();
        set.lado = 1;                        /* as partes do teclado USB calam */
        ev_put(EV_MAIN, S_OFF);
        ev_put(EV_LAYER, S_OFF);
        set.lado = 0;
        dois_on = 0;
        ui.edit = 0;
    }
    ui.hold_k = -1;
    changed();
    ui.head = ui.cards = ui.knobs = 1;
    pads_light();
}
#endif
#if TEM_BLE
#define BT_TELA (STAGE_SMK ? ui.menu == 5 : ui.menu == 1 && ui.mpag)   /* a tela do Bluetooth esta aberta */
#define BT_QUER (*(STAGE_SMK ? &bt_tq : &ble_quer))
static int bt_quantos(void)
{
    char n[21];
    int i = 0;
    while (i < 8 && stage_ble_achado(i, n))
        i++;
    return i;
}
/* a tela do Bluetooth: enquanto ela esta aberta e nada esta conectado, o FM-1 procura sozinho. A lista: os aparelhos achados e,
 * no fim, o que mais da para fazer. SELECT (ou K1) escolhe a linha, SAVE faz. Devolve o que a linha i faz (-1: nao ha linha) */
enum { BL_NADA, BL_LIGA, BL_SOLTA, BL_ESPERA, BL_PROCURA, BL_DESLIGA, BL_JUNTO, BL_PC };
static int bt_linha(int i, char *t)          /* t: 40 bytes */
{
    int e = stage_ble_estado(), d = stage_ble_aparelho(), n;
    t[0] = 0;
    if (e == 3)
        n = 0;
    else if (e == 2 || d >= 2) {
        n = STAGE_SMK && (e == 2 || d == 4);
        if (n && i == 0) {
            cat_(t, set.junto ? "Timbres: JUNTOS" : "Timbres: SEPARADOS");
            return BL_JUNTO;
        }
        if (n && i == 1) {
            cat_(t, set.pc_fora == 1u ? "Program Change: LIGADO" : "Program Change: DESLIGADO");
            return BL_PC;
        }
        n *= 2;
        if (d >= 2 && i == n++) {
            cat_(t, d == 4 ? "Soltar este aparelho" : "Cancelar");
            return BL_SOLTA;
        }
    } else if (bt_espera) {
        n = 1;
        if (i == 0) {
            cat_(t, "Procurar aparelhos");
            return BL_PROCURA;
        }
    } else {
        n = d == 1 ? bt_quantos() : 0;
        if (i < n) {
            stage_ble_achado(i, t);
            if (!t[0])
                cat_(t, "(sem nome)");
            return BL_LIGA;
        }
        if (!n) {
            n = 1;
            if (i == 0) {
                cat_(t, "Nenhum aparelho ainda");
                return BL_NADA;
            }
        }
        if (i == n++) {
            cat_(t, "Conectar pelo celular");
            return BL_ESPERA;
        }
    }
    if (i == n) {
        cat_(t, "Desligar o Bluetooth");
        return BL_DESLIGA;
    }
    return -1;
}
static ENXUTA void draw_bt(void)
{
    char t[48] = "", q[8] = "";
    int e = stage_ble_estado(), d = stage_ble_aparelho(), cod = stage_ble_codigo(), achou = d == 1 ? bt_quantos() : 0, i, top, a, n;
    cv_begin(240, 58, K_FUNDO);
    carta(6, 0, 228, 56, K_CARTA);
    cv_text(18, 8, &F_CAMADA, "BLUETOOTH", K_BRANCO);
    if (cod >= 0) {
        cat_(t, "Digite nele: ");
        for (i = 100000; i; i /= 10)
            q[0] = (char)('0' + cod / i % 10), q[1] = 0, cat_(t, q);
    } else if (d == 4) {
        cat_(t, "Conectado: "), cat_(t, bt_nome);
    } else if (d >= 2) {
        cat_(t, "Conectando: "), cat_(t, bt_nome);
    } else if (achou) {
        num_(t, achou), cat_(t, achou > 1 ? " aparelhos achados" : " aparelho achado");
    } else {
        cat_(t, e == 3 ? "Sem r\xE1" "dio neste aparelho" : e == 2 ? "Celular ou computador conectado" : e == 0 ? "Ligando..." :
             bt_espera ? (STAGE_SMK ? "No app: Stage 37" : "No app: Stage 37 FM-1") : "Procurando aparelhos...");
    }
    cv_text(19, 36, &F_TXT, t, e == 2 || d == 4 || cod >= 0 || achou ? K_VERDE : K_TEXTO);
    cv_blit(0, 26);
    for (n = 0; bt_linha(n, t) >= 0; n++)
        ;
    top = bt_sel > 3 ? bt_sel - 3 : 0;       /* quatro linhas na tela; a lista anda junto com a escolhida */
    cv_begin(240, 92, K_FUNDO);
    carta(6, 0, 228, 90, K_CARTA);
    for (i = top; i < n && i < top + 4; i++) {
        int32_t y = 5 + 20 * (i - top);
        a = bt_linha(i, t);
        if (i == bt_sel && a != BL_NADA)
            cv_rect(6, y, 3, 18, K_VERDE);
        cv_text(19, y, &F_TXT, t, a == BL_NADA ? K_FRACO : i == bt_sel ? K_VERDE : a == BL_LIGA ? K_BRANCO : K_TEXTO);
    }
    if (n > top + 4)
        cv_text(210, 65, &F_TXT, "...", K_FRACO);
    cv_blit(0, 84);
    cv_begin(240, 64, K_FUNDO);
    carta(6, 0, 228, 62, K_CARTA);
    a = bt_linha(bt_sel, t);
    cv_text(19, 14, &F_TXT, a == BL_NADA ? "Ligue o Bluetooth do outro" : STAGE_SMK ? (a == BL_LIGA ? "< > escolhe, PLAY conecta" : "< > escolhe, PLAY confirma") : a == BL_LIGA ? "SELECT escolhe, SAVE conecta" : "SELECT escolhe, SAVE confirma", K_TEXTO);
    cv_text(19, 34, &F_TXT, STAGE_SMK ? "BT: sair (segue ligado)" : "GLO: sair", K_FRACO);
    cv_blit(0, 176);
}
static void bt_abre(void)                    /* a tela abriu: liga o radio, se preciso, e ja procura */
{
    bt_sel = bt_espera = 0;
    if (!BT_QUER) {
        ev_put(EV_OFF, 0);                   /* o som cala enquanto o radio liga */
        BT_QUER = 1;
    }
}
/* a cada quadro: a busca, os avisos; quem sai nao deixa nota presa */
static void bt_passo(void)
{
    static int e0, d0, n0;
    static uint8_t aberta;
    static uint32_t t;
    int e = stage_ble_estado(), d = stage_ble_aparelho(), quer;
    int n = d == 1 ? bt_quantos() : 0;
    if (STAGE_SMK && set.ctrl) {             /* o controlador tem o jeito dele (input_bt) */
        if (tecl_bt == 1u)
            tecl_bt = 2;
        bt_on = aberta = 0, e0 = d0 = n0 = 0;
        return;
    }
    if (BT_TELA != aberta) {
        aberta ^= 1u;
        if (aberta)
            bt_abre();
    }
    if (e != e0 || d != d0)                  /* outra lista: volta para a primeira linha */
        bt_sel = 0;
    else if (n != n0 && bt_sel >= (n0 ? n0 : 1))     /* a lista cresceu ou encolheu com a escolha numa das linhas do fim */
        bt_sel = (uint8_t)(bt_sel + (n ? n : 1) - (n0 ? n0 : 1));
    else if (n && bt_sel >= n && n < n0)
        bt_sel = (uint8_t)(n - 1);
    if (n != n0)
        ui.mdraw = 1;
    n0 = n;
    quer = BT_QUER && aberta && e == 1 && d < 2 && !bt_espera;
    if (quer != (d == 1) && d < 2 && plat_ms() - t >= 300u)
        t = plat_ms(), stage_ble_procura(quer);
    if (e != e0) {
        if (e == 2)
            app_say("BLUETOOTH", "CONECTADO");
        else if (e == 3)
            app_say("BLUETOOTH", "SEM R\xC1" "DIO");
        else if (e0 == 2)
            app_say("BLUETOOTH", BT_QUER ? "APARELHO SAIU" : "DESLIGADO");
    }
    if (d != d0) {
        if (d == 4)
            app_say("CONECTADO", bt_nome);
        else if (d < 2 && d0 == 4)
            app_say("BLUETOOTH", BT_QUER ? "APARELHO SAIU" : "DESLIGADO");
        else if (d < 2 && d0 >= 2 && BT_QUER)
            app_say("BLUETOOTH", "N\xC3O CONECTOU");
    }
    if (!STAGE_SMK && ((e0 == 2 && e != 2) || (d0 == 4 && d != 4)))
        ev_put(EV_OFF, 0), de_fora[0] = FORA_VOLTA;   /* quem saiu nao deixa nota presa nem o volume la embaixo */
    if (e != e0 || d != d0)
        ui.head = ui.mdraw = 1;
    if (STAGE_SMK && bt_on != (e == 2 || d == 4))
        tecl_bt = bt_on ? 2u : 1u;
    bt_on = (uint8_t)(e == 2 || d == 4);
    e0 = e, d0 = d;
}
static ENXUTA void input_bt_tela(int gira, int save)
{
    char t[40];
    int a = bt_linha(bt_sel, t);
    if (gira) {
        int s = bt_sel + (gira > 0 ? 1 : -1);
        if (s >= 0 && bt_linha(s, t) >= 0)
            bt_sel = (uint8_t)s;
    }
    if (save && a == BL_LIGA) {
        bt_nome[0] = 0;
        if (!stage_ble_achado(bt_sel, bt_nome) || stage_ble_conecta(bt_sel))
            app_say("BLUETOOTH", "N\xC3O CONECTOU");
    } else if (save && a == BL_NADA) {
        app_say("PROCURANDO", "ESPERE UM POUCO");
    } else if (save && a == BL_SOLTA) {
        stage_ble_solta();
    } else if (save && (a == BL_ESPERA || a == BL_PROCURA)) {
        bt_espera = a == BL_ESPERA;
        bt_sel = 0;
    } else if (save && a == BL_DESLIGA) {
        ev_put(EV_OFF, 0);
        BT_QUER = 0;
        menu_fecha();
        app_say("BLUETOOTH", "DESLIGADO");
    }
    if (save && a == BL_JUNTO)
        set.junto ^= 1u, changed();
    if (save && a == BL_PC)
        set.pc_fora = set.pc_fora != 1u, changed();
    if (gira | save)
        ui.mdraw = 1;
    if (plat_ms() - ui.menu_t >= 500u)       /* a lista e o estado */
        ui.mdraw = 1;
}
#endif
#include "pen_som.h"                         /* o timbre que toca do pendrive */
#include "pen_tela.h"                        /* a tela e os botoes do pendrive (SEQ) */
#include "pen_vin.h"                         /* a vinheta: um WAV do pendrive num pad de sample */
/* o botao de oitava fica aceso enquanto a oitava (da camada que as setas escolheram) estiver fora do lugar */
static uint32_t oct_leds(int o) { return o < 0 ? 1u << B_OCTDN : o > 0 ? 1u << B_OCTUP : 0u; }
static ENXUTA void slot_save(int s)                 /* guarda os ajustes do timbre (segurar o pad, ou a tecla, 3 s) */
{
    S8(s_lvl, s) = set.lmain;
    S8(s_rev, s) = set.reverb;
    S8(s_rel, s) = S8(rel, s);
    S8(s_atk, s) = S8(atk, s);
    S8(s_oct, s) = set.moct;
    S8(s_tone, s) = S8(tone, s);
    S8(s_fx, s) = S8(fx, s);
#if STAGE_SMK
    memcpy(set.s_x[s], set.x[s], PK_NX);
#endif
    poe_salvo(s, 1);
    set.s_quem[s] = nome_marca(s);
    changed();
    app_say("TIMBRE", "AJUSTES SALVOS");
}
static ENXUTA void slot_reset(void)                 /* o timbre principal volta ao de fabrica */
{
    poe_salvo(set.main, 0);
    slot_load(set.main, 0);
    ev_put(EV_MOCT, (uint32_t)(set.moct + 2));
    changed();
    ui.head = ui.cards = ui.knobs = 1;
    app_say("TIMBRE", "PADR\xC3O DE F\xC1" "BRICA");
}
static ENXUTA void octave_step(int d)               /* OCTAVE -/+ nos timbres: a oitava do timbre ou a do layer */
{
    if (ui.edit && set.layer != S_OFF) {
        set.loct = (int8_t)clamp(set.loct + d, -2, 2);
        ev_put(EV_LOCT, (uint32_t)(set.loct + 2));
        say_n("OITAVA DO LAYER", set.loct, 1);
    } else {
        set.moct = (int8_t)clamp(set.moct + d, -2, 2);
        ev_put(EV_MOCT, (uint32_t)(set.moct + 2));
        if (set.layer != S_OFF)
            say_n("OITAVA DO TIMBRE", set.moct, 1);
    }
    changed();
    ui.head = ui.cards = 1;
}
#if !STAGE_SMK
/* FM-1, o modulo de som: as teclas brancas escolhem os timbres; as notas vem pela entrada MIDI (midi_poll) */
static int held_3s(uint32_t down, uint32_t *t, uint8_t *done)   /* 1 uma vez, quando chega a 3 s seguro */
{
    if (!down) {
        *t = 0;
        return 0;
    }
    if (!*t) {
        *t = desde_ja(), *done = 0;
        return 0;
    }
    if (!*done && plat_ms() - *t >= 3000u) {
        *done = 1;
        return 1;
    }
    return 0;
}
/* GLO: os ajustes gerais do FM-1. O canal MIDI que ele ouve fica em set.och[0] (0: todos) */
static ENXUTA void draw_glo(void)
{
    char t[40] = "", c[16] = "", k[8] = "";
#if BT_MOD
    if (ui.mpag) {
        draw_bt();
        return;
    }
#endif
    cv_begin(240, 58, K_FUNDO);
    carta(6, 0, 228, 56, K_CARTA);
    cv_text(18, 8, &F_CAMADA, "AJUSTES", K_BRANCO);
    num_(t, (int)plat_cpu_pct());
    cat_(t, "% CPU \xB7 ");
    num_(t, pk_voices());
    cat_(t, " notas \xB7 ");
    num_(t, (int)plat_xruns());
    cat_(t, " falhas");
    cv_text(19, 36, &F_TXT, t, K_FRACO);
    cv_blit(0, 26);
    t[0] = 0;
    if (set.och[0])
        num_(c, set.och[0]);
    else
        cat_(c, "TODOS");
    cat_(t, set.transp > 0 ? "+" : "");
    num_(t, set.transp);
    num_(k, set.rsize);
    cv_begin(240, 92, K_FUNDO);
    carta(6, 0, 228, 90, K_CARTA);
    menu_row(8, "K1", "CANAL MIDI", c);
    menu_row(28, "K2", "VELOCITY", CURVA[set.curve]);
    menu_row(48, "K3", "TRANSPOSE", t);
    menu_row(68, "K4", "SALA DO REVERB", k);
    cv_blit(0, 84);
    cv_begin(240, 64, K_FUNDO);
    carta(6, 0, 228, 62, K_CARTA);
    cv_text(19, 14, &F_TXT, "GLO de novo: sair", K_TEXTO);
    cv_text(19, 34, &F_TXT, BT_MOD ? "EDIT: Bluetooth" : "Canal: o do teclado ligado nele", K_FRACO);
    cv_blit(0, 176);
}
static ENXUTA void input_glo(void)
{
    if (fk[0]) {
        int v = clamp(set.och[0] + (fk[0] > 0 ? 1 : -1), 0, 16);
        if (v != set.och[0])
            ev_put(EV_OFF, 0);               /* as notas do canal de antes nao ficam presas */
        set.och[0] = (uint8_t)v;
    }
    if (fk[1])
        set.curve = (uint8_t)clamp(set.curve + (fk[1] > 0 ? 1 : -1), 0, 3);
    if (fk[2])
        set.transp = (int8_t)clamp(set.transp + (fk[2] > 0 ? 1 : -1), -12, 12);
    if (fk[3])
        step(&set.rsize, fk[3]);
    if (fk[0] | fk[1] | fk[2] | fk[3])
        changed(), ui.head = ui.mdraw = 1;
    if (plat_ms() - ui.menu_t >= 500u)       /* a CPU e as notas */
        ui.mdraw = 1;
}
static ENXUTA void input_fm1(void)
{
    static const uint8_t WK[16] = PLAT_WHITE_KEYS;
    static const char *const PG[3] = {"TIMBRE", "MISTURA", "EQUALIZADOR"};
    static uint32_t keys0, sv_t, rs_t;
    static uint8_t sv_done, rs_done;
#if BT_MOD || PEN
    static uint8_t save_bt;                  /* o SAVE foi da tela do Bluetooth ou do pendrive: so volta a salvar depois de solto */
#endif
#if BT_MOD
    static uint8_t pt_done;
    static uint32_t pt_t;
    const uint32_t PT = 1u << 1;             /* a primeira tecla preta */
#endif
#if PEN
    const uint32_t PD = 1u << 3;             /* a segunda tecla preta */
#endif
    uint32_t btn = plat_buttons(), hit = btn & ~ui.btn, keys = plat_keys(), kh = keys & ~keys0, b, db, lit, dim = 0;
    int k1 = plat_enc(EN_K1), k2 = plat_enc(EN_K2), k3 = plat_enc(EN_K3), k4 = plat_enc(EN_K4);
    int e, s, i, pg0 = ui.page, menu, par = 0;
    keys0 = keys;
    ui.btn = btn;
    fk[0] = k1, fk[1] = k2, fk[2] = k3, fk[3] = k4;
    if (hit >> B_GLO & 1u) {                 /* GLO: abre os ajustes; de novo (ou com outra tela de ajustes aberta) fecha */
        if (ui.menu)
            menu_fecha();
#if PEN
        else if (pt.aberta)
            pen_fecha_tela();
#endif
        else
            ui.menu = ui.mdraw = 1, ui.mpag = ui.mfecha = 0, ui.hold_k = -1;
    }
    e = plat_enc(EN_SELECT);
#if BT_MOD
    if (!(keys & PT)) {                      /* a primeira tecla preta, segura por 1 s: a tela do Bluetooth */
        if (pt_t && !pt_done)
            app_say("BLUETOOTH", "SEGURE 1 SEGUNDO");
        pt_t = pt_done = 0;
    } else if (!pt_t) {
        pt_t = desde_ja();
    } else if (!pt_done && plat_ms() - pt_t >= 1000u) {
        pt_done = 1;
        ui.menu = ui.mdraw = ui.mpag = 1, ui.mfecha = 0, ui.hold_k = -1;
    }
#else
    if (kh & 1u << 1)                        /* a tecla do Bluetooth, no firmware sem ele */
        app_say("BLUETOOTH", "N\xC3O INSTALADO");
#endif
#if PEN
    pen_tecla_fm1(!!(keys & PD));            /* a segunda tecla preta, segura por 1 s: a tela do pendrive */
#else
    if (kh & 1u << 3)
        app_say("PENDRIVE", "N\xC3O INSTALADO");
#endif
    input_esc(btn);
#if PEN
    if (pt.aberta && !ui.menu) {             /* a tela do pendrive: SELECT, SAVE e os quatro knobs sao dela */
        pen_controles_fm1(e, k1, k2, k3, (int)(hit >> B_SAVE & 1u));
        save_bt = 1, e = k1 = k2 = k3 = k4 = 0;
        hit &= ~(1u << B_EDIT);
    }
#endif
    if ((menu = ui.menu)) {                  /* com uma tela de ajustes aberta, os quatro knobs sao dela */
#if BT_MOD
        if (menu == 1 && ui.mpag)
            input_bt_tela(e ? e : k1, (int)(hit >> B_SAVE & 1u)), save_bt = 1, e = 0;   /* (o SELECT anda na lista) */
        else
#endif
        if (menu == 1)
            input_glo();
        else if (menu == 2)
            input_menu2();
        else
            input_menu3(menu == 4);
        k1 = k2 = k3 = k4 = 0;
    }
    if (pc_req) {                            /* Program Change do outro teclado: 1 a 16 */
        s = (int)pc_req - 1, pc_req = 0;
        if (s < NUSO && pk_slot(s))
            choose(0, s);
    }
    if (hit & (1u << B_OCTDN | 1u << B_OCTUP))
        octave_step(hit >> B_OCTUP & 1u ? 1 : -1);
    if (hit >> B_FX & 1u) {                  /* FX: panico (e o volume que o outro teclado mandou volta ao cheio) */
        ev_put(EV_OFF, 0);
        vol_fora = 100, apply();
        app_say("P\xC2NICO", "NOTAS SOLTAS");
    }
    if (hit >> B_LFO & 1u) {                 /* LFO: Leslie */
        set.fast ^= 1u;
        changed();
        app_say("LESLIE", set.fast ? "R\xC1PIDO" : "LENTO");
    }
    if (hit >> B_HOME & 1u) {                /* HOME: segura as notas, como o pedal */
        fm_hold ^= 1u;
        app_say("SEGURAR NOTAS", fm_hold ? "LIGADO" : "DESLIGADO");
    }
    if (hit >> B_SEL & 1u) {                 /* SEL: os knobs da pagina TIMBRE e a oitava ajustam o timbre ou o layer */
        if (set.layer == S_OFF) {
            app_say("SEM LAYER", "APERTE DUAS TECLAS");
        } else {
            ui.edit ^= 1;
            ui.cards = ui.knobs = 1;
            app_say("AJUSTAR", ui.edit ? "O LAYER" : "O TIMBRE");
        }
    }
    if (menu) {                              /* EDIT ou SELECT: a pagina dos knobs; no arpejador, a dos ajustes dele */
        if ((menu == 3 || (BT_MOD && menu == 1)) && (e || (hit >> B_EDIT & 1u)))
            mpag_(e ? e > 0 : !ui.mpag);
    } else {
        if (hit >> B_EDIT & 1u)
            ui.page = (uint8_t)((ui.page + 1) % 3);
        if (e)
            ui.page = (uint8_t)clamp(ui.page + (e > 0 ? 1 : -1), 0, 2);
    }
    if (ui.page != pg0) {
        ui.knobs = 1;
        app_say("KNOBS", PG[ui.page]);
    }
    for (i = 0; i < 16; i++)                 /* teclas brancas: um timbre em cada uma. par: duas entraram nesta leitura */
        if (kh >> WK[i] & 1u) {
            if (!pk_slot(i)) {
                app_say("TECLA SEM TIMBRE", "ESCOLHA NO SITE");
                ui.hold_k = -1;
            } else if (i != set.main && keys >> WK[set.main] & 1u) {   /* junto com a do timbre: o layer */
                if (i != set.layer)
                    choose(1, i);
                ui.hold_k = -1, par = 1;
            } else {                         /* sozinha: so este timbre */
                if (i != set.main) {
                    if (set.layer != S_OFF)
                        choose(1, set.layer);
                    choose(0, i);
                }
                ui.hold_k = par ? -1 : i;    /* a do timbre de agora: o layer so sai quando ela soltar (pode ser para salvar) */
                ui.hold_t = plat_ms();
            }
        }
    if (ui.hold_k >= 0) {                    /* a tecla do timbre: um toque tira o layer; segurar 3 s salva os ajustes */
        if (!(keys >> WK[ui.hold_k] & 1u) || ui.hold_k != set.main) {
            if (ui.hold_k == set.main && set.layer != S_OFF && plat_ms() - ui.hold_t < 1000u)
                choose(1, set.layer);
            ui.hold_k = -1;
        } else if (plat_ms() - ui.hold_t >= 3000u) {
            s = ui.hold_k;
            ui.hold_k = -1;
            slot_save(s);
        }
    }
#if BT_MOD
    bt_passo();
#endif
#if BT_MOD || PEN
    if (!(btn >> B_SAVE & 1u) && !(BT_MOD && ui.menu == 1 && ui.mpag))
        save_bt = 0;
    if (held_3s(save_bt ? 0u : btn >> B_SAVE & 1u, &sv_t, &sv_done))
#else
    if (held_3s(btn >> B_SAVE & 1u, &sv_t, &sv_done))
#endif
        slot_save(set.main);
#if BT_MOD || PEN
    if ((hit >> B_SAVE & 1u) && !save_bt)
#else
    if (hit >> B_SAVE & 1u)                  /* um toque so nao salva nem apaga nada: a tela diz o que falta */
#endif
        app_say("SALVAR", "SEGURE 3 SEGUNDOS");
    if (hit >> B_ENV & 1u)
        app_say("DE F\xC1" "BRICA", "SEGURE 3 SEGUNDOS");
    if (held_3s(btn >> B_ENV & 1u, &rs_t, &rs_done))
        slot_reset();
    if ((e = plat_enc(EN_PRESET))) {         /* PRESET: o proximo timbre (pula os vazios e o do layer) */
        for (s = set.main, i = 0; i < NUSO; i++) {
            s = (s + (e > 0 ? 1 : NUSO - 1)) % NUSO;
            if (pk_slot(s) && s != set.layer)
                break;
        }
        if (i < NUSO && s != set.main)
            choose(0, s);
    }
    if ((e = plat_enc(EN_ALGO))) {           /* ALGORITHM: o layer; antes do primeiro, desligado */
        for (s = set.layer == S_OFF ? -1 : set.layer, i = 0; i <= NUSO; i++) {
            s += e > 0 ? 1 : -1;
            if (s < -1) s = NUSO - 1;
            if (s >= NUSO) s = -1;
            if (s < 0 || (pk_slot(s) && s != set.main && !(is_organ(s) && is_organ(set.main))))
                break;
        }
        if (s < 0) {
            if (set.layer != S_OFF)
                choose(1, set.layer);
        } else if (s != set.layer) {
            choose(1, s);
        }
    }
    if (ui.page == 0) {                      /* TIMBRE */
        if (k1) step(&S8(tone, edit_slot()), k1);
        if (k2 && has_atk()) step(&S8(atk, edit_slot()), k2);
        if (k3 && has_rel()) step(&S8(rel, edit_slot()), k3);
        if (k4) step(&S8(fx, edit_slot()), k4);
    } else if (ui.page == 1) {               /* MISTURA */
        if (k1) fora_larga(), step(&set.lmain, k1);
        if (k2 && set.layer != S_OFF) fora_larga(), step(&set.llayer, k2);
        if (k3) step(&set.reverb, k3);
        if (k4 && set.layer != S_OFF) step(&set.reverb2, k4);
    } else if (ui.page == 2) {               /* EQUALIZADOR */
        int *kk[3] = {&k1, &k2, &k3};
        for (i = 0; i < 3; i++)
            if (*kk[i]) {
                set.eq[i] = (int8_t)clamp(set.eq[i] + (*kk[i] > 0 ? 1 : -1), -12, 12);
                apply_eq();
            }
    }
    {                                        /* MASTER: o volume geral, onde o botao estiver */
        int v = (int)plat_master(), d = v - ui.pot;
        if (ui.pot < 0 || d <= -24 || d >= 24) {
            ui.pot = v;
            set.master = (uint8_t)(v >= 4000 ? 100 : v <= 96 ? 0 : v * 100 / 4096);
            apply();
        }
    }
    b = btn | (esc_on ? 1u << B_PLAY : 0u) | (ac_on ? 1u << B_REC : 0u) | (ar_on ? 1u << B_ARP : 0u) | (nr_on ? 1u << B_SEQ : 0u)
        | (ui.menu == 1 ? 1u << B_GLO : 0u) | (set.fast ? 1u << B_LFO : 0u) | (fm_hold ? 1u << B_HOME : 0u) | (ui.edit && set.layer != S_OFF ? 1u << B_SEL : 0u)
        | oct_leds(ui.edit && set.layer != S_OFF ? set.loct : set.moct);
    db = ((1u << NB) - 1u) & ~b & ~(1u << B_PLAY);
    lit = 1u << WK[set.main];                /* a do timbre e a do layer, acesas; as outras com timbre, fracas */
    if (set.layer != S_OFF)
        lit |= 1u << WK[set.layer];
    for (i = 0; i < 16; i++)
        if (pk_slot(i))
            dim |= 1u << WK[i];
#if BT_MOD
    if (bt_on)                               /* a do Bluetooth: acesa com alguem conectado */
        lit |= PT;
    dim |= PT;
#endif
#if PEN
    if (pen.atual >= 0 || pt.aberta || SOM_ON)   /* a do pendrive: acesa com a tela aberta, com musica ou com um timbre dele */
        lit |= PD;
    dim |= PD;
#endif
    plat_lights(b, lit, db, dim & ~lit, 2);
}
#endif
#if BT_SMK
/* o botao BT, como no firmware de fabrica: segurar liga (o LED pisca ate um aparelho conectar e fica aceso) e segurar de
 * novo desliga. Isso no modo controlador; nos timbres, um toque abre a tela que procura um teclado sem fio. Devolve o botao no conjunto de LEDs: aceso, apagado ou piscando */
#define BT_SEGURA 1000u
static void fz_abre(int on);
static ENXUTA uint32_t input_bt(uint32_t btn)
{
    static uint32_t t;                       /* desde quando esta apertado (0: solto) */
    static uint8_t feito;
    static int antes;
    uint32_t bt = 1u << B_SAVE;
    int e;
    if (btn & bt) {
        if (!t) {
            t = desde_ja(), feito = 0;
            if (!set.ctrl) {                 /* nos timbres: a tela que procura um teclado sem fio */
                feito = 1;
                if (ui.menu == 5) {
                    menu_fecha();
                } else {
                    if (ui.menu)
                        menu_fecha();
                    if (ui.fz)
                        fz_abre(0);
#if PEN
                    if (pt.aberta)
                        pen_fecha_tela();
#endif
                    ui.menu = 5, ui.mdraw = 1, ui.mpag = ui.mfecha = 0, ui.hold_k = -1;
                }
            }
        } else if (!feito && set.ctrl && plat_ms() - t >= BT_SEGURA) {
            feito = 1;
            ble_quer ^= 1u;
            app_say("BLUETOOTH", ble_quer ? "LIGADO: STAGE 37" : "DESLIGADO");
            ui.head = ui.mdraw = 1;
        }
    } else {
        if (t && !feito && set.ctrl)         /* um toque curto so explica */
            app_say("BLUETOOTH", ble_quer ? "SEGURE PARA DESLIGAR" : "SEGURE PARA LIGAR");
        t = 0;
    }
    bt_passo();
    e = stage_ble_estado();
    if (!set.ctrl) {
        antes = e;
        return bt_tq && (bt_on || (e != 3 && !(plat_ms() / 300u & 1u))) ? btn | bt : btn & ~bt;
    }
    if (e != antes) {
        if (e == 2 || (antes == 2 && e == 1))
            app_say("BLUETOOTH", e == 2 ? "CONECTADO" : "APARELHO SAIU");
        else if (e == 3)
            app_say("BLUETOOTH", "SEM R\xC1" "DIO");
        antes = e;
        ui.head = 1;
    }
    if (set.ctrl && ble_quer && (e == 2 || (e != 3 && !(plat_ms() / 300u & 1u))))
        return (btn & ~bt) | bt;
    return btn & ~bt;
}
#endif
static ENXUTA void input_faders(void)               /* os faders no modo dos timbres */
{
    int i;
    for (i = 0; i < 4; i++) {                /* um fader so age depois de mexido: ligar o teclado nao muda nada */
        int v = plat_fader(i), d, p;
        if (v < 0) {                         /* o pedal acabou de mexer (plat_fader): o que o fader ler depois vira o repouso */
            ui.fad[i] = -1;
            continue;
        }
        if (ui.fad[i] < 0)
            ui.fad[i] = v;
        d = v - ui.fad[i];
        if (d > -3 && d < 3)
            continue;
        ui.fad[i] = v;
        p = v >= 125 ? 100 : v <= 2 ? 0 : v * 100 / 127;
#if DOIS
        if (dois_on) {                       /* os quatro volumes: timbre e layer daqui, timbre e layer do teclado USB */
            static const char *const VN[4] = {"VOLUME SMK", "LAYER SMK", "VOLUME TECLADO 2", "LAYER TECLADO 2"};
            if (i >> 1 == LADO)
                *(i & 1 ? &set.llayer : &set.lmain) = (uint8_t)p;
            else
                set.u[2 + (i & 1)] = (uint8_t)p;
            if (i >> 1)
                vol_fora = 100;              /* (o volume do teclado 2 mexido aqui) */
            changed();
            ui.knobs = 1;
            say_n(VN[i], p, 0);
            continue;
        }
#endif
        if (i == 0) set.lmain = (uint8_t)p;
        else if (i == 1) set.llayer = (uint8_t)p;
        else if (i == 2) set.reverb = (uint8_t)p;
        else set.reverb2 = (uint8_t)p;
        if (i < 2)
            vol_fora = 100;
        changed();
        ui.knobs = 1;
        say_n(i == 0 ? "VOLUME 1" : i == 1 ? "VOLUME LAYER" : i == 2 ? "REVERB 1" : "REVERB LAYER", p, 0);
    }
}
#if STAGE_SMK
/* Program Change do outro teclado (liga-se na tela do teclado USB, com >, ou na do Bluetooth): o numero 1 a 16 e o pad. Separados,
 * troca so o timbre de la, como um toque no pad de baixo (o layer de la sai); juntos, o timbre dos dois, como o pad de cima */
static ENXUTA void fora_pc(int s)
{
    if (set.ctrl || (tecl_usb != 1u && tecl_bt != 1u) || s >= NUSO || !pk_slot(s))
        return;                              /* (so com o teclado ja ligado: o que chega no instante da conexao nao vale) */
#if DOIS
    if (dois_on) {
        const int ca = LADO == 0;            /* a tela esta nas teclas daqui: troca la sem mudar a tela */
        int volta = ca, fez = 0;
        if (ca)
            lado_troca();
        if (ocupado(s))
            app_say("TECLADO 2", "O SMK J\xC1 USA ESSE TIPO");
        else if (s != set.main) {
            if (set.layer != S_OFF)
                choose(1, set.layer);
            choose(0, s);
            fez = 1;
#if PEN_SOM
            if (pn_l.idx[s] >= 0)
                volta = 0;                   /* timbre do pendrive: a tela vai para o teclado 2, como no pad de baixo, e ele abre (pn_ve) */
#endif
            if (volta)
                app_say("TECLADO 2", pk_slot(s)->name);
        }
        if (ca) {
            if (volta)
                lado_troca();
            else
                ui.hold_k = -1, ui.edit = 0;
            if (fez) {
                changed();
                ui.head = ui.cards = ui.knobs = 1;
                pads_light();
            }
        }
        return;
    }
#endif
    if (s != set.main)
        choose(0, s);
}
#endif
/* os knobs do outro teclado: no timbre e no layer que ele toca (com os dois juntos, ou no FM-1, nos daqui mesmo) */
static ENXUTA void fora_ajusta(void)
{
    static const char *const FN[NFORA] = {STAGE_SMK ? "VOLUME DO TECLADO 2" : "VOLUME DO TECLADO", "CUTOFF", "ATAQUE", "RELEASE", "REVERB"};
    static uint8_t visto[NFORA];
    char t[24];
    int i, k, v, p, s[2] = {set.main, set.layer};
    uint8_t *r[2] = {&set.reverb, &set.reverb2};
#if DOIS
    if (dois_on && LADO == 0)
        s[0] = set.u[0], s[1] = set.u[1], r[0] = &set.u[4], r[1] = &set.u[5];
#endif
    for (i = 0; i < NFORA; i++) {
        if ((v = de_fora[i]) == visto[i])
            continue;
        visto[i] = (uint8_t)v;
        if (i == 0 && v == (int)FORA_VOLTA) {
            vol_fora = 100;
            apply();
            continue;
        }
        if (set.ctrl || (STAGE_SMK && tecl_usb != 1u && tecl_bt != 1u))
            continue;                        /* no modo controlador, ou sem o teclado ligado, so vale a volta do volume */
        v--;
        p = v >= 125 ? 100 : v <= 2 ? 0 : v * 100 / 127;
        if (i == 0) {
            vol_fora = (uint8_t)p;
            apply();
        } else {
            int fez = 0;
            for (k = 0; k < 2; k++) {
                int ty = s[k] != S_OFF && pk_slot(s[k]) ? pk_slot(s[k])->type : -1;
                if (ty < 0 || (i == 2 && (ty == T_ORGAN || ty == T_RHODES)) || (i == 3 && ty == T_ORGAN))
                    continue;                /* o orgao e o Rhodes nao tem esses (has_atk, has_rel) */
                *(i == 1 ? &S8(tone, s[k]) : i == 2 ? &S8(atk, s[k]) : i == 3 ? &S8(rel, s[k]) : r[k]) = (uint8_t)p;
                fez = 1;
            }
            if (!fez)
                continue;
            changed();
            ui.knobs = 1;
        }
        t[0] = 0;
        cat_(t, FN[i]);
        if (i && dois_on)
            cat_(t, " TECLADO 2");
        say_n(t, p, 0);
    }
}
#if STAGE_SMK
/* ------------------------------------------------------------------ a tela FX */
/* FX (um toque; segurar 1 s e o panico): a tela em quatro partes, uma para cada knob de K1 a K4 (K1 e K2 em cima). < e > trocam a
 * pagina; as primeiras sao do tipo do timbre, as duas ultimas valem para todos. KNOB BANK: o timbre ou o layer. Os pads seguem
 * escolhendo o timbre, e segurar o pad 3 s guarda tudo. */
enum { Z_CUT, Z_ATK, Z_REL, Z_VOL, Z_FXT, Z_FXQ, Z_REV, Z_SALA, Z_EQ0, Z_EQ1, Z_EQ2, Z_MASTER, Z_X = 16 };
typedef struct { const char *tit; uint8_t id[4]; } fzpag;
static const fzpag FZ_SYN[2] = {{"FILTRO", {Z_CUT, Z_X, Z_X + 1, Z_X + 2}}, {"LFO", {Z_X + 3, Z_X + 4, Z_X + 5, Z_X + 6}}};
static const fzpag FZ_ORG[3] = {{"BARRAS 1 A 4", {Z_X, Z_X + 1, Z_X + 2, Z_X + 3}}, {"BARRAS 5 A 8", {Z_X + 4, Z_X + 5, Z_X + 6, Z_X + 7}},
                                {"LESLIE", {Z_X + 8, Z_X + 9, Z_X + 10, Z_FXQ}}};
static const fzpag FZ_RHO[1] = {{"PIANO EL\xC9TRICO", {Z_CUT, Z_X, Z_X + 1, Z_X + 2}}};
static const fzpag FZ_FM[1] = {{"FM", {Z_CUT, Z_X, Z_X + 1, Z_X + 2}}};
static const fzpag FZ_SOM[1] = {{"SOM", {Z_CUT, Z_ATK, Z_REL, Z_VOL}}};
static const fzpag FZ_TODOS[2] = {{"EFEITOS", {Z_FXT, Z_FXQ, Z_REV, Z_SALA}}, {"EQUALIZADOR", {Z_EQ0, Z_EQ1, Z_EQ2, Z_MASTER}}};
static int fz_proprias(int ty) { return ty == T_SYNTH ? 2 : ty == T_ORGAN ? 3 : 1; }
static const fzpag *fz_pag(void)
{
    int ty = edit_type(), n = fz_proprias(ty);
    if (ty != ui.fzty) {                     /* outro timbre: nas paginas que sao de todos, fica na mesma */
        int era = fz_proprias(ui.fzty);
        ui.fzp = (uint8_t)(ui.fzp >= era ? n + ui.fzp - era : 0);
        ui.fzty = (uint8_t)ty;
    }
    if (ui.fzp >= n)
        return &FZ_TODOS[(ui.fzp - n) & 1];
    return (ty == T_SYNTH ? FZ_SYN : ty == T_ORGAN ? FZ_ORG : ty == T_RHODES ? FZ_RHO : ty == T_FM ? FZ_FM : FZ_SOM) + ui.fzp;
}
static ENXUTA void fz_titulo(void)
{
    char t[40] = "", q[24] = "";
    const fzpag *g = fz_pag();
    const pkb_slot *s = pk_slot(edit_slot());
    cat_(t, s ? s->name : ""), cat_(t, "  \xB7  "), cat_(t, g->tit);
    cat_(q, "< "), num_(q, ui.fzp + 1), cat_(q, "/"), num_(q, fz_proprias(ui.fzty) + 2), cat_(q, " >");
    {
        int32_t x = (bat_lvl ? 206 : 228) - text_w(&F_TXT, q);
        cv_text(12, 4, &F_TXT, 12 + text_w(&F_TXT, t) < x - 4 ? t : g->tit, K_VERDE);   /* sem lugar: so o nome da pagina */
        cv_text(x, 4, &F_TXT, q, K_TEXTO);
    }
}
static const char *fz_nome(int id)
{
    static const char *const N0[12] = {"CUTOFF", "ATAQUE", "RELEASE", "VOLUME", "TIPO", "QUANTO", "REVERB", "SALA", "GRAVE", "MEDIO", "AGUDO", "MASTER"};
    static const char *const XS[7] = {"RESSON.", "CONTORNO", "DECAY", "RAPIDEZ", "VIBRATO", "NO FILTRO", "TREMOLO"};
    static const char *const XO[11] = {"16'", "5 1/3'", "8'", "4'", "2 2/3'", "2'", "1 3/5'", "1 1/3'", "1'", "PERCUSS.", "VIBRATO"};
    static const char *const XR[3] = {"BARK", "BELL", "MARTELO"}, *const XF[3] = {"FEEDBACK", "VIBRATO", "RAPIDEZ"};
    int ty = ui.fzty;
    if (id < Z_X)
        return id == Z_FXQ && ty == T_ORGAN ? "LESLIE" : N0[id];
    id -= Z_X;
    return ty == T_SYNTH ? XS[id] : ty == T_ORGAN ? XO[id] : ty == T_RHODES ? XR[id] : XF[id];
}
static ENXUTA int fz_le(int id, int *mx)            /* o valor de agora e o maximo */
{
    int s = edit_slot(), l = ui.edit && set.layer != S_OFF;
    *mx = 100;
    switch (id) {
    case Z_CUT: return S8(tone, s);
    case Z_ATK: return S8(atk, s);
    case Z_REL: return S8(rel, s);
    case Z_VOL: return l ? set.llayer : set.lmain;
    case Z_FXT: *mx = FX_SHIMMER; return pk_fxde(s);
    case Z_FXQ: return pk_fxde(s) ? S8(fx, s) : -1;
    case Z_REV: return l ? set.reverb2 : set.reverb;
    case Z_SALA: return set.rsize;
    case Z_EQ0: case Z_EQ1: case Z_EQ2: *mx = 24; return set.eq[id - Z_EQ0] + 12;
    case Z_MASTER: return set.master;
    default: *mx = pk_xmax(s, id - Z_X); return pk_xval(s, id - Z_X);
    }
}
static ENXUTA void fz_poe(int q, int id, int e)
{
    int s = edit_slot(), l = ui.edit && set.layer != S_OFF, mx, v = fz_le(id, &mx), d = e > 0 ? 1 : -1;
    if (v < 0)
        return;
    if (id == Z_FXT) {                       /* o proximo tipo que este timbre aceita */
        for (v += d; v >= 0 && v <= mx && !pk_xfx_pode(s, v); v += d)
            ;
        if (v < 0 || v > mx)
            return;
        set.x[s][PK_XFX] = (uint8_t)(v == pk_slot(s)->fx ? 0 : v + 1);
        S8(fx, s) = FXD[v];
        ui.fzd |= 2u;
    } else {
        v = clamp(v + (mx == 100 ? 2 * e : d), 0, mx);
        switch (id) {
        case Z_CUT: S8(tone, s) = (uint8_t)v; break;
        case Z_ATK: S8(atk, s) = (uint8_t)v; break;
        case Z_REL: S8(rel, s) = (uint8_t)v; break;
        case Z_VOL: *(l ? &set.llayer : &set.lmain) = (uint8_t)v; break;
        case Z_FXQ: S8(fx, s) = (uint8_t)v; break;
        case Z_REV: *(l ? &set.reverb2 : &set.reverb) = (uint8_t)v; break;
        case Z_SALA: set.rsize = (uint8_t)v; break;
        case Z_EQ0: case Z_EQ1: case Z_EQ2: set.eq[id - Z_EQ0] = (int8_t)(v - 12); break;
        case Z_MASTER: set.master = (uint8_t)v; break;
        default: set.x[s][id - Z_X] = (uint8_t)(v + 1); break;
        }
    }
    changed();
    ui.fzd |= (uint8_t)(1u << q);
}
static ENXUTA void draw_fz(void)
{
    static const char *const TIPO_[7] = {"SEM", "CHORUS", "TREMOLO", "LESLIE", "ABERTURA", "AMBIENTE", "SHIMMER"};
    static const char *const VIB_[7] = {"SEM", "V1", "V2", "V3", "C1", "C2", "C3"}, *const PER_[3] = {"SEM", "2", "3"};
    const fzpag *g = fz_pag();
    int q, id, v, mx, x0, y0, vazio;
    uint8_t d = ui.fzd;
    ui.fzd = 0;
    if (d & 16u)                             /* os vaos entre os quadros */
        lcd_fill(0, 26, 240, 214, K_FUNDO);
    for (q = 0; q < 4; q++) {
        char t[12] = "";
        const felucca_font_t *f = &F_NOME;
        if (!(d >> q & 1u))
            continue;
        id = g->id[q];
        v = fz_le(id, &mx);
        vazio = v < 0 || (id == Z_ATK && !has_atk()) || (id == Z_REL && !has_rel());
        if (vazio)
            cat_(t, "-");
        else if (id == Z_FXT)
            cat_(t, TIPO_[v]);
        else if (mx == 24) {
            if (v > 12) cat_(t, "+");
            num_(t, v - 12);
        } else if (ui.fzty == T_ORGAN && id >= Z_X + 9)
            cat_(t, id == Z_X + 9 ? PER_[v] : VIB_[v]);
        else
            num_(t, v);
        if (text_w(f, t) > 100) f = &F_CAMADA;
        if (text_w(f, t) > 110) f = &F_VAL;
        x0 = q & 1 ? 2 : 6;
        cv_begin(120, 104, K_FUNDO);
        carta(x0, 0, 112, 104, K_CARTA);
        cv_text(x0 + 12, 8, &F_VAL, fz_nome(id), vazio ? K_FRACO : K_VERDE);
        if (id == Z_EQ1) {                   /* o acento do MEDIO (esta letra so tem ASCII) */
            int ax = x0 + 12 + text_w(&F_VAL, "M") + 4;
            cv_rect(ax + 1, 6, 2, 1, K_VERDE), cv_rect(ax, 7, 2, 1, K_VERDE);
        }
        y0 = f == &F_NOME ? 28 : f == &F_CAMADA ? 38 : 46;
        cv_text(x0 + 56 - text_w(f, t) / 2, y0, f, t, vazio ? K_FRACO : K_BRANCO);
        cv_rect(x0 + 12, 86, 88, 6, K_LINHA);
        if (!vazio && mx == 24)              /* o equalizador: do meio para os lados */
            cv_rect(v < 12 ? x0 + 56 - (12 - v) * 44 / 12 : x0 + 56, 86, v < 12 ? (12 - v) * 44 / 12 : (v - 12) * 44 / 12 + (v == 12 ? 2 : 0), 6, K_VERDE);
        else if (!vazio && id != Z_FXT && v)
            cv_rect(x0 + 12, 86, 88 * v / mx, 6, K_VERDE);
        cv_blit(q & 1 ? 120 : 0, q & 2 ? 134 : 26);
    }
}
static ENXUTA void fz_abre(int on)
{
    ui.fz = (uint8_t)on;
    ui.fzd = 31;
    ui.head = 1;
    if (!on)
        ui.full = 1;
}
static void panico(void)                     /* corta o som de dentro e manda soltar tudo nos 16 canais */
{
    ev_put(EV_OFF, 0);
    vol_fora = 100, apply();                 /* (o volume que o outro teclado mandou volta ao cheio) */
    ui.panic = 16;
    app_say("P\xC2NICO", "NOTAS SOLTAS");
}
static ENXUTA void input_fz(uint32_t sh)            /* K1 a K4 e as setas, com a tela aberta */
{
    static const int EK[4] = {EN_K1, EN_K2, EN_K3, EN_K4};
    const fzpag *g = fz_pag();
    int i, e, n = fz_proprias(ui.fzty) + 2;
    uint32_t L = sh >> SB_LEFT & 1u, R = sh >> SB_RIGHT & 1u;
    if (L ^ R) {
        ui.fzp = (uint8_t)((ui.fzp + (R ? 1 : n - 1)) % n);
        ui.fzd |= 15u;
        ui.head = 1;
        g = fz_pag();
    }
    for (i = 0; i < 4; i++)
        if ((e = plat_enc(EK[i])) && !(g->id[i] == Z_ATK && !has_atk()) && !(g->id[i] == Z_REL && !has_rel()))
            fz_poe(i, g->id[i], e);
}
/* ------------------------------------------------------------------ os presets do controlador */
static ENXUTA void ctl_troca(int p, int limpa_)     /* limpa_: volta ao que o site montou */
{
    int i, ped = set.ped;
    char t[24] = "";
    const char *n;
    pads_release();
    if (!limpa_) {                           /* o que foi mexido no que sai fica com ele */
        set.cp[set.cpre].oct = set.octave;
        for (i = 0; i < NGC; i++)
            set.cp[set.cpre].och[i] = set.och[i];
        set.cp[set.cpre].och_lo = set.och_lo, set.cp[set.cpre].och_hi = set.och_hi;
        set.cp[set.cpre].km_lo = set.km_lo, set.cp[set.cpre].km_hi = set.km_hi;
        set.cp_tem |= (uint8_t)(1u << set.cpre);
    } else {
        set.cp_tem &= (uint8_t)~(1u << p);
        set.km_lo = set.km_hi = 0;
    }
    set.cpre = (uint8_t)p;
    ctl_load();
    set.octave = 0;
    for (i = 0; i < NGC; i++)
        set.och[i] = 0;
    if (set.cp_tem >> p & 1u) {
        set.octave = (int8_t)clamp(set.cp[p].oct, -2, 2);
        for (i = 0; i < NGC; i++)
            set.och[i] = set.cp[p].och[i] <= (i == GC_PAD ? 16 : 17) ? set.cp[p].och[i] : 0;
        set.och_lo = set.cp[p].och_lo, set.och_hi = set.cp[p].och_hi;
        set.km_lo = set.cp[p].km_lo, set.km_hi = set.cp[p].km_hi;
    }
    ctl_ped_site();
    ctl_marca();
    if (set.ped != ped)
        au.init = 0, au.n = 0, au.emin = au.eavg = au.esent = -1;
    kmask = kmask_get();
    ui.tog = 0;
    ui.pot = -1;
    ui.last[0][0] = ui.last[1][0] = 0;
    changed();
    ui.full = 1;
    pads_light();
    cat_(t, "PRESET "), num_(t, p + 1);
    n = pk_ctlnome(p);
    {
        char nm[13] = "";
        for (i = 0; n && i < 12 && n[i]; i++)
            nm[i] = n[i], nm[i + 1] = 0;
        app_say(t, limpa_ ? "COMO NO SITE" : nm);
    }
}
static ENXUTA void input_presets(uint32_t sb, uint32_t sr)   /* < e >: valem ao soltar, para as duas juntas nao trocarem antes */
{
    uint32_t dois = 1u << SB_LEFT | 1u << SB_RIGHT, e;
    int n = pk_ctln();
    if ((sb & dois) == dois) {               /* as duas setas 3 s: este preset como o site montou */
        if (!ui.cp_t)
            ui.cp_t = desde_ja();
        else if (ui.cp_t != 1u && plat_ms() - ui.cp_t >= 3000u)
            ui.cp_t = 1u, ctl_troca(set.cpre, 1);
        return;
    }
    e = ui.cp_t ? 0u : sr & dois;
    if (!(sb & dois))
        ui.cp_t = 0;
    if (!e)
        return;
    if (n < 2)
        app_say("UM PRESET S\xD3", "MONTE NO SITE");
    else
        ctl_troca((set.cpre + (e >> SB_RIGHT & 1u ? 1 : n - 1)) % n, 0);
}
#endif
#if STAGE_SMK
/* os pads com sample (banco 2): quem toca e o audio (spads_poll). Aqui, as luzes e, com um deles seguro meio segundo, K1 = o
 * volume e K2 = o reverb dele. Devolve as batidas dos outros pads */
static __attribute__((minsize, noinline)) uint32_t input_spads(uint32_t pads)
{
    static uint32_t era, desde;
    static int8_t qual = -1;
    uint32_t held = plat_pads_held(), on = pk_pads_on(), m = 0, k;
    int e, i, s = -1;
    sp_ouve = !set.ctrl && ui.tb && !glob_held;
#if VIN
    static uint32_t vera;
    const int vseg = vin_segura(held | pads);
    if (sp_ouve)
        for (k = 0; k < 16u; k++)
            if (pads >> k & 1u)
                vin_bate((int)k);
#endif
    if (set.ctrl || !ui.tb) {
        qual = -1;
        era = on;
        return pads;
    }
    for (k = 0; k < 16u; k++)
        if (pk_pad(NB1 + (int)k)) {
            m |= (k < 8u ? 0x101u : 1u) << k;
            if (held >> k & 1u)
                s = NB1 + (int)k;
        }
#if VIN
    for (k = 0; k < 16u; k++)
        if (vin.m >> k & 1u)
            m |= (k < 8u ? 0x101u : 1u) << k;
    k = vin_tocando() << 16 | vin.m;
    if (k != vera)
        vera = k, era = ~on;
    if (vseg)
        s = -1;
#endif
    if (on != era)
        era = on, pads_light();
    if (s != qual)
        qual = (int8_t)s, desde = plat_ms();
    if (s >= 0 && !ui.menu && plat_ms() - desde >= 500u)
        for (i = 0; i < 2; i++)
            if ((e = plat_enc(i ? EN_K2 : EN_K1))) {
                char n[24];
                int v = clamp(pk_padval(s, i) + 2 * e, 0, 100);
                if (s < NSLOT) set.x[s][i] = (uint8_t)(v + 1);
                else set.x[s - 8][i + 2] = (uint8_t)(v + 1);   /* o de baixo guarda no lugar do de cima */
                memcpy(n, pk_padnome(s), 12);
                n[11] = 0;
                changed();
                cat_(n, i ? " REVERB " : " VOLUME ");
                num_(n, v);
                app_say("SAMPLE", n);
            }
    return glob_held ? pads : pads & ~m;
}
#endif
static ENXUTA void input(void)
{
#if !STAGE_SMK
    input_fm1();
#else
    uint32_t btn = plat_buttons(), sb = plat_smk_buttons(), hit = btn & ~ui.btn, sh = sb & ~ui.sbtn, sr = ui.sbtn & ~sb;
    uint32_t pads = plat_pad_hits(), k, solto;
    int e, i, pv = 0;
    pads = input_spads(pads);
    if (hit >> B_GLO & 1u) {                 /* GLOBE: um toque abre os ajustes, outro fecha (ao soltar) */
        if (ui.menu) {
            ui.mfecha = 1;
        } else {
            ui.menu = ui.mdraw = 1;
            ui.mpag = ui.mfecha = 0;
            ui.hold_k = -1;
            ui.rst_t = 0;
        }
        au.gk = kmask_get();
    }
    glob_held = ui.menu == 1 && (btn >> B_GLO & 1u);
    if (ui.menu && !glob_held) {
        uint32_t modo = 1u << B_HOME | (set.ctrl ? 0u : 1u << B_SEQ | (ui.menu == 5 ? 0u : 1u << B_PLAY));
        if ((hit & modo) || (!set.ctrl && pads)) {   /* PATCH, SEQ, PLAY ou um pad de timbre: sai dos ajustes e faz o que faria */
            menu_fecha();
#if PEN
            if (pt.aberta)
                hit &= ~(1u << B_SEQ);       /* (a tela do pendrive estava por baixo: ela volta) */
#endif
        } else if (ui.mfecha) {
            menu_fecha();
        }
    }
    if (hit & (1u << B_OCTDN | 1u << B_OCTUP)) {
        int d = hit >> B_OCTUP & 1u ? 1 : -1;
        if (set.ctrl) {                      /* controlador: a oitava das teclas */
            set.octave = (int8_t)clamp(set.octave + d, -2, 2);
            changed();
            ui.head = ui.cards = 1;
        } else {                             /* KNOB BANK escolheu: a do timbre ou a da camada */
            octave_step(d);
        }
    }
    if ((hit >> B_HOME & 1u) && !ui.menu) {  /* PATCH: timbres internos <-> controlador (como no original) */
        if (set.ctrl)
            pads_release();
#if PEN
        else {                               /* o controlador fala com o computador (e o Bluetooth dele e outro): a musica para e a porta USB volta */
            pen_para();
#if PEN_SOM
            pn_sai(-1);
#endif
            pt.aberta = 0;
            pen_liga(0);
        }
#endif
        ui.fz = 0;
        set.ctrl ^= 1u;
#if BT_SMK
        bt_tq = 0;
#endif
        ev_put(EV_OFF, 0);
        ui.edit = 0;
        ui.pads = 0;
        ui.pot = -1;
        changed();
        ui.full = 1;
        pads_light();
    }
#if DOIS
    dois_ajusta();
#endif
    if (hit >> B_FX & 1u) {                  /* FX: no controlador, o panico; nos timbres, um toque abre a tela FX e segurar 1 s e o panico */
        if (set.ctrl)
            panico();
        else
            ui.fx_t = desde_ja(), ui.fx_ok = 0;
    }
    if (ui.fx_t && !set.ctrl) {
        if (!(btn >> B_FX & 1u)) {
            ui.fx_t = 0;
            if (!ui.fx_ok) {
#if PEN
                if (pt.aberta)
                    pen_fecha_tela(), ui.fz = 0;
#endif
                if (ui.menu)
                    menu_fecha(), ui.fz = 0;
                fz_abre(!ui.fz);
            }
        } else if (!ui.fx_ok && plat_ms() - ui.fx_t >= 1000u) {
            ui.fx_ok = 1;
            panico();
        }
    } else {
        ui.fx_t = 0;
    }
    for (i = 0; i < 2 && ui.panic; i++) {    /* dois canais por quadro, para nao encher as filas */
        uint32_t c = 16u - ui.panic--;
        midi_ch(0xB0u | c, 64u, 0u);
        midi_ch(0xB0u | c, 123u, 0u);
        midi_ch(0xB0u | c, 120u, 0u);
    }
    ui.btn = btn;
    ui.sbtn = sb;
#if TEM_BLE
    btn = input_bt(btn);                     /* (daqui para baixo btn so vai para os LEDs) */
#endif
#ifdef STAGE_SEM_BT                          /* a pessoa escolheu no site um firmware sem eles, para caberem mais timbres */
    if (hit >> B_SAVE & 1u)
        app_say("BLUETOOTH", "N\xC3O INSTALADO");
#endif
#ifdef STAGE_SEM_PEN
    if ((hit >> B_SEQ & 1u) && !set.ctrl)
        app_say("PENDRIVE", "N\xC3O INSTALADO");
#endif
    input_esc(btn);
    btn &= ~(1u << B_SEL | 1u << B_ENV | 1u << B_ARP | 1u << B_LFO);   /* (o LED diz se esta ligado, nao se esta apertado) */
    btn |= (esc_on ? 1u << B_SEL : 0u) | (ac_on ? 1u << B_ENV : 0u) | (ar_on ? 1u << B_ARP : 0u) | (nr_on ? 1u << B_LFO : 0u);
    if (ui.menu) {
        if (ui.menu == 2)
            input_menu2();
#if BT_SMK
        else if (ui.menu == 5)
            input_bt_tela((int)(sh >> SB_RIGHT & 1u) - (int)(sh >> SB_LEFT & 1u), (int)(hit >> B_PLAY & 1u));
#endif
        else if (ui.menu >= 3)
            input_menu3(ui.menu == 4);
        else
            input_menu(sh, pads);
        if (!set.ctrl)
            input_faders();
        else if (!glob_held)
            input_ctrl(pads);                /* os pads e os faders seguem mandando (os knobs ja foram lidos ali) */
        plat_smk_leds(ui.menu != 1 ? 0u : 1u << (ui.mpag ? SB_LEFT : SB_RIGHT));
        plat_leds(btn | (ui.menu == 1 ? 1u << B_GLO : 0u) | (set.ctrl ? 1u << B_HOME : 0u), 0);
        return;
    }
    if (set.ctrl) {
        uint32_t KB = 1u << SB_KNOB_BANK, FB = 1u << SB_FADER_BANK;
        if ((sb & (KB | FB)) == (KB | FB) && !ui.combo) {   /* KNOB BANK + FADER BANK juntos: o banco dos pads */
            ui.combo = 1;
            pads_release();
            ui.pb ^= 1u;
            ui.pads = plat_pads_held();
            pads = 0;
            app_say("PADS", ui.pb ? "BANCO 2 (17 A 32)" : "BANCO 1 (1 A 16)");
            ui.cards = 1;
            pads_light();
        }
        if ((sr & KB) && !ui.combo) {        /* sozinhos (ao soltar): os knobs ou os faders */
            ui.kb ^= 1u;
            app_say("KNOBS", ui.kb ? "BANCO 2" : "BANCO 1");
            ui.cards = ui.knobs = 1;
        }
        if ((sr & FB) && !ui.combo) {
            ui.fb ^= 1u;
            app_say("FADERS", ui.fb ? "BANCO 2" : "BANCO 1");
            ui.cards = 1;
        }
        if (!(sb & (KB | FB)))
            ui.combo = 0;
        input_presets(sb, sr);
        input_ctrl(pads);
        plat_smk_leds((ui.kb ? KB : 0u) | (ui.fb ? FB : 0u));
        plat_leds(btn | 1u << B_HOME | oct_leds(set.octave), 0);
        return;
    }
#if PEN && STAGE_SMK
    if ((hit >> B_SEQ & 1u) && ui.fz)
        fz_abre(0);
    pv = pen_botoes(hit, sh);                /* SEQ: a tela do pendrive (com ela aberta, < > e K1 a K4 sao dela) */
#endif
    for (k = 0; k < 16u; k++)
        if (pads >> k & 1u) {
            int s = (int)(k & 7u) + 8 * ui.tb;
            if (!pk_slot(s))
                app_say("PAD VAZIO", "ESCOLHA NO SITE");
#if DOIS
            if (dois_on) {
                dois_pad(k >= 8u, s);
                continue;
            }
#endif
            choose(k >= 8u, s);
            ui.hold_k = k < 8u && s == set.main ? s : -1;
            ui.hold_t = plat_ms();
        }
    if (!pv && (sb & (1u << SB_LEFT | 1u << SB_RIGHT)) == (1u << SB_LEFT | 1u << SB_RIGHT)) {   /* as duas setas 3 s: o timbre volta ao de fabrica */
        if (!ui.rst_t)
            ui.rst_t = desde_ja(), ui.rst_done = 0;
        else if (!ui.rst_done && plat_ms() - ui.rst_t >= 3000u) {
            ui.rst_done = 1;
            slot_reset();
        }
    } else {
#if DOIS
        static uint8_t duas;                 /* as duas estavam apertadas: soltar uma nao troca de teclado */
        if (ui.rst_t)
            duas = 1;
        if (dois_on && !duas && !pv && !ui.fz && (sr & (1u << SB_LEFT | 1u << SB_RIGHT)))
            lado_vai(sr >> SB_RIGHT & 1u);
        if (!(sb & (1u << SB_LEFT | 1u << SB_RIGHT)))
            duas = 0;
#endif
        ui.rst_t = 0;
    }
    if (ui.hold_k >= 0) {                    /* segurar o pad do timbre 3 s: guarda os ajustes dele */
        if (!(plat_pads_held() >> ((ui.hold_k & 7) + 8 * (dois_on && LADO)) & 1u) || ui.hold_k != set.main) {
#if DOIS
            if (dois_on && ui.tira && ui.hold_k == set.main && set.layer != S_OFF && plat_ms() - ui.hold_t < 1000u)
                choose(1, set.layer);        /* um toque no pad do proprio timbre: so ele */
#endif
            ui.hold_k = -1;
        } else if (plat_ms() - ui.hold_t >= 3000u) {
            int s = ui.hold_k;
            ui.hold_k = -1;
            slot_save(s);
        }
    }
    {                                        /* KNOB BANK + FADER BANK juntos: o banco dos pads; sozinhos valem ao soltar */
        uint32_t dois = 1u << SB_KNOB_BANK | 1u << SB_FADER_BANK;
        if ((sb & dois) == dois && !ui.combo) {
            ui.combo = 1;
            for (i = NB1; i < NSLOT && !pk_slot(i) && !pk_pad(i) && !pk_pad(i + 8); i++)
                ;
            if (i == NSLOT && !ui.tb) {      /* ninguem montou o banco 2: avisa que ele existe */
                app_say("BANCO 2 VAZIO", "MONTE NO SITE");
            } else {
                ui.tb ^= 1u;
                ui.hold_k = -1;
                app_say("PADS", ui.tb ? "BANCO 2" : "BANCO 1");
                pads_light();
            }
        }
        solto = ui.combo ? 0u : sr;
        if (!(sb & dois))
            ui.combo = 0;
    }
    if (ui.fz && (solto >> SB_KNOB_BANK & 1u) && set.layer == S_OFF && !ui.edit) {
        app_say("KNOBS", "SEM LAYER LIGADO");
    } else if (!pv && (solto >> SB_KNOB_BANK & 1u)) {  /* KNOB BANK: K1..K4 no timbre (banco A) ou na camada (banco B) */
        ui.edit ^= 1;
        app_say(ui.edit ? "KNOBS: BANCO B" : "KNOBS: BANCO A",
                !ui.edit ? "O TIMBRE" : set.layer == S_OFF ? "EQUALIZADOR" : "LAYER + EQ");
        ui.pot = -1;                         /* o K5 so age depois de mexido no banco novo */
        pg(ui.fix58);
        ui.cards = 1;
    }
    if (!pv && !ui.fz && (solto >> SB_FADER_BANK & 1u)) { /* FADER BANK: que fileira de knobs fica na tela */
        ui.fix58 ^= 1u;
        pg(ui.fix58);
        app_say("KNOBS NA TELA", ui.fix58 ? "5 A 8" : "1 A 4");
    }
    if (ui.page_t && plat_ms() - ui.page_t >= PG_MS)
        pg(ui.fix58);
    if (ui.fz) {
        uint8_t kn = ui.knobs;
        input_fz(sh);
        ui.knobs = kn;
    }
    {
        int kd = kb_off() || pv;             /* banco B sem camada (ou a tela do pendrive): le e joga fora */
        if ((e = plat_enc(EN_K1)) && !kd) step(&S8(tone, edit_slot()), e), pg(0);
        if ((e = plat_enc(EN_K2)) && !kd && has_atk()) step(&S8(atk, edit_slot()), e), pg(0);
        if ((e = plat_enc(EN_K3)) && !kd && has_rel()) step(&S8(rel, edit_slot()), e), pg(0);
        if ((e = plat_enc(EN_K4)) && !kd) step(&S8(fx, edit_slot()), e), pg(0);
    }
    {                                        /* K5 (o unico com comeco e fim): o tamanho da sala; so age depois de mexido */
        int v = (int)plat_master(), d;
        if (ui.pot < 0)
            ui.pot = v;
        d = v - ui.pot;
        if (d <= -48 || d >= 48) {
            ui.pot = v;
            if (ui.edit) {                   /* banco B: o grave */
                set.eq[0] = (int8_t)(v >= 4000 ? 12 : v <= 96 ? -12 : clamp(v * 25 / 4096 - 12, -12, 12));
                apply_eq();
                pg58();
            } else {
                set.rsize = (uint8_t)(v >= 4000 ? 100 : v <= 96 ? 0 : v * 100 / 4096);
                changed();
                pg58();
                if (ui.fz) say_n("SALA DO REVERB", set.rsize, 0);
            }
        }
    }
    if (ui.edit && (e = plat_enc(EN_SELECT))) {   /* banco B: K6 o medio */
        set.eq[1] = (int8_t)clamp(set.eq[1] + (e > 0 ? 1 : -1), -12, 12);
        apply_eq();
        pg58();
    }
    if (ui.edit && (e = plat_enc(EN_ALGO))) {     /* banco B: K7 o agudo */
        set.eq[2] = (int8_t)clamp(set.eq[2] + (e > 0 ? 1 : -1), -12, 12);
        apply_eq();
        pg58();
    }
    if ((e = plat_enc(EN_SELECT))) {         /* K6: o toque */
        set.curve = (uint8_t)clamp(set.curve + (e > 0 ? 1 : -1), 0, 3);
        changed();
        pg58();
        if (ui.fz) app_say("VELOCITY", CURVA[set.curve]);
    }
    if ((e = plat_enc(EN_ALGO))) {           /* K7: o volume do som que entra pelo cabo USB (computador ou celular) */
        usb_ent = (uint8_t)clamp(usb_ent + 2 * e, 0, 100);
        ui.knobs = 1;
        pg58();
        if (!ui.fz) {
        } else if (usb_ent)
            say_n("SOM DO USB", usb_ent, 0);
        else
            app_say("SOM DO USB", "DESLIGADO");  /* ate o fim: desligado */
    }
    if ((e = plat_enc(EN_PRESET))) {         /* K8: o volume geral */
        step(&set.master, e);
        pg58();
    }
    input_faders();
    plat_smk_leds((ui.edit ? 1u << SB_KNOB_BANK : 0u)   /* KNOB BANK aceso: banco B (a camada e o equalizador) */
                  | (ui.fix58 ? 1u << SB_FADER_BANK : 0u));   /* FADER BANK aceso: a tela fica nos knobs 5 a 8 */
#if PEN
    btn |= (pt.aberta ? 1u << B_SEQ : 0u) | ((pen.atual >= 0 && !(pen.pausa && plat_ms() & 256u)) || SOM_ON ? 1u << B_PLAY : 0u);   /* SEQ: a tela; PLAY: tocando (piscando: em pausa) */
#endif
    plat_leds(btn | (ui.fz ? 1u << B_FX : 0u) | oct_leds(ui.edit && set.layer != S_OFF ? set.loct : set.moct), 0);
#endif
}
void app_input_only(void) { input(); }
ENXUTA void app_ui_init(void)
{
    int i;
    for (i = 0; i < 4; i++)
        ui.fad[i] = -1, ui.pot = -1, ui.hold_k = -1;
    for (i = 0; i < 16; i++)
        ui.cc[i] = 64;
    plat_smk_pads(SMK_PADS_OWN);
    plat_glow(1);
    lcd_fill(0, 0, 240, 240, K_FUNDO);
    ui.menu = ui.mfecha = 0;
    glob_held = 0;
    esc_on = ac_on = ar_on = nr_on = 0;
    ui.tb = STAGE_SMK && set.main >= NB1;    /* liga no banco do timbre de agora (o FM-1 tem uma tecla para cada timbre) */
    ui.combo = 0;
    pads_light();
    ui.full = 1;
}
static int quant(float m, int n)             /* medidor em dB: 48 dB na barra */
{
    float d = m > 0.003f ? (20.0f * 0.30103f * fm_log2f(m) + 50.0f) / 48.0f * (float)n : 0.0f;
    return clamp((int32_t)d, 0, n);
}
#ifdef APP_LOOP
/* o laco principal (fora do audio), a cada volta: o Bluetooth (so no modo controlador, com o BT ligado; sair do
 * controlador desliga antes de o som dos timbres voltar a valer) e o pendrive (a musica lida para o anel) */
void app_loop(void)
{
#ifdef STAGE_BLE
    static int antes = -1;
    int e;
    stage_ble_liga(BT_LIGADO);
    stage_ble_poll();
    if ((e = stage_ble_estado()) != antes) {
        antes = e;
        ui.head = 1;
        ui.mdraw = 1;
    }
#endif
#if PEN
    pen_fundo();
#endif
}
#endif
#if BT_SMK
#define TEM_BT_TELA ui.menu == 5 ? draw_bt() :
#else
#define TEM_BT_TELA
#endif
#if STAGE_SMK
#define DRAW_GERAL draw_menu
#else
#define DRAW_GERAL draw_glo
#endif
#if PEN
static uint8_t pen_era;                      /* a ultima tela desenhada foi a do pendrive */
#endif
ENXUTA void app_frame(void)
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
#if STAGE_SMK
    if (pc_req) {
        const int s = (int)pc_req - 1;
        pc_req = 0;
        fora_pc(s);
    }
#endif
    fora_ajusta();
#if PEN && !defined(APP_LOOP)
    pen_fundo();                             /* (no simulador, sem o laco do aparelho) */
#endif
    if (ui.msg_until && (int32_t)(now - ui.msg_until) >= 0) {
        ui.msg_until = 0;
        ui.head = 1;
    }
    a = set.ctrl ? 0 : quant(pk_meter(2 * LADO), 34);
    b = set.ctrl || set.layer == S_OFF ? 0 : quant(pk_meter(2 * LADO + 1), 27);
    if (ui.full)
        ui.head = ui.cards = ui.knobs = 1, ui.full = 0;
    if (bat_poll()) ui.head = 1;
    if (ui.head) ui.head = 0, draw_head();
#if PEN
    if (pen_era && !pt.aberta && !ui.menu)   /* a tela do pendrive fechou: limpa os vaos entre os cartoes, que nao sao redesenhados */
        pen_era = 0, lcd_fill(0, 26, 240, 214, K_FUNDO), ui.cards = ui.knobs = 1;
#endif
#if STAGE_SMK
    if (ui.fz_era && (!ui.fz || ui.menu)) {  /* a tela FX fechou, ou outra veio por cima */
        ui.fz_era = 0;
        lcd_fill(0, 26, 240, 214, K_FUNDO), ui.cards = ui.knobs = 1;
    }
#endif
    if (ui.menu) {                           /* GLOBE: so a tela de ajustes (e o que vem depois: guardar na memoria) */
        if (ui.mdraw)
            ui.mdraw = 0, ui.menu_t = now, TEM_BT_TELA ui.menu >= 3 ? draw_arp() : ui.menu == 2 ? draw_esc() : DRAW_GERAL();
        ui.cards = ui.knobs = 0;
    } else
#if PEN
    if (pt.aberta) {                         /* a tela do pendrive no lugar dos cartoes e dos knobs */
        if (ui.cards || ui.knobs)
            pt.desenha = 1;
        ui.cards = ui.knobs = 0;
        pen_desenha();
        pen_era = 1;
    } else
#endif
#if STAGE_SMK
    if (ui.fz) {                             /* a tela FX, do mesmo jeito */
        if (ui.cards || !ui.fz_era)
            ui.fzd |= ui.fz_era ? 15u : 31u, ui.head = 1;
        else if (ui.knobs)
            ui.fzd |= 15u;
        ui.cards = ui.knobs = 0;
        ui.fz_era = 1;
        if (ui.fzd)
            draw_fz();
    } else
#endif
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
            app_say("N\xC3O SALVOU", "");
    }
#if PEN_SOM
    if (pn_l.sujo && now - pn_l.t > 3000u && pk_voices() == 0) {
        pn_l.sujo = 0;
        if (plat_store_save(OBJ_PADS_PEN, &pn_pad, sizeof pn_pad) != 0)
            app_say("N\xC3O SALVOU", "");
    }
#endif
}
#ifdef PLAT_HOST
void app_host_reboot(void)                   /* (simulador) o que o pendrive guardava na RAM se perde ao desligar */
{
    vol_fora = 100;                          /* (e o volume do outro teclado, que nao e guardado) */
#if STAGE_SMK
    usb_ent = 100;
#endif
#if PEN
    pen_liga(0);
    memset(&pt, 0, sizeof pt);
    memset(&pen, 0, sizeof pen);
    memset(&pe, 0, sizeof pe);
    pen.vol = 80, pen.atual = -1;
#if PEN_SOM
    pk_pen_poe(0, -1);
    memset(&pn, 0, sizeof pn);
    memset(&pn_l, 0, sizeof pn_l);
    memset(&pn_pad, 0, sizeof pn_pad);
#if VIN
    memset(&vin, 0, sizeof vin);
#endif
#endif
#endif
}
int app_expect(const char *what, int *got)
{
    extern int pk_mod_ver(void);
    if (!strcmp(what, "main")) *got = set.main;
    else if (!strcmp(what, "mod100")) *got = pk_mod_ver();
    else if (!strcmp(what, "vol_fora")) *got = vol_fora;
    else if (!strcmp(what, "pc_fora")) *got = set.pc_fora;
    else if (!strcmp(what, "set_tam")) *got = (int)sizeof set;
    else if (!strcmp(what, "set_fim")) *got = (int)__builtin_offsetof(settings_t, u) + 8;
    else if (!strcmp(what, "page")) *got = ui.page;
#if TEM_BLE
    else if (!strcmp(what, "ble")) *got = stage_ble_estado();
#ifdef PLAT_HOST
    else if (!strcmp(what, "ble_conecta")) *got = ble_faz = 1;
    else if (!strcmp(what, "ble_sai")) *got = ble_faz = 0;
#if TEM_BLE
    else if (!strcmp(what, "tecl_bt")) *got = tecl_bt;
    else if (!strcmp(what, "bt_ap")) *got = stage_ble_aparelho();
    else if (!strcmp(what, "bt_cai")) *got = ble_ap = 0;   /* o teclado sem fio some */
    else if (!strcmp(what, "bt_sel")) *got = bt_sel;
    else if (!strcmp(what, "bt_on")) *got = bt_on;
#endif
#endif
#endif
#if PEN
    else if (!strcmp(what, "pen")) *got = pt.aberta;
    else if (!strcmp(what, "pen_n")) *got = pen.n;
    else if (!strcmp(what, "pen_sel")) *got = pen.sel;
    else if (!strcmp(what, "pen_toca")) *got = pen.atual;
    else if (!strcmp(what, "pen_pausa")) *got = pen.pausa;
    else if (!strcmp(what, "pen_partes")) *got = pe.n;
    else if (!strcmp(what, "pen_parte")) *got = pe.parte;
    else if (!strcmp(what, "pen_arma")) *got = pe.arma >= 0 ? pe.arma : pe.vai;
    else if (!strcmp(what, "pen_tom")) *got = pen_tom_ver();
    else if (!strcmp(what, "pen_ds")) *got = (int)(pen_onde() / 4410u);   /* decimos de segundo */
    else if (!strcmp(what, "pen_faltou")) *got = (int)pe.faltou;
#if PEN_SOM
    else if (!strcmp(what, "som")) *got = pn.atual;
#if VIN
    else if (!strcmp(what, "vin")) *got = vin.m;
    else if (!strcmp(what, "vin_toca")) *got = (int)vin_tocando();
    else if (!strcmp(what, "pad_velho")) *got = 1, plat_store_save(OBJ_PADS_PEN, &pn_pad, PN_VELHO);   /* como ate a primeira beta 10 */
#endif
    else if (!strcmp(what, "som_st")) *got = pn.st;
    else if (!strcmp(what, "som_pad")) *got = pn_casa();
    else if (!strcmp(what, "som_faltas")) *got = (int)(pk_pen_faltas() - pn.faltas);
    else if (!strcmp(what, "som_vivas")) *got = pk_pen_vivas();
    else if (!strcmp(what, "som_ini")) *got = pn_t.nini;
    else if (!strcmp(what, "som_anel")) *got = pn_t.nanel;
#endif
    else if (!strcmp(what, "pen_vol")) *got = pen.vol;
    else if (!strcmp(what, "pen_est")) *got = pen_estado();
    else if (!strcmp(what, "tecl_usb")) *got = tecl_usb;
#if DOIS
    else if (!strcmp(what, "dois")) *got = dois_on;
    else if (!strcmp(what, "junto")) *got = set.junto;
    else if (!strcmp(what, "lado")) *got = set.lado;
    else if (what[0] == 'u' && what[1] >= '0' && what[1] <= '7' && !what[2]) *got = (int8_t)set.u[what[1] - '0'];
    else if (!strncmp(what, "notas", 5)) { extern int pk_notas(int); *got = pk_notas(what[5] - '0'); }
#endif
#endif
#if PEN && PEN_MEDE
    else if (!strcmp(what, "mede")) *got = pm.on;
    else if (!strcmp(what, "medefase")) *got = pm.fase;
    else if (!strcmp(what, "medekbs")) *got = pm.r[0].kbs;
    else if (!strcmp(what, "medetem")) *got = pm.tem;
    else if (!strcmp(what, "medequedas")) *got = pm.quedas;
#endif
    else if (!strcmp(what, "llayer")) *got = set.llayer;
    else if (!strcmp(what, "reverb2")) *got = set.reverb2;
    else if (!strcmp(what, "fast")) *got = set.fast;
    else if (!strcmp(what, "layer")) *got = set.layer;
    else if (!strcmp(what, "voices")) *got = pk_voices();
    else if (!strcmp(what, "ctrl")) *got = set.ctrl;
    else if (!strcmp(what, "octave")) *got = set.octave;
    else if (!strcmp(what, "moct")) *got = set.moct;
    else if (!strcmp(what, "transp")) *got = set.transp;
    else if (!strcmp(what, "master")) *got = set.master;
#if STAGE_SMK
    else if (!strcmp(what, "usb_ent")) *got = usb_ent;
    else if (!strcmp(what, "usb_q12")) *got = (int)app_usb_vol();
#endif
    else if (!strcmp(what, "reverb")) *got = set.reverb;
    else if (!strcmp(what, "tone")) *got = S8(tone, set.main);
    else if (!strcmp(what, "fx")) *got = S8(fx, set.main);
    else if (!strcmp(what, "has")) *got = set.has;
    else if (!strcmp(what, "lmain")) *got = set.lmain;
    else if (!strcmp(what, "rsize")) *got = set.rsize;
    else if (!strcmp(what, "loct")) *got = set.loct;
    else if (!strcmp(what, "curve")) *got = set.curve;
#ifdef PLAT_HOST                             /* para o roteiro: um mapa novo com outros canais; ajustes gravados pela 1.1 de 21/12 */
    else if (!strcmp(what, "outro_timbre")) *got = 1, set.s_quem[0] ^= 1u, plat_store_save(OBJ_SETTINGS, &set, sizeof set);
    else if (!strcmp(what, "ch_outro_mapa")) *got = 1, set.och_lo ^= 1u, plat_store_save(OBJ_SETTINGS, &set, sizeof set);
    else if (!strcmp(what, "grava_velho")) *got = 1, plat_store_save(OBJ_SETTINGS, &set, SET_SEM_OCH);
#endif
    else if (!strcmp(what, "ch_pitch")) *got = ch_val(GC_PITCH);
    else if (!strcmp(what, "ch_mod")) *got = ch_val(GC_MOD);
    else if (!strcmp(what, "ch_knob")) *got = ch_val(GC_KNOB);
    else if (!strcmp(what, "ch_fader")) *got = ch_val(GC_FADER);
    else if (!strcmp(what, "ch_pad")) *got = ch_val(GC_PAD);
    else if (!strcmp(what, "kmask")) *got = (int)kmask_get();
    else if (!strcmp(what, "pbank")) *got = ui.pb;
    else if (!strcmp(what, "tbank")) *got = ui.tb;
    else if (!strcmp(what, "fix58")) *got = ui.fix58;
    else if (!strcmp(what, "tira_banco")) *got = putenv("PALCO_BANCO=") == 0;   /* na proxima ligada, o banco de fabrica (instalou outro) */
    else if (!strcmp(what, "has2")) *got = set.has2;
    else if (!strcmp(what, "kbank")) *got = ui.kb;
    else if (!strcmp(what, "fbank")) *got = ui.fb;
    else if (!strcmp(what, "ped")) *got = set.ped;
    else if (!strcmp(what, "emin")) *got = au.emin;
    else if (!strcmp(what, "emax")) *got = au.emax;
    else if (!strcmp(what, "esent")) *got = au.esent;
    else if (!strcmp(what, "cmap4")) *got = cmap4 * 1000 + (cmap4 ? cmap[889] : 0);
    else if (!strcmp(what, "menu")) *got = ui.menu;
    else if (!strcmp(what, "mpag")) *got = ui.mpag;
    else if (!strcmp(what, "esc_on")) *got = esc_on;
    else if (!strcmp(what, "ar_on")) *got = ar_on;
    else if (!strcmp(what, "nr_on")) *got = nr_on;
    else if (!strcmp(what, "nr_div")) *got = nr_d();
#ifdef PLAT_HOST
    else if (!strcmp(what, "leslie_velho")) *got = set.fast = 1, plat_store_save(OBJ_SETTINGS, &set, sizeof set);
    else if (!strcmp(what, "tom_velho")) *got = 1, set.transp = -1, set.cur_fab = 1, plat_store_save(OBJ_SETTINGS, &set, sizeof set);   /* como quem esbarrou no K7 antes do tom ir para o GLOBE */
    else if (!strcmp(what, "cur_fab")) *got = set.cur_fab;
#endif
    else if (!strcmp(what, "ar_bpm")) *got = set.ar_bpm;
    else if (!strcmp(what, "ar_div")) *got = set.ar_div;
    else if (!strcmp(what, "ar_modo")) *got = set.ar_modo;
    else if (!strcmp(what, "ar_oct")) *got = set.ar_oct;
    else if (!strcmp(what, "ar_dur")) *got = set.ar_dur;
    else if (!strcmp(what, "ar_seg")) *got = set.ar_seg;
    else if (!strcmp(what, "ar_sw")) *got = set.ar_sw;
#ifdef PLAT_HOST                             /* arp_sN: a nota do passo N; arp_tN: quantas amostras entre o passo 0 e o N */
    else if (!strcmp(what, "arp_teclas")) *got = arp.n;
    else if (!strcmp(what, "arp_soando")) *got = arp.nn;
    else if (!strcmp(what, "arp_passo")) *got = (int)arp.passo;
    else if (!strncmp(what, "arp_s", 5)) *got = arp.log[atoi(what + 5) & 63];
    else if (!strncmp(what, "arp_t", 5)) *got = (int)(arp.am_log[atoi(what + 5) & 63] - arp.am_log[0]);
#endif
    else if (!strcmp(what, "ac_on")) *got = ac_on;
    else if (!strcmp(what, "esc_t")) *got = set.esc_t;
    else if (!strcmp(what, "esc_k")) *got = set.esc_k;
    else if (!strcmp(what, "ac_q")) *got = set.ac_q;
    else if (!strcmp(what, "ac_n")) *got = set.ac_n;
    else if (!strcmp(what, "sujo")) *got = set_dirty;
    else if (!strcmp(what, "atk")) *got = S8(atk, set.main);
    else if (!strcmp(what, "rel")) *got = S8(rel, set.main);
    else if (!strcmp(what, "latk")) *got = set.layer != S_OFF ? S8(atk, set.layer) : -1;
    else if (!strcmp(what, "lrel")) *got = set.layer != S_OFF ? S8(rel, set.layer) : -1;
    else if (!strcmp(what, "ltone")) *got = set.layer != S_OFF ? S8(tone, set.layer) : -1;
    else if (!strcmp(what, "edit")) *got = ui.edit;
#if STAGE_SMK
    else if (!strcmp(what, "sp_on")) *got = (int)pk_pads_on();   /* os samples tocando, bit = lugar */
    else if (!strcmp(what, "sp_vol")) *got = pk_padval(12, 0);
    else if (!strcmp(what, "sp_rev")) *got = pk_padval(12, 1);
    else if (!strcmp(what, "sb_vol")) *got = pk_padval(20, 0);   /* o de baixo do pad 13 */
    else if (!strcmp(what, "sb_rev")) *got = pk_padval(20, 1);
    else if (!strcmp(what, "fz")) *got = ui.fz;
    else if (!strcmp(what, "editou")) *got = 1, set.x_de[set.main] ^= 1u, plat_store_save(OBJ_SETTINGS, &set, sizeof set);
    else if (!strcmp(what, "grava_121")) *got = 1, plat_store_save(OBJ_SETTINGS, &set, __builtin_offsetof(settings_t, x));   /* como a 1.2.1 gravava */
    else if (!strcmp(what, "fzp")) *got = ui.fzp;
    else if (!strcmp(what, "panico")) *got = ui.panic != 0 || ui.fx_ok;
    else if (!strncmp(what, "zq", 2)) { int mx; *got = fz_le(fz_pag()->id[atoi(what + 2) & 3], &mx); }   /* o que o quadro mostra */
    else if (!strcmp(what, "cpre")) *got = set.cpre;
    else if (!strcmp(what, "cknob0")) { uint8_t o[4]; knob_of(0, o); *got = o[0]; }
#endif
    else if (!strcmp(what, "eq0")) *got = set.eq[0];
    else if (!strcmp(what, "eq1")) *got = set.eq[1];
    else if (!strcmp(what, "eq2")) *got = set.eq[2];
    else if (!strcmp(what, "trs")) *got = (int)trs_msgs;
    else if (!strcmp(what, "trs_last")) *got = (int)trs_last;
    else if (!strcmp(what, "voices")) *got = pk_voices();
    else return 0;
    return 1;
}
#endif
