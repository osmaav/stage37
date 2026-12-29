/* SPDX-License-Identifier: GPL-3.0-only */
/* Stage 37: a vinheta, um WAV do pendrive guardado num pad do banco 2 (os dos samples). Incluido pelo app.c depois do
 * pen_tela.h. So no SMK-37.
 *
 * Guardar: na tela do pendrive, com uma musica escolhida na lista e nada tocando, segurar o pad 1 s (com a mesma musica, o
 * pad a esquece). Bater toca do comeco; bater de novo para. Toca pelo mesmo caminho da musica (pen_toca.h), entao e uma de
 * cada vez: ela para a musica e tira por um momento o timbre do pendrive. Com o pad seguro meio segundo, K1 = o volume.
 * Sem o pendrive, ou com outro que nao tem o arquivo, o pad volta a ser o sample dele. O que cada pad guarda esta em pn_pad
 * (pen_som.h); onde esta o arquivo neste pendrive, em vin (pn_acha). */
#if VIN
static ENXUTA void vin_nome(char *t, int k)  /* t vazio, com 20 lugares */
{
    cat_(t, "PAD "), num_(t, NB1 + (k & 7) + 1);
    if (k > 7)
        cat_(t, " DE BAIXO");
}
static ENXUTA uint32_t vin_tocando(void)     /* bit = o pad */
{
    uint32_t m = 0;
    int k;
    for (k = 0; k < 16 && pen.atual >= 0; k++)
        if ((vin.m >> k & 1u) && vin.idx[k] == pen.atual)
            m |= 1u << k;
    return m;
}
static ENXUTA void vin_guarda(int k, int i)
{
    const uint16_t m = pn_marca(pen_nomes[i]);
    char t[20] = "";
    pen_para();                              /* (a que o proprio toque comecou) */
    pen.sel = (uint8_t)i;
    vin_nome(t, k);
    pn_pad.vin[k] = pn_pad.vin[k] == m ? 0 : m;
    app_say(t, pn_pad.vin[k] ? "VINHETA GUARDADA" : "SEM VINHETA");
    pn_acha();
    pn_l.sujo = 1, pn_l.t = plat_ms();
    pt.aviso = 0;
    pt.desenha = ui.head = 1;
    pads_light();
}
static ENXUTA void vin_bate(int k)
{
    const char *e = 0;
    if (!(vin.m >> k & 1u)) {                /* o de baixo, sem som nenhum: para a do de cima */
        if (k > 7 && !pk_pad(NB1 + k) && (vin_tocando() >> (k - 8) & 1u))
            pen_para(), pt.desenha = ui.head = 1;
        return;
    }
#if PEN_MEDE
    if (pm.on)
        return;
#endif
    if (vin_tocando() >> k & 1u) {
        pen_para();
    } else {
        pt.aviso = 0;
        pen.sel = (uint8_t)vin.idx[k];
        if (!pt.aberta)
            app_say("VINHETA", pen_nomes[pen.sel]);
        if (SOM_ON) {                        /* o anel esta com o timbre: ele sai e ela entra (pen_fundo) */
            pn_sai(-1);
            pn.musica = 1;
        } else if ((e = pen_toca(pen.sel)) != 0) {
            pt.aviso = e;
            if (!pt.aberta)
                app_say("VINHETA", e);
        }
    }
    pt.desenha = ui.head = 1;
}
/* um pad seguro, sozinho: 1 s na lista do pendrive guarda; meio segundo numa vinheta, K1 e o volume. 1: o pad e uma vinheta */
static ENXUTA int vin_segura(uint32_t h)
{
    int k = -1, e;
    if (sp_ouve && !ui.menu && h && !(h & (h - 1u)))
        for (k = 0; !(h >> k & 1u); k++)
            ;
    if (k >= 0 && !vin_pode(k))
        k = -1;
    if (k != vin.k) {
        vin.k = (int8_t)k, vin.t = plat_ms(), vin.sel = pen.sel;
        vin.feito = !(pt.aberta && pen_estado() == PEN_PRONTO && pen.n && pen.atual < 0 && pen_tipo[pen.sel] != 2u);
#if PEN_MEDE
        vin.feito |= pm.on;
#endif
    }
    if (k < 0)
        return 0;
    if ((vin.m >> k & 1u) && plat_ms() - vin.t >= 500u && (e = plat_enc(EN_K1))) {
        char t[16] = "VOLUME ";
        pen.vol = (uint8_t)clamp(pen.vol + (e > 0 ? 2 : -2), 0, 100);
        num_(t, pen.vol);
        app_say("VINHETA", t);
        vin.feito = pt.desenha = 1;
    }
    if (!vin.feito && plat_ms() - vin.t >= 1000u) {
        vin.feito = 1;
        if (pen_estado() == PEN_PRONTO && vin.sel < pen.n)
            vin_guarda(k, vin.sel);
    }
    return (int)(vin.m >> k & 1u);
}
#endif
