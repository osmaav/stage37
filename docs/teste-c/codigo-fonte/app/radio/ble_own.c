/* SPDX-License-Identifier: GPL-3.0-only
 * Stage 37: Bluetooth MIDI no modo controlador.
 *
 * Unidade de compilacao separada, com a pilha Bluetooth propria da fm1-base (Optimist, bt/; sem biblioteca da
 * JieLi) na versao que o SMKSYNTH usa no SMK-37 (fm1-base 1842e0b, felucca-bsp bf64799). O jeito de ligar o radio
 * (tensoes antes da calibracao, desligar ao sair do modo controlador) segue o smk_radio_native.h do SMKSYNTH
 * (Marcus Padrini, GPL-3.0-only). O resto do firmware nao ve nada disto: so as funcoes stage_ble_* la embaixo.
 *
 * O radio so liga no modo controlador, quando o som dos timbres esta parado: a pilha roda em duas interrupcoes
 * proprias e disputa o processador e a RAM com o motor de som.
 *
 * No FM-1 (STAGE_MODULO) e o contrario: ele e o modulo de som e recebe as notas. Um celular ou computador se conecta nele,
 * ou ele procura um teclado com Bluetooth MIDI e se conecta (um dos dois por vez). O som fica mudo no primeiro segundo
 * do radio (stage_ble_mudo): a calibracao puxa corrente e o que se le da flash nessa hora pode vir errado (radio.c). */
#define STAGE_MODULO 1                           /* recebe notas e procura teclados: o FM-1 sempre, o SMK-37 no modo dos timbres */
#define FM1B_BLE 1
#define FM1B_BLE_OWN 1
#define FM1B_WIFI 0
#define SHIM_WIFI 0
#define BLE_DIAG 0
#if !(defined(BOARD_SMK37) && BOARD_SMK37)
#define FM1B_BLE_CENTRAL 1
#ifndef BLE_CENTRAL
#define BLE_CENTRAL 1                            /* com pareamento (ha teclado que so fala depois de parear); 3: sem */
#endif
#define BLE_DEVICE_NAME "Stage 37 FM-1"
#else
#define PLAT_SMK37 1
#define FM1B_BLE_CENTRAL 1                       /* nos timbres, um teclado sem fio (app.c) */
#ifndef BLE_CENTRAL
#define BLE_CENTRAL 1
#endif
#define BLE_DEVICE_NAME "Stage 37"
#endif
#define BLE_NAME_HEX 0
/* a marca que o firmware de fabrica do SMK-37 e do FM-1 poe no anuncio (dados do fabricante, 0xFF: "sinco"), lida no
 * V016 do Pro e do Elite no emulador. A chave USB do adaptador MS1 da M-VAVE se conecta sozinha aos aparelhos da marca
 * e ignora os outros: sem isto ela nao via o Stage 37 */
#define BLE_ADV_EXTRA {6, 0xFF, 's', 'i', 'n', 'c', 'o'}
/* cada mensagem com o seu byte de status: sem isto a pilha omite o repetido quando varias vao no mesmo pacote (um acorde).
 * O padrao permite, mas o Android entrega os bytes como chegam e ha aplicativo que nao entende e embaralha as notas */
#define BLE_MIDI_RUNNING_STATUS 0
/* nomes que a nossa base (unity.c: radio_none.c, ble_none.c, fm1_irq.h) tambem define: aqui dentro eles ganham outro
 * nome, para cada lado ficar com o seu. O registro de falhas (fm1_crash) daqui fica so para o diagnostico da pilha */
#define plat_ble_state sb_plat_ble_state
#define plat_ble_connected sb_plat_ble_connected
#define plat_ble_linked sb_plat_ble_linked
#define plat_ble_start sb_plat_ble_start
#define plat_ble_scan sb_plat_ble_scan
#define plat_ble_found sb_plat_ble_found
#define plat_ble_connect sb_plat_ble_connect
#define plat_ble_disconnect sb_plat_ble_disconnect
#define plat_ble_device sb_plat_ble_device
#define plat_ble_enable sb_plat_ble_enable
#define plat_log sb_plat_log
#define plat_ble_log_line sb_plat_ble_log_line
#define plat_ble_log_total sb_plat_ble_log_total
#define fm1_crash sb_fm1_crash
#define fm1_crash_ctx sb_fm1_crash_ctx
#define fm1_fault_c sb_fm1_fault_c
#include <stdint.h>
#include "plat.h"
#include "fm1_time.h"
#include "fm1_sys.h"
#include "fm1_irq.h"
#include "fm1_guard.h"
#define FL_UID 1
#include "fm1_flash.h"
#include "fm1_clock.h"
#include "smk_radio_power.h"

