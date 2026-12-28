/* SPDX-License-Identifier: GPL-3.0-only */
/* Stage 37: tocar musica (WAV) de um pendrive no SMK-37 e no FM-1, junto com os timbres. Incluido pelo app.c.
 *
 * O laco principal le o arquivo em pedacos de PEN_PEDACO bytes para um anel (PEN_ANEL, na area grande) e o audio tira
 * dele amostra por amostra (um escreve, o outro le: nada e travado). WAV PCM de 16 bits a 44100 Hz, mono ou estereo, o
 * que o conversor do site entrega; o resto e recusado com um aviso. No aparelho o pendrive e o da fm1-base
 * (usbnovo/pen_dev.h); no simulador, uma pasta (PALCO_PEN=pasta). */
#if defined(STAGE_PENDRIVE) || defined(PLAT_HOST)
#define PEN 1
#else
#define PEN 0
#endif

#if PEN
enum { PEN_DESLIGADO, PEN_ESPERA, PEN_TECLADO, PEN_OUTRO, PEN_LENDO, PEN_SEM_FAT, PEN_ERRO, PEN_PRONTO };   /* PEN_PRONTO por ultimo.
                                              * PEN_TECLADO: no lugar do pendrive, um teclado MIDI; PEN_OUTRO: nem um nem outro */

#ifdef PLAT_HOST
#include <dirent.h>
#include <sys/stat.h>
static FILE *pen_fp;
static DIR *pen_dd;
static uint8_t pen_on, pen_st;
static char pen_cam[512];
static const char *pen_pasta(void) { return getenv("PALCO_PEN"); }
static void pen_liga(int on)
{
    on = !!on;
    if (on == pen_on)
        return;
    if (!on && pen_fp)
        fclose(pen_fp), pen_fp = 0;
    pen_on = (uint8_t)on;
    pen_st = !on ? PEN_DESLIGADO : pen_pasta() ? PEN_PRONTO : PEN_ESPERA;
}
static void pen_tarefa(void)                 /* PALCO_TECLADO=inicio-fim (ms): um teclado MIDI ligado na porta nesse tempo */
{
    const char *p = getenv("PALCO_TECLADO");
    unsigned a, b;
    if (pen_on && p && sscanf(p, "%u-%u", &a, &b) == 2)
        pen_st = plat_ms() >= a && plat_ms() < b ? PEN_TECLADO : PEN_ESPERA;
    p = getenv("PEN_TIRA");                  /* PEN_TIRA=inicio-fim (ms): o pendrive tirado nesse tempo */
    if (pen_on && p && sscanf(p, "%u-%u", &a, &b) == 2)
        pen_st = plat_ms() >= a && plat_ms() < b ? PEN_ESPERA : PEN_PRONTO;
}
static int pen_estado(void) { return pen_st; }
static int pen_dir_abre(void) { return pen_st == PEN_PRONTO && (pen_dd = opendir(pen_pasta())) != 0; }
static int pen_dir_le(char *nome, uint32_t n, uint32_t *tam)
{
    struct dirent *d;
    struct stat st;
    while ((d = readdir(pen_dd)) != 0) {
        snprintf(pen_cam, sizeof pen_cam, "%s/%s", pen_pasta(), d->d_name);
        if (stat(pen_cam, &st) != 0 || !S_ISREG(st.st_mode))
            continue;
        snprintf(nome, n, "%s", d->d_name);
        *tam = (uint32_t)st.st_size;
        return 1;
    }
    return 0;
}
static void pen_dir_fecha(void) { closedir(pen_dd); }
static int pen_arq_abre(const char *nome)
{
    if (pen_fp)
        fclose(pen_fp);
    snprintf(pen_cam, sizeof pen_cam, "%s/%s", pen_pasta(), nome);
    return (pen_fp = fopen(pen_cam, "rb")) != 0;
}
static int pen_arq_vai(uint32_t pos) { return pen_fp && fseek(pen_fp, (long)pos, SEEK_SET) == 0; }
static int pen_arq_le(void *buf, uint32_t n) { return pen_fp ? (int)fread(buf, 1, n, pen_fp) : -1; }
static void pen_arq_fecha(void)
{
    if (pen_fp)
        fclose(pen_fp), pen_fp = 0;
}
/* (a medicao da leitura, pen_tela.h: um pendrive de mentira, 1,3 ms o comando e 0,5 ms o bloco) */
static uint32_t pen_blocos(void) { return pen_st == PEN_PRONTO ? 2000000u : 0u; }
static int32_t pen_bruto(uint32_t lba, void *buf, uint32_t k)
{
    (void)lba;
    memset(buf, 0, k * 512u);
    {
        static int falha = -1, n;            /* PEN_FALHA=N: a N-esima leitura falha (so ela) */
        const char *e = falha < 0 ? getenv("PEN_FALHA") : 0;
        if (falha < 0) falha = e ? atoi(e) : 0;
        if (falha && ++n == falha) return -1;
    }
    return (int32_t)(1300u + k * 520u);
}
#else
#include "usbnovo/pen_dev.h"
#endif

