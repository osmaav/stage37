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
#define APP_VERSION "1.3.0 BETA 7"
#endif
#define APP_BLOCK 256u
#define APP_CANVAS_PX (240u * 92u)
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

#if defined(PLAT_HOST) || (defined(BOARD_SMK37) && BOARD_SMK37)
enum { OBJ_SETTINGS, OBJ_PANEL, OBJ_PADS_PEN, OBJ_NOBJ };   /* OBJ_PADS_PEN: o timbre do pendrive de cada pad (pen_som.h) */
#else
enum { OBJ_SETTINGS, OBJ_PANEL, OBJ_NOBJ };
#endif
#define APP_STORE_MAP {0xFC000u, 0xDC000u}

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
