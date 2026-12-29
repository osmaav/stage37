/* SPDX-License-Identifier: GPL-3.0-only */
/* Stage 37: a musica do pendrive (o audio tira do anel e soma no som) com a mudanca de tom sem mudar o andamento.
 * Incluido pelo pen_toca.h.
 *
 * Quem le o anel e um leitor atrasado: com o tom acima ele anda mais depressa e o atraso diminui; abaixo, aumenta. Antes de
 * o atraso acabar, procura no que ja tocou (PEN_HIST quadros) o lugar onde a onda mais se parece com a de agora e passa
 * para la com uma emenda. A procura e dividida em TB_N blocos, para nao pesar de uma vez. No tom original e uma copia. */
#define TB_JAN 1024                          /* quadros comparados, um a cada TB_PAS */
#define TB_PAS 8
#define TB_LARG 1280                         /* a faixa procurada, de 4 em 4 */
#define TB_POR 10                            /* candidatos por bloco */
#define TB_N (TB_LARG / 4 / TB_POR)
#define TB_ESP ((TB_N + 2) * 32)             /* quadros entre o comeco da procura e a emenda */
#define TB_XF 1024                           /* a emenda: 23 ms */
#define TB_MAX ((int)PEN_HIST - 16)
static struct {                              /* so o audio mexe (e tom_comeca, com a musica parada) */
    volatile int32_t d;                      /* o atraso do leitor (quadros, Q16) */
    int32_t d2;                              /* o da emenda: o leitor que esta saindo */
    int32_t xf, est, passo;                  /* xf: quadros da emenda por fazer; est: o bloco da procura (0: nenhuma); passo: d por quadro */
    int32_t base, melhor, alvo;              /* em quadros: o primeiro candidato, o escolhido, o atraso previsto do leitor na emenda */
    uint32_t ref;
    float v, e, k;                           /* a melhor semelhanca; a energia da janela; o ganho no meio da emenda */
    int8_t tom;
    float r[TB_JAN / TB_PAS];
} tb PLAT_POOL;
static uint32_t tom_atraso(void) { return (uint32_t)(tb.d >> 16); }
static void tom_passo(int tom)
{
    tb.tom = (int8_t)tom;
    tb.passo = tom ? (int32_t)((fm_exp2f((float)tom * (1.0f / 12.0f)) - 1.0f) * 65536.0f) : 0;
}
static void tom_comeca(void)                 /* laco principal, com a musica parada e o anel com o comeco */
{
    tb.xf = tb.est = tb.d = 0;
    tom_passo(pe.tom);
    if (pe.tom > 0 && pa_w > (uint32_t)TB_MAX + 64u)   /* acima: comeca com o atraso todo, ouvindo o primeiro quadro */
        pa_r = (uint32_t)TB_MAX, tb.d = TB_MAX << 16;
}
static float tb_mono(uint32_t q, uint32_t cap)
{
    const int16_t *s = (const int16_t *)(pen_anel + q % cap * (pen.can * 2u));
    return (float)(s[0] + s[pen.can - 1u]);
}
/* a semelhanca (com sinal, ao quadrado) entre a janela de agora e a que comeca no quadro q */
static float tb_igual(uint32_t q, uint32_t cap)
{
    const uint32_t c = pen.can, fim = cap * c;
    const int16_t *a = (const int16_t *)pen_anel;
    uint32_t i = q % cap * c;
    float s = 0.0f, e = 1.0f;
    int k;
    for (k = 0; k < TB_JAN / TB_PAS; k++) {
        float x = (float)(a[i] + a[i + c - 1u]);
        s += x * tb.r[k];
        e += x * x;
        i += TB_PAS * c;
        if (i >= fim) i -= fim;
    }
    return s * fm_fabsf(s) / (e * tb.e);
}
static void tb_procura(uint32_t h, uint32_t w, uint32_t cap)   /* um bloco da procura (h: o quadro de agora) */
{
    int i, a, b, p;
    if (!tb.est) {                           /* comeca: onde o leitor vai estar na hora da emenda, e os candidatos */
        int32_t adi, max = h < (uint32_t)TB_MAX ? (int32_t)h : TB_MAX;
        tb.alvo = (tb.d - tb.passo * TB_ESP) >> 16;
        if (tb.alvo < 4) tb.alvo = 4;
        tb.base = tb.passo > 0 ? max - TB_LARG : 8;
        if (tb.base < 8) tb.base = 8;
        if (tb.passo > 0 && tb.base < tb.alvo + 256) {   /* ainda tocou pouco: nao ha para onde voltar */
            if (max < tb.alvo + 512)
                return;
            tb.base = tb.alvo + 256;
        }
        adi = (int32_t)(w - h) - TB_JAN;     /* a janela mais adiantada tem de estar no anel */
        adi = adi > TB_ESP ? TB_ESP : adi < 0 ? 0 : adi;
        tb.ref = h + (uint32_t)adi;
        tb.e = 1.0f;
        for (i = 0; i < TB_JAN / TB_PAS; i++) {
            tb.r[i] = tb_mono(tb.ref - (uint32_t)tb.alvo + (uint32_t)(i * TB_PAS), cap);
            tb.e += tb.r[i] * tb.r[i];
        }
        tb.v = -2.0f;
        tb.melhor = tb.base;
        tb.est = 1;
        return;
    }
    if (tb.est <= TB_N)
        a = (tb.est - 1) * TB_POR * 4, b = a + TB_POR * 4, p = 4;
    else
        a = tb.melhor - tb.base - 3, b = a + 7, p = 1;   /* por fim, de um em um em volta do escolhido */
    for (i = a; i < b; i += p) {
        int32_t c = tb.base + i;
        float s;
        if (c < 4 || c > TB_MAX || (uint32_t)c > h)
            continue;
        s = tb_igual(tb.ref - (uint32_t)c, cap);
        if (s > tb.v)
            tb.v = s, tb.melhor = c;
    }
    if (++tb.est > TB_N + 1) {               /* pronto: a emenda. As ondas parecidas se somam; as diferentes precisam de um empurrao */
        float ro = tb.v > 0.0f ? fm_sqrtf(tb.v) : 0.0f;
        tb.est = 0;
        tb.d2 = tb.d;
        tb.d = tb.d + ((tb.melhor - tb.alvo) << 16);
        if (tb.d < 4 << 16) tb.d = 4 << 16;
        tb.xf = TB_XF;
        tb.k = fm_sqrtf(2.0f / (1.0f + ro)) - 1.0f;
    }
}
/* o som no atraso d (Q16) atras do quadro hm do anel, entre quatro quadros (curva de Hermite) */
static inline void tb_le(int32_t d, int32_t hm, int32_t cap, float *l, float *r)
{
    const int16_t *a = (const int16_t *)pen_anel, *p[4];
    int32_t i = hm - (d >> 16) - 2, k, c = pen.can;
    float f = 1.0f - (float)(d & 0xFFFF) * (1.0f / 65536.0f), x[2];
    if (i < 0) i += cap;
    for (k = 0; k < 4; k++) {
        p[k] = a + i * c;
        if (++i >= cap) i = 0;
    }
    for (k = 0; k < c; k++) {
        float y0 = p[0][k], y1 = p[1][k], y2 = p[2][k], y3 = p[3][k], c1 = 0.5f * (y2 - y0), c3 = 1.5f * (y1 - y2) + 0.5f * (y3 - y0);
        x[k] = ((c3 * f + (y0 - y1 + c1 - c3)) * f + c1) * f + y1;
    }
    *l = x[0], *r = x[c - 1];
}
/* audio (app_render): soma a musica em l e r, n amostras */
static void pen_mistura(float *l, float *r, uint32_t n)
{
    const uint32_t c = pen.can, cap = PEN_ANEL / (c * 2u ? c * 2u : 4u), w = pa_w;
    uint32_t i, h = pa_r;
    int32_t hm;
    float alvo = pen.parar || pen.pausa ? 0.0f : (float)pen.vol * pen.vol * (1.0f / (10000.0f * 32768.0f));
    if (!pen.toca || pen.parou)
        return;
    if (pen.g < 1e-7f && (pen.parar || pen.pausa)) {
        if (pen.parar) pen.parou = 1;
        return;
    }
    if (tb.tom != pe.tom)
        tb.est = 0, tom_passo(pe.tom);
    if (!tb.xf && tb.passo) {                /* na hora de procurar a emenda? (o que falta ate ela acabar tem de caber) */
        const int32_t anda = ((tb.passo < 0 ? -tb.passo : tb.passo) * (TB_ESP + TB_XF + 64)) >> 16;
        if (tb.est || (tb.passo > 0 ? (tb.d >> 16) < anda + 8 : (tb.d >> 16) > TB_MAX - anda))
            tb_procura(h, w, cap);
    }
    hm = (int32_t)(h % cap);
    for (i = 0; i < n; i++) {
        float a, b;
        pen.g += (alvo - pen.g) * 0.003f;
        if (w - h < 4u) {                    /* (os tres ultimos quadros: a curva olha para a frente) */
            pe.faltou++;
            if (pen.parar) pen.g = 0.0f;
            break;
        }
        if (!tb.passo && !tb.xf && !(tb.d & 0xFFFF)) {
            const int32_t k = hm - (tb.d >> 16);
            const int16_t *s = (const int16_t *)pen_anel + (uint32_t)(k < 0 ? k + (int32_t)cap : k) * c;
            a = s[0], b = s[c - 1u];
        } else {
            tb_le(tb.d, hm, (int32_t)cap, &a, &b);
            if (tb.xf) {
                float a2, b2, x = (float)tb.xf * (1.0f / TB_XF), k;
                tb_le(tb.d2, hm, (int32_t)cap, &a2, &b2);
                k = 1.0f + tb.k * 4.0f * x * (1.0f - x);
                a = (a + (a2 - a) * x) * k, b = (b + (b2 - b) * x) * k;
                tb.d2 -= tb.passo;
                if (tb.d2 < 0) tb.d2 = 0;
                tb.xf--;
            }
            if (tb.passo)
                tb.d = tb.d > tb.passo ? tb.d - tb.passo : 0;
            else if (tb.d & 0xFFFF)          /* de volta ao tom original: escorrega ate um quadro inteiro */
                tb.d -= (tb.d & 0xFFFF) < 128 ? tb.d & 0xFFFF : 128;
        }
        l[i] += a * pen.g;
        r[i] += b * pen.g;
        h++;
        if (++hm >= (int32_t)cap) hm = 0;
    }
    pa_r = h;
}
