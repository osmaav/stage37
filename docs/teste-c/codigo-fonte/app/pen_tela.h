/* SPDX-License-Identifier: GPL-3.0-only */
/* Stage 37: a tela e os botoes do pendrive (modo dos timbres). Incluido pelo app.c depois da tela de ajustes.
 *   SEQ          abre e fecha a tela do pendrive (abrir faz a porta USB procurar o pendrive; o computador deixa de ver o
 *                teclado ate fechar a tela com nada tocando)
 *   < >          a musica anterior / a proxima        SEQ PLAY  toca a escolhida; tocando, pausa e continua; segurar para
 *   < >          com uma musica que tem partes marcadas: arma a parte de antes / a seguinte, para quando a de agora
 *                acabar. Segurar vai ja. Em pausa, vai ja
 *   K1           o volume da musica       K2  anda 5 s por passo       K3  o tom (-6 a 6), sem mudar o andamento
 * Com um teclado MIDI no lugar do pendrive, ele toca os timbres daqui: fechar a tela nao desliga, SEQ PLAY na tela sim.
 * Se ele sair, a porta volta ao computador em 10 s.
 * Fora da tela, SEQ PLAY pausa e continua, e segurar para. Ir para o controlador (PATCH) para a musica e devolve a porta ao computador.
 * No FM-1: segurar a segunda tecla preta 1 s abre e fecha a tela (um toque, fora dela, pausa e continua); SELECT escolhe
 * a musica ou a parte, SAVE faz o que o SEQ PLAY faz, K1 a K3 iguais, GLO sai. */
#if PEN
static struct {
    uint8_t aberta, desenha, estado;
    uint32_t t;
    const char *aviso;                       /* o ultimo problema (WAV recusado...), ate a proxima acao */
} pt;
static struct {
    uint32_t t, st;                          /* desde quando o PLAY e a seta estao apertados */
    uint8_t play, seta, foi;                 /* play: 1 pausou, 2 vai continuar ao soltar; seta: a apertada (bit); foi: ja pulou */
    int8_t parte;                            /* a parte desenhada */
} pc_ PLAT_POOL;                             /* (a RAM pequena esta cheia) */

/* A medicao da leitura do pendrive (so no firmware de teste: compila.py --mede; e no simulador). Com a tela do pendrive
 * aberta e nada tocando, KNOB BANK liga e desliga. A cada volta do laco principal le um pedaco direto do pendrive, como
 * faria um timbre que toca lendo dele, em 4 fases de PM_MS que se repetem: 1 lugar em pedacos de 8 KB; 6 lugares (um
 * acorde de 6 notas) em pedacos de 8, 4 e 2 KB. De cada fase mostra os KB por segundo, o tempo medio e o pior de uma
 * leitura, e a maior espera entre duas leituras (o resto do laco principal: a tela, os botoes) */
