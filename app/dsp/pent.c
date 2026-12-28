/* SPDX-License-Identifier: GPL-3.0-only */
/* As notas do timbre que toca do pendrive (palco.h). Incluido pelo palco.c.
 *
 * Cada gravacao tocando tem uma leitura (pp_t): os primeiros nini blocos saem da memoria, os outros de um anel que o laco
 * principal vai enchendo (pk_pen_pede / pk_pen_chegou), sempre o da nota que ficaria sem som primeiro. O audio so le e
 * nunca espera: sem dados, a nota some em 1 ms e volta quando eles chegam. O audio pode trocar a nota de uma leitura no
 * meio de uma busca do laco principal: ger muda a cada nota, e o que chega para a nota antiga e ignorado. */
#include "../usbnovo/cdd.h"
typedef struct pp {
    const uint8_t *ini;                      /* o comeco, na memoria */
    uint8_t *anel;
    uint32_t bloco, nb, lb;                  /* o bloco da gravacao no arquivo; quantos tem; o do comeco do loop (nb: sem) */
    uint32_t bl;                             /* amostras por bloco (PP_BL) */
    uint32_t lofs, fim;                      /* o loop dentro do seu bloco; quantas amostras valem no ultimo bloco */
    float inc;                               /* a velocidade, em blocos de 896 amostras */
    volatile uint32_t k;                     /* o bloco que esta tocando, contado desde o comeco da nota */
    volatile uint32_t pub;                   /* do laco principal: ger << 16 | quantos blocos ja chegaram (contados como k) */
    volatile uint16_t ger;
    volatile uint8_t on;
    uint8_t salto, bi, bn;                   /* do audio: bi: a proxima amostra de bf, bn: ate onde vale; salto: entrou no meio de um bloco (o loop) */
    uint16_t seca;
    uint32_t fs, j;                          /* o bloco da gravacao e a amostra dentro dele */
    int h[3];
    float amp;                               /* o volume da gravacao, com queda lenta */
    int16_t bf[40];                          /* as 8 ultimas do bloco anterior e as 32 deste */
    uint16_t m_ger;                          /* do laco principal */
    uint32_t m_w, m_fs;
} pp_t;
static pp_t pp_[PP_N] POOL;
static struct { int i; uint32_t n; uint16_t ger; } pp_m;   /* a busca em curso */
static uint32_t pp_falta;
static uint32_t pp_teto = PP_N, pp_calma;     /* quantas podem tocar juntas: cai quando o pendrive nao acompanha, e volta aos poucos */
uint32_t pk_pen_faltas(void) { return pp_falta; }
static int pp_livres(void)
{
    int i, n = 0;
    for (i = 0; i < PP_N; i++)
        n += !pp_[i].on;
    return n;
}
int pk_pen_vivas(void) { return PP_N - pp_livres(); }
static void pp_calmo(void)                   /* no fim de cada bloco do audio: 10 s tocando sem falha devolvem uma leitura */
{
    if (pp_teto < PP_N && pk_pen_vivas() && ++pp_calma > 13780u)
        pp_calma = 0, pp_teto++;
}
void pk_pen_novo(void) { pp_teto = PP_N, pp_calma = 0; }   /* laco principal, sem nada tocando: chegou um pendrive */
static void pp_fecha(sv_t *q)
{
    if (q->pp)
        q->pp->on = 0, q->pp = 0;
}
static pp_t *pp_abre(const pkb_szone *z, int zi, float inc)
{
    pp_t *s = 0;
    int i;
    for (i = 0; i < PP_N && !s; i++)
        if (!pp_[i].on)
            s = &pp_[i];
    if (!s)
        return 0;
    s->ini = pn_->ini[zi];
    s->anel = pn_->anel[s - pp_];
    s->bloco = z->off;
    s->bl = PP_BL(z->fmt);
    s->nb = (z->len + s->bl - 1u) / s->bl;
    s->fim = (z->len - 1u) % s->bl + 1u;
    s->lb = z->loop < z->len ? z->loop / s->bl : s->nb;
    s->lofs = z->loop < z->len ? z->loop % s->bl : 0u;
    s->inc = inc * 896.0f / (float)s->bl;
    s->k = s->fs = s->j = 0;
    s->salto = 0;
    s->bi = s->bn = 8;
    for (i = 0; i < 8; i++)
        s->bf[i] = 0;
    s->seca = 0;
    s->h[0] = s->h[1] = s->h[2] = 0;
    s->amp = 1.0f;
    s->ger = (uint16_t)(s->ger + 1u);
    s->on = 1;
    return s;
}
/* 32 amostras em 8 (b8) ou 6 bits: 1 byte (bits 0 a 5 o passo, 6 e 7 a previsao: nenhuma, a ultima, a reta, a curva) e 32 codigos */
static void pp_fino(const uint8_t *u, int b8, int *h, int16_t *o)
{
    const int32_t st = cdd_step(u[0] & 63);
    const int pr = u[0] >> 6;
    int s1 = h[0], s2 = h[1], s3 = h[2], i, y, q;
    uint32_t c = 0;
    u++;
    for (i = 0; i < 32; i++) {
        if (b8) {
            q = (int8_t)u[i];
        } else {
            if (!(i & 3))
                c = (uint32_t)u[0] | (uint32_t)u[1] << 8 | (uint32_t)u[2] << 16, u += 3;
            q = (int)(int8_t)(uint8_t)(c << 2) >> 2;
            c >>= 6;
        }
        y = cdd_c16((pr ? cdd_pred(pr - 1, s1, s2, s3) : 0) + ((q * st) >> 8));
        s3 = s2, s2 = s1, s1 = y;
        o[i] = (int16_t)y;
    }
    h[0] = s1, h[1] = s2, h[2] = s3;
}
/* as proximas ate 32 amostras em bf + 8; 0: a gravacao acabou */
static int pp_bloco(pp_t *s)
{
    int16_t *const bf = s->bf + 8, *v;
    int16_t ult[8];
    uint32_t k, lim = s->fs + 1u == s->nb ? s->fim : s->bl, b, i, m;
    const uint8_t *p, *u;
    for (i = 0; i < 8u; i++)
        ult[i] = s->bf[s->bi - 8u + i];
    if (s->j >= lim) {                       /* o proximo bloco */
        if (s->fs + 1u < s->nb)
            s->fs++, s->j = 0;
        else if (s->lb < s->nb)
            s->fs = s->lb, s->j = s->lofs, s->salto = 1;
        else
            return 0;
        s->k = s->k + 1u;
        lim = s->fs + 1u == s->nb ? s->fim : s->bl;
    }
    k = s->k;
    if (k < pn_->nini) {
        p = s->ini + k * 512u;
    } else {
        uint32_t w = s->pub;
        if ((w >> 16) != s->ger || (int16_t)((w & 0xFFFFu) - (k & 0xFFFFu)) <= 0) {   /* ainda nao chegou */
            int x = ult[7];
            if (!s->seca) {
                pp_falta++;
                pp_calma = 0;
                if (pp_teto > PP_N / 2)
                    pp_teto--;
            }
            if (++s->seca > 400u)            /* 0,3 s sem nada: o pendrive saiu */
                return 0;
            for (i = 0; i < 32u; i++)
                bf[i] = (int16_t)(x = x * 7 / 8);
            for (i = 0; i < 8u; i++)
                s->bf[i] = ult[i];
            s->bi = 8, s->bn = 40;
            return 1;
        }
        p = s->anel + (k - pn_->nini) % pn_->nanel * 512u;
    }
    s->seca = 0;
    b = s->j >> 5;
    if (s->bl != 896u) {
        const uint32_t b8 = s->bl == 480u;
        i = s->salto || !b ? 0u : b;         /* cada bloco comeca do zero; no salto, refaz desde o comeco dele */
        if (!i)
            s->h[0] = s->h[1] = s->h[2] = 0;
        for (s->salto = 0; i <= b; i++)
            pp_fino(p + i * (b8 ? 33u : 25u), (int)b8, s->h, bf);
    } else {
    u = p + (b >> 2) * CS_UB(1);
    if (s->salto)                            /* o loop volta para o meio: refaz o caminho desde o comeco da unidade */
        for (s->salto = 0, i = 0; i < (b & 3u); i++)
            cdd_block(u, 4, i, s->h, bf, 1);
    cdd_block(u, 4, b & 3u, s->h, bf, 1);
    }
    s->bi = (uint8_t)(8u + (s->j & 31u));
    for (v = s->bf + s->bi - 8, i = 0; i < 8u; i++)   /* (o que vem antes de bi neste bloco nao toca) */
        v[i] = ult[i];
    s->j = (s->j | 31u) + 1u;
    s->bn = (uint8_t)(s->j > lim ? 40u - (s->j - lim) : 40u);
    for (m = 0, i = 0; i < 32u; i += 4u) {
        int x = s->bf[8u + i];
        x = x < 0 ? -x : x;
        m = (uint32_t)x > m ? (uint32_t)x : m;
    }
    s->amp = fm_maxf((float)m * (1.0f / 32768.0f), s->amp * 0.99f);
    return 1;
}
/* A leitura entre as amostras, para mudar a altura: 8 vizinhas (sinc com janela de Kaiser, beta 5; soma 16384), 256 posicoes. A
 * cubica do resto do motor deixa um espelho dos agudos em volta da taxa da gravacao, que aqui (22 kHz tocando mais grave) cai
 * dentro do que se ouve. As linhas de 129 em diante sao as outras ao contrario. */
