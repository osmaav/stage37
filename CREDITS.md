# Stage 37: de quem é cada parte

O Stage 37 (antes chamado PALCO) é software livre sob a GNU General Public License, versão 3 (`GPL-3.0-only`, texto em `LICENSE`).
Pode usar, estudar, mudar e repassar. Quem passar adiante um firmware feito a partir dele entrega junto o
código-fonte completo, sob a mesma licença.

| Parte | Origem | Licença |
| --- | --- | --- |
| Órgão: `app/dsp/gpl/eng_organ_*`, `eng_rotary*` | OrganVave, de Guilherme Ruppert, com o gerador de rodas e a caixa rotativa do setBfree (Fredrik Kilander, Robin Gareus, Will Panther e outros) | GPL-3.0 (setBfree: GPL-2.0 ou posterior) |
| Piano elétrico: `app/dsp/gpl/frodhes/` | Frodhes, de Leonardo Mirabal (`rhodes.c` e as tabelas; única mudança: um `#ifndef` que deixa de fora o piano de palheta) | GPL-3.0-only |
| Sintetizador: `app/dsp/gpl/fmini.c`, `eng_fmini_filter.h` e os 200 timbres (`fmini.js`) | FMini-1, de Guilherme Ruppert | GPL-3.0-only |
| Funções de base do sintetizador (seno, saturação, ruído) | Felucca-Engines, de Leo Kuroshita (Hügelton Instruments) | MIT |
| Ambiência e shimmer: `app/dsp/ambi.c` | Reverb do Clouds, de Émilie Gillet (Mutable Instruments), na versão Oliverb do Parasites, de Matthias Puech; portado para C | MIT |
| Plataforma do teclado: `base/` | fm1-base e felucca-bsp | MPL-2.0 |
| Bluetooth MIDI: `app/radio/fm1-base/` (cópia, veja `ORIGEM.md`) | Pilha Bluetooth da fm1-base (Optimist), de Charles Vestal, commit 1842e0b | MPL-2.0 |
| Ligar o rádio no SMK-37: `app/radio/smk_radio_power.h` | SMKSYNTH, de Charles Vestal e Leo Kuroshita | GPL-3.0-only |
| USB host do pendrive: `app/usbnovo/` (cópia, veja `ORIGEM.md` e `NOTICE`) | felucca-bsp 135fe4b (Leo Kuroshita, Kerem Kilic, Adrien Tibi, Julius Vitkauskas e outros) e o leitor de pendrive da fm1-base | MPL-2.0 |
| Leitura do pendrive: `app/usbnovo/fatfs/` | FatFs R0.16, de ChaN | Licença do FatFs (`fatfs/LICENSE.txt`) |
| Leitura do arquivo oficial V016 da M-VAVE no site (`oficial.js`) | Adaptada de `fm1pkg.js`, do Felucca / SLOOP, de Leo Kuroshita (Hügelton Instruments), como publicada na página SMK37 do genkigenki. O arquivo da M-VAVE não faz parte do Stage 37: a pessoa baixa do site da M-VAVE | GPL-3.0-only |
| Timbres “FM de fábrica” (`fm_fabrica.js`) | 128 timbres no formato do DX7, publicados pela M-VAVE no código aberto do SMK-37 (`app/factory_dx7.inc`, extraído do recurso `FM-1_015.fwsc`; valores fora da faixa ajustados pela M-VAVE em 2026). Aqui mudou só o empacotamento e, em alguns, o nome na tela | Apache-2.0 (`fw/LICENSE-Apache-2.0.txt`) |
| Piano acústico (gravações) | Salamander Grand Piano, de Alexander Holm | CC BY 3.0 |
| Pianos UPRIGHT e HONKY-TONK (gravações) | VCSL (Versilian Community Sample Library), da Versilian Studios: Upright Piano Yamaha e Grand Piano Kawai | CC0 1.0 |
| Timbres que tocam do pendrive: `app/usbnovo/cdd.h` (cópia, leitor do som em 4 bits) e `pendrive_som.js` (o gravador, refeito em JavaScript a partir de `dd4enc.c`) | fm1-base, de Charles Vestal | MPL-2.0 |
| Piano GRAND (gravações, em teste) | Splendid Grand Piano, distribuído por sfzinstruments | Domínio público, segundo quem distribui |
| Timbres gravados (`extras.js`): ENSEMBLE, STRINGS GRAV e STRINGS SLOW | Convertidos do GeneralUser GS v2.0.1, de S. Christian Collins | Licença do GeneralUser GS v2.0: uso livre, inclusive em programas, e pode ser modificado. O autor avisa que parte das amostras veio de outros bancos gratuitos e que não consegue garantir a origem de todas |
| Arquivos de partida do chip que vão dentro de cada pacote (`uboot.boot`, `cfg_tool.bin`, `eq_cfg_hw.bin`) | JieLi AC79 SDK, Copyright (c) JIELI (Zhuhai Jieli Technology Co., Ltd.) | Apache-2.0 |
| Letras da tela | Barlow Semi Condensed (The Barlow Project Authors) e Terminus (Dimitar Toshkov Zhekov) | SIL OFL 1.1 |
| Boneco do assistente (`docs/assistente-oi.webp`, `assistente-duvida.webp`, `assistente-festa.webp`) | Personagem com o rosto de William Teclado (@williamteclado) | Todos os direitos reservados: não faz parte da licença aberta. Quem publicar uma versão própria do site troca estas imagens |
| O resto: motor, camadas, efeitos, telas, modo controlador, site | William Teclado (@williamteclado) | GPL-3.0-only |

As cópias dentro de `app/dsp/gpl/` mantêm os cabeçalhos de direitos autorais dos autores. Mudança feita no Stage 37 em 2026: em `eng_rotary.c`, as tabelas da caixa rotativa podem ficar na memória RAM (`ROT_RAM_SECT`), para o Leslie pesar menos no processador.