#define PEN_N 64u                            /* quantos arquivos a lista mostra (os primeiros da pasta de cima) */
#define PEN_NOME 34u                         /* o nome na tela (o arquivo e aberto pela posicao, nao pelo nome) */
#define PEN_PEDACO 4096u
#if defined(STAGE_PEN_ANEL_CURTO)                /* (sim/compila.py --pendrive, sem --sem-rhodes nem --sem-orgao) */
#define PEN_ANEL 24576u                      /* versao completa (Rhodes e orgao): a area grande e apertada; ~139 ms */
#else
#define PEN_ANEL 32768u                      /* ~186 ms de estereo: cobre a tela desenhando e o pendrive demorando */
#endif
static uint8_t pen_anel[PEN_ANEL] PLAT_POOL __attribute__((aligned(4)));
static char pen_nomes[PEN_N][PEN_NOME] PLAT_POOL;
static volatile uint32_t pa_w, pa_r;         /* bytes postos (laco principal) e tirados (audio) desde o comeco */
static struct {
    uint8_t n, ns, sel, lido, toca, can;         /* lido: a lista desta conexao ja foi lida; toca: o audio tira do anel */
    volatile uint8_t parar, parou;           /* parar: o laco pede, o audio desce o volume e responde parou */
    uint8_t vol;                             /* o volume da musica, 0..100 (K1 na tela do pendrive) */
    int8_t atual;                            /* a musica tocando (-1: nenhuma) */
    uint32_t resta, total;                   /* bytes do arquivo ainda por ler; o tamanho dos dados */
    float g;                                 /* o ganho de agora (sobe e desce em rampa: sem estalo) */
    uint32_t faltou;                         /* blocos em que o anel secou (o pendrive nao acompanhou) */
} pen = {.vol = 80, .atual = -1};

