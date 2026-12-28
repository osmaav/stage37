/* SPDX-License-Identifier: GPL-3.0-only */
/* o motor do PALCO para o navegador (o site toca os timbres com o mesmo codigo do teclado) */
#include "palco.h"
#define EX(n) __attribute__((export_name(#n))) n
typedef unsigned long size_t;
void *memset(void *d, int c, size_t n) { unsigned char *p = d; while (n--) *p++ = (unsigned char)c; return d; }
void *memcpy(void *d, const void *s, size_t n) { unsigned char *p = d; const unsigned char *q = s; while (n--) *p++ = *q++; return d; }
void *memmove(void *d, const void *s, size_t n) { unsigned char *p = d; const unsigned char *q = s; if (p < q) while (n--) *p++ = *q++; else while (n--) p[n] = q[n]; return d; }
static unsigned char bk[3 << 20] __attribute__((aligned(8)));
static float out[2][128];
unsigned char *EX(w_bank)(void) { return bk; }
int EX(w_bank_max)(void) { return sizeof bk; }
void EX(w_init)(void) { pk_init(); }
int EX(w_load)(void) { return pk_bank(bk); }
float *EX(w_out)(int ch) { return out[ch]; }
void EX(w_render)(void) { int i; for (i = 0; i < 4; i++) pk_render(out[0] + 32 * i, out[1] + 32 * i); }
void EX(w_on)(int n, int v) { pk_note_on(n, v); }
void EX(w_off)(int n) { pk_note_off(n); }
void EX(w_part)(int p, int s) { pk_part(p, s); }
void EX(w_oct)(int p, int s) { pk_part_oct(p, s); }
void EX(w_level)(int p, float g) { pk_level(p, g); }
void EX(w_tone)(int s, float v) { pk_tone(s, v); }
void EX(w_fx)(int s, float v) { pk_fx(s, v); }
void EX(w_reverb)(float v) { pk_reverb(v); }
void EX(w_release)(float v) { pk_release(v); }
void EX(w_rel)(int s, float v) { pk_rel(s, v); }
void EX(w_atk)(int s, float v) { pk_atk(s, v); }
void EX(w_reverb2)(int p, float v) { pk_reverb2(p, v); }
void EX(w_leslie)(int f) { pk_leslie(f); }
void EX(w_eq)(int b, int db) { pk_eq(b, db); }
void EX(w_mod)(float v) { pk_mod(v); }
void EX(w_bend)(float s) { pk_bend(s); }
void EX(w_sus)(int on) { pk_sustain(on); }
void EX(w_alloff)(void) { pk_all_off(); }
int EX(w_voices)(void) { return pk_voices(); }
float EX(w_meter)(int p) { return pk_meter(p); }
void EX(w_pad)(int s, int v) { pk_pad_on(s, v); }
void EX(w_padup)(int s) { pk_pad_up(s); }
void EX(w_padoff)(int s) { pk_pad_off(s); }
unsigned EX(w_padson)(void) { return pk_pads_on(); }
