/* SPDX-License-Identifier: GPL-3.0-only */
/* Stage 37: tocar musica (WAV) de um pendrive no SMK-37 e no FM-1, junto com os timbres. Incluido pelo app.c.
 *
 * O laco principal le o arquivo em pedacos de PEN_PEDACO bytes para um anel (PEN_ANEL, na area grande) e o audio tira
 * dele quadro por quadro (um escreve, o outro le: nada e travado). O anel guarda tambem os ultimos PEN_HIST quadros que ja
 * tocaram: a mudanca de tom (pen_tom.h) e feita com eles. As partes da musica (estrofe, refrao...) vem marcadas dentro do WAV. WAV PCM de 16 bits a 44100 Hz, mono ou estereo, o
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
static int pen_arq_mapa(void) { return 1; }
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
#define PEN_ANEL (24576u + 13824u)           /* versao completa (Rhodes e orgao): a area grande e apertada; ~139 ms */
#else
#define PEN_ANEL (32768u + 13824u)           /* ~186 ms de estereo: cobre a tela desenhando e o pendrive demorando */
#endif
#define PEN_HIST 3400u                       /* quadros que ja tocaram e continuam no anel (13824 bytes, com sobra) */
static uint8_t pen_anel[PEN_ANEL] PLAT_POOL __attribute__((aligned(4)));
static char pen_nomes[PEN_N][PEN_NOME] PLAT_POOL;
static volatile uint32_t pa_w, pa_r;         /* quadros postos (laco principal) e tirados (audio) desde o comeco */
static struct {
    uint8_t n, ns, sel, lido, toca, can;         /* lido: a lista desta conexao ja foi lida; toca: o audio tira do anel */
    volatile uint8_t parar, parou;           /* parar: o laco pede, o audio desce o volume e responde parou */
    uint8_t vol;                             /* o volume da musica, 0..100 (K1 na tela do pendrive) */
    int8_t atual;                            /* a musica tocando ou em pausa (-1: nenhuma) */
    volatile uint8_t pausa;                  /* em pausa: o arquivo segue aberto no mesmo ponto */
    float g;                                 /* o ganho de agora (sobe e desce em rampa: sem estalo) */
} pen = {.vol = 80, .atual = -1};
#define MARCA_N 24u                          /* quantas partes uma musica pode ter */
#define MARCA_NOME 15u
#define MARCA_MIN 11025u                     /* 0,25 s: a menor parte */
#define PEN_EMENDA 256u                      /* quadros da emenda de um pulo entre partes (6 ms) */
static struct {                              /* o resto do estado, na area grande (a RAM pequena esta cheia) */
    uint32_t ini, fp, arq, total;            /* onde os dados comecam no arquivo (bytes); em quadros: ate onde leu, onde o arquivo esta, o tamanho */
    uint32_t faltou;                         /* blocos em que o anel secou (o pendrive nao acompanhou) */
    uint32_t pos[MARCA_N], fim;              /* o comeco de cada parte (quadros); fim: onde a parte de agora acaba, com outra armada */
    uint32_t js, jp;                         /* o ultimo pulo que ja esta no anel e ainda nao tocou: o quadro do anel, e onde a musica estava */
    uint32_t salto;                          /* para onde ir ja (tem_salto) */
    uint8_t n, volta, tom0;                  /* quantas partes; volta: ao acabar, recomeca; tom0: a tonica (0..11; 255: nao diz) */
    int8_t arma, vai, parte;                 /* a parte armada; a do pulo que ja esta no anel; a que toca agora (-1: nenhuma) */
    uint8_t tem_js, tem_salto, mist;
    volatile int8_t tom;                     /* semitons, -6..6 */
    int8_t toms[PEN_N];                      /* o tom escolhido para cada musica desta conexao */
    char nome[MARCA_N][MARCA_NOME];
    int16_t cauda[PEN_EMENDA * 2u];          /* o que viria depois do pulo: some em rampa */
} pe PLAT_POOL;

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
/* o nome (UTF-8) para a letra da tela (Latin-1): acentos de 2 bytes viram o seu; o resto, '?' (pen_nome_tela: sem o ".wav") */
static void pen_latin(char *d, const char *s, uint32_t fim, uint32_t n)
{
    uint32_t i = 0, k = 0;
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
static void pen_nome_tela(char *d, const char *s, uint32_t n)
{
    uint32_t fim = 0;
    while (s[fim]) fim++;
    pen_latin(d, s, fim >= 4 ? fim - 4 : fim, n);
}
static void pen_lista(void)                  /* os .wav da pasta de cima, na ordem em que estao no pendrive */
{
    char nm[256];
    uint32_t tam;
    pen.n = pen.ns = 0;
    memset(pe.toms, 0, sizeof pe.toms);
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
/* As partes, no formato padrao do WAV (o conversor do site e os editores de audio escrevem assim): "cue " diz onde cada uma
 * comeca e LIST/adtl/labl o nome. "s37m" e nosso: [1, tonica 0..11 ou 255, bit 0: repetir sem parar, 0] */
static ENXUTA int pen_marcas(uint32_t id, uint32_t pos, uint32_t sz, uint32_t *ids)
{
    uint8_t h[32];
    uint32_t i, k;
    if (id == 0x20657563u && !pe.n) {        /* "cue " */
        if (pen_arq_le(h, 4) != 4)
            return 0;
        k = le32(h);
        for (i = 0; i < k && i < MARCA_N && 4u + (i + 1u) * 24u <= sz; i++) {
            if (pen_arq_le(h, 24) != 24)
                return 0;
            ids[pe.n] = le32(h), pe.nome[pe.n][0] = 0;
            pe.pos[pe.n++] = le32(h + 20);
        }
    } else if (id == 0x5453494Cu && sz >= 4u) {   /* "LIST" */
        uint32_t o = 4;
        if (pen_arq_le(h, 4) != 4 || le32(h) != 0x6C746461u)   /* "adtl" */
            return 0;
        for (k = 0; k < 96u && o + 12u <= sz; k++) {
            uint32_t s2, n;
            if (!pen_arq_vai(pos + 8u + o) || pen_arq_le(h, 8) != 8)
                return 0;
            s2 = le32(h + 4);
            if (s2 > sz - o - 8u)
                return 0;
            if (le32(h) == 0x6C62616Cu && s2 > 4u) {   /* "labl" */
                n = s2 < sizeof h ? s2 : sizeof h;
                if (pen_arq_le(h, n) != (int)n)
                    return 0;
                for (i = 0; i < pe.n; i++)
                    if (ids[i] == le32(h)) {
                        uint32_t f = 4;
                        while (f < n && h[f]) f++;
                        pen_latin(pe.nome[i], (const char *)h + 4, f - 4u, MARCA_NOME);
                    }
            }
            o += 8u + s2 + (s2 & 1u);
        }
    } else if (id == 0x6D373373u && sz >= 4u) {   /* "s37m" */
        if (pen_arq_le(h, 4) != 4 || h[0] != 1u)
            return 0;
        pe.tom0 = h[1] < 12u ? h[1] : 255u;
        pe.volta = h[2] & 1u;
    }
    return 1;
}
/* em ordem, a primeira no comeco da musica, nenhuma curta demais; com uma parte so, e como se nao houvesse */
static ENXUTA void pen_marcas_arruma(void)
{
    uint32_t i, k, n = 0;
    for (i = 1; i < pe.n; i++)
        for (k = i; k && pe.pos[k] < pe.pos[k - 1u]; k--) {
            char nm[MARCA_NOME];
            uint32_t p = pe.pos[k];
            pe.pos[k] = pe.pos[k - 1u], pe.pos[k - 1u] = p;
            memcpy(nm, pe.nome[k], sizeof nm);
            memcpy(pe.nome[k], pe.nome[k - 1u], sizeof nm);
            memcpy(pe.nome[k - 1u], nm, sizeof nm);
        }
    if (pe.n && pe.pos[0] < MARCA_MIN) {
        pe.pos[0] = 0;
    } else if (pe.n) {
        if (pe.n == MARCA_N) pe.n--;
        for (i = pe.n++; i; i--)
            pe.pos[i] = pe.pos[i - 1u], memcpy(pe.nome[i], pe.nome[i - 1u], MARCA_NOME);
        pe.pos[0] = 0;
        memcpy(pe.nome[0], "IN\xCD" "CIO", 7);
    }
    for (i = 0; i < pe.n; i++) {
        if (pe.pos[i] + MARCA_MIN > pe.total || (n && pe.pos[i] - pe.pos[n - 1u] < MARCA_MIN))
            continue;
        pe.pos[n] = pe.pos[i];
        if (n != i) memcpy(pe.nome[n], pe.nome[i], MARCA_NOME);
        if (!pe.nome[n][0]) memcpy(pe.nome[n], "PARTE", 6);
        n++;
    }
    pe.n = (uint8_t)(n > 1u ? n : 0u);
}
/* o cabecalho do WAV: 0 e os dados prontos para ler; senao o motivo para a tela */
static const char *pen_wav(void)
{
    uint8_t h[24];
    uint32_t pos = 12, fmt = 0, n, ids[MARCA_N], riff;
    pe.n = pe.volta = 0, pe.tom0 = 255u, pe.ini = 0;
    if (pen_arq_le(h, 12) != 12 || le32(h) != 0x46464952u || le32(h + 8) != 0x45564157u)   /* RIFF ... WAVE */
        return "N\xC3O \xC9 WAV";
    riff = le32(h + 4);
    for (n = 0; n < 64u; n++) {              /* (um arquivo danificado pode ter pedacos sem fim, ou que voltam para tras) */
        uint32_t id, sz;
        if (!pen_arq_vai(pos) || pen_arq_le(h, 8) != 8)
            break;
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
        } else if (id == 0x61746164u && !pe.ini) {   /* "data" */
            if (!fmt)
                return "WAV ESTRANHO";
            pe.ini = pos + 8u;
            pe.total = sz / (pen.can * 2u);
            /* as partes podem vir depois do som: so procura se o arquivo diz que ainda tem alguma coisa la */
            if (pe.n || sz > 0x7FFFFFFFu || riff > 0x7FFFFFFFu || riff < pos + 8u + sz + (sz & 1u))
                break;
        } else if (!pen_marcas(id, pos, sz, ids)) {
            pe.n = 0;
        }
        if (sz > 0x7FFFFFFFu)
            break;
        pos += 8u + sz + (sz & 1u);
    }
    if (!pe.ini)
        return n < 64u ? "WAV SEM DADOS" : "WAV ESTRANHO";
    pen_marcas_arruma();
    if (pe.n)
        pen_arq_mapa();                      /* com o mapa do arquivo, voltar para uma parte nao le a FAT inteira */
    return pen_arq_vai(pe.ini) ? 0 : "N\xC3O LEU";
}
#include "pen_tom.h"
/* onde a musica esta para quem ouve (quadros do arquivo): o anel esta adiantado, e um pulo pode estar no meio dele */
static uint32_t pen_onde(void)
{
    uint32_t at = pa_r - tom_atraso();
    if (pe.tem_salto)
        return pe.salto;
    if (pe.tem_js && (int32_t)(at - pe.js) < 0)
        return pe.jp > pe.js - at ? pe.jp - (pe.js - at) : 0u;
    at = pa_w - at;
    return pe.fp > at ? pe.fp - at : 0u;
}
static int pen_parte_de(uint32_t q)          /* a parte do quadro q */
{
    int i = (int)pe.n - 1;
    while (i > 0 && pe.pos[i] > q) i--;
    return i;
}
static uint32_t pen_fim_de(int i) { return i + 1 < (int)pe.n ? pe.pos[i + 1] : pe.total; }
/* laco principal: quando a parte de agora acabar, vai para a parte k (a propria: repete). O que o anel ja leu depois do fim
 * dela e jogado fora, se ainda der tempo; senao vale o fim da parte seguinte */
static ENXUTA void pen_arma(int k)
{
    uint32_t e, b, h = pa_r;
    if (pe.tem_js && (int32_t)(h - tom_atraso() - pe.js) < 0)
        e = pe.jp, b = pe.js;
    else
        e = pen_fim_de(pen_parte_de(pen_onde())), b = pa_w - (pe.fp - e);
    if (pe.arma < 0 && ((int32_t)(pe.fp - e) > 0 || b == pe.js)) {
        if ((int32_t)(b - h) > 1024) {
            pa_w = b;
            pe.fp = e, pe.tem_js = pe.mist = 0, pe.vai = -1;
        } else {
            e = pen_fim_de(pen_parte_de(pe.fp));
        }
    }
    if (pe.arma < 0)
        pe.fim = e;
    pe.arma = (int8_t)k;
}
static void pen_erro(void) { pe.total = pe.fp, pe.volta = 0, pe.arma = -1; }   /* o pendrive saiu ou falhou: toca o que ja leu e para */
/* laco principal: completa o anel (no maximo dois pedacos por volta, para a tela seguir respondendo) */
static void pen_enche(void)
{
    const uint32_t fb = pen.can * 2u, cap = PEN_ANEL / fb;
    int v;
    for (v = 0; v < 2 && pen.atual >= 0; v++) {
        uint32_t fim = pe.arma >= 0 ? pe.fim : pe.total, n, k, off;
        int got;
        if (pe.fp >= fim) {                  /* o fim da musica, ou o da parte com outra armada: o pulo */
            uint32_t alvo = 0;
            if ((pe.arma < 0 && !pe.volta) || pe.tem_js)
                return;
            pe.mist = 0;
            if (pe.arma >= 0) {
                alvo = pe.pos[pe.arma];
                if (fim + PEN_EMENDA <= pe.total && pe.arq == fim && pen_arq_le(pe.cauda, PEN_EMENDA * fb) == (int)(PEN_EMENDA * fb))
                    pe.mist = 1;
                pe.arq = ~0u;
            }
            pe.vai = pe.arma, pe.arma = -1;
            pe.js = pa_w, pe.jp = fim, pe.tem_js = 1;
            pe.fp = alvo;
            fim = pe.total;
        }
        n = (PEN_PEDACO - ((pe.ini + pe.fp * fb) & 511u)) / fb;   /* termina num setor inteiro: a leitura seguinte vai direto */
        off = pa_w % cap;
        if (n > fim - pe.fp) n = fim - pe.fp;
        if (n > cap - off) n = cap - off;
        if (cap - PEN_HIST - (pa_w - pa_r) < n)
            return;
        if (pe.arq != pe.fp && !pen_arq_vai(pe.ini + pe.fp * fb)) {
            pen_erro();
            return;
        }
        pe.arq = pe.fp;
        got = pen_arq_le(pen_anel + off * fb, n * fb);
        if (got <= 0) {
            pen_erro();
            return;
        }
        k = (uint32_t)got / fb;
        if (pe.mist) {                       /* a emenda do pulo: o que vinha some enquanto o novo aparece */
            int16_t *d = (int16_t *)(pen_anel + off * fb);
            uint32_t i, c, j = pa_w - pe.js;
            for (i = 0; i < k && j < PEN_EMENDA; i++, j++)
                for (c = 0; c < pen.can; c++, d++)
                    *d = (int16_t)((*d * (int)(j + 1u) + pe.cauda[j * pen.can + c] * (int)(PEN_EMENDA - 1u - j)) / (int)PEN_EMENDA);
            if (j >= PEN_EMENDA) pe.mist = 0;
        }
#ifndef PLAT_HOST
        RING_PUBLISH();
#endif
        pa_w = pa_w + k;
        pe.fp += k, pe.arq += k;
        if (k < n)                           /* o arquivo acabou antes da hora (danificado): nao le mais */
            pen_erro();
    }
}
static void pen_comeca(uint32_t q)           /* o anel vazio, a musica a partir do quadro q */
{
    pa_r = pa_w = 0;
    pe.fp = q, pe.arma = pe.vai = -1, pe.tem_js = pe.tem_salto = pe.mist = 0;
    pen.g = 0.0f;
    pen_enche();
    pen_enche();                             /* quatro pedacos antes de comecar */
    tom_comeca();
    pen.parar = pen.parou = 0;
#ifndef PLAT_HOST
    RING_PUBLISH();
#endif
    pen.toca = 1;
}
static ENXUTA void pen_vai(uint32_t q)       /* laco principal: vai ja para o quadro q (o audio desce o volume; pen_passo muda) */
{
    if (pen.atual < 0)
        return;
    pe.salto = q < pe.total ? q : 0u;
    pe.tem_salto = 1;
    pe.arma = pe.vai = -1;
    pen.parar = 1;
}
static ENXUTA void pen_anda(int s)           /* avanca ou volta s segundos */
{
    uint32_t q = pen_onde(), d = (uint32_t)(s < 0 ? -s : s) * 44100u, max = pe.total > 44100u ? pe.total - 44100u : 0u;
    pen_vai(s < 0 ? q > d ? q - d : 0u : q + d < max ? q + d : max);
}
static void pen_passo(void)                  /* laco principal, a cada volta, com uma musica aberta */
{
    if (pe.tem_salto) {
        if (!pen.parou)
            return;
        pen.toca = 0;
#ifndef PLAT_HOST
        RING_PUBLISH();
#endif
        pen_comeca(pe.salto);
    }
    pen_enche();
    if (pe.tem_js && (int32_t)(pa_r - tom_atraso() - pe.js) >= 0)
        pe.tem_js = 0, pe.vai = -1;          /* o pulo ja tocou */
    pe.parte = (int8_t)(pe.n ? pen_parte_de(pen_onde()) : -1);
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
    pen.parar = pen.parou = pen.pausa = 0;
    pen.atual = -1;
    pe.n = pe.tem_js = pe.tem_salto = 0, pe.arma = pe.vai = pe.parte = -1;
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
    pe.arq = 0, pe.faltou = 0;
    pe.tom = pe.toms[idx];
    pen.atual = (int8_t)idx;
    pen_comeca(0);
    pe.parte = pe.n ? 0 : -1;
    return 0;
}
static int pen_acabou(void) { return pen.toca && !pe.tem_salto && pe.fp >= pe.total && pe.arma < 0 && !pe.volta && pa_w - pa_r < 4u; }
static uint32_t pen_seg(uint32_t quadros) { return quadros / 44100u; }
#endif
