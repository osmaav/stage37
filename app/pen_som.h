/* SPDX-License-Identifier: GPL-3.0-only */
/* Stage 37: os timbres que tocam do pendrive (arquivos .s37, feitos pelo site; o formato: dsp/palco.h; as notas:
 * dsp/pent.c). Incluido pelo app.c depois do pen_toca.h.
 *
 * O timbre entra no lugar do timbre selecionado (o pad), com os knobs, o efeito e o layer dele, e sai quando e desligado
 * na tela do pendrive ou quando o pendrive e tirado. Cada pad lembra o seu (pn_pad, guardado no teclado): escolher o pad
 * abre o arquivo dele. So um cabe na memoria de cada vez. A memoria e a que sobra: o anel da musica (os dois nao tocam juntos)
 * e o fim da area grande, que muda com a versao do firmware; pn_reparte escolhe quanto fica para cada coisa. */
#if PEN && TEM_PENT
#define PEN_SOM 1
enum { PN_NADA, PN_SAINDO, PN_ABRE, PN_COMECOS, PN_PRONTO };
#define PN_ZMAX 96u
static struct {
    uint8_t st, lugar;                       /* PN_*; o pad (timbre do banco) que ele substitui, ou vai substituir */
    int8_t quer, atual;                      /* o da lista que vai abrir (depois de sair o de antes); o que esta aberto */
    uint32_t zona, faltas;                   /* zona: a proxima a carregar; faltas: as de antes deste timbre */
    uint32_t t;
    const char *aviso;                       /* por que nao abriu (a tela mostra) */
    uint8_t musica;                          /* desligado por uma musica: ela comeca em seguida */
} pn PLAT_POOL;                              /* (na area grande: a RAM pequena esta cheia; pn_inicio) */
#define PN_MAGIC 0x31444150u                 /* "PAD1" */
static struct {
    uint32_t magic;
    uint16_t nome[NSLOT];                    /* a marca do nome do arquivo (pn_marca); 0: nenhum */
    uint8_t de[NSLOT];                       /* de que timbre do banco o pad era (nome_marca): o site trocou, o novo vale */
    uint16_t vin[16];                        /* (depois do que as versoes antigas guardavam) a vinheta de cada pad do banco 2 */
    uint8_t vde[16];                         /* de que sample o pad era */
} pn_pad PLAT_POOL;
#define PN_VELHO __builtin_offsetof(__typeof__(pn_pad), vin)
#define VIN STAGE_SMK                        /* as vinhetas (pen_vin.h) */
#if VIN
#define VIN_HA (vin.m != 0)
#else
#define VIN_HA 0
#endif
static struct {
    int8_t idx[NSLOT];                       /* a posicao do arquivo de cada pad neste pendrive; -1: nao tem */
    uint8_t algum, sujo, novo, visto[5];     /* novo: escolhido na lista, ainda nao abriu; visto: os pads de quando pn_ve olhou; 255: olhar de novo */
    uint32_t t;                              /* quando mudou (guarda depois de 3 s, em silencio) */
} pn_l PLAT_POOL;
static ENXUTA uint16_t pn_marca(const char *s)
{
    uint32_t h = 2166136261u;
    while (*s)
        h = (h ^ (uint8_t)*s++) * 16777619u;
    h = (h ^ h >> 16) & 0xFFFFu;
    return (uint16_t)(h ? h : 1u);
}
#if VIN
static int vin_pode(int k) { return !pk_slot(NB1 + (k & 7)); }   /* nem um timbre, nem o layer de um */
#endif
static int pn_do_pad(int k) { return pn_pad.nome[k] != 0; }   /* o pad k tem um timbre do pendrive (aberto ou nao) */
static ENXUTA void pn_inicio(void)           /* ao ligar, com o banco ja lido */
{
    int i = plat_store_load(OBJ_PADS_PEN, &pn_pad, sizeof pn_pad);
    pn.quer = pn.atual = -1;
    if ((i != (int)sizeof pn_pad && i != (int)PN_VELHO) || pn_pad.magic != PN_MAGIC)
        memset(&pn_pad, 0, sizeof pn_pad);
    if (i == (int)PN_VELHO)
        memset(pn_pad.vin, 0, sizeof pn_pad - PN_VELHO);
    pn_pad.magic = PN_MAGIC;
    for (i = 0; i < NSLOT; i++) {
        uint8_t m = nome_marca(i);
        if (pn_pad.de[i] != m)
            pn_pad.nome[i] = 0;
        pn_pad.de[i] = m;
        pn_l.idx[i] = -1;
    }
    pn_l.visto[0] = 255u;
#if VIN
    vin.m = 0, vin.k = -1;
    for (i = 0; i < 16; i++) {
        uint8_t m = pk_pad(NB1 + i) ? (uint8_t)pn_marca(pk_padnome(NB1 + i)) | 1u : 0u;
        if (pn_pad.vde[i] != m)
            pn_pad.vin[i] = 0;
        pn_pad.vde[i] = m;
    }
#endif
}
static ENXUTA void pn_acha(void)             /* a lista do pendrive ou os pads mudaram: onde esta o arquivo de cada pad */
{
    int i, k;
    pn_l.algum = 0;
    for (i = 0; i < NSLOT; i++) {
        pn_l.idx[i] = -1;
        for (k = 0; pn_pad.nome[i] && k < (int)pen.n; k++)
            if (pen_tipo[k] == 2u && pn_marca(pen_nomes[k]) == pn_pad.nome[i]) {
                pn_l.idx[i] = (int8_t)k;
                pn_l.algum = 1;
                break;
            }
    }
#if VIN
    {
        uint32_t m = 0;
        for (i = 0; i < 16; i++)
            for (k = 0; pn_pad.vin[i] && vin_pode(i) && k < (int)pen.n; k++)
                if (pen_tipo[k] != 2u && pn_marca(pen_nomes[k]) == pn_pad.vin[i]) {
                    vin.idx[i] = (int8_t)k;
                    m |= 1u << i;
                    break;
                }
        vin.m = (uint16_t)m;
    }
#endif
}
static struct { uint8_t *p, *fim; } pn_m[2] PLAT_POOL;     /* os dois pedacos de memoria livre */
#ifdef PLAT_HOST
static uint8_t pn_sobra[120000];
#define PN_SOBRA pn_sobra
#define PN_SOBRA_FIM (pn_sobra + (getenv("PEN_SOBRA") ? (uint32_t)atoi(getenv("PEN_SOBRA")) : 25900u))   /* a versao completa */
#else
extern uint32_t _pool_end[];                 /* (_guard0: fm1_guard.h) */
#define PN_SOBRA ((uint8_t *)_pool_end)
#define PN_SOBRA_FIM ((uint8_t *)_guard0)
#endif
static ENXUTA void *pn_pega(uint32_t n)
{
    int i;
    for (i = 0; i < 2; i++)
        if ((uint32_t)(pn_m[i].fim - pn_m[i].p) >= n) {
            pn_m[i].p += n;
            return pn_m[i].p - n;
        }
    return 0;
}
static ENXUTA void pn_zera(void)
{
    uintptr_t a = ((uintptr_t)PN_SOBRA + 31u) & ~(uintptr_t)31u;
    pn_m[0].p = pen_anel, pn_m[0].fim = pen_anel + PEN_ANEL;
    pn_m[1].p = (uint8_t *)a, pn_m[1].fim = PN_SOBRA_FIM;
}
/* a zona, e a primeira que usa a mesma gravacao (os comecos nao se repetem na memoria) */
static ENXUTA const pkb_szone *pn_zona(uint32_t i) { return (const pkb_szone *)((const uint8_t *)(pn_t.som + 1) + i * 48u); }
static ENXUTA uint32_t pn_irma(uint32_t i)
{
    uint32_t j = 0;
    while (pn_zona(j)->off != pn_zona(i)->off)
        j++;
    return j;
}
/* os aneis e os comecos na memoria que ha, depois da tabela (tab bytes, ja lida): o melhor arranjo que cabe. Com gravacoes de
 * 6 ou 8 bits (fino) um bloco dura menos: comecos maiores valem mais que aneis maiores */