#if STAGE_SMK && (defined(STAGE_PEN_MEDE) || defined(PLAT_HOST))
#define PEN_MEDE 1
#define PM_MS 4000u
#define PM_F 4
static const uint8_t PM_LUG[PM_F] = {1, 6, 6, 6}, PM_BL[PM_F] = {16, 16, 8, 4};
static struct {
    uint8_t on, fase, erro, tem;             /* tem: bit f = a fase f ja tem resultado */
    uint8_t cpu, quedas;                     /* cpu: a maior da fase; quedas: leituras que falharam desde o comeco */
    uint32_t caiu, voz;                      /* caiu: quando a leitura falhou (0: lendo); voz: a soma das vozes tocando */
    uint32_t t0, ult;                        /* o comeco da fase e o fim da ultima leitura (ms; ult 0: nenhuma ainda) */
    uint32_t lba[6], n, us, pior, vao;       /* da fase: leituras, a soma e o pior (us), a maior espera (ms) */
    struct { uint16_t kbs, med, pior, vao; uint8_t voz, cpu; } r[PM_F];   /* KB/s; a leitura media e a pior (0,1 ms); a maior espera (ms) */
} pm PLAT_POOL;                              /* (a RAM pequena esta cheia) */
static ENXUTA void pen_mede_fase(int f)
{
    pm.fase = (uint8_t)f;
    pm.n = pm.us = pm.pior = pm.vao = pm.voz = 0;
    pm.cpu = 0;
    pm.t0 = plat_ms();
    pm.ult = 0;
}
static ENXUTA void pen_mede_liga(int on)
{
    uint32_t i, s = pen_blocos();
    pm.on = 0;
    if (!on)
        return;
    pm.erro = pm.tem = pm.quedas = 0;
    pm.caiu = 0;
    if (s < 4096u) {
        pm.erro = 1;
        return;
    }
    for (i = 0; i < 6u; i++)                 /* 6 lugares espalhados pelo pendrive */
        pm.lba[i] = ((i + 1u) * (s / 8u)) & ~63u;
    pm.on = 1;
    pen_mede_fase(0);
}
static void pen_mede_cai(void)                /* a leitura falhou: conta, e a fase recomeca quando o pendrive voltar */
{
    if (!pm.caiu && pm.quedas < 99u)
        pm.quedas++;
    pm.caiu = plat_ms() | 1u;
    pt.desenha = 1;
}
static ENXUTA void pen_mede_passo(void)             /* laco principal: uma leitura por volta */
{
    uint32_t now = plat_ms(), k = PM_BL[pm.fase], i = pm.n % PM_LUG[pm.fase], s = pen_blocos();
    int32_t us;
    if (pm.caiu) {
        if (now - pm.caiu < 300u)
            return;
        pm.caiu = 0;
        pen_mede_fase(pm.fase);
        i = 0;
        pt.desenha = 1;
    }
    if (pm.ult && now - pm.ult > pm.vao)
        pm.vao = now - pm.ult;
    if (pm.lba[i] + k > s)
        pm.lba[i] = 64u;
    us = pen_bruto(pm.lba[i], pen_anel, k);
    if (us < 0) {
        pen_mede_cai();
        return;
    }
    pm.lba[i] += k;
    pm.n++;
    pm.us += (uint32_t)us;
    pm.voz += (uint32_t)pk_voices();
    if (plat_cpu_pct() > pm.cpu)
        pm.cpu = (uint8_t)clamp((int)plat_cpu_pct(), 0, 100);
    if ((uint32_t)us > pm.pior)
        pm.pior = (uint32_t)us;
    now = plat_ms();
    pm.ult = now | 1u;
    if (now - pm.t0 >= PM_MS) {
        uint32_t el = now - pm.t0, f = pm.fase, voz = (pm.voz + pm.n / 2u) / pm.n;
        if (!(pm.tem >> f & 1u) || voz >= pm.r[f].voz) {   /* fica a volta com mais vozes: a foto pode vir depois */
        pm.r[f].kbs = (uint16_t)clamp((int)(pm.n * k * 500u / el), 0, 9999);       /* (k * 512 / 1024 KB) * 1000 / ms */
        pm.r[f].med = (uint16_t)clamp((int)(pm.us / pm.n / 100u), 0, 9999);
        pm.r[f].pior = (uint16_t)clamp((int)(pm.pior / 100u), 0, 9999);
        pm.r[f].vao = (uint16_t)clamp((int)pm.vao, 0, 9999);
        pm.r[f].voz = (uint8_t)clamp((int)voz, 0, 99);
        pm.r[f].cpu = pm.cpu;
        }
        pm.tem |= (uint8_t)(1u << f);
        pen_mede_fase((int)((f + 1u) % PM_F));
        pt.desenha = 1;
    }
}
static void pm_dec(char *t, uint32_t v)      /* 0,1 ms como "12,3" */
{
    num_(t, (int)(v / 10u));
    cat_(t, ",");
    num_(t, (int)(v % 10u));
}
static void pm_dir(int32_t x, int32_t y, const char *t, uint32_t cor)   /* alinhado a direita em x */
{
    cv_text(x - text_w(&F_TXT, t), y, &F_TXT, t, cor);
}
static ENXUTA void draw_mede(void)
{
    static const char *const LIN[PM_F] = {"1x8K", "6x8K", "6x4K", "6x2K"};
    char t[40] = "";
    int f;
    cv_begin(240, 92, K_FUNDO);
    carta(6, 0, 228, 90, K_CARTA);
    cv_text(18, 10, &F_CAMADA, "LEITURA", K_BRANCO);
    if (pm.erro) {
        cv_text(19, 46, &F_TXT, "N\xC3O CONSEGUI LER O PENDRIVE", RGB(235, 120, 90));
    } else if (pm.on) {
        if (pm.caiu)
            cat_(t, "CAIU, ESPERANDO O PENDRIVE");
        else
            cat_(t, "MEDINDO: FASE "), num_(t, pm.fase + 1), cat_(t, " DE 4");
        cv_text(19, 46, &F_TXT, t, pm.caiu ? RGB(235, 120, 90) : K_VERDE);
        t[0] = 0;
        cat_(t, "QUEDAS ");
        num_(t, pm.quedas);
        cat_(t, "  \xB7  segure um acorde");
        cv_text(19, 64, &F_TXT, t, K_FRACO);
    } else {
        cv_text(19, 46, &F_TXT, "MEDI\xC7\xC3O PARADA", K_TEXTO);
    }
    cv_blit(0, 26);
    cv_begin(240, 92, K_FUNDO);
    carta(6, 0, 228, 90, K_CARTA);
    pm_dir(82, 6, "KB/s", K_FRACO);
    pm_dir(112, 6, "m\xE9" "d", K_FRACO);
    pm_dir(142, 6, "pior", K_FRACO);
    pm_dir(172, 6, "volta", K_FRACO);
    pm_dir(198, 6, "voz", K_FRACO);
    pm_dir(226, 6, "cpu", K_FRACO);
    for (f = 0; f < PM_F; f++) {
        int y = 22 + f * 16;
        uint32_t cor = pm.on && f == pm.fase ? K_VERDE : K_TEXTO;
        cv_text(17, y, &F_TXT, LIN[f], cor);
        if (!(pm.tem >> f & 1u))
            continue;
        t[0] = 0, num_(t, pm.r[f].kbs), pm_dir(82, y, t, K_BRANCO);
        t[0] = 0, pm_dec(t, pm.r[f].med), pm_dir(112, y, t, K_TEXTO);
        t[0] = 0, pm_dec(t, pm.r[f].pior), pm_dir(142, y, t, K_TEXTO);
        t[0] = 0, num_(t, pm.r[f].vao), pm_dir(172, y, t, K_TEXTO);
        t[0] = 0, num_(t, pm.r[f].voz), pm_dir(198, y, t, K_BRANCO);
        t[0] = 0, num_(t, pm.r[f].cpu), pm_dir(226, y, t, K_BRANCO);
    }
    cv_blit(0, 120);
    cv_begin(240, 28, K_FUNDO);
    cv_text(12, 6, &F_TXT, "tempos em ms  \xB7  KNOB BANK liga e para", K_FRACO);
    cv_blit(0, 212);
}
#else
#define PEN_MEDE 0
#endif

