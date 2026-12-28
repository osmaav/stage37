/* SPDX-License-Identifier: GPL-3.0-only */
/* Motor de som: um banco de 8 ou 16 timbres (um por pad, em 1 ou 2 bancos de pads) e duas partes (principal e camada).
 * Tudo em float, 44,1 kHz, blocos de 32. O banco e um bloco de bytes montado pelo site (tools/banco.js). */
#pragma once
#include <stdint.h>
enum { T_PIANO, T_FM, T_RHODES, T_STRINGS, T_ORGAN, T_SAMPLE, T_SYNTH, NTYPE };
enum { FX_NONE, FX_CHORUS, FX_TREMOLO, FX_LESLIE, FX_WIDTH, FX_AMBI, FX_SHIMMER };   /* AMBI: reverb gigante; SHIMMER: com a oitava */
#define T_SPAD 64                            /* o lugar guarda um sample de pad (pkb_spad), nao um timbre: pk_slot() diz vazio */
#define NSLOT 16                             /* 8 por banco de pads */
#define S_OFF 255
#define PK_BLK 32
#define PKB_MAGIC 0x31424C50u                /* "PLB1" */
typedef struct {
    char name[12], sub[24];                  /* nome em maiusculas ASCII; descricao em Latin-1 */
    uint8_t type, icon, fx, cor;             /* type 255: pad vazio; cor: a luz do pad (0 verde ... 8, PK_CORES em app.c) */
    uint32_t off, len;                       /* os dados do timbre, a partir do comeco do banco */
} pkb_slot;
typedef struct {
    uint32_t magic, size, version, ctl;      /* ctl: onde esta o mapa do controlador (0: nao tem) */
    pkb_slot slot[NSLOT];                    /* version 1: so os 8 primeiros (os dados podem comecar logo depois deles); 2: os 16. Nos
                                              * timbres 9 a 16, sub[22] e sub[23] sao o cutoff e o reverb de fabrica + 1 (0: o de sempre) */
} pkb_head;
/* O mapa do modo controlador (172 bytes): "PKC3"; 8 botoes giratorios (CC, canal); 4 faders (CC, canal);
 * 16 pads (modo, numero, canal, cor), na ordem do aparelho: 0..7 em cima, 8..15 embaixo; e, a partir do byte 92,
 * 16 x (MSB, LSB, reserva, reserva) do Program Change: 0..127, 255 = nao manda; e, a partir do byte 156, o padrao de
 * fabrica de cada um dos 8 timbres: (cutoff, reverb), 0..100, 255 = o de sempre (50 e 30).
 * modo: 0 nota, 1 CC enquanto aperta, 2 CC liga/desliga, 3 Program Change (numero = o programa). Canal 0..15. */
/* "PKC4" (1.1): os 172 bytes de cima com o mesmo sentido (o banco 1 e os padroes dos timbres), mais: modo 4 = Custom;
 * em 92 + i * 4, para todo modo que nao e Program: (desligado/solto, ligado/apertado, tamanho do Custom, reserva);
 * 172: knobs 1 (min, max) x 8; 188: faders 1 (min, max) x 4; 196: knobs 2 (CC, canal) x 8; 212: knobs 2 (min, max) x 8;
 * 228: faders 2 (CC, canal) x 4; 236: faders 2 (min, max) x 4; 244: pads 2 (modo, numero, canal, cor) x 16;
 * 308: pads 2 (valor 1, valor 2, tamanho do Custom, reserva) x 16; 372: os bytes do Custom, 16 por pad (pads 1 a 32);
 * 884: o pedal (0 auto, 1 normal, 2 invertido, 3 expressao, 255 = o do teclado); 885: o canal do pitch, 886: o do
 * modulation (0..15, 255 = o das teclas); 887: o CC do modulation; 888: o toque das teclas (0..3, 255 = o do teclado);
 * 889: o CC do pedal de expressao; 890: o canal dele (255 = o das teclas); 891, 892: min e max; 893: quantos presets o
 * banco tem (0, 1 ou 255: so este; ate 8, colados um no outro, e no fim os nomes, 12 bytes cada); 894..899: reserva. */