static ENXUTA int pn_reparte(uint32_t tab, uint32_t nz, int fino)
{
    static const uint8_t R[2][8][2] = {     /* blocos de cada anel e de cada comeco */
        {{8, 3}, {8, 2}, {6, 2}, {4, 2}, {6, 1}, {4, 1}, {4, 1}, {4, 1}},
        {{8, 4}, {8, 3}, {8, 2}, {4, 4}, {4, 3}, {4, 2}, {4, 1}, {4, 1}}};   /* (8 ou 4: um loop de 1, 2 ou 4 blocos fica inteiro no anel) */
    uint32_t c, i, j;
    for (c = 0; c < 8u; c++) {
        const uint32_t ra = R[fino][c][0], rc = R[fino][c][1];
        const uint8_t **ini;
        int ok = 1;
        pn_zera();
        pn_pega(tab);
        ini = pn_pega(nz * sizeof *ini);
        pn_t.ini = ini;
        ok = ini != 0;
        for (i = 0; ok && i < PP_N; i++)
            ok = (pn_t.anel[i] = pn_pega(ra * 512u)) != 0;
        for (i = 0; ok && i < nz; i++) {
            j = pn_irma(i);
            ok = (ini[i] = j < i ? ini[j] : pn_pega(rc * 512u)) != 0;
        }
        if (ok) {
            pn_t.nanel = ra, pn_t.nini = rc;
            return 1;
        }
    }
    return 0;
}
static ENXUTA int pn_ok(float x) { return x >= 0.0f && x < 1e6f; }   /* (nem negativo, nem infinito, nem NaN) */
/* abre o arquivo e le a tabela; 0: pronto para os comecos; senao o motivo */
static ENXUTA const char *pn_abre(int idx)
{
    uint8_t *h = pen_anel;                   /* (nada toca dele agora) */
    uint32_t nz, tab, bt, total, i, tb;
    int fino = 0;
    static const char RUIM[] = "ARQUIVO DANIFICADO", GRANDE[] = "TIMBRE GRANDE DEMAIS";
    if (!pen_abre_n(idx))
        return "N\xC3O ABRIU";
    if (!pen_arq_mapa())
        return "COPIE DE NOVO NO PENDRIVE";  /* o arquivo ficou em pedacos demais */
    if (!pen_arq_vai(0) || pen_arq_le(h, 512) != 512 || le32(h) != 0x50373353u)   /* "S37P" */
        return RUIM;
    if (h[4] != 1u && h[4] != 2u)            /* 2: tem gravacao de 6 ou 8 bits */
        return "ATUALIZE O FIRMWARE";
    nz = h[5] | (uint32_t)h[6] << 8, pn_t.camadas = h[7] == 2u ? 2u : 1u;
    bt = le32(h + 8), total = le32(h + 12);
    tb = sizeof(pkb_samp) + nz * 48u;
    if (!nz || nz > PN_ZMAX || !bt || bt > 64u)
        return RUIM;
    memcpy(&pn_t.slot, h + 16, sizeof pn_t.slot);
    pn_t.slot.type = T_SAMPLE, pn_t.slot.name[sizeof pn_t.slot.name - 1u] = pn_t.slot.sub[sizeof pn_t.slot.sub - 1u] = 0;
    pn_t.slot.icon = pn_t.slot.icon < 8u ? pn_t.slot.icon : 0u;
    pn_t.slot.fx = pn_t.slot.fx <= FX_SHIMMER ? pn_t.slot.fx : 0u;
    pn_t.slot.off = pn_t.slot.len = 0;
    tab = (tb + 511u) & ~511u;               /* em blocos inteiros: le direto para o lugar */
    pn_zera();
    if ((pn_t.som = pn_pega(tab)) == 0)
        return GRANDE;
    if (!pen_arq_vai(bt * 512u) || pen_arq_le((void *)pn_t.som, tab) != (int)tab)
        return RUIM;
    if (pn_t.som->nzone != nz || pn_t.som->rsv[0] != 48u)
        return RUIM;
    if (!pn_ok(pn_t.som->attack) || !pn_ok(pn_t.som->release) || !pn_ok(pn_t.som->velsens) || !pn_ok(pn_t.som->damp) || !pn_ok(pn_t.som->floor))
        return RUIM;
    for (i = 0; i < nz; i++) {
        const pkb_szone *z = pn_zona(i);
        const uint32_t bl = PP_BL(z->fmt);
        fino |= z->fmt > 3;
        if (z->fmt < 3 || z->fmt > 5 || !z->len || z->len > 0x3FFFFFFFu || z->off <= bt || z->off > total || (z->len + bl - 1u) / bl > total - z->off ||
            (z->loop < z->len && z->len - z->loop < bl) || !(z->rate > 1000.0f && z->rate < 48100.0f) || !(z->gain >= 0.0f && z->gain < 16.0f) ||
            !pn_ok(z->decay) || !pn_ok(z->hold))
            return RUIM;
    }
    return pn_reparte(tab, nz, fino) ? 0 : GRANDE;
}
static ENXUTA void pn_sai(int quer)          /* tira o timbre de agora (as notas somem) e, depois, abre outro (-1: nenhum) */
{
    if (pn.st == PN_NADA && quer < 0)
        return;
    pn.quer = (int8_t)quer;
    pn.atual = -1;
    if (pn.st == PN_PRONTO || pn.st == PN_SAINDO)
        ev_put(EV_PEN, 255u);
    pn.st = PN_SAINDO;
    pn.t = plat_ms();
    ui.full = 1;
}
/* nao abriu: neste pendrive o pad fica sem ele; se acabou de ser escolhido, o pad nem o guarda */
static ENXUTA void pn_falhou(const char *e)
{
    const int p = pn.lugar;
    int i;
    pen_arq_fecha();
    pn.atual = -1, pn.st = PN_NADA;
    pn.aviso = e;
    if (pn_l.novo)
        pn_pad.nome[p] = 0;
    pn_l.novo = 0;
    pn_l.idx[p] = -1;
    for (i = pn_l.algum = 0; i < NSLOT; i++)
        pn_l.algum |= pn_l.idx[i] >= 0;
}
static ENXUTA void pn_abre_pad(int p)
{
    pn.lugar = (uint8_t)p;
    pn_sai(pn_l.idx[p]);
}
/* onde ele esta ou vai entrar (-1: nenhum aberto) */
static int pn_casa(void) { return pn.st == PN_NADA || (pn.st == PN_SAINDO && pn.quer < 0) ? -1 : pn.lugar; }
/* PLAY na tela do pendrive, com um timbre escolhido na lista: ele passa a ser o do pad de agora; de novo: o pad o esquece */
static ENXUTA void pn_escolhe(int k)
{
    const int p = set.main;
    if (pn_casa() == p && pn_l.idx[p] == k) {
        pn_pad.nome[p] = 0;
        pn_acha();
        pn_sai(-1);
    } else {
        pn_pad.nome[p] = pn_marca(pen_nomes[k]);
        pn_acha();
        pn_l.novo = 1;
        pn_l.idx[p] = (int8_t)k;             /* (dois arquivos com o mesmo nome na tela: o escolhido) */
        pn_abre_pad(p);
    }
    pn_l.sujo = 1;
    pn_l.t = plat_ms();
}
/* laco principal: os pads em uso mudaram (ou o pendrive chegou, ou a musica parou): abre o do pad escolhido, ou o do layer.
 * Nao tira o que toca no outro teclado, nem para a musica */
