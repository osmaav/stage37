/* SPDX-License-Identifier: MPL-2.0
 * Copyright (C) 2026 Charles Vestal
 * Copyright (C) 2026 Leo Kuroshita (@kurogedelic), Hügelton Instruments */
/* MIDI IN on the TRS jack (ported from Felucca 1.0's midi_uart.c): PH8 -> input channel 1 -> UART1
 * RX, 31250 baud, RX DMA into a 128-byte ring, polled from the TIMER5 ISR outside the render, the
 * same context as usb_poll. Channel messages and Clock / Start / Continue / Stop go into midi_in_q
 * beside USB's, as USB-MIDI packets (CIN = status >> 4) on cable 1, which tells them apart from USB's
 * (plat_midi_in's port); other system messages and SysEx are ignored (no SysEx -> UBOOT from the jack). */
#include "fm1_uart.h"           /* registers (felucca-bsp chip/; the host test adds it to its include path) */

#define UM_RING 128u
static volatile uint8_t um_ring[UM_RING] __attribute__((aligned(16)));
static struct {
    uint32_t rd, idle;
    uint32_t bytes, drops, msgs;
    uint8_t st, need, got, d0, sysex;
} um;

static int um_put(uint32_t pkt)                    /* into midi_in_q (usb.c): 0 = full */
{
    if (mi_w - mi_r >= MQ)
        return 0;
    midi_in_q[mi_w % MQ] = pkt | 0x10u;           /* cable 1: from the jack */
    RING_PUBLISH();
    mi_w++;
    return 1;
}

static void uart_midi_init(void)                   /* before TIMER5 starts: PORTH read-modify-write */
{
    uint32_t i;
    for (i = 0; i < UM_RING; i++)
        um_ring[i] = 0xFFu;
    fm1_uart1_midi_init(um_ring, UM_RING);
}

static uint32_t um_len(uint32_t s) { return (s & 0xE0u) == 0xC0u ? 1u : 2u; }   /* Cx Dx: 1, else 2 */

static void um_byte(uint32_t b)
{
    if (b >= 0xF8u) {                              /* real time: any time, keeps running status */
        if (b == 0xF8u || b == 0xFAu || b == 0xFBu || b == 0xFCu) {
            if (um_put(0xFu | b << 8))
                um.msgs++;
            else
                um.drops++;
        }
        return;
    }
    if (b & 0x80u) {
        um.sysex = b == 0xF0u;
        um.st = b < 0xF0u ? (uint8_t)b : 0;        /* system common / SysEx end running status */
        um.need = (uint8_t)um_len(b);
        um.got = 0;
        return;
    }
    if (um.sysex || !um.st)
        return;
    if (um.need == 2u && !um.got) {
        um.d0 = (uint8_t)b;
        um.got = 1;
        return;
    }
    {
        uint32_t d1 = um.need == 2u ? um.d0 : b, d2 = um.need == 2u ? b : 0u;
        um.got = 0;
        if (um_put((um.st >> 4) | (uint32_t)um.st << 8 | d1 << 16 | d2 << 24))
            um.msgs++;
        else
            um.drops++;
    }
}

/* Stage 37: the reader does not trust the DMA's byte count. A count one short, once, left it behind the DMA for good:
 * every message came out only with the next one, until a restart. Each slot read becomes 0xFF (System Reset, which no
 * keyboard sends while playing), so what is new shows by itself; when the next slot is empty the whole ring is looked
 * over, and the reader goes to where the bytes are. */
static __attribute__((minsize)) void uart_midi_take(uint32_t n)   /* n: the DMA's count, only a hint (0: look one poll in 16, 8 ms) */
{
    uint32_t i, k, holes = 0;
    if (!n && um_ring[um.rd] == 0xFFu && (++um.idle & 15u))
        return;
    for (i = 0; i < UM_RING; i++)
        holes += um_ring[i] == 0xFFu;              /* the empty slots */
    if (holes == UM_RING)
        return;
    if (!holes) {                                  /* the DMA lapped us (a flash erase): the order is lost */
        uint32_t ch = um.st & 15u;
        for (i = 0; i < UM_RING; i++)
            um_ring[i] = 0xFFu;
        um.drops += UM_RING;
        um.st = um.got = um.sysex = 0;
        um_put(0xBu | (0xB0u | ch) << 8 | 123u << 16);   /* a note off may be among them: all notes off */
        return;
    }
    /* out of place: back over the bytes to their first (there is a hole), or on to where they are */
    for (k = 0; k < UM_RING && um_ring[(um.rd - 1u) & (UM_RING - 1u)] != 0xFFu; k++)
        um.rd = (um.rd - 1u) & (UM_RING - 1u), um.got = 0;
    for (k = 0; k < UM_RING && um_ring[um.rd] == 0xFFu; k++)
        um.rd = (um.rd + 1u) & (UM_RING - 1u), um.got = 0;
    for (k = 0; k < UM_RING && um_ring[um.rd] != 0xFFu; k++) {
        uint32_t b = um_ring[um.rd];
        um_ring[um.rd] = 0xFFu;
        um.rd = (um.rd + 1u) & (UM_RING - 1u);
        um_byte(b);
        um.bytes++;
    }
}

static void uart_midi_poll(void) { uart_midi_take(fm1_uart1_rx_take()); }   /* TIMER5, outside the render */