#define PKC_MAGIC 0x33434B50u
#define PKC4_MAGIC 0x34434B50u
#define PKC_SIZE 172u
#define PKC4_SIZE 900u
const uint8_t *pk_ctlmap(void);
int pk_ctln(void);                           /* quantos presets do controlador o banco tem: 1 a 8 */
const uint8_t *pk_ctlde(int i);              /* o mapa de um deles */
const char *pk_ctlnome(int i);               /* 12 bytes (0: um preset so, sem nome) */
const void *pk_bank_ext(void);               /* o banco colado depois do firmware pelo site (0: nao e dessas compilacoes) */
void pk_eq(int band, int db);                /* o equalizador do som todo: 0 grave (100 Hz), 1 medio (1 kHz), 2 agudo (5 kHz); -12..12 dB */
void pk_revsize(float v);                    /* tamanho da sala do reverb, 0..1 (0,5 = o padrao) */
void pk_load(int pct);                       /* a carga do processador (plat_cpu_pct), para segurar as notas antes do limite */
/* dados por tipo */
typedef struct { int16_t note, n; int32_t first, atk, alen; float scale, k0, sc[2]; } pk_zone;
typedef struct { float w, s, re[3], im[3]; uint32_t bus; } pk_mode;
typedef struct { uint32_t nzone, nmode, natk, rsv; } pkb_piano;      /* depois: zonas, modos, ataques (ADPCM) */
/* T_FM: 156 bytes, uma voz de DX7 no formato de edicao (VCED, 155 bytes) */
/* T_RHODES: o piano eletrico do Frodhes. type 0 STAGE 77, 1 SUITCASE, 2 EARLY FELT, 3 BELL DYNO; botoes 0..127, 64 = neutro */
typedef struct { uint8_t type, bark, bell, tone, ham, decay, rel, rsv[9]; } pkb_rhodes;
typedef struct { float attack, release, detune, cutoff; } pkb_strings;
typedef struct { uint8_t bars[9], perc, rsv[2]; float click, drive; } pkb_organ;   /* perc: 0 nao, 2 ou 3 (harmonico) */
typedef struct { uint32_t nzone; float attack, release, velsens, damp, floor; uint32_t rsv[2]; } pkb_samp;   /* floor: onde o decaimento para */   /* depois: zonas, ADPCM */
/* T_SYNTH: 52 bytes, um timbre do FMini-1 (gpl/fmini.c diz o que e cada byte) */
typedef struct {
    uint8_t root, hi, fmt, rsv;              /* nota da gravacao; a zona vale ate a nota hi */
    uint32_t off, len, loop;                 /* a partir do pkb_samp; em amostras; loop 0xFFFFFFFF: sem */
    float rate, gain, decay, hold;           /* Hz da gravacao; decaimento em nepers/s depois de hold segundos */
} pkb_szone;
/* T_SPAD: um sample que o pad toca por cima do som das teclas (sub, clap, rise...); depois do cabecalho, o som, mono.
 * modo: 0 toca ate o fim, 1 enquanto segura, 2 ate o fim ou ate bater de novo, 3 repete ate bater de novo; vol e rev: 0..100;
 * rtipo: 0 a sala do teclado (K5), 1 o reverb gigante (ambi.c); forca: quanto a batida mexe no volume, 0..100;
 * fmt: 0 ADPCM de 4 bits, 1 16 bits, 2 8 bits por bloco (como pkb_szone).
 * baixo: o sample do pad de baixo vai junto, no mesmo lugar: onde esta o pkb_spad dele, a partir deste (0: nao tem, e o pad de
 * baixo para o de cima). O nome dele fica em pkb_slot.sub e a cor em rsv[0] do pkb_spad dele. So o de baixo: len 0 no de cima.
 * rsv[1] do de cima: uma marca do conteudo do de baixo (o site mudou o som, os ajustes do teclado voltam) */
