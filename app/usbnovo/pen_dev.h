/* SPDX-License-Identifier: GPL-3.0-only */
/* Stage 37: o pendrive no aparelho (compila.py --pendrive). Incluido pelo app.c, que esta na mesma unidade da base
 * (unity.c), depois do usb.c novo (app/usbnovo, felucca-bsp 135fe4b com FELUCCA_USB_HOST_MSC): o pendrive e lido pelo
 * leitor da fm1-base (usbdisk.c, MPL-2.0) e o FatFs dela (so leitura), so no laco principal.
 *
 *   pen_liga(1)          a porta USB vira host (o computador deixa de ver o teclado) e procura um pendrive ou um
 *                        teclado MIDI (direto ou num hub; com os dois no hub, o pendrive). As notas dele chegam pelo
 *                        plat_midi_in, como as do computador
 *   pen_tarefa()         cada volta do laco principal: a troca de modo, achar o pendrive, montar os arquivos
 *   pen_estado()         PEN_* abaixo
 *   pen_dir_* / pen_arq_*  a pasta de cima e um arquivo aberto
 * O pendrive precisa de energia de fora: cabo OTG em Y com carregador, ou hub com fonte. */
#define SD_E_NOCARD -1
#define SD_E_INIT -2
#define SD_E_CARD -3
#define SD_E_TIMEOUT -4
#define SD_E_CRC -5
#define SD_E_READ -6
#define SD_E_WRITE -7
#define SD_E_RANGE -8
#define SD_E_STATE -9
#define SD_E_NOFS -10
#define SD_E_BUSY -11
#include "usbdisk.c"
#include "fatfs/ff.c"
#include "fatfs/ffunicode.c"

static FATFS pen_fs PLAT_POOL;                /* (a RAM pequena esta cheia) */
static DWORD pen_mapa[64] PLAT_POOL;         /* onde estao os pedacos do arquivo (FatFs, FF_USE_FASTSEEK): le sem passar pela FAT */
static FIL pen_f;
static DIR pen_d;
static uint8_t pen_on, pen_st, pen_aberto;
static uint32_t pen_sessao;

DSTATUS disk_status(BYTE pdrv) { return pdrv || ud_sectors() == 0 ? STA_NOINIT : 0; }
DSTATUS disk_initialize(BYTE pdrv) { return disk_status(pdrv); }
DRESULT disk_read(BYTE pdrv, BYTE *buf, LBA_t sector, UINT n)
{
    if (disk_status(pdrv))
        return RES_NOTRDY;
    return ud_read((uint32_t)sector, buf, n) ? RES_ERROR : RES_OK;
}
DRESULT disk_ioctl(BYTE pdrv, BYTE cmd, void *buf)
{
    if (disk_status(pdrv))
        return RES_NOTRDY;
    switch (cmd) {
    case CTRL_SYNC: return RES_OK;
    case GET_SECTOR_COUNT: *(LBA_t *)buf = ud_sectors(); return RES_OK;
    case GET_SECTOR_SIZE: *(WORD *)buf = 512; return RES_OK;
    case GET_BLOCK_SIZE: *(DWORD *)buf = 1; return RES_OK;
    }
    return RES_PARERR;
}