static ENXUTA void pen_corta(char *t, int32_t max)  /* encurta com ... ate caber */
{
    uint32_t n = 0;
    if (text_w(&F_TXT, t) <= max)
        return;
    while (t[n]) n++;
    while (n > 3u && text_w(&F_TXT, t) > max) {
        t[--n] = 0;
        if (n >= 3u) t[n - 1] = t[n - 2] = t[n - 3] = '.';
    }
}
static ENXUTA void pen_tempo(char *t, uint32_t s)
{
    num_(t, (int)(s / 60u));
    cat_(t, s % 60u < 10u ? ":0" : ":");
    num_(t, (int)(s % 60u));
}
/* o tom da musica aberta, ou o que a escolhida na lista vai ter */
static ENXUTA int pen_tom_ver(void) { return pen.atual >= 0 ? pe.tom : pen.n && pen_tipo[pen.sel] != 2u ? pe.toms[pen.sel] : 0; }
static ENXUTA void pen_tom_gira(int d)
{
    const int k = pen.atual >= 0 ? pen.atual : pen.sel;
    if (!pen.n || pen_tipo[k] == 2u)
        return;
    pe.toms[k] = (int8_t)clamp(pe.toms[k] + (d > 0 ? 1 : -1), -6, 6);
    if (pen.atual >= 0)
        pe.tom = pe.toms[k];
    pt.desenha = 1;
}
static int pen_partes(void) { return pen.atual >= 0 && pe.n; }
/* uma parte para a frente (d 1) ou para tras (-1). Tocando, arma; para tras, a primeira vez repete a de agora. ja: vai agora */
static ENXUTA void pen_parte_vai(int d, int ja)
{
    const int vem = pe.arma >= 0 ? pe.arma : pe.vai;
    int k = vem >= 0 ? vem + d : d > 0 ? pe.parte + 1 : pe.parte;
    if (ja) {
        k = vem >= 0 ? vem : pe.parte;
    } else if (pen.pausa) {                  /* em pausa: para tras, o comeco da parte; ja no comeco, a de antes */
        k = d > 0 ? pe.parte + 1 : pe.parte - (pen_onde() - pe.pos[pe.parte] < 66150u);
        ja = 1;
    }
    k = clamp(k, 0, (int)pe.n - 1);
    if (ja) pen_vai(pe.pos[k]), pe.parte = (int8_t)k;
    else pen_arma(k);
    pt.desenha = 1;
}
/* PLAY (SMK-37) ou SAVE (FM-1) com uma musica aberta: um toque pausa, outro continua (ao soltar); segurar 0,8 s para */
static ENXUTA void pen_play(void)
{
    pc_.play = pen.pausa ? 2u : 1u;
    pc_.t = plat_ms();
    if (!pen.pausa) {
        pen.pausa = 1;
        if (!pt.aberta) app_say("PENDRIVE", "PAUSADA");
    }
    pt.desenha = ui.head = 1;
}
static ENXUTA void pen_play_passo(void)
{
    const int seg = (int)(plat_buttons() >> (STAGE_SMK ? B_PLAY : B_SAVE) & 1u);
    if (!pc_.play)
        return;
    if (pen.atual < 0) {
        pc_.play = 0;
    } else if (!seg) {
        if (pc_.play == 2u) {
            pen.pausa = 0;
            if (!pt.aberta) app_say("PENDRIVE", "TOCANDO");
        }
        pc_.play = 0, pt.desenha = ui.head = 1;
    } else if (plat_ms() - pc_.t >= 800u) {
        pc_.play = 0;
        pen_para();
        if (!pt.aberta) {
            app_say("PENDRIVE", "M\xDASICA PAROU");
            if (!SOM_ESPERA) pen_liga(0);
        }
        pt.desenha = ui.head = 1;
    }
}
static ENXUTA void draw_pen(void)
{
    char t[48] = "";
    int st = pen_estado(), i, top;
#if PEN_MEDE
    if (pm.on || pm.tem || pm.erro) {        /* a medicao no lugar da lista, ate fechar a tela */
        draw_mede();
        return;
    }
#endif
    cv_begin(240, 92, K_FUNDO);
    carta(6, 0, 228, 90, K_CARTA);
    cv_text(18, 10, &F_CAMADA, st == PEN_TECLADO ? "TECLADO USB" : st == PEN_ESPERA || st == PEN_OUTRO ? "PORTA USB" : "PENDRIVE", K_BRANCO);
    if (st == PEN_PRONTO && !SOM_ON) {       /* o volume e o tom, na direita */
        const int tom = pen_tom_ver();
        cat_(t, "VOL "), num_(t, pen.vol);
        cv_text(222 - text_w(&F_TXT, t), 8, &F_TXT, t, K_FRACO);
        t[0] = 0;
        cat_(t, tom > 0 ? "TOM +" : "TOM "), num_(t, tom);
        if (pen.atual >= 0 && pe.tom0 < 12u)
            cat_(t, "  \xB7  "), cat_(t, TONICA[(pe.tom0 + 12 + tom) % 12]);
        cv_text(222 - text_w(&F_TXT, t), 24, &F_TXT, t, tom ? K_VERDE : K_FRACO);
        t[0] = 0;
    }
    if (st == PEN_TECLADO) {
        cv_text(19, 46, &F_TXT, "LIGADO: TOQUE NELE", K_VERDE);
        cv_text(19, 64, &F_TXT, STAGE_SMK ? "SEQ fecha e ele segue tocando" : "GLO fecha e ele segue tocando", K_FRACO);
    } else if (st == PEN_OUTRO) {
        cv_text(19, 46, &F_TXT, "N\xC3O RECONHECI O APARELHO", RGB(235, 120, 90));
        cv_text(19, 64, &F_TXT, "use pendrive ou teclado MIDI", K_FRACO);
    } else if (pt.aviso) {
        cv_text(19, 46, &F_TXT, pt.aviso, RGB(235, 120, 90));
        cv_text(19, 64, &F_TXT, pen_tipo[pen.sel] == 2u ? "fa\xE7" "a o arquivo de novo no site" : "converta no site (MP3 para WAV)", K_FRACO);
    } else if (st == PEN_ESPERA) {
        cv_text(19, 46, &F_TXT, "LIGUE PENDRIVE OU TECLADO", K_TEXTO);
        cv_text(19, 64, &F_TXT, "cabo Y com ponta USB-A", K_FRACO);
    } else if (st == PEN_LENDO) {
        cv_text(19, 46, &F_TXT, "LENDO O PENDRIVE...", K_TEXTO);
    } else if (st == PEN_SEM_FAT) {
        cv_text(19, 46, &F_TXT, "PENDRIVE SEM FAT32", RGB(235, 120, 90));
        cv_text(19, 64, &F_TXT, "formate em FAT32 no computador", K_FRACO);
    } else if (st == PEN_ERRO) {
        cv_text(19, 46, &F_TXT, "N\xC3O CONSEGUI LER O PENDRIVE", RGB(235, 120, 90));
#if PEN_SOM
    } else if (SOM_ON) {                     /* o timbre: qual, em que pad, e quantas vezes faltou som */
        if (pn.st == PN_PRONTO) {
            cat_(t, "\xBB "), cat_(t, pen_nomes[pn.atual]);
            pen_corta(t, 196);
            cv_text(19, 46, &F_TXT, t, K_VERDE);
            t[0] = 0;
            cat_(t, STAGE_SMK ? "tocando no pad " : "tocando na tecla "), num_(t, pn.lugar + 1);
            if (pk_pen_faltas() != pn.faltas)
                cat_(t, "  \xB7  falhas "), num_(t, (int)(pk_pen_faltas() - pn.faltas));
            cv_text(19, 64, &F_TXT, t, K_TEXTO);
        } else {
            cat_(t, "ABRINDO O TIMBRE ");
            num_(t, pn.st == PN_COMECOS ? (int)(pn.zona * 100u / pn_t.som->nzone) : 0), cat_(t, "%");
            cv_text(19, 46, &F_TXT, t, K_TEXTO);
        }
#endif
    } else if (pen.atual >= 0) {
        cat_(t, pen.pausa ? "|| " : "\xBB ");
        cat_(t, pen_nomes[pen.atual]);
        pen_corta(t, 196);
        cv_text(19, 46, &F_TXT, t, K_VERDE);
        t[0] = 0;
        pen_tempo(t, pen_seg(pen_onde()));
        cat_(t, " / ");
        pen_tempo(t, pen_seg(pe.total));
        if (pen.pausa) cat_(t, "  \xB7  PAUSADA");
        else if (pe.volta) cat_(t, "  \xB7  SEM PARAR");
        cv_text(19, 64, &F_TXT, t, K_TEXTO);
    } else {
        if (pen.ns)
            num_(t, pen.ns), cat_(t, pen.ns == 1 ? " timbre" : " timbres");
        if (pen.ns && pen.n > pen.ns)
            cat_(t, "  \xB7  ");
        if (!pen.ns || pen.n > pen.ns)
            num_(t, pen.n - pen.ns), cat_(t, pen.n - pen.ns == 1 ? " m\xFAsica" : " m\xFAsicas");
        if (pen.n >= PEN_N) cat_(t, " (as primeiras)");
        cv_text(19, 46, &F_TXT, pen.n ? t : TEM_PENT ? "NENHUM .WAV OU .S37" : "NENHUM .WAV NO PENDRIVE", pen.n ? K_TEXTO : K_FRACO);
        if (!pen.n) cv_text(19, 64, &F_TXT, "ponha os arquivos fora de pastas", K_FRACO);
        else if (!STAGE_SMK) cv_text(19, 64, &F_TXT, "SELECT escolhe, SAVE toca", K_FRACO);
#if VIN
        else if (pen_tipo[pen.sel] != 2u) cv_text(19, 64, &F_TXT, ui.tb ? "segure um pad 13-16: vinheta" : "vinheta: banco 2 dos pads", K_FRACO);
#endif
    }
    cv_blit(0, 26);
    cv_begin(240, 92, K_FUNDO);
    carta(6, 0, 228, 90, K_CARTA);
#if STAGE_SMK
    if (st == PEN_TECLADO) {                 /* os dois teclados no mesmo som, ou cada um com o seu timbre */
        cv_text(18, 10, &F_CAMADA, set.junto ? "JUNTOS" : "SEPARADOS", K_BRANCO);
        cv_text(19, 70, &F_TXT, set.pc_fora == 1u ? "Program Change: LIGADO" : "Program Change: DESLIGADO", set.pc_fora == 1u ? K_VERDE : K_FRACO);
        if (!dois_on) {
            cv_text(19, 38, &F_TXT, "os dois tocam o mesmo som", K_VERDE);
        } else {
            for (i = 0; i < 2; i++) {        /* o timbre e o layer de cada um */
                int o = i != LADO;
                const pkb_slot *a = pk_slot(o ? set.u[0] : set.main), *b = pk_slot(o ? set.u[1] : set.layer);
                t[0] = 0;
                cat_(t, i ? "USB:  " : "SMK-37:  "), cat_(t, a ? a->name : "");
                if (b)
                    cat_(t, " + "), cat_(t, b->name);
                pen_corta(t, 204);
                cv_text(19, 38 + 16 * i, &F_TXT, t, K_VERDE);
            }
            t[0] = 0;
        }
    }
#endif
    pc_.parte = pe.parte;
    if (pen_partes()) {                      /* as partes da musica no lugar da lista: a de agora, e a que vem se outra foi armada */
        const int vem = pe.arma >= 0 ? pe.arma : pe.vai, foco = vem >= 0 ? vem : pe.parte;
        top = foco < 2 ? 0 : foco - 2;
        if (top > (int)pe.n - 5) top = (int)pe.n - 5 < 0 ? 0 : (int)pe.n - 5;
        for (i = 0; i < 5 && top + i < (int)pe.n; i++) {
            const int k = top + i, y = 6 + i * 16;
            if (k == vem)
                cv_rect(12, y - 1, 216, 15, K_VERDE2);
            if (k == pe.parte)
                cv_text(17, y, &F_TXT, "\xBB", K_VERDE);
            cv_text(29, y, &F_TXT, pe.nome[k], k == vem ? K_BRANCO : k == pe.parte ? K_VERDE : K_TEXTO);
            t[0] = 0;
            if (k == vem) cat_(t, k == pe.parte ? "repete" : "a seguir");
            else pen_tempo(t, pen_seg(pe.pos[k]));
            cv_text(222 - text_w(&F_TXT, t), y, &F_TXT, t, k == vem ? K_BRANCO : K_FRACO);
        }
        t[0] = 0;
    } else {
    top = pen.sel < 2 ? 0 : pen.sel - 2;
    if (top > (int)pen.n - 5) top = (int)pen.n - 5 < 0 ? 0 : (int)pen.n - 5;
    for (i = 0; i < 5 && top + i < (int)pen.n; i++) {
        int k = top + i, y = 6 + i * 16;
        t[0] = 0;
        cat_(t, pen_nomes[k]);
#if VIN
        int vq = 0, vn = 0, p_;              /* a vinheta: em que pad */
        for (p_ = 0; p_ < 16; p_++)
            if ((vin.m >> p_ & 1u) && vin.idx[p_] == k)
                vq = p_, vn++;
        pen_corta(t, vn ? vn == 1 && vq > 7 ? 118 : 140 : pen_tipo[k] == 2u ? 140 : 190);
#else
        pen_corta(t, pen_tipo[k] == 2u ? 140 : 190);
#endif
        if (k == pen.sel)
            cv_rect(12, y - 1, 216, 15, K_VERDE2);
        if (pen_tipo[k] == 2u) {             /* em que pad ele esta */
            char u[12] = "timbre";
#if PEN_SOM
            int p, q = 0, n = 0;
            for (p = 0; p < NSLOT; p++)
                if (pn_l.idx[p] == k)
                    q = p + 1, n++;
            if (n)
                u[0] = 0, n > 1 ? (num_(u, n), cat_(u, STAGE_SMK ? " pads" : " teclas")) : (cat_(u, STAGE_SMK ? "pad " : "tecla "), num_(u, q));
#endif
            cv_text(180, y, &F_TXT, u, k == pen.sel ? K_BRANCO : K_FRACO);
        }
#if VIN
        if (vn) {
            char u[16] = "";
            vn > 1 ? (num_(u, vn), cat_(u, " pads")) : (cat_(u, "pad "), num_(u, NB1 + (vq & 7) + 1), cat_(u, vq > 7 ? " baixo" : ""));
            cv_text(vn == 1 && vq > 7 ? 222 - text_w(&F_TXT, u) : 180, y, &F_TXT, u, k == pen.sel ? K_BRANCO : K_FRACO);
        }
#endif
        if (k == pen.atual || (PEN_SOM && k == SOM_ATUAL))
            cv_text(17, y, &F_TXT, "\xBB", K_VERDE);
        cv_text(29, y, &F_TXT, t, k == pen.sel ? K_BRANCO : K_TEXTO);
    }
    }
    cv_blit(0, 120);
    cv_begin(240, 28, K_FUNDO);
    t[0] = 0;
    if (st == PEN_TECLADO) {
        cat_(t, STAGE_SMK ? "< Prog. Change \xB7 > junta \xB7 PLAY desliga" : "SAVE desliga o teclado");
    } else {
        if (pen.atual < 0)
            cat_(t, STAGE_SMK ? "< > escolhe  \xB7  PLAY toca  \xB7  K3 tom" : "SAVE toca  \xB7  GLO sai  \xB7  K3 tom");
        else if (pen.pausa)
            cat_(t, STAGE_SMK ? "PLAY continua  \xB7  segurar PLAY para" : "SAVE continua  \xB7  segurar SAVE para");
        else
            cat_(t, STAGE_SMK ? pe.n ? "< > parte  \xB7  segurar PLAY para" : "K3 tom  \xB7  segurar PLAY para" : "K3 tom  \xB7  segurar SAVE para");
        if (SOM_ON)
            t[0] = 0, cat_(t, VIN && pen.n && pen_tipo[pen.sel] != 2u && ui.tb ? "PLAY toca  \xB7  segure um pad: vinheta" : STAGE_SMK ? "PLAY liga e desliga  \xB7  SEQ sai" : "SAVE liga e desliga  \xB7  GLO sai");
#if PEN_MEDE
        if (STAGE_SMK && pen.atual < 0 && !SOM_ON) t[0] = 0, cat_(t, "PLAY toca  \xB7  KNOB BANK mede");
#endif
    }
    cv_text(12, 6, &F_TXT, t, K_FRACO);
    cv_blit(0, 212);
}
static ENXUTA void pen_fecha_tela(void)
{
#if PEN_MEDE
    pm.on = pm.tem = pm.erro = 0;
#endif
    pt.aberta = 0;
    pt.aviso = 0;
    ui.full = 1;
    if (pen.atual < 0 && !SOM_ON && !SOM_ESPERA && pen_estado() != PEN_TECLADO)
        pen_liga(0);                         /* nada tocando: a porta USB volta ao computador */
}
/* laco principal, a cada volta (app_loop; no simulador, a cada quadro): o pendrive e a musica */
static ENXUTA void pen_fundo(void)
{
    static uint32_t t;                       /* a ultima vez que a porta teve serventia */
    int st;
    pen_tarefa();
    st = pen_estado();
    if (pt.aberta || pen.atual >= 0 || SOM_ON || SOM_ESPERA || st == PEN_TECLADO)
        t = plat_ms();
    else if (st != PEN_DESLIGADO && plat_ms() - t >= 10000u)
        pen_liga(0);                         /* o teclado saiu e nao voltou */
    if (st != pt.estado) {
        if (st == PEN_TECLADO || pt.estado == PEN_TECLADO) {
            tecl_usb = st == PEN_TECLADO ? 1u : 2u;
            app_say("TECLADO USB", st == PEN_TECLADO ? "LIGADO" : "DESLIGADO");
        }
        pt.estado = (uint8_t)st;
        if (st != PEN_PRONTO) {
#if PEN_MEDE
            if (pm.on)
                pen_mede_cai();
#endif
            pen.lido = 0;
#if VIN
            vin.m = 0;
#endif
            if (pen.atual >= 0) pen_para(), ui.head = 1;
        }
        pt.desenha = 1;
    }
    if (st == PEN_PRONTO && !pen.lido) {
        pen.lido = 1;
        pen_lista();
        if (pen.sel >= pen.n) pen.sel = 0;
#if PEN_SOM
        pk_pen_novo();
        pn_acha();
#endif
        pt.desenha = 1;
    }
#if PEN_MEDE
    if (pm.on && st != PEN_PRONTO && plat_ms() - pm.caiu > 8000u)
        pm.on = 0, pm.erro = 1, pt.desenha = 1;   /* nao voltou */
    if (pm.on && st == PEN_PRONTO && pen.atual < 0)
        pen_mede_passo();
#endif
#if PEN_SOM
    st = pen.sel;
    pn_ve();
    if (st != pen.sel)
        pt.desenha = 1;
    if (pn_passo()) {
        pt.desenha = 1;
        if (pn.aviso) {
            if (!pt.aberta)
                app_say("TIMBRE DO PENDRIVE", pn.aviso);
            pt.aviso = pn.aviso, pn.aviso = 0;
        }
        if (pn.st == PN_NADA && pn.musica)
            pn.musica = 0, pt.aviso = pen_toca(pen.sel), ui.head = 1, pn_l.visto[4] = 255u;
        if (VIN && !pt.aberta && pt.aviso)
            app_say("PENDRIVE", pt.aviso);
    }
#endif
    pen_play_passo();
    if (pen.atual >= 0) {
        pen_passo();
        if (pe.parte != pc_.parte)
            pt.desenha = 1;
        if (pen_acabou()) {                  /* chegou ao fim */
            pen_para();
            pt.desenha = ui.head = 1;
            if (!pt.aberta && !SOM_ESPERA)
                pen_liga(0);
        }
    }
}
/* app_frame: a tela, quando aberta (a cada meio segundo enquanto toca, pelo tempo) */
static ENXUTA void pen_desenha(void)
{
    if (pt.desenha || ((pen.atual >= 0 || SOM_ON) && plat_ms() - pt.t >= 500u)) {
        pt.desenha = 0;
        pt.t = plat_ms();
        draw_pen();
    }
}
#if PEN_SOM
/* PLAY (SMK-37) ou SAVE (FM-1) na lista, quando o assunto e um timbre (o escolhido, ou o que esta tocando); 0: e so musica */
static ENXUTA int pen_som_toca(void)
{
    if (!pen.n || pen_estado() != PEN_PRONTO || (pen_tipo[pen.sel] != 2u && !SOM_ON))
        return 0;
    pt.aviso = 0;
    if (pen_tipo[pen.sel] != 2u) {           /* o anel da musica esta com o timbre */
        pn_sai(-1);
        pn.musica = 1;
    } else {
        pn.musica = 0;
        if (pen.atual >= 0)
            pen_para();
        pn_escolhe(pen.sel);
    }
    pt.desenha = ui.head = 1;
    return 1;
}
#else
#define pen_som_toca() 0
#endif
#if !STAGE_SMK
/* FM-1. tecla: a segunda preta (1: apertada); gira, k1, save: o que o SELECT, o K1 e o SAVE fizeram com a tela aberta e sem
 * outra tela de ajustes por cima. */
