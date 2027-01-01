/* SPDX-License-Identifier: MPL-2.0 */
#pragma once
#include <stdint.h>
#include "plat.h"

#define APP_NAME "STAGE 37"
#if defined(STAGE_BLE) && !(defined(BOARD_SMK37) && BOARD_SMK37)
#define APP_BIG_FONT FONT_S                  /* FM-1 com Bluetooth: uma letra so nas telas de emergencia, para caberem os timbres (compila.py) */
#else
#define APP_BIG_FONT FONT_M                  /* a letra grande de sistema (20 KB) so servia a tela de abertura */
#endif
#define APP_SPLASH_RGB RGB(46, 230, 112)
#define APP_TAGLINE "8 timbres, layer, controlador"
#define APP_PALETTE 0u
#define APP_SPLASH                       /* a tela de abertura e nossa (app_splash, app.c) */
void app_splash(void);
#ifndef APP_VERSION
#define APP_VERSION "1.4.0 TESTE C"
#endif
#define APP_BLOCK 256u
/* o som do teclado que vai pelo cabo USB (gravar no computador ou no celular): um bloco a mais de reserva. A base poe cada bloco
 * na fila do USB so quando ele fica pronto, e a reserva de fabrica (2,9 ms) so aguenta um bloco que leva ate uns 40 % do tempo:
 * com layer, pedal e muitas notas o do Stage 37 passa disso, a fila secava e a gravacao estalava (a saida do teclado nao). Custa
 * 5,8 ms a mais de atraso so nesse som do cabo. A fila vai para a area dos buffers grandes (.pool): a RAM comum esta no limite */
#define FELUCCA_UAC_DEEP 1
#define FELUCCA_UAC_RING_ATTR __attribute__((section(".pool")))
#define APP_CANVAS_PX (240u * 92u)
#if defined(BOARD_SMK37) && BOARD_SMK37     /* (o FM-1 fica como estava: nao foi testado em aparelho e nao tem os bytes) */
#define APP_RESERVE                      /* um bloco de som pronto na frente: um pico de trabalho nao vira estalo (main_fm1.c) */
#endif
#define APP_OVERLOAD                     /* o audio passou de 90 % do tempo: solta a nota mais fraca */
void app_overload(void);
#if !defined(PLAT_HOST) && BOARD_SMK37
#define APP_FAST                         /* 10 kHz, no temporizador: o proximo byte da saida MIDI OUT (app_fast, app.c) */
void app_fast(void);
#endif
#if defined(PLAT_HOST) || defined(STAGE_BLE) || defined(STAGE_PENDRIVE)
#define APP_LOOP                         /* o laco principal: Bluetooth e pendrive (app_loop, app.c; compila.py --ble, --pendrive) */
void app_loop(void);
#endif

/* OBJ_PADS_PEN: o timbre do pendrive de cada pad (pen_som.h); OBJ_BLE: o endereco e o pareamento do Bluetooth (radio/ble_own.c) */
enum { OBJ_SETTINGS, OBJ_PANEL, OBJ_PADS_PEN, OBJ_BLE, OBJ_NOBJ };
_Static_assert(OBJ_BLE == 3, "radio/ble_own.c: SB_OBJ_BLE");
#define APP_STORE_MAP {0xFC000u, 0xDC000u, 0xDE000u, 0xDA000u}   /* so no FM-1; no SMK-37 o lugar sai do numero (storage.c) */

void app_init(void);
void app_render(int32_t *lr, uint32_t n, uint32_t master_q12);
#if defined(BOARD_SMK37) && BOARD_SMK37
uint32_t app_usb_vol(void);              /* o som do computador (USB) no volume geral, K8: o MASTER da base aqui e o K5, a sala do reverb */
#define APP_UAC_GAIN(m) app_usb_vol()
#endif
void app_panic(void);
void app_ui_init(void);
void app_frame(void);
void app_input_only(void);
void app_say(const char *a, const char *b);
#ifdef PLAT_HOST
#define APP_HOST_EXPECT
#define APP_HOST_REBOOT
void app_host_reboot(void);
int app_expect(const char *what, int *got);
#endif
