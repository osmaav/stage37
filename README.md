# Stage 37

*In English:* Stage 37 is a free, open-source (GPL-3.0) stage-keyboard firmware for the **M-VAVE SMK-37 Pro** (also built for the SMK-37 Elite and the MKE-P37, the same keyboard under other names; those two builds are new and still being tested on real devices): eight sounds on the top pads (acoustic piano, DX piano, electric piano, organ with Leslie, strings, pads, synth leads), a second sound layered from the bottom pads, and a MIDI controller mode on the GLOBE button. You choose the sounds and install over USB on the project page, https://williamteclado.github.io/stage37/ (in Portuguese). Unofficial, not affiliated with M-VAVE.

---

Firmware de palco, gratuito e aberto, para o teclado **M-VAVE SMK-37 Pro**. Há também versões para o **SMK-37 Elite** e o **MKE-P37** (o mesmo teclado com outro nome), novas e ainda em teste em aparelho de verdade.

- 8 timbres nos pads de cima: piano acústico, DX, piano elétrico, órgão com Leslie, strings, pads, solos de synth.
- Layer nos pads de baixo: um segundo timbre somado ao primeiro, com volume, cutoff, reverb e oitava próprios.
- Modo controlador (botão GLOBE): o teclado manda MIDI por USB, com nota, CC ou Program Change em cada pad.
- Tudo é montado num site, que também instala o firmware pelo cabo USB.

**Site: https://williamteclado.github.io/stage37/**

Firmware não oficial, sem ligação com a M-VAVE. Instale por sua conta e faça backup antes; a aba Instalar do site
mostra como.

**English:** [User Guide](docs/MANUAL.en.md). On the website, select **EN** for English or **PT** for Brazilian Portuguese.

## Limitação conhecida da versão 1.0

O processador do SMK-37 é pequeno. Um timbre por vez toca sem problemas. Em layer, as combinações mais pesadas
(principalmente órgão com Leslie somado a piano ou DX, com muitas notas ou pedal) podem dar pequenos estalos.

## O que tem aqui

| Pasta | O que é |
| --- | --- |
| `app/` | O firmware: telas e controles (`app.c`), o motor de som (`dsp/palco.c`) e os motores vindos de outros projetos (`dsp/gpl/`). |
| `base/` | A plataforma do teclado: fm1-base e felucca-bsp (MPL-2.0). |
| `docs/` | O site, do jeito que está no ar, com os firmwares compilados em `docs/fw/`. |
| `sim/` | Compilação (`compila.py`), roteiros de teste do simulador (`t*.txt`) e os testes do pacote de instalação. |
| `web/` | A cola que leva o motor de som para o navegador (WebAssembly). |

## Compilar

O site já entrega o firmware compilado. Para compilar por conta própria é preciso o compilador e o SDK AC79 da JieLi,
que não fazem parte deste repositório; `base/README.md` explica o que a plataforma pede. Com eles em `toolchain/`:

```sh
python sim/compila.py --sem-banco      # gera app/build/smk37/stage37.bin (SMK-37 Pro)
python sim/compila.py --sem-banco --model elite   # SMK-37 Elite (ou --model mke: MKE-P37)
sh sim.sh sim/t2.txt saida             # compila o simulador e roda um roteiro de teste
```

As quatro variantes que o site usa são `--sem-banco` sozinho (completo), com `--sem-rhodes`, com `--sem-orgao` e com
os dois (básico). O banco de timbres não vai dentro do firmware: o site monta o banco e cola depois dele.

## Licença e créditos

O Stage 37 é software livre sob a GPL-3.0 (`LICENSE`). Ele existe graças ao trabalho de outros projetos abertos:
OrganVave e FMini-1 (Guilherme Ruppert), setBfree, Frodhes (Leonardo Mirabal), Felucca (Leo Kuroshita), fm1-base,
Clouds (Émilie Gillet), Salamander Grand Piano (Alexander Holm) e GeneralUser GS (S. Christian Collins).
A lista completa, com a licença de cada parte, está em `CREDITS.md`.

Criado por William Teclado (@williamteclado).