static ENXUTA void pen_abre_fm1(void)
{
    pt.aberta = pt.desenha = 1;
    pt.aviso = 0;
    pen_liga(1);
}
static ENXUTA void pen_tecla_fm1(int apertada)
{
    static uint32_t t;                       /* desde quando (0: solta) */
    static uint8_t feito;
    if (!apertada) {
        if (t && !feito && !pt.aberta) {
            if (pen.atual >= 0) {            /* fora da tela, um toque pausa e continua */
                pen.pausa ^= 1u;
                ui.head = 1;
                app_say("PENDRIVE", pen.pausa ? "PAUSADA" : "TOCANDO");
            } else {
                app_say("PENDRIVE", "SEGURE 1 SEGUNDO");
            }
        }
        t = feito = 0;
    } else if (!t) {
        t = desde_ja();
    } else if (!feito && plat_ms() - t >= 1000u) {
        feito = 1;
        ui.hold_k = -1;
        if (pt.aberta && !ui.menu) {
            pen_fecha_tela();
        } else {
            if (ui.menu)
                menu_fecha();
            pen_abre_fm1();
        }
    }
}
static ENXUTA void pen_controles_fm1(int gira, int k1, int k2, int k3, int save)
{
    if (gira && pen_partes()) {
        pen_parte_vai(gira, 0);
    } else if (gira && pen.n) {
        pen.sel = (uint8_t)(gira > 0 ? pen.sel + 1 < pen.n ? pen.sel + 1 : 0 : pen.sel ? pen.sel - 1 : pen.n - 1);
        pt.desenha = 1, pt.aviso = 0;
    }
    if (save && pen_estado() == PEN_TECLADO) {
        pen_liga(0), pen_fecha_tela();
    } else if (save && pen.atual >= 0 && (pe.n || pen.atual == pen.sel)) {
        pen_play();
    } else if (save && !pen_som_toca()) {
        if (pen.n && pen_estado() == PEN_PRONTO)
            pt.aviso = pen_toca(pen.sel);
        pt.desenha = ui.head = 1;
    }
    if (k1) {
        pen.vol = (uint8_t)clamp(pen.vol + (k1 > 0 ? 2 : -2), 0, 100);
        pt.desenha = 1;
    }
    if (k2 && pen.atual >= 0)
        pen_anda(k2 > 0 ? 5 : -5), pt.desenha = 1;
    if (k3)
        pen_tom_gira(k3);
}
#else
/* as setas numa musica com partes: um toque arma, segurar 0,6 s vai ja */
static ENXUTA void pen_setas(uint32_t sh)
{
    const uint32_t dois = 1u << SB_LEFT | 1u << SB_RIGHT, sb = plat_smk_buttons() & dois;
    if (sh & dois) {
        pen_parte_vai(sh >> SB_RIGHT & 1u ? 1 : -1, 0);
        pc_.seta = (uint8_t)(sh & dois), pc_.foi = pen.pausa, pc_.st = plat_ms();
    } else if (!(sb & pc_.seta)) {
        pc_.seta = 0;
    } else if (!pc_.foi && plat_ms() - pc_.st >= 600u) {
        pc_.foi = 1;
        pen_parte_vai(0, 1);
    }
}
/* os botoes; devolve 1 se a tela do pendrive esta aberta (os outros controles do modo dos timbres ficam de fora,
 * menos as teclas, os pads, os faders e os knobs K5 a K8) */