typedef struct {
    uint8_t modo, fmt, vol, rev, rtipo, forca, rsv[2];
    uint32_t len;
    float rate, gain;
    uint32_t baixo;
} pkb_spad;
/* Com pkb_samp.rsv[0] = 48, cada zona tem mais 16 bytes: nota mais grave, vibrato (centesimos, Hz x 10, atraso x 20 ms),
 * corte do filtro (centesimos, 0 = sem), quanto o envelope abre (centesimos, com sinal), ataque e queda do envelope
 * ((timecents + 12000) / 100), sustentacao (%), ressonancia (dB), 4 de reserva. Zonas com a mesma faixa tocam juntas (camadas). */

/* O timbre que toca do pendrive (sim/compila.py --pendrive, so no SMK-37; pent.c). O arquivo ".s37", em blocos de 512
 * bytes: no bloco 0, "S37P", versao (1; 2 se ha fmt 4 ou 5), nzone (u16), camadas (u8: quantas gravacoes uma nota usa, 1 ou 2), reserva (u8),
 * o bloco onde a tabela comeca (u32), quantos blocos o arquivo tem (u32), pkb_slot (48 bytes, no byte 16); no bloco da
 * tabela, um pkb_samp com rsv[0] = 48 e as suas zonas, em que fmt = 3, 4 ou 5, off = o bloco da gravacao no arquivo, 44 e 45 = a
 * faixa de forca (0..127). As gravacoes sao mono e cada bloco e lido sozinho. fmt 3: CSP1 da fm1-base (cdd.h), 896 amostras
 * por bloco, 4 bits por amostra. fmt 4 (8 bits, 480 por bloco) e 5 (6 bits, 640 por bloco), para o que chia em 4: grupos de
 * 32 amostras, cada um com 1 byte (bits 0 a 5 o passo, 6 e 7 a previsao) e os codigos (em 6 bits, 4 codigos em 3 bytes, o
 * primeiro nos bits de baixo). So o comeco de cada gravacao fica na memoria; o resto e lido enquanto toca. */
#if (defined(STAGE_PENT) || defined(PLAT_HOST)) && defined(BOARD_SMK37) && BOARD_SMK37
#define TEM_PENT 1
#define PP_BL(fmt) ((fmt) == 4 ? 480u : (fmt) == 5 ? 640u : 896u)   /* amostras em um bloco de 512 bytes */
#define PP_N 12                              /* quantas gravacoes tocam ao mesmo tempo */
typedef struct {
    pkb_slot slot;
    const pkb_samp *som;                     /* a tabela, na memoria */
    const uint8_t *const *ini;               /* o comeco de cada zona: nini blocos */
    uint8_t *anel[PP_N];                     /* cada leitura tem o seu anel, de nanel blocos */
    uint16_t nini, nanel, camadas;
} pk_pent;
void pk_pen_poe(const pk_pent *t, int lugar);        /* no audio. lugar -1: tira */
int pk_pen_vivas(void);                      /* quantas leituras ainda tocam */
void pk_pen_novo(void);                      /* chegou um pendrive: o limite que o de antes baixou volta ao cheio */
int pk_pen_pede(uint32_t *bloco, uint8_t **para);    /* laco principal: a leitura mais urgente; devolve quantos blocos (0: nada a ler) */
void pk_pen_chegou(void);                    /* os blocos pedidos ja estao la */
uint32_t pk_pen_faltas(void);                /* quantas vezes uma nota ficou sem dados (o pendrive nao acompanhou) */
#else
#define TEM_PENT 0
#endif