static ENXUTA void pn_ve(void)
{
    uint8_t a[5];
    int i, m, casa = pn_casa(), k = -1, mudou = 0;
    if (pen_estado() != PEN_PRONTO || !pen.lido) {
        pn_l.visto[0] = 255u;
        return;
    }
    if (pn.musica)                           /* (saindo para a musica entrar) */
        return;
    a[0] = set.main, a[1] = set.layer, a[2] = a[3] = S_OFF, a[4] = pen.atual >= 0;
    if (dois_on)
        a[2] = set.u[0], a[3] = set.u[1];
    if (a[0] != pn_l.visto[0] && pn_l.idx[a[0]] >= 0)
        pen.sel = (uint8_t)pn_l.idx[a[0]];   /* o cursor da lista vai para o timbre do pad */
    for (i = m = 0; i < 5; i++) {
        if (a[i] != pn_l.visto[i])
            m = 1, mudou |= i < 2;
        pn_l.visto[i] = a[i];
    }
    if (!m)
        return;
    if (pn_l.idx[a[0]] >= 0)
        k = a[0];
    if (a[1] != S_OFF && pn_l.idx[a[1]] >= 0) {
        if (k < 0 && casa != a[0])
            k = a[1];
        else if (mudou && casa != a[1])
            app_say("LAYER", "S\xD3 UM DO PENDRIVE");
    }
    if (k < 0 || k == casa)
        return;
    if (a[4] || (casa >= 0 && (casa == a[2] || casa == a[3]))) {
        if (mudou)
            app_say(a[4] ? pen.pausa ? "M\xDASICA EM PAUSA" : "M\xDASICA TOCANDO" : "EM USO NO OUTRO", STAGE_SMK ? "TIMBRE DO PAD" : "TIMBRE DA TECLA");
        return;
    }
    pn_abre_pad(k);
    ui.head = 1;
}
/* laco principal, tambem entre um pedaco e outro da tela (cv_blit): enche os aneis, a nota mais urgente primeiro */
static void pn_serve(void)
{
    int v;
#ifdef PLAT_HOST                             /* o tempo de um pendrive de verdade (medido em 25/12): 1,3 ms o comando e 0,52 ms o
                                              * bloco, e 14 ms uma vez em 40; PEN_LENTO=N: N ms a mais em cada leitura */
    static double livre, fim;
    static int k, meio;
    double agora = (double)plat_ms();
    if (meio && agora < fim)
        return;
    if (meio)
        pk_pen_chegou(), meio = 0;
    livre = fim > agora - 1.0 ? fim : agora;
#endif
    for (v = 0; v < 3 && pn.st == PN_PRONTO; v++) {
        uint32_t b;
        uint8_t *p;
        int n = pk_pen_pede(&b, &p);
        if (!n)
            return;
        if (!pen_arq_vai(b * 512u) || pen_arq_le(p, (uint32_t)n * 512u) != n * 512) {
            pn_sai(-1);
            app_say("TIMBRE DO PENDRIVE", "N\xC3O CONSEGUI LER");
            return;
        }
#ifdef PLAT_HOST
        livre += (++k % 40 ? 1.3 + 0.52 * n : 14.0) + (getenv("PEN_LENTO") ? atof(getenv("PEN_LENTO")) : 0.0);
        fim = livre;
        if (fim > agora) {
            meio = 1;
            return;
        }
#else
        RING_PUBLISH();
#endif
        pk_pen_chegou();
    }
}
#define cv_blit(x, y) (cv_blit(x, y), pn_serve())
/* cada volta do laco principal; 1: a tela do pendrive mudou */
static ENXUTA int pn_passo(void)
{
    const char *e;
    uint32_t i;
    if (pn.st != PN_NADA && pen_estado() != PEN_PRONTO) {   /* o pendrive saiu */
        if (pn.st != PN_SAINDO)
            app_say("PENDRIVE SAIU", STAGE_SMK ? "TIMBRE DO PAD" : "TIMBRE DA TECLA");
        if (pn.st != PN_SAINDO || pn.quer >= 0)
            pn_sai(-1);
    }
    switch (pn.st) {
    case PN_SAINDO:
        if (plat_ms() - pn.t < 20u || evq_r != evq_w || pk_pen_vivas())   /* o audio ainda usa a memoria */
            return 0;
        pen_arq_fecha();
        pn.st = pn.quer >= 0 ? PN_ABRE : PN_NADA;
        return 1;
    case PN_ABRE:
        pn.atual = pn.quer, pn.quer = -1;
        if ((e = pn_abre(pn.atual)) != 0) {
            pn_falhou(e);
            return 1;
        }
        pn.zona = 0;
        pn.st = PN_COMECOS;
        return 1;
    case PN_COMECOS:
        for (i = 0; i < 4u && pn.zona < pn_t.som->nzone; i++, pn.zona++) {
            const pkb_szone *z = pn_zona(pn.zona);
            const uint32_t bl = PP_BL(z->fmt), nb = (z->len + bl - 1u) / bl;
            int n = (int)((nb < pn_t.nini ? nb : pn_t.nini) * 512u);
            if (pn_irma(pn.zona) < pn.zona)
                continue;
            if (!pen_arq_vai(z->off * 512u) || pen_arq_le((void *)pn_t.ini[pn.zona], (uint32_t)n) != n) {
                pn_falhou("ARQUIVO INCOMPLETO");
                return 1;
            }
        }
        if (pn.zona < pn_t.som->nzone)
            return 1;
        pn.faltas = pk_pen_faltas();
        pn.st = PN_PRONTO;
        pn_l.novo = 0;
        ev_put(EV_PEN, pn.lugar);
        ui.full = 1;
        return 1;
    case PN_PRONTO:
        pn_serve();
    }
    return 0;
}
#define SOM_ON (pn.st != PN_NADA)
#define SOM_ATUAL pn.atual
#define SOM_ESPERA ((pn_l.algum || VIN_HA) && pen_estado() == PEN_PRONTO)   /* algum pad tem timbre ou vinheta neste pendrive: a porta fica ligada */
#else
#define PEN_SOM 0
#define VIN 0
#define SOM_ON 0
#define SOM_ATUAL -1
#define SOM_ESPERA 0
#endif
