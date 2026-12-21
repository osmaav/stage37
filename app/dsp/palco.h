/* SPDX-License-Identifier: GPL-3.0-only */
/* Motor de som: um banco de oito timbres (um por pad) e duas partes (principal e camada).
 * Tudo em float, 44,1 kHz, blocos de 32. O banco e um bloco de bytes montado pelo site (tools/banco.js). */
#pragma once
#include <stdint.h>
enum { T_PIANO, T_FM, T_RHODES, T_STRINGS, T_ORGAN, T_SAMPLE, T_SYNTH, NTYPE };
enum { FX_NONE, FX_CHORUS, FX_TREMOLO, FX_LESLIE, FX_WIDTH, FX_AMBI, FX_SHIMMER };   /* AMBI: reverb gigante; SHIMMER: com a oitava */
#define NSLOT 8
#define S_OFF 255
#define PK_BLK 32
#define PKB_MAGIC 0x31424C50u                /* "PLB1" */
#define PKB_LANG_PT 0x5054u                  /* "PT" nos bits 16..31 de version */
#define PKB_LANG_EN 0x454Eu                  /* "EN" nos bits 16..31 de version */
typedef struct {
    char name[12], sub[24];                  /* nome em maiusculas ASCII; descricao em Latin-1 */
    uint8_t type, icon, fx, cor;             /* type 255: pad vazio; cor: a luz do pad (0 verde ... 8, PK_CORES em app.c) */
    uint32_t off, len;                       /* os dados do timbre, a partir do comeco do banco */
} pkb_slot;
typedef struct {
    uint32_t magic, size, version, ctl;      /* version: bits 0..15 = formato 1, bits 16..31 = idioma; ctl: onde esta o mapa do controlador (0: nao tem) */
    pkb_slot slot[NSLOT];
} pkb_head;
/* O mapa do modo controlador (172 bytes): "PKC3"; 8 botoes giratorios (CC, canal); 4 faders (CC, canal);
 * 16 pads (modo, numero, canal, cor), na ordem do aparelho: 0..7 em cima, 8..15 embaixo; e, a partir do byte 92,
 * 16 x (MSB, LSB, reserva, reserva) do Program Change: 0..127, 255 = nao manda; e, a partir do byte 156, o padrao de
 * fabrica de cada um dos 8 timbres: (cutoff, reverb), 0..100, 255 = o de sempre (50 e 30).
 * modo: 0 nota, 1 CC enquanto aperta, 2 CC liga/desliga, 3 Program Change (numero = o programa). Canal 0..15. */
#define PKC_MAGIC 0x33434B50u
#define PKC_SIZE 172u
const uint8_t *pk_ctlmap(void);
const void *pk_bank_ext(void);               /* o banco colado depois do firmware pelo site (0: nao e dessas compilacoes) */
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
/* Com pkb_samp.rsv[0] = 48, cada zona tem mais 16 bytes: nota mais grave, vibrato (centesimos, Hz x 10, atraso x 20 ms),
 * corte do filtro (centesimos, 0 = sem), quanto o envelope abre (centesimos, com sinal), ataque e queda do envelope
 * ((timecents + 12000) / 100), sustentacao (%), ressonancia (dB), 4 de reserva. Zonas com a mesma faixa tocam juntas (camadas). */

void pk_init(void);
int pk_bank(const void *bank);               /* 0: aceito */
const pkb_slot *pk_slot(int i);              /* 0: vazio */
void pk_part(int part, int slot);            /* parte 0 principal, 1 camada (S_OFF: desligada) */
void pk_part_oct(int part, int semis);
void pk_level(int part, float g);
void pk_tone(int slot, float v);             /* 0..1, 0.5 = neutro */
void pk_fx(int slot, float v);               /* 0..1: coro, tremolo, leslie, abertura */
void pk_reverb(float v);                 /* as duas partes juntas */
void pk_reverb2(int part, float v);
void pk_release(float v);                /* quanto o piano demora para apagar ao soltar a tecla (0,25 = natural) */      /* 0: principal, 1: layer */
void pk_leslie(int fast);
void pk_mod(float v);
void pk_bend(float semis);
void pk_note_on(int note, int vel);
void pk_note_off(int note);
void pk_sustain(int on);
void pk_all_off(void);
void pk_panic(void);
void pk_shed(void);
int pk_voices(void);
float pk_meter(int part);
void pk_render(float *l, float *r);          /* PK_BLK quadros */