void pk_init(void);
int pk_bank(const void *bank);               /* 0: aceito */
const void *pk_dados(int i);                 /* os dados do timbre (so com pk_slot(i)) */
const pkb_slot *pk_slot(int i);              /* 0: vazio */
/* nos samples, o lugar vai de 8 a 23: 8 a 15 os pads de cima do banco 2, 16 a 23 os de baixo */
const pkb_slot *pk_pad(int i);               /* onde esta o sample do lugar i (0: nao e um sample) */
const char *pk_padnome(int i);               /* so com pk_pad(i) */
int pk_padcor(int i);
void pk_pad_on(int s, int vel);              /* a batida; no audio */
void pk_pad_up(int s);                       /* o pad subiu (so importa no modo 1) */
void pk_pad_off(int s);                      /* para, em 40 ms; o reverb continua */
uint32_t pk_pads_on(void);                   /* quais estao tocando, bit = lugar */
int pk_padval(int s, int i);                 /* 0 o volume, 1 o reverb: o do teclado (pk_x) ou, se ninguem mexeu, o do site */
/* as partes: 0 o timbre e 1 o layer das teclas daqui; 2 e 3, os do teclado USB, quando os dois estao separados */
#ifndef PK_NP                                /* (compila.py pede 4 no SMK-37 com a porta USB para pendrive e teclado) */
#ifdef PLAT_HOST
#define PK_NP 4
#else
#define PK_NP 2
#endif
#endif
void pk_part(int part, int slot);            /* S_OFF: desligada */
void pk_part_oct(int part, int semis);
void pk_level(int part, float g);
extern void (*pk_junto)(float *l, float *r, uint32_t n);
void pk_tone(int slot, float v);             /* 0..1, 0.5 = neutro */
#define PK_NX 12                             /* os parametros da tela FX por timbre: 0 = o do timbre, senao valor + 1 (palco.c diz quais) */
#define PK_XFX 11                            /* o ultimo: o tipo do efeito */
void pk_x(const uint8_t *x);                 /* onde eles estao: NSLOT x PK_NX bytes (0: ninguem mexe) */
int pk_xval(int slot, int i);                /* o valor de agora */
int pk_xmax(int slot, int i);
int pk_xfx_pode(int slot, int fx);           /* o timbre aceita esse efeito? */
int pk_fxde(int slot);                       /* o efeito que vale */
void pk_fx(int slot, float v);               /* 0..1: coro, tremolo, leslie, abertura */
void pk_reverb(float v);                 /* as duas partes juntas */
void pk_reverb2(int part, float v);
void pk_release(float v);                /* o release de todos os timbres juntos (0,25 = natural) */
void pk_rel(int slot, float v);          /* quanto o timbre demora para apagar ao soltar a tecla: 0,25 = o natural, 0 = 4x mais
                                          * curto, 1 = 64x mais longo (piano, DX, amostras, cordas, synth e Rhodes; o orgao nao) */
void pk_atk(int slot, float v);          /* o ataque: 0 = o do timbre, 1 = entra em 3 s (nao vale para o orgao nem o Rhodes) */
void pk_leslie(int fast);
void pk_mod(float v);
void pk_bend(float semis);
void pk_note_on(int note, int vel);
void pk_note_off(int note);
/* dois teclados (de e k: 0 as teclas daqui, 1 o teclado USB). Separados, e com timbre na parte 2, cada um toca as suas partes */
void pk_separa(int on);
int pk_separado(void);
void pk_toca(int de, int note, int vel);
void pk_solta(int de, int note);
void pk_solta_tudo(int de);
void pk_sustain2(int k, int on);             /* o pedal e as rodas de um teclado so */
void pk_mod2(int k, float v);
void pk_bend2(int k, float semis);
void pk_sustain(int on);
void pk_all_off(void);
void pk_panic(void);
void pk_shed(void);
int pk_voices(void);
float pk_meter(int part);
void pk_render(float *l, float *r);          /* PK_BLK quadros */