/* o que a pilha pede da plataforma e a nossa base ja tem com outro nome, ou nao precisa */
#define fm1_ms (plat_ms())                       /* o relogio da base (na unity.c ele e static) */
#define RING_PUBLISH() __asm__ volatile("" ::: "memory")
/* o endereco e o pareamento ficam guardados no teclado (app_ble_load e app_ble_save, depois da pilha): a pilha sorteia o
 * endereco uma vez so, e o celular e o computador veem sempre o mesmo aparelho. Antes nada era guardado (como no SMKSYNTH) e
 * cada ligada era um aparelho novo: a lista do celular enchia de "Stage 37" fora do ar e nenhum aplicativo reconhecia o teclado */
#define APP_BLE_STORE
#define SB_OBJ_BLE 3u                            /* o objeto da memoria: OBJ_BLE (app.h, que confere o numero) */
const uint8_t *plat_chip_uid(void) { return 0; }

#if STAGE_MODULO
static void ota_wire_send(const uint8_t *b, uint32_t n) { (void)b, (void)n; }   /* (o controle remoto por USB da fm1-base: sem uso) */
#endif
#include "radio.c"

int pk_voices(void);                             /* (dsp/palco.h) */
int app_ble_load(struct plat_ble_rec *r)         /* ao ligar o radio: 1 = havia um endereco guardado */
{
    return plat_store_load(SB_OBJ_BLE, r, sizeof *r) == (int)sizeof *r;
}
int app_ble_save(const struct plat_ble_rec *r)   /* laco principal (bt_own.c): o endereco novo, ou um pareamento */
{
    if (pk_voices()) {                           /* gravar para o som por um instante: fica para quando o teclado calar */
        own_dirty = 1;
        return 0;
    }
    return plat_store_save(SB_OBJ_BLE, r, sizeof *r);
}

#if STAGE_MODULO
/* o que chega: a pilha (interrupcao de prioridade 2) poe em own_in; o audio (3) le direto dali, a cada 64 amostras, sem
 * esperar a tela. ble_poll, no laco principal, tambem esvazia own_in: enquanto ele roda (sb_no_poll) o audio nao toca
 * nela, e o que ele tirou passa por sb_in, lida primeiro (a ordem das notas se mantem) */
#define SB_IN 128u
static uint32_t sb_in[SB_IN];
static volatile uint32_t sb_iw, sb_ir;
static volatile uint8_t sb_no_poll, sb_mudo;
#endif
static uint8_t sb_ativo, sb_trilhos, sb_tentou;   /* sb_tentou: as tensoes ja foram pedidas uma vez */

/* as tensoes do radio, na ordem do firmware de fabrica (antes da primeira calibracao). O relogio do chip tem de ser o de
 * fabrica (360 MHz). No FM-1 a partida o acerta (o V16 da M-VAVE entrega 320 MHz: fm1_clock.h); aqui ele so e conferido, nao trocado com
 * o teclado ligado (os divisores da UART e da tela vem dele). Fora disso o radio fica desligado */
static void sb_energia(void)
{
    uint32_t s = plat_lock();
    sb_tentou = 1;
    for (unsigned i = 0; i < 3; i++) {
        fm1_vdc14_raise(7);
        fm1_sysvdd_raise(15);
        if (fm1_vdc14() == 7 && fm1_sysvdd() == 15)
            break;
    }
    fm1_power_stock();
    sb_trilhos = fm1_vdc14() == 7 && fm1_sysvdd() == 15 && fm1_clock_is_stock();
#ifdef STAGE_TESTE_RADIO
    sb_trilhos = 1;                          /* so no emulador, que nao imita as tensoes (compila.py --radio-emu) */
#endif
    plat_unlock(s);
}

/* liga (1) ou desliga (0) o Bluetooth; liga so se as tensoes subiram. Devolve se ficou ligado. */
int stage_ble_liga(int on)
{
    if (on && !sb_ativo) {
#if STAGE_MODULO
        if (ble_state == BLE_OFF && !(sb_tentou && !sb_trilhos))
            sb_mudo = 1;                         /* o radio vai calibrar */
        RING_PUBLISH();
#endif
        if (!sb_tentou)
            sb_energia();
        if (!sb_trilhos) {
#if STAGE_MODULO
            sb_mudo = 0;
#endif
            return 0;
        }
        plat_ble_enable(1);
        plat_ble_start();
        sb_ativo = 1;
    } else if (!on && sb_ativo) {
        plat_ble_enable(0);
        ble_poll();
        radio_clean_exit();
        sb_ativo = 0;
#if STAGE_MODULO
        RING_PUBLISH();
        oi_r = oi_w, sb_ir = sb_iw;              /* nada velho para a proxima vez (com sb_ativo em 0 o audio nao le) */
        sb_mudo = 0;
#endif
    }
    return sb_ativo;
}