static const int16_t PP_SINC[129][8] = {
    {0, 0, 0, 16384, 0, 0, 0, 0}, {-5, 18, -55, 16384, 56, -18, 5, -1}, {-10, 35, -110, 16384, 112, -36, 10, -1},
    {-14, 52, -164, 16382, 169, -54, 15, -2}, {-19, 70, -218, 16378, 227, -72, 20, -2}, {-24, 86, -271, 16376, 285, -90, 25, -3},
    {-28, 103, -323, 16371, 343, -109, 31, -4}, {-33, 120, -375, 16365, 403, -128, 36, -4}, {-37, 136, -426, 16359, 462, -146, 41, -5},
    {-42, 153, -477, 16352, 522, -165, 47, -6}, {-46, 169, -527, 16344, 583, -184, 52, -7}, {-51, 185, -577, 16335, 645, -204, 58, -7},
    {-55, 201, -626, 16326, 706, -223, 63, -8}, {-59, 216, -674, 16315, 769, -243, 69, -9}, {-63, 232, -722, 16303, 832, -262, 74, -10},
    {-67, 247, -770, 16292, 895, -282, 80, -11}, {-71, 262, -816, 16277, 959, -302, 86, -11}, {-75, 277, -862, 16263, 1023, -322, 92, -12},
    {-79, 292, -908, 16248, 1088, -342, 98, -13}, {-83, 306, -953, 16233, 1154, -362, 103, -14}, {-86, 321, -997, 16215, 1220, -383, 109, -15},
    {-90, 335, -1041, 16198, 1286, -403, 115, -16}, {-94, 349, -1084, 16180, 1353, -424, 121, -17}, {-97, 363, -1127, 16159, 1421, -445, 128, -18},
    {-101, 376, -1169, 16139, 1489, -465, 134, -19}, {-104, 390, -1210, 16117, 1557, -486, 140, -20}, {-108, 403, -1251, 16096, 1626, -507, 146, -21},
    {-111, 416, -1291, 16073, 1695, -528, 152, -22}, {-114, 429, -1331, 16049, 1765, -550, 159, -23}, {-117, 442, -1370, 16024, 1835, -571, 165, -24},
    {-120, 454, -1408, 15997, 1906, -592, 172, -25}, {-123, 467, -1446, 15971, 1977, -614, 178, -26}, {-126, 479, -1483, 15943, 2049, -635, 184, -27},
    {-129, 491, -1520, 15915, 2121, -657, 191, -28}, {-132, 502, -1556, 15886, 2194, -679, 198, -29}, {-135, 514, -1591, 15855, 2267, -700, 204, -30},
    {-138, 525, -1626, 15825, 2340, -722, 211, -31}, {-140, 536, -1660, 15794, 2414, -744, 217, -33}, {-143, 547, -1694, 15762, 2488, -766, 224, -34},
    {-146, 558, -1727, 15728, 2563, -788, 231, -35}, {-148, 569, -1760, 15693, 2638, -810, 238, -36}, {-150, 579, -1791, 15659, 2713, -833, 244, -37},
    {-153, 589, -1823, 15625, 2789, -855, 251, -39}, {-155, 599, -1853, 15587, 2865, -877, 258, -40}, {-157, 609, -1883, 15548, 2942, -899, 265, -41},
    {-160, 619, -1913, 15511, 3019, -922, 272, -42}, {-162, 628, -1942, 15473, 3096, -944, 279, -44}, {-164, 637, -1970, 15432, 3174, -966, 286, -45},
    {-166, 646, -1998, 15392, 3252, -989, 293, -46}, {-168, 655, -2025, 15350, 3331, -1011, 300, -48}, {-170, 664, -2052, 15308, 3410, -1034, 307, -49},
    {-171, 672, -2078, 15264, 3489, -1056, 314, -50}, {-173, 681, -2103, 15220, 3569, -1079, 321, -52}, {-175, 689, -2128, 15176, 3648, -1101, 328, -53},
    {-177, 696, -2152, 15132, 3729, -1124, 335, -55}, {-178, 704, -2176, 15086, 3809, -1147, 342, -56}, {-180, 712, -2199, 15038, 3890, -1169, 349, -57},
    {-181, 719, -2221, 14991, 3971, -1192, 356, -59}, {-183, 726, -2243, 14942, 4053, -1214, 363, -60}, {-184, 733, -2265, 14895, 4134, -1237, 370, -62},
    {-185, 740, -2285, 14843, 4216, -1259, 377, -63}, {-187, 746, -2306, 14794, 4299, -1282, 385, -65}, {-188, 752, -2325, 14742, 4381, -1304, 392, -66},
    {-189, 759, -2344, 14690, 4464, -1327, 399, -68}, {-190, 764, -2363, 14638, 4547, -1349, 406, -69}, {-191, 770, -2381, 14584, 4631, -1371, 413, -71},
    {-192, 776, -2398, 14530, 4714, -1394, 420, -72}, {-193, 781, -2415, 14475, 4798, -1416, 428, -74}, {-194, 786, -2431, 14419, 4882, -1438, 435, -75},
    {-195, 791, -2447, 14363, 4967, -1460, 442, -77}, {-195, 796, -2462, 14306, 5051, -1483, 449, -78}, {-196, 801, -2477, 14249, 5136, -1505, 456, -80},
    {-197, 805, -2491, 14191, 5221, -1527, 463, -81}, {-197, 810, -2505, 14132, 5306, -1549, 470, -83}, {-198, 814, -2518, 14072, 5392, -1570, 477, -85},
    {-199, 818, -2530, 14012, 5477, -1592, 484, -86}, {-199, 821, -2542, 13951, 5563, -1614, 492, -88}, {-199, 825, -2554, 13889, 5649, -1636, 499, -89},
    {-200, 828, -2565, 13828, 5735, -1657, 506, -91}, {-200, 831, -2575, 13765, 5821, -1678, 513, -93}, {-200, 834, -2585, 13701, 5908, -1700, 520, -94},
    {-201, 837, -2594, 13638, 5994, -1721, 527, -96}, {-201, 840, -2603, 13574, 6081, -1742, 533, -98}, {-201, 842, -2611, 13508, 6168, -1763, 540, -99},
    {-201, 845, -2619, 13442, 6255, -1784, 547, -101}, {-201, 847, -2627, 13377, 6342, -1805, 554, -103}, {-201, 849, -2633, 13308, 6429, -1825, 561, -104},
    {-201, 851, -2640, 13242, 6516, -1846, 568, -106}, {-201, 852, -2646, 13173, 6604, -1866, 575, -107}, {-201, 854, -2651, 13105, 6691, -1886, 581, -109},
    {-201, 855, -2656, 13037, 6779, -1907, 588, -111}, {-201, 856, -2660, 12966, 6866, -1926, 595, -112}, {-200, 857, -2664, 12896, 6954, -1946, 601, -114},
    {-200, 858, -2667, 12825, 7042, -1966, 608, -116}, {-200, 859, -2670, 12754, 7129, -1985, 614, -117}, {-199, 859, -2673, 12683, 7217, -2005, 621, -119},
    {-199, 860, -2675, 12611, 7305, -2024, 627, -121}, {-199, 860, -2676, 12538, 7393, -2043, 633, -122}, {-198, 860, -2677, 12463, 7481, -2061, 640, -124},
    {-198, 860, -2678, 12392, 7568, -2080, 646, -126}, {-197, 859, -2678, 12317, 7656, -2098, 652, -127}, {-196, 859, -2678, 12243, 7744, -2117, 658, -129},
    {-196, 859, -2677, 12166, 7832, -2135, 665, -130}, {-195, 858, -2676, 12090, 7920, -2152, 671, -132}, {-194, 857, -2674, 12015, 8007, -2170, 677, -134},
    {-194, 856, -2672, 11939, 8095, -2187, 682, -135}, {-193, 855, -2670, 11862, 8183, -2204, 688, -137}, {-192, 854, -2667, 11785, 8270, -2221, 694, -139},
    {-191, 852, -2664, 11707, 8358, -2238, 700, -140}, {-191, 851, -2660, 11630, 8445, -2254, 705, -142}, {-190, 849, -2656, 11552, 8532, -2271, 711, -143},
    {-189, 847, -2651, 11472, 8620, -2286, 716, -145}, {-188, 845, -2646, 11392, 8707, -2302, 722, -146}, {-187, 843, -2641, 11314, 8794, -2318, 727, -148},
    {-186, 841, -2635, 11232, 8881, -2333, 733, -149}, {-185, 838, -2629, 11153, 8968, -2348, 738, -151}, {-184, 836, -2623, 11073, 9054, -2362, 743, -153},
    {-183, 833, -2616, 10992, 9141, -2377, 748, -154}, {-182, 831, -2608, 10910, 9227, -2391, 753, -156}, {-181, 828, -2601, 10829, 9313, -2405, 758, -157},
    {-179, 825, -2593, 10746, 9399, -2418, 762, -158}, {-178, 822, -2584, 10664, 9485, -2432, 767, -160}, {-177, 819, -2576, 10581, 9571, -2445, 772, -161},
    {-176, 815, -2567, 10500, 9656, -2457, 776, -163}, {-175, 812, -2557, 10416, 9742, -2470, 780, -164}, {-173, 808, -2547, 10332, 9827, -2482, 785, -166},
    {-172, 805, -2537, 10247, 9912, -2493, 789, -167}, {-171, 801, -2527, 10165, 9996, -2505, 793, -168}, {-170, 797, -2516, 10081, 10081, -2516, 797, -170},
};
static inline float pp_le(const pp_t *s, float ph)
{
    const int16_t *x = s->bf + s->bi - 8, *c;
    int p = (int)(ph * 256.0f + 0.5f), y;
    if (p <= 128) {
        c = PP_SINC[p];
        y = x[0] * c[0] + x[1] * c[1] + x[2] * c[2] + x[3] * c[3] + x[4] * c[4] + x[5] * c[5] + x[6] * c[6] + x[7] * c[7];
    } else {
        c = PP_SINC[256 - p];
        y = x[0] * c[7] + x[1] * c[6] + x[2] * c[5] + x[3] * c[4] + x[4] * c[3] + x[5] * c[2] + x[6] * c[1] + x[7] * c[0];
    }
    return (float)y * (1.0f / 536870912.0f);
}
/* anda uma amostra; 0: a gravacao acabou (segue com zeros) */
static inline int pp_anda(pp_t *s)
{
    int i, ok = 1;
    if (s->bi >= s->bn && !pp_bloco(s)) {
        for (i = 0; i < 8; i++)
            s->bf[i] = s->bf[s->bi - 8 + i];
        for (; i < 40; i++)
            s->bf[i] = 0;
        s->bi = 8, s->bn = 40, ok = 0;
    }
    s->bi++;
    return ok;
}
/* laco principal */
int pk_pen_pede(uint32_t *bloco, uint8_t **para)
{
    const uint32_t R = pn_ ? pn_->nanel : 0u, ni = pn_ ? pn_->nini : 0u;
    float menor = 1e9f;
    uint32_t n = 0;
    int i, espera = 0;
    pp_m.n = 0;
    for (i = 0; i < PP_N; i++) {
        volatile pp_t *s = &pp_[i];
        uint32_t k, r, tem, livre, ng;
        uint16_t g = s->ger;
        float t;
        if (!s->on)
            continue;
        if (s->m_ger != g) {                 /* uma nota nova nesta leitura */
            s->m_ger = g;
            s->m_w = ni;
            s->m_fs = ni < s->nb ? ni : s->lb < s->nb ? s->lb + (ni - s->nb) % (s->nb - s->lb) : s->nb;
        }
        if (s->m_fs >= s->nb)
            continue;                        /* ja leu ate o fim */
        k = s->k;
        if (s->lb < s->nb && R % (s->nb - s->lb) == 0u && s->m_w >= R + (ni > s->lb ? ni : s->lb)) {
            if (s->m_w - k < 8000u) {        /* o loop inteiro ja esta no anel, e se repete no lugar: nao le mais */
                s->m_w = k + 16000u;
                s->pub = (uint32_t)g << 16 | (s->m_w & 0xFFFFu);
            }
            continue;
        }
        r = k < ni ? ni : k;
        if (s->m_w < r)                      /* o audio nunca passa do que chegou: so se a nota trocou agora */
            continue;
        tem = s->m_w - r;
        livre = tem < R ? R - tem : 0u;
        ng = s->nb - s->m_fs;                /* seguidos no arquivo e no anel */
        if (ng > livre) ng = livre;
        if (ng > R - (s->m_w - ni) % R) ng = R - (s->m_w - ni) % R;
        t = (float)(s->m_w - k) / s->inc;    /* quanto som ela ainda tem, em blocos */
        if (!ng || (livre * 2u < R && t > 2.0f))
            continue;                        /* pouco lugar e sem pressa: espera, para ler mais de uma vez */
        espera++;
        if (t < menor && s->ger == g) {
            menor = t;
            n = ng;
            pp_m.i = i;
            pp_m.ger = g;
            *bloco = s->bloco + s->m_fs;
            *para = s->anel + (s->m_w - ni) % R * 512u;
        }
    }
    if (espera > 1 && n > 4u)                /* outras esperam: pedacos menores, uma de cada vez */
        n = 4;
    if (n && pp_[pp_m.i].ger != pp_m.ger)
        n = 0;
    pp_m.n = n;
    return (int)n;
}
void pk_pen_chegou(void)
{
    pp_t *s = &pp_[pp_m.i];
    if (!pp_m.n || s->m_ger != pp_m.ger)
        return;
    s->m_w += pp_m.n;
    s->m_fs += pp_m.n;
    if (s->m_fs >= s->nb && s->lb < s->nb)
        s->m_fs = s->lb;
    s->pub = (uint32_t)pp_m.ger << 16 | (s->m_w & 0xFFFFu);
    pp_m.n = 0;
}
