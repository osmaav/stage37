# USB host e leitor de pendrive

Cópias de outros projetos abertos, usadas só no firmware com pendrive (`sim/compila.py --pendrive`).

| Arquivos | Origem | Licença |
| --- | --- | --- |
| `usb.c`, `usb_host.c`, `usb_host_desc.h`, `fm1_usb.h`, `usb_ncm.h`, `uac_hc_fir.h` | felucca-bsp (https://github.com/hugelton/felucca-bsp), commit 135fe4b; única mudança: em `usb_host.c`, `usb_msc_rx` compara os tempos com sinal (o pendrive caía depois de alguns segundos). Autores e permissões em `NOTICE` | MPL-2.0 (`LICENSE`) |
| `usbdisk.c` | fm1-base (https://github.com/charlesvestal/fm1-base), commit 290bd39, sem mudanças | MPL-2.0 |
| `cdd.h` | fm1-base, `lib/cards/cdd.h` (o som em 4 bits dos timbres que tocam do pendrive), sem mudanças | MPL-2.0 |
| `fatfs/` | FatFs R0.16, de ChaN, na cópia da fm1-base (290bd39); única mudança: `ffconf.h` só leitura (`FF_FS_READONLY 1`, `FF_USE_EXPAND 0`) | Licença do FatFs (`fatfs/LICENSE.txt`) |
| `pen_dev.h` | Stage 37 | GPL-3.0-only |