static void pen_solta(void)                  /* os arquivos e o pendrive soltos */
{
    if (pen_aberto)
        f_close(&pen_f), pen_aberto = 0;
    if (pen_st >= PEN_PRONTO)
        f_mount(0, "", 0);
    ud_card_stop();
}
static void pen_liga(int on)
{
    on = !!on;
    if (on == pen_on)
        return;
    if (!on)
        pen_solta();
    usb_host_prefer(UH_DEV_MSC);
    usb_host_switch((uint32_t)on);           /* host: o pendrive; device: o computador de novo */
    pen_on = (uint8_t)on;
    pen_st = on ? PEN_ESPERA : PEN_DESLIGADO;
    pen_sessao = 0;
}
static void pen_monta(void)
{
    int rc = ud_card_start();
    if (rc) {
        pen_st = rc == SD_E_NOCARD ? PEN_ESPERA : PEN_ERRO;
        return;
    }
    pen_st = f_mount(&pen_fs, "", 1) == FR_OK ? PEN_PRONTO : PEN_SEM_FAT;
}
static void pen_tarefa(void)
{
    usb_host_task(fm1_ms);                   /* sempre: a volta para o computador tambem e feita aqui */
    if (!pen_on)
        return;
    if (!usb_msc_ready()) {                  /* nenhum pendrive (ou foi tirado): um teclado MIDI, outra coisa ou nada */
        uint8_t st = usb_host_connected() ? PEN_TECLADO : uh.tried && !uh.hub_addr ? PEN_OUTRO : PEN_ESPERA;
        if (pen_st != st) {
            if (pen_aberto)
                f_close(&pen_f), pen_aberto = 0;
            if (pen_st >= PEN_PRONTO)
                f_mount(0, "", 0);
            pen_st = st;
        }
        pen_sessao = 0;
        return;
    }
    if (usb_msc_session() != pen_sessao) {   /* um pendrive novo (ou o mesmo, achado de novo) */
        pen_sessao = usb_msc_session();
        pen_st = PEN_LENDO;
        pen_monta();
    }
}
static int pen_estado(void) { return pen_st; }

/* a pasta de cima, um nome por vez (0: acabou). n: o tamanho do nome em nome (com o 0) */
static int pen_dir_abre(void) { return pen_st == PEN_PRONTO && f_opendir(&pen_d, "") == FR_OK; }
static int pen_dir_le(char *nome, uint32_t n, uint32_t *tam)
{
    FILINFO fi;
    for (;;) {
        if (f_readdir(&pen_d, &fi) != FR_OK || !fi.fname[0])
            return 0;
        if (fi.fattrib & (AM_DIR | AM_HID | AM_SYS))
            continue;
        uint32_t i = 0;
        while (fi.fname[i] && i + 1u < n)
            nome[i] = fi.fname[i], i++;
        nome[i] = 0;
        *tam = (uint32_t)fi.fsize;
        return 1;
    }
}
static void pen_dir_fecha(void) { f_closedir(&pen_d); }

static int pen_arq_abre(const char *nome)
{
    if (pen_aberto)
        f_close(&pen_f), pen_aberto = 0;
    if (pen_st != PEN_PRONTO || f_open(&pen_f, nome, FA_READ) != FR_OK)
        return 0;
    pen_aberto = 1;
    return 1;
}
static int pen_arq_mapa(void)                /* 0: o arquivo esta em pedacos demais (segue sem o mapa) */
{
    pen_mapa[0] = sizeof pen_mapa / sizeof pen_mapa[0];
    pen_f.cltbl = pen_mapa;
    if (f_lseek(&pen_f, CREATE_LINKMAP) == FR_OK)
        return 1;
    pen_f.cltbl = 0;
    return 0;
}
static int pen_arq_vai(uint32_t pos) { return pen_aberto && f_lseek(&pen_f, pos) == FR_OK; }
/* ate n bytes; devolve quantos (0: fim), -1 erro (o pendrive saiu) */
static int pen_arq_le(void *buf, uint32_t n)
{
    UINT got = 0;
    if (!pen_aberto)
        return -1;
    if (f_read(&pen_f, buf, n, &got) != FR_OK) {
        f_close(&pen_f), pen_aberto = 0;
        return -1;
    }
    return (int)got;
}
static void pen_arq_fecha(void)
{
    if (pen_aberto)
        f_close(&pen_f), pen_aberto = 0;
}
#ifdef STAGE_PEN_MEDE
/* a medicao da leitura (pen_tela.h): quantos blocos de 512 bytes o pendrive tem, e k blocos lidos direto de lba
 * (sem passar pelos arquivos); devolve os microssegundos que a leitura levou, ou -1 */
static uint32_t pen_blocos(void) { return ud_sectors(); }
static int32_t pen_bruto(uint32_t lba, void *buf, uint32_t k)
{
    uint32_t t = fm1_ticks();
    if (ud_read(lba, buf, k))
        return -1;
    return (int32_t)((uint32_t)(fm1_ticks() - t) / FM1_TICKS_PER_US);
}
#endif