static ENXUTA int pen_botoes(uint32_t hit, uint32_t sh)
{
    int e;
    if (hit >> B_SEQ & 1u) {
        if (pt.aberta) {
            pen_fecha_tela();
            return 0;
        }
        pt.aberta = pt.desenha = 1;
        pt.aviso = 0;
        pen_liga(1);
        return 1;
    }
    if (!pt.aberta) {
        if ((hit >> B_PLAY & 1u) && pen.atual >= 0)     /* fora da tela: PLAY pausa e continua, segurar para */
            pen_play();
        return 0;
    }
    if (pen_estado() == PEN_TECLADO && (sh & (1u << SB_LEFT | 1u << SB_RIGHT))) {
        if (STAGE_SMK && (sh >> SB_LEFT & 1u))
            set.pc_fora = set.pc_fora != 1u; /* < : o Program Change do outro teclado troca o timbre, ou nao */
        else
            set.junto ^= 1u;
        changed();
        pt.desenha = ui.cards = 1;
        sh &= ~(1u << SB_LEFT | 1u << SB_RIGHT);
    }
    if (pen_partes()) {
        pen_setas(sh);
        sh &= ~(1u << SB_LEFT | 1u << SB_RIGHT);
    }
    if ((sh >> SB_LEFT & 1u) && pen.n)
        pen.sel = (uint8_t)(pen.sel ? pen.sel - 1 : pen.n - 1), pt.desenha = 1, pt.aviso = 0;
    if ((sh >> SB_RIGHT & 1u) && pen.n)
        pen.sel = (uint8_t)(pen.sel + 1 < pen.n ? pen.sel + 1 : 0), pt.desenha = 1, pt.aviso = 0;
#if PEN_MEDE
    if (sh >> SB_KNOB_BANK & 1u) {           /* a medicao da leitura: liga e para (a musica para) */
        if (pm.on)
            pm.on = 0;
        else if (pen_estado() == PEN_PRONTO && !SOM_ON) {
            if (pen.atual >= 0) pen_para(), ui.head = 1;
            pen_mede_liga(1);
        }
        pt.desenha = 1;
    }
    if (pm.on)                               /* medindo: < > e PLAY ficam de fora (o anel da musica e o da medicao) */
        hit &= ~(1u << B_PLAY), sh &= ~(1u << SB_LEFT | 1u << SB_RIGHT);
    else if ((hit >> B_PLAY & 1u) || (sh & (1u << SB_LEFT | 1u << SB_RIGHT)))
        pm.tem = pm.erro = 0, pt.desenha = 1;   /* a lista de volta */
#endif
    if ((hit >> B_PLAY & 1u) && pen_estado() == PEN_TECLADO) {
        pen_liga(0), pen_fecha_tela();
        return 0;
    }
    if ((hit >> B_PLAY & 1u) && pen.atual >= 0 && (pe.n || pen.atual == pen.sel))
        pen_play(), hit &= ~(1u << B_PLAY);
    if ((hit >> B_PLAY & 1u) && pen_som_toca())
        hit &= ~(1u << B_PLAY);
    if (hit >> B_PLAY & 1u) {
        if (pen.n && pen_estado() == PEN_PRONTO)
            pt.aviso = pen_toca(pen.sel);
        pt.desenha = ui.head = 1;
    }
    if ((e = plat_enc(EN_K1))) {
        pen.vol = (uint8_t)clamp(pen.vol + (e > 0 ? 2 : -2), 0, 100);
        pt.desenha = 1;
    }
    if ((e = plat_enc(EN_K2)) && pen.atual >= 0)
        pen_anda(e > 0 ? 5 : -5), pt.desenha = 1;
    if ((e = plat_enc(EN_K3)))
        pen_tom_gira(e);
    plat_enc(EN_K4);
    return 1;
}
#endif
#endif