static uint8_t pen_tipo[PEN_N] PLAT_POOL;     /* 1: musica (.wav); 2: timbre (.s37, pen_som.h) */
static int pen_eh(const char *s)
{
    uint32_t n = 0;
    while (s[n]) n++;
    if (n < 5 || (s[0] == '.' && s[1] == '_'))   /* os "._" do Mac */
        return 0;
#if TEM_PENT
    if (s[n - 4] == '.' && (s[n - 3] | 32) == 's' && s[n - 2] == '3' && s[n - 1] == '7')
        return 2;
#endif
    return s[n - 4] == '.' && (s[n - 3] | 32) == 'w' && (s[n - 2] | 32) == 'a' && (s[n - 1] | 32) == 'v';
}
/* o nome (UTF-8) para a letra da tela (Latin-1): acentos de 2 bytes viram o seu; o resto, '?'. Sem o ".wav" */
static void pen_nome_tela(char *d, const char *s, uint32_t n)
{
    uint32_t i = 0, k = 0, fim = 0;
    while (s[fim]) fim++;
    if (fim >= 4) fim -= 4;
    while (k < fim && i + 1u < n) {
        uint8_t c = (uint8_t)s[k];
        if (c < 0x80u) d[i++] = (char)c, k++;
        else if ((c == 0xC2u || c == 0xC3u) && k + 1u < fim && ((uint8_t)s[k + 1] & 0xC0u) == 0x80u)
            d[i++] = (char)((c & 3u) << 6 | ((uint8_t)s[k + 1] & 63u)), k += 2;
        else if (c >= 0xA0u && (k + 1u >= fim || ((uint8_t)s[k + 1] & 0xC0u) != 0x80u))
            d[i++] = (char)c, k++;           /* ja em Latin-1 (o simulador no Windows) */
        else {
            d[i++] = '?', k++;
            while (k < fim && ((uint8_t)s[k] & 0xC0u) == 0x80u) k++;
        }
    }
    d[i] = 0;
}
static void pen_lista(void)                  /* os .wav da pasta de cima, na ordem em que estao no pendrive */
{
    char nm[256];
    uint32_t tam;
    pen.n = pen.ns = 0;
    if (!pen_dir_abre())
        return;
    while (pen.n < PEN_N && pen_dir_le(nm, sizeof nm, &tam))
        if ((pen_tipo[pen.n] = (uint8_t)pen_eh(nm)) != 0) {
            pen.ns += pen_tipo[pen.n] == 2u;
            pen_nome_tela(pen_nomes[pen.n++], nm, PEN_NOME);
        }
    pen_dir_fecha();
}
static int pen_abre_n(int idx)               /* o idx-esimo .wav, procurado de novo pela pasta (nomes longos inteiros) */
{
    char nm[256];
    uint32_t tam;
    int i = 0, ok = 0;
    if (!pen_dir_abre())
        return 0;
    while (pen_dir_le(nm, sizeof nm, &tam))
        if (pen_eh(nm) && i++ == idx) {
            ok = 1;
            break;
        }
    pen_dir_fecha();
    return ok && pen_arq_abre(nm);
}
static uint32_t le32(const uint8_t *p) { return (uint32_t)p[0] | (uint32_t)p[1] << 8 | (uint32_t)p[2] << 16 | (uint32_t)p[3] << 24; }
/* o cabecalho do WAV: 0 e os dados prontos para ler; senao o motivo para a tela */
static const char *pen_wav(void)
{
    uint8_t h[24];
    uint32_t pos = 12, fmt = 0, n;
    if (pen_arq_le(h, 12) != 12 || le32(h) != 0x46464952u || le32(h + 8) != 0x45564157u)   /* RIFF ... WAVE */
        return "N\xC3O \xC9 WAV";
    for (n = 0; n < 64u; n++) {              /* (um arquivo danificado pode ter pedacos sem fim, ou que voltam para tras) */
        uint32_t id, sz;
        if (!pen_arq_vai(pos) || pen_arq_le(h, 8) != 8)
            return "WAV SEM DADOS";
        id = le32(h), sz = le32(h + 4);
        if (id == 0x20746D66u) {             /* "fmt " */
            uint32_t tag, can, hz, bits;
            if (sz < 16u || pen_arq_le(h, 16) != 16)
                return "WAV ESTRANHO";
            tag = h[0] | h[1] << 8, can = h[2] | h[3] << 8, hz = le32(h + 4), bits = h[14] | h[15] << 8;
            if ((tag != 1u && tag != 0xFFFEu) || bits != 16u || (can != 1u && can != 2u))
                return "S\xD3 WAV 16 BITS";
            if (hz != 44100u)
                return "S\xD3 44100 HZ";
            pen.can = (uint8_t)can;
            fmt = 1;
        } else if (id == 0x61746164u) {      /* "data" */
            if (!fmt)
                return "WAV ESTRANHO";
            if (!pen_arq_vai(pos + 8u))
                return "N\xC3O LEU";
            pen.total = pen.resta = sz / (pen.can * 2u) * (pen.can * 2u);
            return 0;
        }
        pos += 8u + sz + (sz & 1u);
    }
    return "WAV ESTRANHO";
}
/* laco principal: completa o anel (no maximo dois pedacos por volta, para a tela seguir respondendo) */
static void pen_enche(void)
{
    int v;
    for (v = 0; v < 2 && pen.atual >= 0 && pen.resta && PEN_ANEL - (pa_w - pa_r) >= PEN_PEDACO; v++) {
        uint32_t n = pen.resta < PEN_PEDACO ? pen.resta : PEN_PEDACO;
        int got = pen_arq_le(pen_anel + pa_w % PEN_ANEL, n);
        if (got <= 0) {                      /* o pendrive saiu ou falhou: toca o que ja leu e para */
            pen.resta = 0;
            break;
        }
        /* menos do que pediu: o arquivo acabou antes da hora (danificado). Nao le mais, e o anel fica em quadros inteiros */
        pen.resta = (uint32_t)got < n ? 0u : pen.resta - n;
#ifndef PLAT_HOST
        RING_PUBLISH();
#endif
        pa_w = pa_w + (uint32_t)got / (pen.can * 2u) * (pen.can * 2u);
    }
}
static void pen_para(void)                   /* laco principal: desce o volume e solta o arquivo */
{
    if (pen.atual < 0)
        return;
#ifndef PLAT_HOST                           /* (no simulador o audio so anda entre os passos do roteiro) */
    if (pen.toca) {
        uint32_t t = plat_ms();
        pen.parar = 1;
        while (!pen.parou && plat_ms() - t < 100u)
            ;
    }
#endif
    pen.toca = 0;
    pen.parar = pen.parou = 0;
    pen.atual = -1;
    pen.resta = 0;
    pa_r = pa_w = 0;
    pen_arq_fecha();
}
static const char *pen_toca(int idx)         /* 0 tocando; senao o motivo */
{
    const char *e;
    pen_para();
    if (!pen_abre_n(idx))
        return "N\xC3O ABRIU";
    if ((e = pen_wav()) != 0) {
        pen_arq_fecha();
        return e;
    }
    pa_r = pa_w = 0;
    pen.atual = (int8_t)idx;
    pen.g = 0.0f;
    pen.faltou = 0;
    pen_enche();
    pen_enche();                             /* quatro pedacos antes de comecar */
    pen.toca = 1;
    return 0;
}
/* audio (app_render): soma a musica em l e r, n amostras */
static void pen_mistura(float *l, float *r, uint32_t n)
{
    uint32_t i, fb = pen.can * 2u, w = pa_w, rd = pa_r;
    float alvo = pen.parar ? 0.0f : (float)pen.vol * pen.vol * (1.0f / (10000.0f * 32768.0f));
    if (!pen.toca || pen.parou)
        return;
    for (i = 0; i < n; i++) {
        const int16_t *s;
        pen.g += (alvo - pen.g) * 0.003f;
        if (w - rd < fb) {
            pen.faltou++;
            break;
        }
        s = (const int16_t *)(pen_anel + rd % PEN_ANEL);
        l[i] += s[0] * pen.g;
        r[i] += s[fb == 4u ? 1 : 0] * pen.g;
        rd += fb;
    }
    pa_r = rd;
    if (pen.parar && pen.g < 1e-7f)
        pen.parou = 1;
}
static int pen_acabou(void) { return pen.toca && !pen.resta && pa_w - pa_r < pen.can * 2u; }
static uint32_t pen_seg(uint32_t bytes) { return pen.can ? bytes / (pen.can * 2u * 44100u) : 0; }
#endif