/* a fila: quem manda (o laco principal ou o audio) poe a mensagem aqui; o laco principal entrega a pilha */
#define SB_N 128u
static uint32_t sb_q[SB_N];
static volatile uint32_t sb_w, sb_r;

/* laco principal: as tarefas da pilha e a fila; o que chega pelo Bluetooth e descartado (o controlador so manda) */
void stage_ble_poll(void)
{
    if (!sb_ativo) {
        sb_r = sb_w;
        return;
    }
    uint32_t p, de;
#if STAGE_MODULO
    sb_no_poll = 1;
    RING_PUBLISH();
    ble_poll();
    while (sb_iw - sb_ir < SB_IN && ble_midi_in(&p, &de)) {
        sb_in[sb_iw % SB_IN] = p;
        RING_PUBLISH();
        sb_iw = sb_iw + 1u;
    }
    RING_PUBLISH();
    sb_no_poll = 0;
    if (sb_mudo && !radio_quiet)
        sb_mudo = 0;
#else
    ble_poll();
    for (unsigned i = 0; i < 16 && ble_midi_in(&p, &de); i++) {
    }
#endif
    if (!plat_ble_connected()) {
        sb_r = sb_w;
        return;
    }
    while (sb_r != sb_w && ble_midi_out_room(TO_BLE_HOST)) {
        uint32_t f = plat_lock();
        ble_midi_tap(sb_q[sb_r % SB_N], TO_BLE_HOST);
        sb_r = sb_r + 1u;
        plat_unlock(f);
    }
}

/* 0 desligado, 1 ligado esperando conexao, 2 conectado, 3 o radio nao pode ligar (tensao ou relogio) */
int stage_ble_estado(void) { return !sb_ativo ? (sb_tentou && !sb_trilhos ? 3 : 0) : plat_ble_connected() ? 2 : 1; }

/* uma mensagem de canal (3 bytes; Program Change e Channel Pressure com o segundo = 0) para o computador ou tablet
 * conectado. Pode ser chamada do audio. 0 se o Bluetooth estiver desligado ou a fila cheia (a mensagem se perde) */
int stage_ble_envia(uint32_t st, uint32_t d1, uint32_t d2)
{
    if (!sb_ativo)
        return 0;
    uint32_t f = plat_lock(), ok = sb_w - sb_r < SB_N;
    if (ok) {
        sb_q[sb_w % SB_N] = (st >> 4) | st << 8 | (d1 & 127u) << 16 | (d2 & 127u) << 24;
        RING_PUBLISH();
        sb_w = sb_w + 1u;
    }
    plat_unlock(f);
    return (int)ok;
}

#if STAGE_MODULO
/* a proxima mensagem que chegou (do audio), no formato do USB; 0: nenhuma */
int stage_ble_recebe(uint32_t *pkt)
{
    if (!sb_ativo)
        return 0;
    if (sb_ir != sb_iw) {
        *pkt = sb_in[sb_ir % SB_IN];
        RING_PUBLISH();
        sb_ir = sb_ir + 1u;
        return 1;
    }
    if (sb_no_poll || oi_r == oi_w)
        return 0;
    *pkt = own_in[oi_r % IQ].pkt & ~0xF0u;
    RING_PUBLISH();
    oi_r = oi_r + 1u;
    return 1;
}
int stage_ble_mudo(void) { return sb_mudo; }

/* o teclado sem fio (o FM-1 procura e se conecta); tudo do laco principal */
void stage_ble_procura(int on) { plat_ble_scan(on); }
int stage_ble_achado(int i, char *nome) { return plat_ble_found(i, nome, 0); }   /* nome: 21 bytes */
int stage_ble_conecta(int i) { return plat_ble_connect(i); }                     /* 0: tentando */
void stage_ble_solta(void) { plat_ble_disconnect(); }
int stage_ble_aparelho(void) { return sb_ativo ? plat_ble_device() : 0; }        /* 0 nada, 1 procurando, 2 e 3 conectando, 4 pronto */
int stage_ble_codigo(void) { return sb_ativo ? plat_ble_passkey() : -1; }        /* o codigo que o teclado pede (-1: nenhum) */
#endif
